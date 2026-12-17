'use strict';
/* POST /api/lab — 임시 측정용(개발 중에만 배포, 검증 후 삭제)
   mode:'tts'   → fal TTS /stream SSE 를 받아 첫 이벤트까지 시간과 이벤트 모양을 돌려줍니다.
   mode:'llm'   → fal openrouter/router /stream SSE 의 첫 토큰 시간과 이벤트 모양.
   mode:'flush' → 이 함수가 SSE 를 실제로 조금씩 흘려보내는지(버퍼링 여부) 확인용. */

var fal = require('../lib/fal');

function brief(v, depth) {
  if (v == null) return v;
  if (typeof v === 'string') {
    var s = v;
    var out = { len: s.length };
    if (s.length > 120) {
      out.head = s.slice(0, 24);
      var hex = /^[0-9a-fA-F]+$/.test(s) && s.length % 2 === 0;
      var b64 = /^[A-Za-z0-9+/=\r\n]+$/.test(s);
      out.hexish = hex;
      out.b64ish = b64;
      try {
        var buf = hex ? Buffer.from(s, 'hex') : (b64 ? Buffer.from(s, 'base64') : Buffer.from(s, 'utf8'));
        out.decoded_bytes = buf.length;
        out.first_bytes = buf.slice(0, 4).toString('hex');
      } catch (e) { }
    } else out.value = s;
    return out;
  }
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  if (Array.isArray(v)) return v.slice(0, 3).map(function (x) { return brief(x, (depth || 0) + 1); });
  if (typeof v === 'object') {
    var o = {};
    Object.keys(v).slice(0, 12).forEach(function (k) { o[k] = brief(v[k], (depth || 0) + 1); });
    return o;
  }
  return String(v);
}

async function readSse(url, input, headers, maxMs, maxEvents) {
  var ctrl = new AbortController();
  var timer = setTimeout(function () { try { ctrl.abort(); } catch (e) { } }, maxMs);
  var events = [];
  var t0 = Date.now();
  var status = 0, ctype = '';
  try {
    var r = await fetch(url, { method: 'POST', headers: headers, body: JSON.stringify(input), signal: ctrl.signal });
    status = r.status;
    ctype = r.headers.get('content-type') || '';
    if (!r.body) return { status: status, ctype: ctype, events: events, error: 'no_body' };
    var dec = new TextDecoder();
    var buf = '';
    for await (var chunk of r.body) {
      buf += dec.decode(chunk, { stream: true });
      var idx;
      while ((idx = buf.indexOf('\n\n')) >= 0) {
        var block = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        var line = block.split('\n').filter(function (l) { return l.indexOf('data:') === 0; })[0];
        if (!line) continue;
        var payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') { events.push({ t: Date.now() - t0, done: true }); continue; }
        var j; try { j = JSON.parse(payload); } catch (e) { j = { raw: payload.slice(0, 200) }; }
        events.push({ t: Date.now() - t0, body: brief(j, 0) });
        if (events.length >= (maxEvents || 8)) { try { ctrl.abort(); } catch (e) { } return { status: status, ctype: ctype, events: events, note: 'cut' }; }
      }
    }
  } catch (e) {
    return { status: status, ctype: ctype, events: events, error: String((e && e.name) || e) };
  } finally {
    clearTimeout(timer);
  }
  return { status: status, ctype: ctype, events: events };
}

