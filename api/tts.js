'use strict';
/* POST /api/tts — XENARIO 캐스트별 신경망 보이스 (fal.ai → MiniMax Speech 2.8)
   body: { cast: 'seoyeon'|'harin'|'jiwoo'|'luna'|'chaea', text: '…', diag?: 1 }
   - FAL_KEY는 Vercel 환경변수에서만 읽고, 키 값은 응답·로그·오류에 싣지 않습니다.
   - 성공: 200 audio/mpeg (본문=MP3). diag=1 이면 200 JSON(오디오 URL·길이·모델·지연).
   - 실패: 502 JSON { ok:false, error, fal_status, detail } → 클라이언트는 Web Speech로 폴백.
   - 같은 문장은 인스턴스 메모리 캐시로 재과금 없이 돌려줍니다(클라이언트도 캐시). */

var fal = require('../lib/fal');
var casts = require('../lib/tts-casts');

var RUN_BASE = 'https://fal.run';
var MAX_TEXT = 300;
var BUDGET_MS = 15000;
var AUDIO_MS = 12000;
var CACHE_MAX = 60;

function models() {
  var primary = String(process.env.FAL_TTS_MODEL || 'fal-ai/minimax/speech-2.8-hd').trim();
  var fallback = String(process.env.FAL_TTS_MODEL_FALLBACK || 'fal-ai/minimax/speech-2.8-turbo').trim();
  var out = [];
  [primary, fallback].forEach(function (m) { if (m && out.indexOf(m) === -1) out.push(m); });
  return out;
}

var CACHE = new Map();   /* key → { buf, type, voice, model, dur } */
var PENDING = new Map(); /* key → Promise (같은 문장 동시 요청 합치기) */

function cachePut(key, val) {
  CACHE.set(key, val);
  while (CACHE.size > CACHE_MAX) {
    var oldest = CACHE.keys().next().value;
    CACHE.delete(oldest);
  }
}

function buildInput(cfg, text, model) {
  var vs = {
    voice_id: cfg.voice_id,
    speed: cfg.speed,
    vol: 1,
    pitch: cfg.pitch,
    emotion: cfg.emotion || 'neutral'
  };
  var input = {
    prompt: text,
    voice_setting: vs,
    audio_setting: { format: 'mp3', sample_rate: 44100, bitrate: 128000, channel: 1 },
    language_boost: 'Korean',
    output_format: 'url',
    enable_safety_checker: true
  };
  var m = cfg.modify || {};
  if (m.intensity || m.timbre) {
    input.voice_modify = { intensity: m.intensity || 0, timbre: m.timbre || 0, pitch: 0 };
  }
  /* 2.0 계열(예전 모델)은 voice_modify 를 모릅니다 — 보내지 않습니다. */
  if (/speech-02|speech-2\.[0-6]/.test(model)) delete input.voice_modify;
  return input;
}

async function synth(model, cfg, text, ms) {
  var out = await fal.falFetch(RUN_BASE + '/' + model, {
    method: 'POST',
    headers: fal.authHeaders(),
    body: JSON.stringify(buildInput(cfg, text, model))
  }, ms);
  return out;
}

async function render(castId, cfg, text) {
  var started = Date.now();
  var list = models();
  var last = null, lastModel = '';
  for (var i = 0; i < list.length; i++) {
    var model = list[i];
    lastModel = model;
    /* 같은 모델을 한 번 더 시도합니다 — fal 쪽 순간 오류(5xx·타임아웃)가 하루 중 드물게 있습니다. */
    for (var attempt = 0; attempt < 2; attempt++) {
      var remain = BUDGET_MS - (Date.now() - started);
      if (remain < 2500) break;
      var out;
      try {
        out = await synth(model, cfg, text, Math.min(BUDGET_MS, remain));
      } catch (e) {
        last = { status: 0, detail: (e && e.name === 'AbortError') ? 'timeout' : String((e && e.message) || e) };
        continue;
      }
      var d = (out && out.data) || {};
      var url = (d.audio && d.audio.url) || '';
      if (out && out.ok && url) {
        /* fal.media 의 오디오는 바이트 스트림이라 audioBytes 로 따로 받습니다. */
        var got = await audioBytes(url);
        if (got && got.buf && got.buf.length > 1200) {
          return {
            buf: got.buf,
            type: got.type,
            voice: cfg.voice_id,
            model: model,
            dur: d.duration_ms || 0,
            ms: Date.now() - started
          };
        }
        last = { status: out.status, detail: 'audio_download_failed' };
        continue;
      }
      last = { status: out ? out.status : 0, data: d, detail: fal.detail(d) };
      /* 4xx(입력·보이스 오류)는 다시 보내도 같으니 다음 모델로 넘어갑니다. */
      if (out && out.status >= 400 && out.status < 500) break;
    }
  }
  var err = new Error('tts_failed');
  err.status = last && last.status;
  err.model = lastModel;
  err.detail = (last && (last.detail || fal.detail(last.data))) || '';
  throw err;
}

