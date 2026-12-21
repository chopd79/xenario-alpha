'use strict';
/* POST /api/tts — XENARIO 캐스트별 신경망 보이스 (Fish Audio → fal.ai MiniMax Speech 2.8)
   body: { cast: 'seoyeon'|'harin'|'jiwoo'|'luna'|'chaea'|'seokju', text: '…', lang?: 'ko'|'en'|'ja'|'zh'|'vi', diag?: 1, stream?: 1 }
   - seokju 는 FISH_API_KEY 환경변수가 있으면 ko·en·ja·zh·vi 모든 언어에서 Fish Audio 클로닝 모델(s3-pro)로 먼저 읽고,
     키가 없거나 실패하면 아래 MiniMax 경로로 넘어갑니다.
   - lang 에 맞춰 그 언어의 보이스·language_boost 로 읽습니다(기본 ko). 캐시 키에도 lang 이 들어갑니다.
   - stream=1 (또는 ?stream=1): Fish Audio(cloned) 또는 fal 의 /stream 엔드포인트가 주는 MP3 바이트를 받는 즉시 브라우저로 흘려보냅니다
     (첫 소리 ~0.7초, 예전 완성본 대기 3~6초 → 실시간 대화용). 만든 오디오는 서버 캐시에도 채워 둡니다.
     GET /api/tts?cast=…&text=…&stream=1 로도 부를 수 있어 <audio src> 로 바로 재생할 수 있습니다.
   - FAL_KEY·FISH_API_KEY는 Vercel 환경변수에서만 읽고, 키 값은 응답·로그·오류에 싣지 않습니다.
   - 성공: 200 audio/mpeg (본문=MP3). diag=1 이면 200 JSON(오디오 URL·길이·모델·지연·engine).
   - 실패: 502 JSON { ok:false, error, fal_status, detail } → 클라이언트는 Web Speech로 폴백.
   - 같은 문장은 인스턴스 메모리 캐시로 재과금 없이 돌려줍니다(클라이언트도 캐시). */

var fal = require('../lib/fal');
var casts = require('../lib/tts-casts');

var RUN_BASE = 'https://fal.run';
var MAX_TEXT = 300;
var BUDGET_MS = 15000;
var STREAM_BUDGET_MS = 20000;
var STREAM_FIRST_MS = 8000;   /* 첫 바이트가 이 안에 안 오면 스트리밍을 접고 완성본 경로로 넘깁니다. */
var AUDIO_MS = 12000;
var CACHE_MAX = 60;  /* 문장 단위로 잘라 부르므로 예전보다 많은 문장이 오갑니다. */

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

/* 스트리밍 모델 — 완성본(기본 speech-2.8-hd)과 같은 모델을 씁니다.
   예전에는 빠른 turbo 로 스트리밍하고 완성본은 hd 로 만들어, 같은 캐릭터라도 경로에 따라 음색이 달라졌습니다.
   FAL_TTS_STREAM_MODEL 을 명시하면 그 값을 쓰고, 아니면 기본 모델(primary)을 그대로 따릅니다. */
function streamModel() {
  return String(process.env.FAL_TTS_STREAM_MODEL || models()[0]).trim();
}

