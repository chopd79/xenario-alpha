'use strict';
/* POST /api/chat — XENARIO 1:1 실시간 일상대화 (fal.ai → openrouter/router LLM)
   body: { cast: 'seoyeon'|'harin'|'jiwoo'|'luna'|'chaea', message: '…', history: [{ role, content }] }
   - FAL_KEY는 Vercel 환경변수에서만 읽습니다. 키 값은 응답·로그·오류에 싣지 않습니다.
   - 성공: 200 { ok:true, reply, cast, model, usage }
   - 실패(모델 오류·타임아웃 등): 5xx { ok:false, error } → 클라이언트는 기존 대사 엔진으로 자연스럽게 폴백합니다. */

var fal = require('../lib/fal');
var personas = require('../lib/chat-personas');

var RUN_BASE = 'https://fal.run';
var ENDPOINT = 'openrouter/router';
var MAX_MESSAGE = 400;
var MAX_HISTORY = 16;
var MAX_HISTORY_ITEM = 400;
var BUDGET_MS = 22000;

function chatModels() {
  var primary = String(process.env.FAL_CHAT_MODEL || 'google/gemini-2.5-flash').trim();
  var fallback = String(process.env.FAL_CHAT_MODEL_FALLBACK || 'google/gemini-2.5-flash-lite').trim();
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
  if (!fal.throttle(req, 30, 60 * 1000)) {
    return fal.json(res, 429, { ok: false, error: 'rate_limited', message: '요청이 너무 잦습니다. 잠시 후 다시 시도해 주세요.' });
  }

  var body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body || '{}'); } catch (e) { return fal.json(res, 400, { ok: false, error: 'bad_json' }); }
  }
  body = body || {};

  var castId = String(body.cast || '').trim();
  var cast = personas.get(castId);
  if (!cast) {
    return fal.json(res, 400, { ok: false, error: 'unknown_cast', message: 'cast는 seoyeon·harin·jiwoo·luna·chaea 중 하나여야 합니다.' });
  }
  var message = cleanText(body.message, MAX_MESSAGE);
  if (!message) return fal.json(res, 400, { ok: false, error: 'missing_message', message: 'message가 필요합니다.' });

  var history = normalizeHistory(body.history);
  var system = personas.systemPrompt(castId);
  var prompt = personas.buildPrompt(castId, message, history);
  var models = chatModels();
  var started = Date.now();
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
      var reply = personas.cleanReply(castId, rawReply);
      if (reply) {
        return fal.json(res, 200, {
          ok: true,
          cast: castId,
          reply: reply,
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
