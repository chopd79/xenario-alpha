'use strict';
/* XENARIO · fal.ai 공용 헬퍼 — api/*.js (Vercel Serverless Functions)에서 함께 씁니다.
   FAL_KEY는 서버 환경변수로만 읽고, 응답·로그·오류 메시지에 절대 싣지 않습니다. */

var QUEUE_BASE = 'https://queue.fal.run';

var DEFAULT_I2V = process.env.FAL_VIDEO_MODEL_I2V || 'minimax/h3-max-turbo/image-to-video';
var DEFAULT_T2V = process.env.FAL_VIDEO_MODEL_T2V || 'minimax/h3-max-turbo/text-to-video';
var RESOLUTIONS = ['480P', '768P', '1080P'];

/* CORS — XENARIO 정적 페이지(chopd79.github.io)는 오리진을 그대로 돌려주고,
   그 밖의 호출자에게는 * 를 허용합니다(자격증명 미사용). OPTIONS preflight 포함. */
function applyCors(req, res) {
  var origin = (req && req.headers && req.headers.origin) || '';
  var known = origin === 'https://chopd79.github.io' ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ||
    /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.vercel\.app$/i.test(origin);
  if (known) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Xenario-Token');
  /* GitHub Pages 등 다른 오리진에서도 /api/tts 의 보이스·모델 헤더를 읽을 수 있게 노출합니다. */
  res.setHeader('Access-Control-Expose-Headers', 'X-TTS-Voice, X-TTS-Model, X-TTS-Duration, X-TTS-Ms, X-TTS-Cache, X-TTS-Engine, X-TTS-Lang, X-TTS-Stream');
  res.setHeader('Access-Control-Max-Age', '86400');
}

function preflight(req, res) {
  if (req.method !== 'OPTIONS') return false;
  res.statusCode = 204;
  res.setHeader('Content-Length', '0');
  res.end();
  return true;
}

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(body));
}

function hasKey() { return !!process.env.FAL_KEY; }

/* 선택 사항: XENARIO_API_TOKEN 을 Vercel에 넣으면 x-xenario-token 헤더가 맞아야 통과합니다. */
function tokenOK(req) {
  var want = process.env.XENARIO_API_TOKEN;
  if (!want) return true;
  var got = (req.headers && (req.headers['x-xenario-token'] || req.headers['X-Xenario-Token'])) || '';
  return String(got) === String(want);
}

function authHeaders() {
  return {
    'Authorization': 'Key ' + (process.env.FAL_KEY || ''),
    'Content-Type': 'application/json',
    'Accept': 'application/json'
  };
}

function models() {
  return { i2v: DEFAULT_I2V, t2v: DEFAULT_T2V };
}

function resolution() {
  var r = String(process.env.FAL_VIDEO_RESOLUTION || '768P').toUpperCase();
  return RESOLUTIONS.indexOf(r) > -1 ? r : '768P';
}

/* fal 응답에서 사람이 읽을 수 있는 오류 문구만 추린다(키는 들어오지 않음). */
function detail(data) {
  if (!data) return '';
  var d = data.detail || data.message || data.error || data.raw || '';
  if (typeof d !== 'string') { try { d = JSON.stringify(d); } catch (e) { d = String(d); } }
  return String(d).replace(/\s+/g, ' ').slice(0, 300);
}

async function falFetch(url, options, ms) {
  var ctrl = new AbortController();
  var timer = setTimeout(function () { try { ctrl.abort(); } catch (e) { } }, ms || 20000);
  try {
    var r = await fetch(url, Object.assign({}, options, { signal: ctrl.signal }));
    var text = await r.text();
    var data;
    try { data = text ? JSON.parse(text) : {}; } catch (e) { data = { raw: String(text).slice(0, 400) }; }
    return { ok: r.ok, status: r.status, data: data };
  } finally {
    clearTimeout(timer);
  }
}

/* queue.fal.run 이외의 주소로는 요청을 보내지 않는다(SSRF 방지). */
function safeQueueUrl(u) {
  if (!u || typeof u !== 'string') return '';
  var p;
  try { p = new URL(u); } catch (e) { return ''; }
  if (p.protocol !== 'https:') return '';
  if (p.hostname !== 'queue.fal.run') return '';
  return p.toString();
}

/* 'minimax/h3-max-turbo/image-to-video' → 'minimax/h3-max-turbo'
   (fal queue의 상태/결과 URL은 owner/app까지만 쓴다. 엔드포인트 경로를 넣으면 405) */
function ownerApp(model) {
  if (!model || typeof model !== 'string') return '';
  var parts = model.split('/').filter(Boolean);
  if (parts.length < 2) return '';
  return parts[0] + '/' + parts[1];
}

/* 같은 인스턴스 안에서만 동작하는 간이 호출 제한(공개 엔드포인트 남용 방지). */
var HITS = new Map();
function throttle(req, limit, windowMs) {
  limit = limit || 8;
  windowMs = windowMs || 5 * 60 * 1000;
  var fwd = (req.headers && req.headers['x-forwarded-for']) || '';
  var ip = String(fwd).split(',')[0].trim() || (req.socket && req.socket.remoteAddress) || 'unknown';
  var now = Date.now();
  var arr = (HITS.get(ip) || []).filter(function (t) { return now - t < windowMs; });
  if (arr.length >= limit) return false;
  arr.push(now);
  HITS.set(ip, arr);
  return true;
}

function resetThrottle() { HITS.clear(); }

module.exports = {
  QUEUE_BASE: QUEUE_BASE,
  applyCors: applyCors,
  preflight: preflight,
  json: json,
  hasKey: hasKey,
  tokenOK: tokenOK,
  authHeaders: authHeaders,
  models: models,
  resolution: resolution,
  detail: detail,
  falFetch: falFetch,
  safeQueueUrl: safeQueueUrl,
  ownerApp: ownerApp,
  throttle: throttle,
  resetThrottle: resetThrottle
};