function buildInput(cfg, text, model, boost) {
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
    language_boost: boost || 'Korean',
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

async function synth(model, cfg, text, ms, boost) {
  var out = await fal.falFetch(RUN_BASE + '/' + model, {
    method: 'POST',
    headers: fal.authHeaders(),
    body: JSON.stringify(buildInput(cfg, text, model, boost))
  }, ms);
  return out;
}

async function render(castId, cfg, text, boost, lang) {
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
        out = await synth(model, cfg, text, Math.min(BUDGET_MS, remain), boost);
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
            lang: lang || 'ko',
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

/* Fish Audio 클로닝 보이스(석주) — Vercel 환경변수 FISH_API_KEY 가 있을 때만 씁니다.
   ko·en·ja·zh·vi 다섯 언어 모두 같은 클로닝 모델(reference_id)로 읽습니다.
   키 값은 응답·로그·오류에 싣지 않으며, 키가 없거나 실패하면 null → 기존 fal(MiniMax) 경로로 폴백. */
var FISH_URL = 'https://api.fish.audio/v1/tts';
var FISH_BYTES_PER_MS = 24;   /* 192 kbps mp3 → 24 byte/ms (길이 추정용) */

function fishBody(fish, text, lang) {
  var tag = (casts.FISH_LANG && casts.FISH_LANG[lang]) || lang || 'ko';
  return {
    text: text,
    reference_id: fish.ref,
    format: 'mp3',
    mp3_bitrate: 192,
    sample_rate: 44100,
    normalize: true,
    language: tag,
    /* 실시간 대화용 저지연 모드 — s3-pro 가 더 작은 단위로 먼저 소리를 냅니다. */
    latency: 'low',
    chunk_length: 150
  };
}

async function fishSynthesis(fish, text, lang) {
  var fkey = String(process.env.FISH_API_KEY || '').trim();
  if (!fkey || !fish || !fish.ref) return null;
  var model = fish.model || 's3-pro';
  var ctrl = new AbortController();
  var timer = setTimeout(function () { try { ctrl.abort(); } catch (e) { } }, BUDGET_MS);
  var started = Date.now();
  try {
    var r = await fetch(FISH_URL, {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + fkey,
        'Content-Type': 'application/json',
        'model': model
      },
      body: JSON.stringify(fishBody(fish, text, lang)),
      signal: ctrl.signal
    });
    if (!r.ok) return null;
    var buf = Buffer.from(await r.arrayBuffer());
    if (!buf || buf.length < 1200) return null;
    return {
      buf: buf, type: 'audio/mpeg', voice: 'fish-' + String(fish.ref).slice(0, 8),
      lang: lang || 'ko', model: model, dur: Math.round(buf.length / FISH_BYTES_PER_MS),
      ms: Date.now() - started, engine: 'fish'
    };
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/* Fish Audio 스트리밍 합성 — POST /v1/tts 는 완성본 응답도 chunked MP3 로 흘려보냅니다.
   첫 바이트가 도착하면 그때 응답 헤더를 보내고(첫 소리 ~0.25초), 받는 대로 브라우저에 씁니다.
   첫 바이트 전에 실패하면 헤더가 없으니 호출한 쪽이 완성본(fishSynthesis) → MiniMax 순으로 넘어갑니다. */
async function fishStreamSynthesis(fish, text, lang, key, res, started) {
  var fkey = String(process.env.FISH_API_KEY || '').trim();
  if (!fkey || !fish || !fish.ref) return null;
  var model = fish.model || 's3-pro';
  var voice = 'fish-' + String(fish.ref).slice(0, 8);
  var ctrl = new AbortController();
  var timer = setTimeout(function () { try { ctrl.abort(); } catch (e) { } }, STREAM_BUDGET_MS);
  var firstTimer = null;
  try {
    var r = await fetch(FISH_URL, {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + fkey,
        'Content-Type': 'application/json',
        'model': model
      },
      body: JSON.stringify(fishBody(fish, text, lang)),
      signal: ctrl.signal
    });
    if (!r.ok || !r.body) {
      var t = '';
      try { t = await r.text(); } catch (e) { }
      var err = new Error('fish_stream_' + r.status);
      err.status = r.status;
      err.detail = String(t).slice(0, 240);
      err.model = model;
      throw err;
    }
    var type = r.headers.get('content-type') || 'audio/mpeg';
    if (!/^audio\//i.test(type)) type = 'audio/mpeg';
    firstTimer = setTimeout(function () { try { ctrl.abort(); } catch (e) { } }, STREAM_FIRST_MS);
    var parts = [], total = 0, firstAt = 0, headSent = false;
    try {
      for await (var chunk of r.body) {
        var buf = Buffer.from(chunk);
        if (!buf.length) continue;
        if (!firstAt) {
          firstAt = Date.now() - started;
          clearTimeout(firstTimer);
          res.statusCode = 200;
          res.setHeader('Content-Type', type);
          res.setHeader('Cache-Control', 'no-store');
          res.setHeader('X-TTS-Engine', 'fish');
          res.setHeader('X-TTS-Voice', voice);
          res.setHeader('X-TTS-Lang', lang || 'ko');
          res.setHeader('X-TTS-Model', model);
          res.setHeader('X-TTS-Stream', '1');
          res.setHeader('X-Accel-Buffering', 'no');
          res.setHeader('X-Content-Type-Options', 'nosniff');
          if (res.flushHeaders) { try { res.flushHeaders(); } catch (e) { } }
          headSent = true;
        }
        parts.push(buf); total += buf.length;
        try { res.write(buf); } catch (e) { break; }
      }
    } finally {
      if (firstTimer) clearTimeout(firstTimer);
    }
    if (!headSent) {
      var e0 = new Error('fish_stream_empty');
      e0.model = model;
      throw e0;   /* 첫 바이트 없음 → 헤더도 안 보냈으니 완성본 경로로 폴백 */
    }
    try { res.end(); } catch (e) { }
    if (total > 1200) {
      cachePut(key, {
        buf: Buffer.concat(parts), type: type, voice: voice, lang: lang || 'ko',
        model: model, dur: Math.round(total / FISH_BYTES_PER_MS), ms: Date.now() - started, engine: 'fish'
      });
    }
    return { ok: total > 1200, bytes: total, first_ms: firstAt, ms: Date.now() - started, model: model, engine: 'fish' };
  } finally {
    clearTimeout(timer);
    if (firstTimer) clearTimeout(firstTimer);
  }
}

function sendAudio(res, hit) {
  res.statusCode = 200;
  res.setHeader('Content-Type', hit.type || 'audio/mpeg');
  res.setHeader('Content-Length', String(hit.buf.length));
  res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
  res.setHeader('X-TTS-Engine', hit.engine || ((hit.voice || '').indexOf('fish-') === 0 ? 'fish' : 'fal'));
  res.setHeader('X-TTS-Voice', hit.voice || '');
  res.setHeader('X-TTS-Lang', hit.lang || 'ko');
  res.setHeader('X-TTS-Model', hit.model || '');
  res.setHeader('X-TTS-Duration', String(hit.dur || 0));
  res.setHeader('X-TTS-Ms', String(hit.ms || 0));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(hit.buf);
}

/* ── 스트리밍 합성 ─────────────────────────────────────────────────────────
   fal 의 <모델>/stream 은 SSE 가 아니라 mp3 바이트를 그대로 흘려줍니다(first bytes: ID3, fffb).
   첫 바이트가 도착한 뒤에야 응답 헤더를 보냅니다 — 그 전에 실패하거나 STREAM_FIRST_MS 안에
   첫 바이트가 오지 않으면 호출한 쪽이 같은 모델의 완성본 경로로 자연스럽게 넘어갑니다.
   (헤더를 먼저 보내면 이후 실패 시 브라우저가 빈 200 을 받아 그 문장이 무음이 됩니다.)
   응답은 no-store — 빈 응답이나 잘린 응답이 CDN/브라우저 캐시에 남지 않게 합니다. */
async function streamSynthesis(cfg, text, key, res, started, boost, lang) {
  var model = streamModel();
  var input = buildInput(cfg, text, model, boost);
  delete input.output_format;   /* 스트리밍에서는 쓰지 않는 값 */
  var ctrl = new AbortController();
  var timer = setTimeout(function () { try { ctrl.abort(); } catch (e) { } }, STREAM_BUDGET_MS);
  var firstTimer = null;
  try {
    var r = await fetch(RUN_BASE + '/' + model + '/stream', {
      method: 'POST',
      headers: { 'Authorization': 'Key ' + (process.env.FAL_KEY || ''), 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: ctrl.signal
    });
    if (!r.ok || !r.body) {
      var t = '';
      try { t = await r.text(); } catch (e) { }
      var err = new Error('tts_stream_' + r.status);
      err.status = r.status;
      err.detail = String(t).slice(0, 240);
      err.model = model;
      throw err;
    }
    var type = r.headers.get('content-type') || 'audio/mpeg';
    if (!/^audio\//i.test(type)) type = 'audio/mpeg';
    firstTimer = setTimeout(function () { try { ctrl.abort(); } catch (e) { } }, STREAM_FIRST_MS);
    var parts = [], total = 0, firstAt = 0, headSent = false;
    try {
      for await (var chunk of r.body) {
        var buf = Buffer.from(chunk);
        if (!buf.length) continue;
        if (!firstAt) {
          firstAt = Date.now() - started;
          clearTimeout(firstTimer);
          res.statusCode = 200;
          res.setHeader('Content-Type', type);
          res.setHeader('Cache-Control', 'no-store');
          res.setHeader('X-TTS-Engine', 'fal');
          res.setHeader('X-TTS-Voice', cfg.voice_id || '');
          res.setHeader('X-TTS-Lang', lang || 'ko');
          res.setHeader('X-TTS-Model', model);
          res.setHeader('X-TTS-Stream', '1');
          res.setHeader('X-Accel-Buffering', 'no');
          res.setHeader('X-Content-Type-Options', 'nosniff');
          if (res.flushHeaders) { try { res.flushHeaders(); } catch (e) { } }
          headSent = true;
        }
        parts.push(buf); total += buf.length;
        try { res.write(buf); } catch (e) { break; }
      }
    } finally {
      if (firstTimer) clearTimeout(firstTimer);
    }
    if (!headSent) {
      var e0 = new Error('tts_stream_empty');
      e0.model = model;
      throw e0;   /* 첫 바이트 없음 → 헤더도 안 보냈으니 완성본 경로로 폴백 */
    }
    try { res.end(); } catch (e) { }
    if (total > 1200) {
      cachePut(key, {
        buf: Buffer.concat(parts), type: type, voice: cfg.voice_id, lang: lang || 'ko',
        model: model, dur: Math.round(total / 16000 * 1000), ms: Date.now() - started
      });
    }
    return { ok: total > 1200, bytes: total, first_ms: firstAt, ms: Date.now() - started, model: model };
  } finally {
    clearTimeout(timer);
    if (firstTimer) clearTimeout(firstTimer);
  }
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
  /* 문장 단위로 부르므로 한 번의 답장에 2~4번 옵니다. 여유를 두고 3배로 잡았습니다. */
  if (!fal.throttle(req, 180, 60 * 1000)) {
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
  var wantStream = !!(body.stream === 1 || body.stream === '1' || body.stream === true ||
    q.stream === '1' || q.stream === 1 || q.stream === 'true');

  var lang = casts.normLang(body.lang || q.lang || 'ko');
  var pre = casts.get(castId, lang);
  if (!pre) {
    return fal.json(res, 400, { ok: false, error: 'unknown_cast', message: 'cast는 seoyeon·harin·jiwoo·luna·chaea·seokju 중 하나여야 합니다.' });
  }
  var text = casts.prep(raw, MAX_TEXT);
  if (!text) return fal.json(res, 400, { ok: false, error: 'missing_text', message: 'text가 필요합니다.' });
  /* lang 과 실제 텍스트의 문자권이 다르면 텍스트 기준 언어로 보정합니다.
     (예전 언어 섞임 버그로 영어 문장에 ja 보이스·boost 가 붙어 발음이 깨지는 것을 서버에서도 막습니다.) */
  var realLang = casts.detectLang(String(raw == null ? '' : raw), lang);
  var c = casts.get(castId, realLang) || pre;

  var key = c.id + '|' + c.lang + '|' + text;
  var hit = CACHE.get(key);
  if (hit) {
    if (diag) return fal.json(res, 200, {
      ok: true, cast: c.id, lang: c.lang, voice: hit.voice, model: hit.model,
      duration_ms: hit.dur, bytes: hit.buf.length, cached: true,
      engine: hit.engine || ((hit.voice || '').indexOf('fish-') === 0 ? 'fish' : 'fal')
    });
    res.setHeader('X-TTS-Cache', 'hit');
    return sendAudio(res, hit);
  }

  /* Fish Audio 클로닝 보이스(석주) — FISH_API_KEY 가 있으면 ko·en·ja·zh·vi 모든 언어에서 fal 보다 먼저 시도합니다.
     stream=1 이면 Fish Audio 가 흘려주는 MP3 바이트를 첫 바이트부터 그대로 전달합니다. */
  if (c.fish && process.env.FISH_API_KEY) {
    if (wantStream && !diag) {
      var t0f = Date.now();
      try {
        var madeFS = await fishStreamSynthesis(c.fish, text, c.lang, key, res, t0f);
        if (madeFS && madeFS.ok) {
          dbgStream(c.id, { stream: true, engine: 'fish', model: madeFS.model, first_ms: madeFS.first_ms, ms: madeFS.ms, bytes: madeFS.bytes, lang: c.lang, text: text });
          return;
        }
      } catch (e) {
        dbgStream(c.id, { stream: true, engine: 'fish', error: String((e && e.message) || e), status: (e && e.status) || 0, detail: (e && e.detail) || '', lang: c.lang, text: text });
      }
      if (res.headersSent) { try { res.end(); } catch (e2) { } return; }
    }
    var madeF = await fishSynthesis(c.fish, text, c.lang);
    if (madeF) {
      cachePut(key, madeF);
      if (diag) {
        return fal.json(res, 200, {
          ok: true, cast: c.id, lang: c.lang, voice: madeF.voice, model: madeF.model,
          duration_ms: madeF.dur, ms: madeF.ms, bytes: madeF.buf.length, cached: false, engine: 'fish',
          text: text
        });
      }
      res.setHeader('X-TTS-Engine', 'fish');
      return sendAudio(res, madeF);
    }
  }

  /* 스트리밍: 첫 음절부터 흘려보내고, 실패하면(헤더 전) 아래 완성본 경로로 이어서 만듭니다. */
  if (wantStream && !diag) {
    var t0s = Date.now();
    try {
      var made2 = await streamSynthesis(c.cfg, text, key, res, t0s, c.boost, c.lang);
      if (made2 && made2.ok) {
        dbgStream(c.id, { stream: true, model: made2.model, first_ms: made2.first_ms, ms: made2.ms, bytes: made2.bytes, text: text });
        return;
      }
    } catch (e) {
      dbgStream(c.id, { stream: true, error: String((e && e.message) || e), status: (e && e.status) || 0, detail: (e && e.detail) || '', text: text });
    }
    if (res.headersSent) { try { res.end(); } catch (e2) { } return; }
  }

  if (!PENDING.has(key)) {
    PENDING.set(key, render(c.id, c.cfg, text, c.boost, c.lang).then(function (out) {
      cachePut(key, out);
      return out;
    }).finally(function () { PENDING.delete(key); }));
  }

  try {
    var made = await PENDING.get(key);
    if (diag) {
      return fal.json(res, 200, {
        ok: true, cast: c.id, lang: c.lang, voice: made.voice, model: made.model,
        duration_ms: made.dur, ms: made.ms, bytes: made.buf.length, cached: false, engine: 'fal',
        speed: c.cfg.speed, pitch: c.cfg.pitch, emotion: c.cfg.emotion, text: text
      });
    }
    return sendAudio(res, made);
  } catch (e) {
    return fal.json(res, 502, {
      ok: false, error: 'tts_failed',
      cast: c.id, lang: c.lang, voice: c.cfg.voice_id, model: (e && e.model) || models()[0],
      fal_status: (e && e.status) || 0,
      detail: String((e && e.detail) || '').slice(0, 240),
      message: '신경망 음성을 만들지 못했습니다. 잠시 후 다시 시도해 주세요.'
    });
  }
};

/* 스트리밍 실패 기록(최근 20건, 키 값은 담지 않음) — /api/tts?diag=1 로 확인 */
var STREAM_LOG = [];
function dbgStream(cast, obj) {
  obj.cast = cast; obj.at = new Date().toISOString();
  STREAM_LOG.push(obj);
  if (STREAM_LOG.length > 20) STREAM_LOG.shift();
}

module.exports.casts = casts;
module.exports.streamLog = function () { return STREAM_LOG.slice(); };
