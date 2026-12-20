'use strict';
/* POST /api/chat — XENARIO 1:1 실시간 일상대화 (fal.ai → openrouter LLM)
   body: { cast: 'seoyeon'|'harin'|'jiwoo'|'luna'|'chaea'|'seokju', message: '…', history: [{ role, content }], lang?: 'ko'|'en'|'ja'|'zh'|'vi', stream?: 1 }
   - lang 을 주면 그 언어의 페르소나·대화 규칙으로, 그 언어로만 답합니다(기본 ko). 추천 답변(suggestions)도 그 언어입니다.
   - FAL_KEY는 Vercel 환경변수에서만 읽습니다. 키 값은 응답·로그·오류에 싣지 않습니다.
   - stream=1 (또는 ?stream=1): text/event-stream 으로 문장이 완성되는 즉시 흘려보냅니다.
       data: {"type":"open"}
       data: {"type":"s","i":0,"t":"…별거 없었어요.","at":812}   ← 문장 하나가 끝날 때마다
       data: {"type":"e","reply":"…","model":"…","elapsed_ms":0,"usage":{}}  ← 마지막
       data: {"type":"err","error":"llm_failed"}                  ← 실패(클라이언트는 기존 대사로 폴백)
     클라이언트는 첫 문장이 오는 즉시 그 문장만 /api/tts 로 보내 음성을 만들기 시작합니다.
   - stream 없이 부르면 예전과 같은 JSON: { ok:true, reply, cast, model, usage, sentences:[…] }
   - 실패(모델 오류·타임아웃 등): 5xx { ok:false, error } → 클라이언트는 기존 대사 엔진으로 폴백합니다. */

var fal = require('../lib/fal');
var personas = require('../lib/chat-personas');
var sentences = require('../lib/sentences');

var RUN_BASE = 'https://fal.run';
var ENDPOINT = 'openrouter/router';
var OA_PATH = '/openrouter/router/openai/v1/chat/completions';
var MAX_MESSAGE = 400;
var MAX_HISTORY = 16;
var MAX_HISTORY_ITEM = 400;
var BUDGET_MS = 22000;

function chatModels() {
  var primary = String(process.env.FAL_CHAT_MODEL || 'google/gemini-2.5-flash-lite').trim();
  var fallback = String(process.env.FAL_CHAT_MODEL_FALLBACK || 'google/gemini-3.8-flash').trim();
  var out = [];
  [primary, fallback].forEach(function (m) { if (m && out.indexOf(m) === -1) out.push(m); });
  return out;
}

function cleanText(v, max) {
  var s = String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ').replace(/\s+/g, ' ').trim();
  return s.slice(0, max);
}

function normalizeHistory(raw) {
  if (!Array.isArray(raw)) return [];
  var out = [];
  for (var i = 0; i < raw.length; i++) {
    var h = raw[i] || {};
    var role = (h.role === 'user' || h.role === 'me') ? 'user' : 'assistant';
    var content = cleanText(h.content != null ? h.content : h.t, MAX_HISTORY_ITEM);
    if (!content) continue;
    out.push({ role: role, content: content });
  }
  if (out.length > MAX_HISTORY) out = out.slice(-MAX_HISTORY);
  return out;
}

function wantStream(req, body) {
  var q = req.query || {};
  var v = body.stream != null ? body.stream : q.stream;
  return !!(v === 1 || v === '1' || v === true || v === 'true');
}

/* ── SSE ── */
function sseOpen(res) {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (res.flushHeaders) { try { res.flushHeaders(); } catch (e) { } }
}
function sseSend(res, obj) {
  try { res.write('data: ' + JSON.stringify(obj) + '\n\n'); } catch (e) { }
}

async function askModel(model, system, prompt, ms) {
  var input = {
    model: model,
    prompt: prompt,
    system_prompt: system,
    temperature: 0.9,
    max_tokens: 220,
    reasoning: false,
    enable_safety_checker: true
  };
  return fal.falFetch(RUN_BASE + '/' + ENDPOINT, {
    method: 'POST',
    headers: fal.authHeaders(),
    body: JSON.stringify(input)
  }, ms);
}

