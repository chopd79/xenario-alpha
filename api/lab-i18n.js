'use strict';
/* TEMP — 다국어 TTS 보이스/언어 매핑 실측용 (검증 후 삭제)
   POST { model?, prompt, voice_id?, language_boost?, speed?, pitch?, emotion?, download?, asr?, asr_language? } */
var fal = require('../lib/fal');

var RUN_BASE = 'https://fal.run';

module.exports = async function handler(req, res) {
  fal.applyCors(req, res);
  if (fal.preflight(req, res)) return;
  if (req.method !== 'POST') return fal.json(res, 405, { ok: false, error: 'method_not_allowed' });
  if (!fal.hasKey()) return fal.json(res, 503, { ok: false, error: 'not_configured' });
  if (!fal.throttle(req, 400, 60 * 1000)) return fal.json(res, 429, { ok: false, error: 'rate_limited' });

  var body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body || '{}'); } catch (e) { return fal.json(res, 400, { ok: false, error: 'bad_json' }); } }
  body = body || {};
  var model = String(body.model || 'fal-ai/minimax/speech-2.8-hd').trim();
  var started = Date.now();

  if (body.asr && body.audio_url) {
    var a = await fal.falFetch(RUN_BASE + '/fal-ai/wizper', {
      method: 'POST', headers: fal.authHeaders(),
      body: JSON.stringify({ audio_url: body.audio_url, task: 'transcribe', language: body.asr_language || undefined, chunk_level: 'segment' })
    }, 25000);
    var ad = (a && a.data) || {};
    return fal.json(res, 200, {
      ok: !!(a && a.ok), status: a && a.status, text: ad.text || '', detail: fal.detail(ad),
      elapsed_ms: Date.now() - started
    });
  }

  var input = {
    prompt: String(body.prompt || 'Hello, this is a test.'),
    voice_setting: {
      voice_id: String(body.voice_id || 'Korean_CalmLady'),
      speed: body.speed != null ? Number(body.speed) : 1,
      vol: 1,
      pitch: body.pitch != null ? Number(body.pitch) : 0,
      emotion: body.emotion || 'neutral'
    },
    audio_setting: { format: 'mp3', sample_rate: 44100, bitrate: 128000, channel: 1 },
    output_format: 'url',
    enable_safety_checker: true
  };
  if (body.language_boost) input.language_boost = String(body.language_boost);
  var out = await fal.falFetch(RUN_BASE + '/' + model, {
    method: 'POST', headers: fal.authHeaders(), body: JSON.stringify(input)
  }, 25000);
  var d = (out && out.data) || {};
  var url = (d.audio && d.audio.url) || '';
  var result = {
    ok: !!(out && out.ok && url), status: out && out.status, detail: fal.detail(d),
    url: url, duration_ms: d.duration_ms || 0, model: model, voice_id: input.voice_setting.voice_id,
    language_boost: input.language_boost || '', elapsed_ms: Date.now() - started
  };
  if (result.ok && body.download) {
    try {
      var r = await fetch(url);
      var buf = Buffer.from(await r.arrayBuffer());
      result.bytes = buf.length;
      result.head = buf.slice(0, 4).toString('hex');
    } catch (e) { result.bytes = 0; }
  }
  if (result.ok && body.asr) {
    try {
      var a2 = await fal.falFetch(RUN_BASE + '/fal-ai/wizper', {
        method: 'POST', headers: fal.authHeaders(),
        body: JSON.stringify({ audio_url: url, task: 'transcribe', language: body.asr_language || undefined })
      }, 15000);
      result.asr = (a2 && a2.ok && a2.data && a2.data.text) ? String(a2.data.text).slice(0, 300) : ('asr_fail:' + fal.detail(a2 && a2.data)).slice(0, 200);
    } catch (e) { result.asr = 'asr_err'; }
  }
  return fal.json(res, 200, result);
};