async function audioBytes(url) {
  var ctrl = new AbortController();
  var timer = setTimeout(function () { try { ctrl.abort(); } catch (e) { } }, AUDIO_MS);
  try {
    var r = await fetch(url, { method: 'GET', signal: ctrl.signal });
    if (!r.ok) return null;
    var type = r.headers.get('content-type') || 'audio/mpeg';
    var buf = Buffer.from(await r.arrayBuffer());
    return { buf: buf, type: type.indexOf('audio') === 0 ? type : 'audio/mpeg' };
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function sendAudio(res, hit) {
  res.statusCode = 200;
  res.setHeader('Content-Type', hit.type || 'audio/mpeg');
  res.setHeader('Content-Length', String(hit.buf.length));
  res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
  res.setHeader('X-TTS-Voice', hit.voice || '');
  res.setHeader('X-TTS-Model', hit.model || '');
  res.setHeader('X-TTS-Duration', String(hit.dur || 0));
  res.setHeader('X-TTS-Ms', String(hit.ms || 0));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(hit.buf);
}

module.exports = async function handler(req, res) {
  fal.applyCors(req, res);
  if (fal.preflight(req, res)) return;

  if (req.method !== 'POST' && req.method !== 'GET') {
    return fal.json(res, 405, { ok: false, error: 'method_not_allowed' });
  }
  if (!fal.hasKey()) {
    return fal.json(res, 503, {
      ok: false, error: 'not_configured',
      message: 'FAL_KEY 환경변수가 없습니다. Vercel → Settings → Environment Variables에 FAL_KEY를 추가하고 Redeploy 하세요.'
    });
  }
  if (!fal.tokenOK(req)) return fal.json(res, 401, { ok: false, error: 'unauthorized' });
  if (!fal.throttle(req, 60, 60 * 1000)) {
    return fal.json(res, 429, { ok: false, error: 'rate_limited', message: '요청이 너무 잦습니다. 잠시 후 다시 시도해 주세요.' });
  }

  var body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body || '{}'); } catch (e) { return fal.json(res, 400, { ok: false, error: 'bad_json' }); }
  }
  body = body || {};
  var q = req.query || {};
  var castId = String(body.cast || q.cast || '').trim();
  var raw = body.text != null ? body.text : (q.text != null ? q.text : '');
  var diag = !!(body.diag || q.diag);

  var c = casts.get(castId);
  if (!c) {
    return fal.json(res, 400, { ok: false, error: 'unknown_cast', message: 'cast는 seoyeon·harin·jiwoo·luna·chaea 중 하나여야 합니다.' });
  }
  var text = casts.prep(raw, MAX_TEXT);
  if (!text) return fal.json(res, 400, { ok: false, error: 'missing_text', message: 'text가 필요합니다.' });

  var key = c.id + '|' + text;
  var hit = CACHE.get(key);
  if (hit) {
    if (diag) return fal.json(res, 200, { ok: true, cast: c.id, voice: hit.voice, model: hit.model, duration_ms: hit.dur, bytes: hit.buf.length, cached: true });
    res.setHeader('X-TTS-Cache', 'hit');
    return sendAudio(res, hit);
  }

  if (!PENDING.has(key)) {
    PENDING.set(key, render(c.id, c.cfg, text).then(function (out) {
      cachePut(key, out);
      return out;
    }).finally(function () { PENDING.delete(key); }));
  }

  try {
    var made = await PENDING.get(key);
    if (diag) {
      return fal.json(res, 200, {
        ok: true, cast: c.id, voice: made.voice, model: made.model,
        duration_ms: made.dur, ms: made.ms, bytes: made.buf.length, cached: false,
        speed: c.cfg.speed, pitch: c.cfg.pitch, emotion: c.cfg.emotion, text: text
      });
    }
    return sendAudio(res, made);
  } catch (e) {
    return fal.json(res, 502, {
      ok: false, error: 'tts_failed',
      cast: c.id, voice: c.cfg.voice_id, model: (e && e.model) || models()[0],
      fal_status: (e && e.status) || 0,
      detail: String((e && e.detail) || '').slice(0, 240),
      message: '신경망 음성을 만들지 못했습니다. 잠시 후 다시 시도해 주세요.'
    });
  }
};

module.exports.casts = casts;