/* 토큰이 오는 대로 흘려보내는 호출 (OpenAI 호환 SSE). onDelta(글자) 로 전달합니다. */
async function askModelStream(model, system, prompt, onDelta, ms) {
  var ctrl = new AbortController();
  var timer = setTimeout(function () { try { ctrl.abort(); } catch (e) { } }, ms || 18000);
  var status = 0, got = 0;
  try {
    var r = await fetch(RUN_BASE + OA_PATH, {
      method: 'POST',
      headers: {
        'Authorization': 'Key ' + (process.env.FAL_KEY || ''),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: prompt }
        ],
        stream: true,
        temperature: 0.9,
        max_tokens: 220
      }),
      signal: ctrl.signal
    });
    status = r.status;
    if (!r.ok || !r.body) {
      var t = '';
      try { t = await r.text(); } catch (e) { }
      return { ok: false, status: status, detail: String(t).slice(0, 200), chars: got };
    }
    var dec = new TextDecoder();
    var buf = '';
    for await (var chunk of r.body) {
      buf += dec.decode(chunk, { stream: true });
      var nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        var line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line || line.indexOf('data:') !== 0) continue;
        var payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        var j;
        try { j = JSON.parse(payload); } catch (e) { continue; }
        var d = j && j.choices && j.choices[0] && j.choices[0].delta;
        var piece = d && d.content;
        if (typeof piece === 'string' && piece) { got += piece.length; onDelta(piece); }
        var fin = j && j.choices && j.choices[0] && j.choices[0].finish_reason;
        if (fin) { try { ctrl.abort(); } catch (e) { } return { ok: true, status: status, detail: '', chars: got }; }
      }
    }
    return { ok: got > 0, status: status, detail: got ? '' : 'empty_output', chars: got };
  } catch (e) {
    var aborted = (e && e.name === 'AbortError');
    return { ok: got > 0, status: status, detail: aborted ? 'timeout' : String((e && e.message) || e), chars: got };
  } finally {
    clearTimeout(timer);
  }
}

/* 스트리밍 응답 — 문장이 끝나는 즉시 보냅니다. */
async function handleStream(req, res, castId, system, prompt, started, lang) {
  sseOpen(res);
  sseSend(res, { type: 'open', cast: castId, lang: lang });

  var models = chatModels();
  var raw = '', rest = '', sent = [], model = '';
  var clientGone = false;
  /* 클라이언트가 중간에 끊었을 때만 쓰기를 건넌뜁니다(정상 종료 후 close 는 무시). */
  try {
    res.on('close', function () { if (!res.writableEnded) clientGone = true; });
    req.on('aborted', function () { clientGone = true; });
  } catch (e) { }

  function feed(piece) {
    raw += piece;
    rest += piece;
    var cut = sentences.take(rest);
    rest = cut.rest;
    for (var i = 0; i < cut.out.length; i++) {
      sent.push(cut.out[i]);
      if (!clientGone) sseSend(res, { type: 's', i: sent.length - 1, t: cut.out[i], at: Date.now() - started });
    }
  }

  var last = null;
  for (var m = 0; m < models.length; m++) {
    var remain = BUDGET_MS - (Date.now() - started);
    if (remain < 2500) break;
    model = models[m];
    var out = await askModelStream(model, system, prompt, feed, Math.min(16000, remain));
    last = out;
    if (raw) break;           /* 글자가 한 번이라도 왔으면 그 모델의 답을 씁니다. */
    if (!out.ok && out.status >= 400 && out.status < 500) break;
  }

  /* 남은 조각까지 문장으로 내보냅니다. */
  var tail = sentences.clean(rest);
  if (tail) {
    sent.push(tail);
    if (!clientGone) sseSend(res, { type: 's', i: sent.length - 1, t: tail, at: Date.now() - started });
  }

  var reply = personas.cleanReply(castId, raw, lang);
  if (!reply) {
    if (!clientGone) sseSend(res, {
      type: 'err', error: 'llm_failed', model: model,
      fal_status: (last && last.status) || 0, detail: String((last && last.detail) || '').slice(0, 200),
      elapsed_ms: Date.now() - started
    });
    try { res.end(); } catch (e) { }
    return;
  }
  if (!clientGone) sseSend(res, {
    type: 'e', reply: reply, sentences: sent, cast: castId, lang: lang, model: model,
    suggestions: personas.suggestions(castId, lang),
    elapsed_ms: Date.now() - started, first_at: 0
  });
  try { res.end(); } catch (e) { }
}

