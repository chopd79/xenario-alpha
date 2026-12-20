'use strict';
/* GET /api/health
   FAL_KEY가 등록돼 있는지만 알려줍니다. 키 값은 어떤 형태로도 응답에 넣지 않습니다. */

var fal = require('../lib/fal');

module.exports = async function handler(req, res) {
  fal.applyCors(req, res);
  if (fal.preflight(req, res)) return;

  if (req.method !== 'GET') return fal.json(res, 405, { ok: false, error: 'method_not_allowed' });

  var m = fal.models();
  return fal.json(res, 200, {
    ok: true,
    service: 'xenario-video-api',
    version: '1.4.0',
    configured: fal.hasKey(),
    models: { image_to_video: m.i2v, text_to_video: m.t2v },
    languages: require('../lib/chat-personas').LANGS,
    chat: {
      endpoint: 'openrouter/router',
      model: String(process.env.FAL_CHAT_MODEL || 'google/gemini-2.5-flash-lite'),
      fallback: String(process.env.FAL_CHAT_MODEL_FALLBACK || 'google/gemini-3.8-flash'),
      stream: '/api/chat?stream=1',
      languages: require('../lib/chat-personas').LANGS,
      sentence_events: true
    },
    tts: {
      endpoint: '/api/tts',
      model: String(process.env.FAL_TTS_MODEL || 'fal-ai/minimax/speech-2.8-hd'),
      fallback: String(process.env.FAL_TTS_MODEL_FALLBACK || 'fal-ai/minimax/speech-2.8-turbo'),
      stream_model: String(process.env.FAL_TTS_STREAM_MODEL || process.env.FAL_TTS_MODEL || 'fal-ai/minimax/speech-2.8-hd'),
      stream: '/api/tts?stream=1',
      lang_guard: true,
      languages: ['ko', 'en', 'ja', 'zh', 'vi'],
      language_boost: require('../lib/tts-casts').BOOST,
      voices: require('../lib/tts-casts').list('ko'),
      fish_configured: !!process.env.FISH_API_KEY,
      fish_voices: { seokju: 'XENARIO Seokju (s3-pro)' },
      voices_by_lang: {
        ko: require('../lib/tts-casts').list('ko'),
        en: require('../lib/tts-casts').list('en'),
        ja: require('../lib/tts-casts').list('ja'),
        zh: require('../lib/tts-casts').list('zh'),
        vi: require('../lib/tts-casts').list('vi')
      }
    },
    duration_seconds: 5,
    resolution: fal.resolution(),
    token_required: !!process.env.XENARIO_API_TOKEN,
    time: new Date().toISOString()
  });
};
