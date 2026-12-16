'use strict';
/* GET /api/video-status?request_id=...&status_url=...&response_url=...
   fal 큐의 상태(IN_QUEUE / IN_PROGRESS / COMPLETED)와 완료된 MP4 주소를 돌려줍니다.
   status_url / response_url은 /api/generate-video가 받은 값을 그대로 넘기면 됩니다.
   (없으면 model=owner/app 으로 queue.fal.run 주소를 직접 만듭니다.) */

var fal = require('../lib/fal');

function queryOf(req) {
  var q = req.query || {};
  if (q && typeof q === 'object' && Object.keys(q).length) return q;
  var out = {};
  var url = String(req.url || '');
  var i = url.indexOf('?');
  if (i > -1) {
    url.slice(i + 1).split('&').forEach(function (kv) {
      if (!kv) return;
      var p = kv.split('=');
      try { out[decodeURIComponent(p[0])] = decodeURIComponent((p[1] || '').replace(/\+/g, ' ')); } catch (e) { }
    });
  }
  return out;
}

module.exports = async function handler(req, res) {
  fal.applyCors(req, res);
  if (fal.preflight(req, res)) return;

  if (req.method !== 'GET' && req.method !== 'POST') {
    return fal.json(res, 405, { ok: false, error: 'method_not_allowed' });
  }
  if (!fal.hasKey()) {
    return fal.json(res, 503, { ok: false, error: 'not_configured', message: 'FAL_KEY 환경변수가 설정되지 않았습니다.' });
  }
  if (!fal.tokenOK(req)) return fal.json(res, 401, { ok: false, error: 'unauthorized' });

  var q = queryOf(req);
  var id = String(q.request_id || '').trim();
  if (!/^[A-Za-z0-9_-]{6,80}$/.test(id)) {
    return fal.json(res, 400, { ok: false, error: 'bad_request_id', message: 'request_id가 필요합니다.' });
  }

  var statusUrl = fal.safeQueueUrl(q.status_url);
  var respUrl = fal.safeQueueUrl(q.response_url);
  if (!statusUrl || !respUrl) {
    var base = fal.QUEUE_BASE + '/' + (fal.ownerApp(String(q.model || '')) || fal.ownerApp(fal.models().i2v)) + '/requests/' + id;
    if (!statusUrl) statusUrl = base + '/status';
    if (!respUrl) respUrl = base;
  }

  var st;
  try {
    st = await fal.falFetch(statusUrl, { method: 'GET', headers: fal.authHeaders() }, 7000);
  } catch (e) {
    return fal.json(res, 502, { ok: false, error: 'fal_unreachable', detail: e && e.name === 'AbortError' ? 'timeout' : String((e && e.message) || '') });
  }
  if (!st.ok) {
    var code = st.status === 404 ? 'unknown_request' : 'fal_error';
    return fal.json(res, st.status === 404 ? 404 : 502, { ok: false, error: code, fal_status: st.status, detail: fal.detail(st.data) });
  }

  var d = st.data || {};
  var status = String(d.status || '');
  if (status !== 'COMPLETED') {
    return fal.json(res, 200, {
      ok: true,
      request_id: id,
      status: status || 'IN_QUEUE',
      queue_position: typeof d.queue_position === 'number' ? d.queue_position : 0,
      response_url: respUrl
    });
  }

  var rs;
  try {
    rs = await fal.falFetch(respUrl, { method: 'GET', headers: fal.authHeaders() }, 7000);
  } catch (e) {
    return fal.json(res, 502, { ok: false, error: 'fal_unreachable', detail: 'result_timeout' });
  }
  var r = rs.data || {};
  var video = r.video && r.video.url ? r.video : null;
  if (!rs.ok || !video) {
    return fal.json(res, 200, {
      ok: true,
      request_id: id,
      status: 'FAILED',
      error: fal.detail(r) || ('result_' + rs.status)
    });
  }

  return fal.json(res, 200, {
    ok: true,
    request_id: id,
    status: 'COMPLETED',
    video: {
      url: video.url,
      content_type: video.content_type || 'video/mp4',
      file_size: video.file_size || 0
    }
  });
};
