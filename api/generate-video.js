'use strict';
/* POST /api/generate-video
   fal.ai 큐에 영상 생성 요청을 넣고 request_id / status_url / response_url을 돌려줍니다.
   - image_url이 있으면 image-to-video, 없으면 text-to-video
   - 길게 기다리지 않습니다(제출만). 진행 상태는 /api/video-status로 폴링합니다.
   - FAL_KEY는 Vercel 환경변수에서만 읽습니다. */

var fal = require('../lib/fal');

module.exports = async function handler(req, res) {
  fal.applyCors(req, res);
  if (fal.preflight(req, res)) return;

  if (req.method !== 'POST') return fal.json(res, 405, { ok: false, error: 'method_not_allowed' });

  if (!fal.hasKey()) {
    return fal.json(res, 503, {
      ok: false,
      error: 'not_configured',
      message: 'FAL_KEY 환경변수가 없습니다. Vercel → Settings → Environment Variables에 FAL_KEY를 추가하고 Redeploy 하세요.'
    });
  }
  if (!fal.tokenOK(req)) return fal.json(res, 401, { ok: false, error: 'unauthorized' });
  if (!fal.throttle(req)) {
    return fal.json(res, 429, { ok: false, error: 'rate_limited', message: '요청이 너무 잦습니다. 잠시 후 다시 시도해 주세요.' });
  }

  var body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body || '{}'); } catch (e) { return fal.json(res, 400, { ok: false, error: 'bad_json' }); }
  }
  body = body || {};

  /* 영상 모델은 프롬프트의 한국어 문장을 화면에 자막처럼 그려 버립니다.
     (예: '젖은 사진 세 장' 대사가 깨진 한글 자막으로 굽는 문제)
     그래서 서버에서도 한글을 모두 걷어내고, 글자 금지 제약을 항상 덧붙입니다. */
  var NO_TEXT = ' No text of any kind in the frame: no Korean or English letters, no subtitles, no captions, no signs with words, no watermark, no logo, no UI. Clean cinematic footage only.';
  var rawPrompt = String(body.prompt == null ? '' : body.prompt);
  if (!rawPrompt.trim()) return fal.json(res, 400, { ok: false, error: 'missing_prompt', message: 'prompt가 필요합니다.' });
  var stripped = /[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(rawPrompt);
  var prompt = rawPrompt.replace(/[가-힣ㄱ-ㅎㅏ-ㅣ]+/g, ' ').replace(/[“”"『』]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!prompt) prompt = 'Cinematic single shot from an interactive Korean drama film, soft practical light, shallow depth of field.';
  if (prompt.length > 1100) prompt = prompt.slice(0, 1100).replace(/\s+\S*$/, '');
  prompt += NO_TEXT;

  var imageUrl = typeof body.image_url === 'string' ? body.image_url.trim() : '';
  if (imageUrl && !/^https:\/\/[^\s"']+$/i.test(imageUrl)) {
    return fal.json(res, 400, { ok: false, error: 'bad_image_url', message: 'image_url은 https 공개 주소여야 합니다.' });
  }

  var dur = Number(body.duration);
  if (!isFinite(dur) || dur <= 0) dur = 5;
  dur = Math.max(2, Math.min(10, Math.round(dur * 10) / 10));

  var model = imageUrl ? fal.models().i2v : fal.models().t2v;
  var input = { prompt: prompt, duration: dur };
  if (imageUrl) input.image_url = imageUrl;
  if (/^minimax\/h3/.test(model)) {
    input.resolution = fal.resolution();
    input.prompt_expansion_mode = 'disabled';
    input.enable_safety_checker = true;
    if (!imageUrl) input.aspect_ratio = '16:9';
  }

  var out;
  try {
    out = await fal.falFetch(fal.QUEUE_BASE + '/' + model, {
      method: 'POST',
      headers: fal.authHeaders(),
      body: JSON.stringify(input)
    }, 8000);
  } catch (e) {
    return fal.json(res, 502, {
      ok: false,
      error: 'fal_unreachable',
      message: 'fal.ai에 연결하지 못했습니다.',
      detail: e && e.name === 'AbortError' ? 'timeout' : String((e && e.message) || '')
    });
  }

  var d = out.data || {};
  if (!out.ok) {
    return fal.json(res, 502, { ok: false, error: 'fal_error', fal_status: out.status, detail: fal.detail(d) });
  }
  if (!d.request_id) return fal.json(res, 502, { ok: false, error: 'fal_no_request_id' });

  return fal.json(res, 200, {
    ok: true,
    request_id: d.request_id,
    status_url: d.status_url || '',
    response_url: d.response_url || '',
    cancel_url: d.cancel_url || '',
    queue_position: typeof d.queue_position === 'number' ? d.queue_position : 0,
    model: model,
    mode: imageUrl ? 'image-to-video' : 'text-to-video',
    duration: dur,
    prompt_sanitized: stripped
  });
};
