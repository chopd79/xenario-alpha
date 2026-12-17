'use strict';
/* 임시 측정용: /api/tts-lab — 여러 TTS 모델·보이스·파라미터를 같은 문장으로 비교하고
   (선택) wizper 로 음성을 다시 받아써 한국어 발음이 제대로 들리는지 확인합니다.
   ※ 검증이 끝나면 삭제합니다. FAL_KEY 외에는 아무 비밀도 다루지 않습니다. */

var fal = require('../lib/fal');

var RUN = 'https://fal.run';

function inputFor(provider, model, body, text) {
  var v = body || {};
  if (provider === 'minimax') {
    var input = {
      prompt: text,
      language_boost: 'Korean',
      output_format: 'url',
      audio_setting: { format: 'mp3', sample_rate: 44100, bitrate: 128000, channel: 1 },
      voice_setting: {
        voice_id: v.voice_id || 'Wise_Woman',
        speed: v.speed == null ? 1 : +v.speed,
        vol: 1,
        pitch: v.pitch == null ? 0 : +v.pitch,
        emotion: v.emotion || 'neutral'
      },
      enable_safety_checker: true
    };
    if (v.modify && (v.modify.intensity || v.modify.timbre)) input.voice_modify = { intensity: +(v.modify.intensity || 0), timbre: +(v.modify.timbre || 0), pitch: 0 };
    return input;
  }
  if (provider === 'eleven') {
    return {
      text: text,
      voice: v.voice || 'Aria',
      language_code: 'ko',
      stability: v.stability == null ? 0.5 : +v.stability,
      similarity_boost: v.similarity == null ? 0.75 : +v.similarity,
      output_format: 'mp3_44100_128',
      enable_safety_checker: true
    };
  }
  if (provider === 'gemini') {
    return {
      prompt: text,
      voice: v.voice || 'Kore',
      style_instructions: v.style || 'calm and natural Korean speech',
      enable_safety_checker: true
    };
  }
  return { prompt: text };
}

module.exports = async function handler(req, res) {
  fal.applyCors(req, res);
  if (fal.preflight(req, res)) return;
  if (!fal.hasKey()) return fal.json(res, 503, { ok: false, error: 'not_configured' });
  if (!fal.throttle(req, 50, 60 * 1000)) return fal.json(res, 429, { ok: false, error: 'rate_limited' });

  var body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body || '{}'); } catch (e) { body = {}; } }
  body = body || {};
  var q = req.query || {};
  var model = String(body.model || q.model || 'fal-ai/minimax/speech-2.8-turbo');
  var provider = String(body.provider || q.provider || (model.indexOf('elevenlabs') > -1 ? 'eleven' : (model.indexOf('gemini') > -1 ? 'gemini' : 'minimax')));
  var text = String(body.text || q.text || '').trim();
  if (!text) return fal.json(res, 400, { ok: false, error: 'missing_text' });

  var t0 = Date.now();
  var out = await fal.falFetch(RUN + '/' + model, {
    method: 'POST', headers: fal.authHeaders(), body: JSON.stringify(inputFor(provider, model, body, text))
  }, 25000);
  var msSynth = Date.now() - t0;
  var d = out.data || {};
  var url = (d.audio && d.audio.url) || '';
  var reply = {
    ok: !!(out.ok && url), status: out.status, model: model, provider: provider,
    ms_fal: msSynth, duration_ms: d.duration_ms || null, url: url,
    detail: out.ok ? '' : fal.detail(d)
  };
  if (url && body.getBytes) {
    var r2 = await fetch(url);
    var buf = Buffer.from(await r2.arrayBuffer());
    reply.bytes = buf.length;
  }
  if (url && (body.asr || q.asr)) {
    var t1 = Date.now();
    var asr = await fal.falFetch(RUN + '/fal-ai/wizper', {
      method: 'POST', headers: fal.authHeaders(),
      body: JSON.stringify({ audio_url: url, task: 'transcribe', language: 'ko', chunk_level: 'segment' })
    }, 25000);
    reply.asr_ms = Date.now() - t1;
    reply.asr = (asr.data && asr.data.text) || '';
    reply.asr_lang = (asr.data && asr.data.languages) || null;
  }
  return fal.json(res, 200, reply);
};