module.exports = async function handler(req, res) {
  fal.applyCors(req, res);
  if (fal.preflight(req, res)) return;
  var body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body || '{}'); } catch (e) { body = {}; } }
  body = body || {};
  var q = req.query || {};
  var mode = String(body.mode || q.mode || '');

  if (mode === 'flush') {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (res.flushHeaders) res.flushHeaders();
    var n = 0;
    var tick = setInterval(function () {
      n++;
      res.write('data: {"n":' + n + ',"t":' + Date.now() + '}\n\n');
      if (n >= 4) { clearInterval(tick); res.end(); }
    }, 400);
    return;
  }

  if (!fal.hasKey()) return fal.json(res, 503, { ok: false, error: 'not_configured' });
  var model = String(body.model || 'fal-ai/minimax/speech-2.8-turbo');
  var text = String(body.text || '안녕하세요, 지금 대화를 시작해 볼까요?');
  var headers = {
    'Authorization': 'Key ' + (process.env.FAL_KEY || ''),
    'Content-Type': 'application/json',
    'Accept': 'text/event-stream'
  };

  if (mode === 'llm') {
    /* OpenAI 호환 SSE(/openai/v1/chat/completions, stream:true) — 표준 data: 이벤트 */
    var oaUrl = 'https://fal.run/openrouter/router/openai/v1/chat/completions';
    var ctrl2 = new AbortController();
    var t02 = Date.now();
    var tm2 = setTimeout(function () { try { ctrl2.abort(); } catch (e) { } }, 25000);
    var firstMs = null, toks = [], rawHead = '', status2 = 0;
    try {
      var r2 = await fetch(oaUrl, {
        method: 'POST',
        headers: { 'Authorization': 'Key ' + (process.env.FAL_KEY || ''), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: String(body.llm || 'google/gemini-2.5-flash-lite'),
          messages: [{ role: 'system', content: '한국어로 두 문장 이내로 짧게 답하세요.' }, { role: 'user', content: text }],
          stream: true, temperature: 0.9, max_tokens: 120
        }),
        signal: ctrl2.signal
      });
      status2 = r2.status;
      var dec2 = new TextDecoder(), buf2 = '';
      for await (var ch2 of r2.body) {
        var s2 = dec2.decode(ch2, { stream: true });
        if (rawHead.length < 500) rawHead += s2;
        buf2 += s2;
        var i2;
        while ((i2 = buf2.indexOf('\n')) >= 0) {
          var ln = buf2.slice(0, i2).trim(); buf2 = buf2.slice(i2 + 1);
          if (ln.indexOf('data:') !== 0) continue;
          var p2 = ln.slice(5).trim();
          if (!p2 || p2 === '[DONE]') continue;
          var j2; try { j2 = JSON.parse(p2); } catch (e) { continue; }
          var dl = j2.choices && j2.choices[0] && j2.choices[0].delta && j2.choices[0].delta.content;
          if (dl) {
            if (firstMs == null) firstMs = Date.now() - t02;
            toks.push(dl);
            if (toks.length >= 40) { try { ctrl2.abort(); } catch (e) { } break; }
          }
        }
        if (toks.length >= 40) break;
      }
    } catch (e) {
      if (!toks.length) return fal.json(res, 200, { ok: false, mode: 'llm', status: status2, error: String((e && e.name) || e), raw: rawHead });
    } finally { clearTimeout(tm2); }
    return fal.json(res, 200, {
      ok: true, mode: 'llm', status: status2, first_token_ms: firstMs, total_ms: Date.now() - t02,
      text: toks.join(''), tokens: toks.length, raw: rawHead.slice(0, 300)
    });
  }

  if (mode === 'llmold') {
    var out = await readSse('https://fal.run/openrouter/router/stream', {
      model: String(body.llm || 'google/gemini-2.5-flash-lite'),
      prompt: text,
      system_prompt: '한국어로 두 문장 이내로 짧게 답하세요.',
      temperature: 0.9,
      max_tokens: 120,
      reasoning: false
    }, headers, 20000, 10);
    return fal.json(res, 200, { ok: true, mode: mode, result: out });
  }

  var url = 'https://fal.run/' + model + '/stream';
  var input = {
    prompt: text,
    voice_setting: { voice_id: String(body.voice || 'Korean_CalmLady'), speed: 0.94, vol: 1, pitch: -2, emotion: 'neutral' },
    audio_setting: { format: 'mp3', sample_rate: 44100, bitrate: 128000, channel: 1 },
    language_boost: 'Korean'
  };
  /* /stream 은 SSE 가 아니라 mp3 바이트를 그대로 흘려줍니다(Content-Type: audio/mpeg). */
  var ctrl = new AbortController();
  var t0 = Date.now();
  var timer = setTimeout(function () { try { ctrl.abort(); } catch (e) { } }, 25000);
  var chunks = [], first = null, status = 0, ctype = '';
  try {
    var r = await fetch(url, { method: 'POST', headers: { 'Authorization': 'Key ' + (process.env.FAL_KEY || ''), 'Content-Type': 'application/json' }, body: JSON.stringify(input), signal: ctrl.signal });
    status = r.status; ctype = r.headers.get('content-type') || '';
    if (!r.body) throw new Error('no_body');
    for await (var c of r.body) {
      if (first == null) first = Date.now() - t0;
      chunks.push({ t: Date.now() - t0, n: c.length, head: Buffer.from(c.slice(0, 3)).toString('hex') });
      if (chunks.length >= Number(body.max || 8)) { try { ctrl.abort(); } catch (e) { } break; }
    }
  } catch (e) {
    if (!chunks.length) return fal.json(res, 200, { ok: false, mode: 'tts', model: model, status: status, ctype: ctype, error: String((e && e.name) || e), ms: Date.now() - t0 });
  } finally { clearTimeout(timer); }
  var total = chunks.reduce(function (a, b) { return a + b.n; }, 0);
  return fal.json(res, 200, {
    ok: true, mode: 'tts', model: model, url: url, status: status, ctype: ctype,
    first_chunk_ms: first, total_ms: Date.now() - t0, chunks: chunks, bytes: total
  });
};