module.exports = async function handler(req, res) {
  fal.applyCors(req, res);
  if (fal.preflight(req, res)) return;

  if (req.method !== 'POST') return fal.json(res, 405, { ok: false, error: 'method_not_allowed' });

  if (!fal.hasKey()) {
    return fal.json(res, 503, {
      ok: false, error: 'not_configured',
      message: 'FAL_KEY 환경변수가 없습니다. Vercel → Settings → Environment Variables에 FAL_KEY를 추가하고 Redeploy 하세요.'
    });
  }
  if (!fal.tokenOK(req)) return fal.json(res, 401, { ok: false, error: 'unauthorized' });
  if (!fal.throttle(req, 40, 60 * 1000)) {
    return fal.json(res, 429, { ok: false, error: 'rate_limited', message: '요청이 너무 잦습니다. 잠시 후 다시 시도해 주세요.' });
  }

  var body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body || '{}'); } catch (e) { return fal.json(res, 400, { ok: false, error: 'bad_json' }); }
  }
  body = body || {};

  var lang = personas.normLang(body.lang || (req.query && req.query.lang) || 'ko');
  var castId = String(body.cast || '').trim();
  var cast = personas.get(castId, lang);
  if (!cast) {
    return fal.json(res, 400, { ok: false, error: 'unknown_cast', message: 'cast는 seoyeon·harin·jiwoo·luna·chaea·seokju 중 하나여야 합니다.' });
  }
  var message = cleanText(body.message, MAX_MESSAGE);
  if (!message) return fal.json(res, 400, { ok: false, error: 'missing_message', message: 'message가 필요합니다.' });

  var history = normalizeHistory(body.history).filter(function (h) { return !personas.isWrongLang(h.content, lang); });
  var system = personas.systemPrompt(castId, lang);
  var prompt = personas.buildPrompt(castId, message, history, lang);
  var started = Date.now();

  if (wantStream(req, body)) {
    try {
      return await handleStream(req, res, castId, system, prompt, started, lang);
    } catch (e) {
      try { sseSend(res, { type: 'err', error: 'stream_failed', detail: String((e && e.message) || e).slice(0, 200) }); } catch (e2) { }
      try { res.end(); } catch (e3) { }
      return;
    }
  }

  var models = chatModels();
  var deadline = started + BUDGET_MS;
  var last = null;
  var lastModel = '';

  for (var i = 0; i < models.length; i++) {
    var remain = deadline - Date.now();
    if (remain < 2500) break;
    var model = models[i];
    lastModel = model;
    var out;
    try {
      out = await askModel(model, system, prompt, Math.min(15000, remain));
    } catch (e) {
      last = { status: 0, data: { detail: (e && e.name === 'AbortError') ? 'timeout' : String((e && e.message) || e) } };
      continue;
    }
    last = out;
    if (out && out.ok) {
      var d = out.data || {};
      var rawReply = typeof d.output === 'string' ? d.output : (d.data && typeof d.data.output === 'string' ? d.data.output : '');
      var reply = personas.cleanReply(castId, rawReply, lang);
      if (reply) {
        return fal.json(res, 200, {
          ok: true,
          cast: castId,
          lang: lang,
          reply: reply,
          suggestions: personas.suggestions(castId, lang),
          sentences: sentences.all(reply),
          model: model,
          usage: d.usage || null,
          elapsed_ms: Date.now() - started
        });
      }
      last = { status: out.status, data: { detail: 'empty_output' } };
    }
  }

  var status = last && last.status ? last.status : 0;
  return fal.json(res, 502, {
    ok: false,
    error: 'llm_failed',
    fal_status: status,
    model: lastModel,
    detail: fal.detail(last && last.data),
    message: 'AI 응답을 받지 못했습니다. 잠시 후 다시 시도해 주세요.'
  });
};
