/* XENARIO ALPHA — app v0.1.2
   CAST 5인 · 실사 갤러리 · 1:1 음성 채팅 · 해시 라우팅(뒤로가기 안전) · 시나리오 샘플 3종
   v0.1.2: 🎬 장면 영상 생성 → Vercel(fal.ai) 실시간 생성 연동 + 사전 제작 컷 폴백 */
(function () {
  'use strict';
  /* 런타임 오류 수집 — 콘솔 없이도 확인할 수 있게 남겨 둡니다(window.__XN_ERRS). */
  window.__XN_ERRS = window.__XN_ERRS || [];
  try {
    window.addEventListener('error', function (e) {
      try { window.__XN_ERRS.push({ msg: String(e.message || ''), src: String(e.filename || ''), line: e.lineno || 0 }); } catch (_) { }
    });
    window.addEventListener('unhandledrejection', function (e) {
      try { window.__XN_ERRS.push({ msg: 'rejection: ' + String((e.reason && e.reason.message) || e.reason || '') }); } catch (_) { }
    });
  } catch (_) { }

  var XND = XNI.data();
  var CH = XND.chars;
  var T = XNI.t;
  var LANG = XNI.lang;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]; }); };

  /* ── 시나리오 레지스트리 (캐스트별 메인 + 샘플) ── */
  var SC = [];
  CH.forEach(function (c) { SC.push({ sid: c.id + '-main', castId: c.id, sc: c.scenario, main: true }); });
  (XND.samples || []).forEach(function (s) { SC.push({ sid: s.id, castId: s.castId, sc: s, main: false }); });
  function scBySid(sid) { for (var i = 0; i < SC.length; i++) if (SC[i].sid === sid) return SC[i]; return SC[0]; }
  /* 화수·재생 버튼 문구 (언어별) */
  function epCount(n) { return T('ep.count', { n: n }); }
  function playLabelOf(p) { return p.done ? T('btn.replay') : (p.s > 0 ? T('btn.resume', { n: p.s + 1 }) : T('btn.start')); }
  function isMe(w) { return w === '\uB098' || w === 'YOU' || w === '나'; }
  function photoTotal() { var n = 0; CH.forEach(function (c) { n += photosOf(c).length; }); return n; }
  var SAMPLES = ['seoyeon-main', 'sample-harin-radio', 'sample-jiwoo-blackout'];

  /* ── storage ── */
  function load(k, d) {
    try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; }
  }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  function ss(k, d) { try { var v = sessionStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function ssSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { } }

  var UI = { tab: 'play', char: ss('xn.char', CH[0].id), sid: null, gal: null, cast: null, castI: 0 };
  var VOICE_ON = load('xn.voice', true);
  var genTimer = null, genTick = null, chatTimer = null;
  var collFilter = 'all';

  /* 웹 배포 환경 판별 — http(s)에서는 원본 MP4를 먼저 재생, 실패하면 WebP로 폴백 */
  var WEB = location.protocol === 'http:' || location.protocol === 'https:';
  function mp4Of(c) { return c.clipMp4 || ('assets/clip-' + c.id + '.mp4'); }

  function byId(id) { for (var i = 0; i < CH.length; i++) if (CH[i].id === id) return CH[i]; return CH[0]; }
  function cur() { return byId(UI.char); }
  function photosOf(c) { return (c.photos && c.photos.length) ? c.photos : [{ src: c.portrait, k: 'PORTRAIT', cap: c.name, tags: [] }]; }
  function mainSid(c) { return c.id + '-main'; }
  function nowHM() { var d = new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function todayLabel() { var d = new Date(); return d.getFullYear() + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + ('0' + d.getDate()).slice(-2); }

  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(t._tm); t._tm = setTimeout(function () { t.classList.remove('on'); }, 2200);
  }

  function setAccent(c) {
    document.documentElement.style.setProperty('--acc', c.accent);
    document.documentElement.style.setProperty('--acc2', c.accent2);
  }

  /* ═════════════════ 라우팅 (pushState / popstate) ═════════════════ */
  function pathNow() {
    var h = (location.hash || '').replace(/^#/, '');
    if (!h) return '/play';
    if (h.charAt(0) !== '/') h = '/' + h;
    return h.split('?')[0];
  }
  function go(p, replace) {
    var url = location.pathname + location.search + '#' + p;
    try {
      if (replace) history.replaceState({ p: p }, '', url);
      else history.pushState({ p: p }, '', url);
    } catch (e) { location.hash = p; return; }
    applyRoute();
  }
  function applyRoute() {
    var seg = pathNow().split('/').filter(Boolean);
    var keepScroll = false;
    if (seg[0] === 's' && seg[1]) {
      var st = scBySid(seg[1]);
      UI.tab = 'play'; UI.sid = st.sid; UI.cast = null; UI.char = st.castId; UI.gal = null;
      ssSet('xn.char', UI.char);
    } else if (seg[0] === 'cast' && seg[1]) {
      var cc = byId(seg[1]);
      var ci = parseInt(seg[2] || '0', 10); if (isNaN(ci) || ci < 0) ci = 0;
      var cn = photosOf(cc).length;
      UI.tab = 'play'; UI.sid = null; UI.gal = null; UI.cast = cc.id;
      UI.castI = ci % cn; UI.char = cc.id; ssSet('xn.char', cc.id);
      keepScroll = true;
    } else if (seg[0] === 'g' && seg[1]) {
      var idx = parseInt(seg[2] || '0', 10); if (isNaN(idx)) idx = 0;
      UI.gal = { id: byId(seg[1]).id, i: idx };
      UI.char = UI.gal.id; ssSet('xn.char', UI.char);
      keepScroll = true;
    } else if (seg[0] === 'chat' || seg[0] === 'coll' || seg[0] === 'play') {
      UI.tab = seg[0]; UI.sid = null; UI.gal = null; UI.cast = null;
    } else {
      UI.tab = 'play'; UI.sid = null; UI.gal = null; UI.cast = null;
    }
    renderAll();
    if (!keepScroll) { try { window.scrollTo({ top: 0 }); } catch (e) { window.scrollTo(0, 0); } }
  }
  function openPlay(sid) { go('/s/' + sid); }
  function closePlay() { go('/play'); }
  function setTab(t) { go('/' + t); }
  function openCast(castId, i) { go('/cast/' + byId(castId).id + '/' + (i || 0)); }
  function setCastPhoto(i) {
    if (!UI.cast) return;
    var cc = byId(UI.cast), ps = photosOf(cc);
    var idx = ((i % ps.length) + ps.length) % ps.length;
    UI.castI = idx;
    var p = '/cast/' + cc.id + '/' + idx;
    try { history.replaceState({ p: p }, '', '#' + p); } catch (e) { }
    renderCast();
  }
  function goHome() {
    stopVoice();
    if (pathNow() === '/play') {
      UI.tab = 'play'; UI.sid = null; UI.gal = null; UI.cast = null;
      renderAll();
      try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
      return;
    }
    go('/play');
  }
  function openGal(castId, i) { go('/g/' + castId + '/' + (i || 0)); }
  function closeGal() {
    var st = history.state;
    if (st && st.p && st.p.indexOf('/g/') === 0) history.back();
    else go('/' + (UI.tab || 'play'), true);
  }
  function galStep(d) {
    if (!UI.gal) return;
    var c = byId(UI.gal.id), n = photosOf(c).length;
    var i = (UI.gal.i + d + n) % n;
    UI.gal.i = i;
    var p = '/g/' + c.id + '/' + i;
    try { history.replaceState({ p: p }, '', '#' + p); } catch (e) { }
    renderGal();
  }
  function galAt(i) {
    if (!UI.gal) return;
    UI.gal.i = i;
    var p = '/g/' + UI.gal.id + '/' + i;
    try { history.replaceState({ p: p }, '', '#' + p); } catch (e) { }
    renderGal();
  }

  /* ── play state ── */
  function playOfSid(sid) {
    var p = load('xn.play.' + sid, null);
    if (!p) p = newPlay();
    return p;
  }
  function newPlay() { return { s: 0, aff: 20, ten: 12, done: false, react: null, end: null, picks: 0 }; }
  function savePlay(sid, p) { save('xn.play.' + sid, p); }

  /* ── collection ── */
  function collAll() {
    var idx = load('xn.coll.index', []), out = [];
    for (var i = 0; i < idx.length; i++) { var it = load('xn.coll.' + idx[i], null); if (it) out.push(it); }
    return out;
  }
  function collFind(id) { return load('xn.coll.' + id, null); }
  function collAdd(item) {
    if (collFind(item.id)) return false;
    var idx = load('xn.coll.index', []);
    idx.unshift(item.id); save('xn.coll.index', idx); save('xn.coll.' + item.id, item);
    return true;
  }
  function collRemove(id) {
    var idx = load('xn.coll.index', []);
    save('xn.coll.index', idx.filter(function (k) { return k !== id; }));
    try { localStorage.removeItem('xn.coll.' + id); } catch (e) { }
  }

  /* ── chat state ──
     대화 기록은 언어별로 따로 보관합니다(xn.chat.<lang>.<castId>).
     예전처럼 언어와 무관한 한 키에 담으면 언어를 바꿔도 이전 언어 말풍선·첫인사가 그대로 남아 섞입니다. */
  function chatKey(c) { return 'xn.chat.' + LANG + '.' + c.id; }
  function chatOf(c) {
    var k = chatKey(c), st = load(k, null);
    if (!st) { st = { m: [] }; save(k, st); }
    return st;
  }
  /* 현재 화면 언어와 다른 문자로 된 문장인지 판별합니다(서버 lib/chat-personas.js 와 같은 규칙). */
  function hasHangul(t) { return /[\uAC00-\uD7A3\u1100-\u11FF\u3130-\u318F]/.test(String(t || '')); }
  function hasKana(t) { return /[\u3040-\u30FF\u31F0-\u31FF]/.test(String(t || '')); }
  function hasHan(t) { return /[\u4E00-\u9FFF\u3400-\u4DBF]/.test(String(t || '')); }
  function hanCount(t) { var m = String(t || '').match(/[\u4E00-\u9FFF\u3400-\u4DBF]/g); return m ? m.length : 0; }
  function isWrongLang(t, lang) {
    var s = String(t == null ? '' : t);
    if (!s) return false;
    var L = lang || LANG, h = hasHangul(s), k = hasKana(s), c = hasHan(s);
    if (L === 'ko') return k || (c && !h);
    if (L === 'ja') return h || (c && !k && hanCount(s) >= 4);
    if (L === 'zh') return h || k;
    if (L === 'en' || L === 'vi') return h || k || c;
    return false;
  }
  function scriptOK(t, lang) {
    var s = String(t == null ? '' : t).trim();
    if (!s) return false;
    if (isWrongLang(s, lang)) return false;
    var L = lang || LANG;
    if (L === 'ko') return hasHangul(s);
    if (L === 'ja') return hasKana(s) || hasHan(s);
    if (L === 'zh') return hasHan(s);
    return true;
  }
  /* 예전 단일 키(xn.chat.<id>) 기록 정리 — 한국어 기록만 새 ko 키로 옮기고, 언어가 섞인 기록은 버립니다. */
  function migrateLegacyChats() {
    CH.forEach(function (c) {
      var old = 'xn.chat.' + c.id, nk = 'xn.chat.ko.' + c.id, raw = null;
      try { raw = localStorage.getItem(old); } catch (e) { }
      if (raw == null) return;
      var st = null; try { st = JSON.parse(raw); } catch (e) { }
      if (st && st.m && st.m.length && localStorage.getItem(nk) == null) {
        var clean = st.m.every(function (m) {
          if (!m || m.img || !m.t) return true;
          var t = String(m.t);
          if (isWrongLang(t, 'ko')) return false;
          if (m.r !== 'me' && !hasHangul(t)) return false;
          return true;
        });
        if (clean) { try { localStorage.setItem(nk, JSON.stringify(st)); } catch (e) { } }
      }
      try { localStorage.removeItem(old); } catch (e) { }
    });
  }

  /* ═════════════════ header ═════════════════ */
  function renderStrip() {
    $('#strip').innerHTML = CH.map(function (c) {
      return '<button class="av ' + (c.id === UI.char ? 'on' : '') + '" data-av="' + c.id + '" style="--acc:' + c.accent + '">' +
        '<img src="' + c.portrait + '" alt="' + esc(c.name) + '">' +
        '<span>' + esc(c.name) + '</span></button>';
    }).join('');
    $$('#strip .av').forEach(function (b) {
      b.onclick = function () { openCast(b.getAttribute('data-av'), 0); };
    });
  }

  /* ═════════════════ home ═════════════════ */
  function renderHome() {
    var c = cur(), p = playOfSid(mainSid(c));

    var cardsHTML = CH.map(function (x) {
      var xp = playOfSid(mainSid(x)), pn = photosOf(x).length;
      return '<div class="card" data-cast="' + x.id + '" role="button" tabindex="0" aria-label="' + esc(T('card.aria', { name: x.name, n: pn })) + '">' +
        '<span class="thumb">' +
          '<img src="' + x.portrait + '" alt="' + esc(x.name) + '">' +
          '<span class="pc">📷 ' + pn + '</span></span>' +
        '<div class="body">' +
          '<div class="top"><span class="cn">' + esc(x.name) + '<small>' + x.age + '</small></span>' +
            '<span class="chip acc">' + esc(x.tag) + '</span></div>' +
          '<div class="tagline">' + esc(x.genre) + ' · ' + esc(x.tagline) + '</div>' +
          '<div class="meta">' +
            '<span class="dots">' + [1, 2, 3, 4, 5, 6].map(function (n) { return '<i class="' + (n <= (xp.done ? 6 : xp.s + 1) ? 'f' : '') + '"></i>'; }).join('') + '</span>' +
            (xp.done ? T('ep.done') : T('ep.progress', { i: xp.s + 1, n: x.scenario.scenes.length })) +
            '<span class="go">' + (xp.done ? T('card.goAgain') : (xp.s > 0 || xp.react ? T('card.goResume') : T('card.goProfile'))) + ' ▸</span>' +
          '</div>' +
        '</div></div>';
    }).join('');

    var samplesHTML = SAMPLES.map(function (sid, k) {
      var st = scBySid(sid), cc = byId(st.castId), sp = playOfSid(sid);
      return '<button class="sample" data-sid="' + sid + '">' +
        '<span class="sno">SAMPLE ' + ('0' + (k + 1)).slice(-2) + '</span>' +
        '<span class="sth"><img src="' + cc.portrait + '" alt=""></span>' +
        '<span class="sbody"><b>' + esc(st.sc.title) + '</b>' +
          '<span class="sl">' + esc(cc.name) + ' · ' + esc(st.sc.tag) + ' · ' + epCount(st.sc.scenes.length) + '</span>' +
          '<span class="sg">' + esc(st.sc.logline) + '</span></span>' +
        '<span class="sgo">' + (sp.done ? '↺' : '▶') + '</span></button>';
    }).join('');

    $('#view-home').innerHTML =
      '<div class="hero">' +
        '<div class="bg"><img src="' + c.portrait + '" alt=""></div>' +
        '<div class="hero-inner">' +
          '<div class="eyebrow">XENARIO · ' + esc(c.scenario.tag) + '</div>' +
          '<h1>' + esc(c.name) + ' <b>' + c.age + '</b><br>' + esc(c.tagline) + '</h1>' +
          '<p>' + esc(c.role) + '</p>' +
          '<div class="quote">' + esc(c.quote) + '</div>' +
          '<div class="hero-cta">' +
            '<button class="btn" id="heroPlay">' + esc(playLabelOf(p)) + '</button>' +
            '<button class="btn ghost" id="heroChat">' + esc(T('btn.chat')) + '</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="sec-h"><h2>CAST</h2><em>' + esc(T('home.castSub')) + '</em><span class="more">' + esc(T('home.photoCount', { n: photoTotal() })) + '</span></div>' +
      '<div class="cards">' + cardsHTML + '</div>' +
      '<div class="sec-h"><h2>' + esc(T('home.samples')) + '</h2><em>PLAYABLE</em><span class="more">' + esc(T('home.samplesMore', { n: SAMPLES.length })) + '</span></div>' +
      '<div class="samples">' + samplesHTML + '</div>' +
      '<div class="footnote">' + T('home.footnote', { v: XND.version }) + '<br>' +
      '<a href="prompt:' + esc(T('prompt.addCast')) + '">' + esc(T('home.reqCast')) + '</a></div>';

    $('#heroPlay').onclick = function () { openPlay(mainSid(c)); };
    $('#heroChat').onclick = function () { setTab('chat'); };
    $$('#view-home .card').forEach(function (b) {
      var open = function () { openCast(b.getAttribute('data-cast'), 0); };
      b.onclick = open;
      b.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
    });
    $$('#view-home .sample').forEach(function (b) {
      b.onclick = function () { openPlay(b.getAttribute('data-sid')); };
    });
  }

  /* ═════════════════ cast detail (프로필 · 사진 5장 · 플레이/채팅 진입) ═════════════════ */
  function renderCast() {
    var host = $('#view-cast');
    if (!host || !UI.cast) return;
    var c = byId(UI.cast), ps = photosOf(c), n = ps.length;
    if (!n) return;
    var i = Math.max(0, Math.min(n - 1, UI.castI || 0));
    var p = ps[i], mp = playOfSid(mainSid(c));
    var thumbs = ps.map(function (x, j) {
      return '<button class="cv-thumb' + (j === i ? ' on' : '') + '" data-cv="' + j + '" aria-label="' + esc(T('cast.photoAria', { name: c.name, j: j + 1 })) + ' ' + esc(x.k || 'PHOTO') + '" aria-pressed="' + (j === i ? 'true' : 'false') + '">' +
        '<img src="' + x.src + '" alt=""><span class="tn">' + ('0' + (j + 1)).slice(-2) + '</span></button>';
    }).join('');
    var tags = (p.tags || []).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('');
    var playLabel = playLabelOf(mp);

    host.innerHTML =
      '<div class="casttop">' +
        '<button class="ibtn" id="castBack" aria-label="' + esc(T('hdr.home')) + '">←</button>' +
        '<div class="ct-t"><b>' + esc(c.name) + '</b><span>' + esc(c.genre) + ' · ' + esc(c.tag) + '</span></div>' +
        '<span class="chip acc">' + n + ' PHOTOS</span>' +
      '</div>' +
      '<div class="cast-wrap">' +
        '<div class="cv">' +
          '<div class="cv-stage">' +
            '<img id="cvImg" src="' + p.src + '" alt="' + esc(p.cap || c.name) + '">' +
            '<span class="cv-num">' + esc(p.k || 'PHOTO') + ' ' + ('0' + (i + 1)).slice(-2) + ' / ' + ('0' + n).slice(-2) + '</span>' +
            '<button class="cv-zoom" id="cvZoom" type="button">' + esc(T('cast.large')) + '</button>' +
            (n > 1 ? '<button class="cv-arn l" id="cvPrev" type="button" aria-label="' + esc(T('cast.prev')) + '">‹</button><button class="cv-arn r" id="cvNext" type="button" aria-label="' + esc(T('cast.next')) + '">›</button>' : '') +
          '</div>' +
          '<div class="cv-cap"><div class="cct"><div class="cap">' + esc(p.cap || '') + '</div><div class="tags">' + tags + '</div></div></div>' +
          '<div class="cv-thumbs">' + thumbs + '</div>' +
          '<div class="cv-hint">' + esc(T('cast.hint')) + '</div>' +
        '</div>' +
        '<div class="cast-side">' +
          '<div class="cast-info">' +
            '<div class="ci-h"><span class="ci-name">' + esc(c.name) + '<small>' + c.age + '</small></span><span class="chip acc">' + esc(c.tag) + '</span></div>' +
            '<div class="tagline">' + esc(c.tagline) + '</div>' +
            '<p class="role">' + esc(c.role) + '</p>' +
            '<div class="quote">' + esc(c.quote) + '</div>' +
          '</div>' +
          '<div class="cast-actions">' +
            '<button class="btn" id="castPlay">' + playLabel + '</button>' +
            '<button class="btn ghost" id="castChat">' + esc(T('btn.chat')) + '</button>' +
          '</div>' +
          '<div class="cast-sc">' +
            '<div class="sc-k">SCENARIO · ' + esc(c.scenario.tag) + '</div>' +
            '<b>' + esc(c.scenario.title) + '</b>' +
            '<p>' + esc(c.scenario.logline) + '</p>' +
            '<div class="sc-meta">' + epCount(c.scenario.scenes.length) + ' · ' + (mp.done ? T('sc.done') : T('sc.inProgress', { n: mp.s + 1 })) + '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    $('#castBack').onclick = function () { go('/play'); };
    $('#castPlay').onclick = function () { openPlay(mainSid(c)); };
    $('#castChat').onclick = function () { UI.char = c.id; ssSet('xn.char', c.id); go('/chat'); };
    $('#cvImg').onclick = function () { openGal(c.id, i); };
    $('#cvZoom').onclick = function () { openGal(c.id, i); };
    var pv = $('#cvPrev'), nx = $('#cvNext');
    if (pv) pv.onclick = function () { setCastPhoto(i - 1); };
    if (nx) nx.onclick = function () { setCastPhoto(i + 1); };
    $$('#view-cast .cv-thumb').forEach(function (b) {
      b.onclick = function () { setCastPhoto(parseInt(b.getAttribute('data-cv'), 10)); };
    });
  }

  /* ═════════════════ play ═════════════════ */
  function meters(p) {
    var a = Math.max(0, Math.min(100, p.aff)), t = Math.max(0, Math.min(100, p.ten));
    return '<div class="meters">' +
      '<div class="meter aff"><div class="mh">' + esc(T('meter.hot')) + '<b>' + a + '</b></div><div class="bar"><i style="width:' + a + '%"></i></div></div>' +
      '<div class="meter ten"><div class="mh">' + esc(T('meter.ten')) + '<b>' + t + '</b></div><div class="bar"><i style="width:' + t + '%"></i></div></div>' +
      '</div>';
  }

  function renderPlay() {
    var st = scBySid(UI.sid), c = byId(st.castId), sc0 = st.sc;
    var p = playOfSid(st.sid), sc = sc0.scenes[p.s];
    var host = $('#view-play');

    if (p.done) { host.innerHTML = endingHTML(c, sc0, p); bindEnding(c, sc0, p); return; }

    var reactHTML = '';
    if (p.react) {
      var lines = [];
      if (p.react.t === 'choice') lines = sc.choices[p.react.i].r;
      else lines = sc.free;
      reactHTML = '<div class="react">' + (p.react.t === 'free' ? '<div class="rl you">YOU — “' + esc(p.react.text) + '”</div>' : '') + lines.map(function (l) {
        if (l.w === 'n') return '<div class="rl n">' + esc(l.t) + '</div>';
        return '<div class="rl"><b>' + esc(l.w) + '</b>' + esc(l.t) + '</div>';
      }).join('') + '</div>';
    }

    var dlgHTML = (sc.dlg || []).map(function (d) {
      if (isMe(d.w)) return '<div class="dlg me"><div class="txt"><div class="nm">YOU</div><div class="ln">' + esc(d.t) + '</div></div></div>';
      return '<div class="dlg"><div class="who"><img src="' + c.portrait + '" alt=""></div>' +
        '<div class="txt"><div class="nm">' + esc(d.w) + '</div><div class="ln">' + esc(d.t) + '</div></div></div>';
    }).join('');

    var choicesHTML = '';
    if (!p.react) {
      var recIdx = -1;
      for (var ri = 0; ri < sc.choices.length; ri++) if (sc.choices[ri].rec) { recIdx = ri; break; }
      if (recIdx < 0) {
        var bs = -1e9;
        for (var rj = 0; rj < sc.choices.length; rj++) {
          var sv = (sc.choices[rj].aff || 0) + (sc.choices[rj].ten || 0) * 0.5;
          if (sv > bs) { bs = sv; recIdx = rj; }
        }
      }
      choicesHTML = '<div class="choices">' + sc.choices.map(function (ch, i) {
        var rec = i === recIdx;
        return '<button class="ch' + (rec ? ' rec' : '') + '" data-ch="' + i + '"' + (rec ? ' aria-label="' + esc(T('rec.aria', { t: ch.t })) + '"' : '') + '>' +
          '<span class="n">0' + (i + 1) + '</span>' +
          '<span class="ct"><span class="cx">' + esc(ch.t) + '</span>' +
            (rec ? '<span class="recb"><i aria-hidden="true">✦</i>' + esc(T('rec.label')) + '</span>' : '') +
          '</span>' +
          (rec ? '<span class="shine" aria-hidden="true"></span><span class="spark s1" aria-hidden="true"></span><span class="spark s2" aria-hidden="true"></span><span class="spark s3" aria-hidden="true"></span>' : '') +
          '<span class="arw">▸</span></button>';
      }).join('') + '</div>' +
        '<div class="freerow"><input id="freeIn" type="text" maxlength="120" placeholder="' + esc(T('free.placeholder')) + '"><button class="send" id="freeSend">↑</button></div>';
    } else {
      choicesHTML = '<div class="nextrow"><button class="nextbtn" id="nextBtn">' +
        (p.s >= sc0.scenes.length - 1 ? esc(T('next.ending')) : esc(T('next.scene', { n: sc.n + 1, title: sc0.scenes[p.s + 1].title }))) +
        '</button></div>';
    }

    var media = mediaFor(c, sc);

    host.innerHTML =
      '<div class="playtop"><button class="ibtn" id="backBtn" aria-label="' + esc(T('aria.back')) + '">←</button>' +
        '<div class="ttl"><b>' + esc(sc0.title) + '</b><span>' + esc(c.name) + ' · ' + esc(st.main ? c.genre : sc0.tag) + '</span></div>' +
        '<button class="ibtn" id="playGal" aria-label="' + esc(T('aria.photo')) + '">📷</button>' +
        '<span class="chip acc">' + esc(sc.ch) + '</span></div>' +
      '<div class="play-wrap">' +
        '<div class="stage">' +
          '<div class="bgi"><img src="' + c.portrait + '" alt=""></div>' +
          '<div class="stage-in">' +
            '<div class="stage-top"><span class="loc">' + esc(sc.place) + '</span>' +
              '<span class="tc"><b>' + esc(sc.time) + '</b>SCENE ' + ('  0' + sc.n).slice(-2) + '</span></div>' +
            '<div class="stage-spacer"></div>' +
            '<div class="scenoid">' + esc(sc0.tag) + ' · ' + ('0' + sc.n) + ' / ' + ('0' + sc0.scenes.length).slice(-2) + '</div>' +
            '<h2>' + esc(sc.title) + '</h2>' +
            meters(p) +
          '</div>' +
        '</div>' +
        '<div class="play-aside">' +
          '<div class="nar">' + sc.nar.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>' +
          '<div class="dlgs">' + dlgHTML + '</div>' +
          reactHTML +
          choicesHTML +
          '<div class="tools">' +
            '<div class="th"><i></i>' + esc(T('tools.title')) + '</div>' +
            '<div class="tbtn-row">' +
              '<button class="tbtn" id="genPhoto">' + esc(T('tools.photo')) + '</button>' +
              '<button class="tbtn vid" id="genVideo">' + esc(T('tools.video')) + '</button>' +
            '</div>' +
            '<div class="promptbox" id="promptBox"><input id="promptIn" type="text" maxlength="120" placeholder="' + esc(T('tools.promptPh')) + '">' +
            '<div class="hint">' + esc(T('tools.promptHint')) + '</div></div>' +
            '<div class="apibox"><input id="apiIn" type="text" spellcheck="false" placeholder="' + esc(T('api.placeholder')) + '" value="' + esc(VIDEO_API_BASE) + '">' +
              '<button class="tbtn" id="apiGo">' + esc(T('api.connect')) + '</button></div>' +
            '<div class="hint" id="apiSt">' + esc(apiStatusText()) + '</div>' +
          '</div>' +
          '<div id="mediaHost"></div>' +
        '</div>' +
      '</div>';

    mediaHostRender(media);

    $('#backBtn').onclick = closePlay;
    $('#playGal').onclick = function () { openGal(c.id, 0); };
    $$('#view-play [data-ch]').forEach(function (b) {
      b.onclick = function () { pick(parseInt(b.getAttribute('data-ch'), 10)); };
    });
    var fs = $('#freeSend');
    if (fs) {
      fs.onclick = freeSay;
      $('#freeIn').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); freeSay(); } });
    }
    var nb = $('#nextBtn');
    if (nb) nb.onclick = nextScene;
    $('#genPhoto').onclick = function () { startGen('photo'); };
    $('#genVideo').onclick = function () { startGen('video'); };
    var ag = $('#apiGo'); if (ag) ag.onclick = connectApi;
    var aiIn = $('#apiIn');
    if (aiIn) aiIn.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); aiIn.blur(); connectApi(); } });
    var pin = $('#promptIn');
    if (pin) pin.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
    autoApiCheck();
  }

  function pick(i) {
    var st = scBySid(UI.sid), sc = st.sc.scenes[playOfSid(st.sid).s];
    var p = playOfSid(st.sid), ch = sc.choices[i];
    p.aff = Math.max(0, Math.min(100, p.aff + (ch.aff || 0)));
    p.ten = Math.max(0, Math.min(100, p.ten + (ch.ten || 0)));
    p.react = { t: 'choice', i: i };
    p.picks = (p.picks || 0) + 1;
    savePlay(st.sid, p);
    renderPlay();
    var r = $('#view-play .react');
    if (r) r.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function freeSay() {
    var inp = $('#freeIn'); if (!inp) return;
    var txt = inp.value.trim(); if (!txt) return;
    var st = scBySid(UI.sid), p = playOfSid(st.sid), sc = st.sc.scenes[p.s];
    p.aff = Math.max(0, Math.min(100, p.aff + 3));
    p.ten = Math.max(0, Math.min(100, p.ten + 2));
    p.react = { t: 'free', text: txt, i: Math.floor(Math.random() * (sc.free || [1]).length) };
    p.picks = (p.picks || 0) + 1;
    savePlay(st.sid, p);
    renderPlay();
    var me = $('#view-play .react');
    if (me) me.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function nextScene() {
    var st = scBySid(UI.sid), p = playOfSid(st.sid);
    var max = st.sc.scenes.length - 1;
    if (p.s >= max) {
      p.done = true;
      var end = st.sc.endings[0];
      for (var i = 0; i < st.sc.endings.length; i++) if (p.aff >= st.sc.endings[i].min) { end = st.sc.endings[i]; break; }
      p.end = end.id;
      savePlay(st.sid, p); renderPlay(); window.scrollTo({ top: 0 });
      return;
    }
    p.s += 1; p.react = null; savePlay(st.sid, p);
    renderPlay(); window.scrollTo({ top: 0 });
  }

  function endingHTML(c, sc0, p) {
    var e = null;
    for (var i = 0; i < sc0.endings.length; i++) if (sc0.endings[i].id === p.end) e = sc0.endings[i];
    if (!e) e = sc0.endings[sc0.endings.length - 1];
    return '<div class="playtop"><button class="ibtn" id="backBtn">←</button>' +
        '<div class="ttl"><b>' + esc(sc0.title) + '</b><span>ENDING · ' + esc(c.name) + '</span></div>' +
        '<span class="chip acc">' + esc(e.id) + ' END</span></div>' +
      '<div class="ending">' +
        '<div class="end-top"><span class="eb">XENARIO · ' + esc(sc0.tag) + '</span>' +
          '<h2>' + esc(e.title) + '</h2><span class="tag">' + esc(e.tag) + '</span></div>' +
        '<div class="etext">' + e.text.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>' +
        '<div class="estats">' +
          '<div><span>' + esc(T('end.aff')) + '</span><b style="color:#FF8EA8">' + p.aff + '</b></div>' +
          '<div><span>' + esc(T('end.ten')) + '</span><b style="color:#FF9B8A">' + p.ten + '</b></div>' +
          '<div><span>' + esc(T('end.picks')) + '</span><b>' + (p.picks || 0) + '</b></div>' +
        '</div>' +
        '<div class="eacts">' +
          '<button class="btn sm" id="chatGo">💬 ' + esc(T('btn.more', { name: c.name })) + '</button>' +
          '<button class="btn ghost sm" id="replay">' + esc(T('end.replay')) + '</button>' +
          '<button class="btn ghost sm" id="collGo">' + esc(T('end.coll')) + '</button>' +
        '</div>' +
      '</div>';
  }

  function bindEnding(c, sc0, p) {
    $('#backBtn').onclick = closePlay;
    $('#chatGo').onclick = function () { setTab('chat'); };
    $('#replay').onclick = function () { savePlay(UI.sid, newPlay()); renderPlay(); window.scrollTo({ top: 0 }); };
    $('#collGo').onclick = function () { setTab('coll'); };
  }

  /* ═════════════════ media generation ═════════════════ */
  function mediaFor(c, sc) { return load('xn.gen.' + c.id + '.' + sc.n, { photo: null, video: null }); }
  function mediaHostRender(m) {
    var host = $('#mediaHost'); if (!host) return;
    var h = '';
    if (m.photo) h += frameHTML(m.photo);
    if (m.video) h += frameHTML(m.video);
    host.innerHTML = h;
    bindSound(host);
    bindVideoFallback(host);
  }
  function frameHTML(it) {
    var c0 = byId(it.c);
    var inner;
    if (it.kind === 'video') {
      inner = '<div class="fimg clip">' + videoMediaHTML(it, c0) +
        '<span class="vbadge">' + (it.videoUrl ? (it.ver >= 2 ? '🎬 AI 5s · FAL' : esc(T('media.prevVer'))) : esc(T('media.clip'))) + '</span>' +
        '<div class="vctl">' +
          '<button class="snd" type="button" data-snd="' + it.id + '" data-vid="vid-' + it.id + '" data-aud="aud-' + it.id + '" aria-label="' + esc(T('media.sound')) + '">🔈</button>' +
          '<button class="pp" type="button" aria-label="' + esc(T('media.play')) + '" aria-pressed="false">▶</button>' +
        '</div>' +
        (it.videoUrl ? '' : '<audio id="aud-' + it.id + '" src="' + (c0.clipAudio || '') + '" preload="none"></audio>') + '</div>';
    } else {
      var cr = it.crop || { x: '50%', y: '40%', z: 1 };
      inner = '<div class="fimg photo"><img src="' + it.asset + '" alt="" style="object-position:' + cr.x + ' ' + cr.y + ';transform:scale(' + cr.z + ');transform-origin:' + cr.x + ' ' + cr.y + '"></div>';
    }
    var tags = (it.tags || []).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('');
    return '<div class="frame">' + inner +
      '<div class="fbody"><div class="fh"><span class="live">● GENERATED</span> · SCENE ' + ('0' + it.scene).slice(-2) + ' · ' + (it.kind === 'video' ? T('media.video') : T('media.still')) + '</div>' +
      '<div class="cap">' + esc(it.cap) + '</div><div class="tags">' + tags + '</div>' +
      (it.kind === 'video' && it.videoUrl && !(it.ver >= 2)
        ? '<div class="stale">' + esc(T('media.stale')) + '</div>' : '') +
      '<div class="save">' + esc(T('media.saved', { at: it.at })) + '</div></div></div>';
  }

  function clipMediaHTML(sfx, c, poster) {
    if (!WEB || !c) return '<img src="' + poster + '" alt="">';
    var vid = 'vid-' + sfx;
    var fb = 'fb-' + sfx;
    return '<video id="' + vid + '" class="vmp4" autoplay playsinline preload="auto" poster="' + poster + '">' +
      '<source src="' + mp4Of(c) + '" type="video/mp4"></video>' +
      '<img id="' + fb + '" class="vfall" src="' + poster + '" alt="" hidden>';
  }

  /* AI가 만든 MP4(videoUrl)가 있으면 그것을, 없으면 사전 제작 MP4를 씁니다.
     영상은 처음부터 소리가 켜진 상태(muted=false)로 재생을 시도합니다. */
  function videoMediaHTML(it, c, sfx) {
    var pre = sfx || it.id;
    if (!it.videoUrl) return clipMediaHTML(pre, c, it.asset);
    var poster = it.asset || '';
    return '<video id="vid-' + pre + '" class="vmp4" autoplay playsinline preload="auto" poster="' + poster + '" src="' + esc(it.videoUrl) + '"></video>' +
      '<img id="fb-' + pre + '" class="vfall" src="' + poster + '" alt="" hidden>';
  }

  /* 스피커 버튼의 표시를 실제 음소거 상태와 맞춥니다. */
  function syncSndBtn(v) {
    if (!v) return;
    var box = v.parentNode; if (!box) return;
    var b = box.querySelector('.snd'); if (!b) return;
    var on = !v.muted && !v.paused;
    b.classList.toggle('on', on);
    b.textContent = on ? '🔊' : '🔈';
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.setAttribute('aria-label', on ? T('media.sndOn') : T('media.sndOff'));
  }

  /* 재생/일시정지 버튼(▶ / ⏸)의 표시를 실제 재생 상태와 맞춥니다.
     영상 로드에 실패해 대체 사운드 트랙(audio)만 재생하는 경우도 반영합니다. */
  function syncPlayBtn(v) {
    if (!v) return;
    var box = v.parentNode; if (!box) return;
    var b = box.querySelector('.pp'); if (!b) return;
    var a = box.querySelector('audio');
    var playing = (v.hidden && a) ? !a.paused : (!v.paused && !v.ended);
    b.classList.toggle('on', playing);
    b.textContent = playing ? '⏸' : '▶';
    b.setAttribute('aria-pressed', playing ? 'true' : 'false');
    b.setAttribute('aria-label', playing ? T('media.pause') : T('media.play'));
  }

  /* 재생/일시정지 버튼: 1회 재생이 끝난 뒤(ended) 누르면 처음부터 다시 재생합니다. */
  function toggleVideoPlay(v) {
    if (!v) return;
    /* 같은 터치의 pointerdown에서 막혀 있던 재생이 막 시작된 경우, 그 터치가 누른 ▶를 곧바로 ⏸로 뒤집지 않습니다. */
    if (!v.hidden && !v.paused && !v.ended && v._xnFlushedAt && (Date.now() - v._xnFlushedAt) < 500) {
      syncSndBtn(v); syncPlayBtn(v); return;
    }
    var box = v.parentNode;
    var a = box ? box.querySelector('audio') : null;
    if (v.hidden) {
      if (a) {
        if (a.paused || a.ended) {
          try { a.currentTime = 0; } catch (e) { }
          a.volume = 0.7;
          var pa = a.play(); if (pa && pa.catch) pa.catch(function () { });
        } else {
          a.pause();
        }
      }
      syncPlayBtn(v);
      return;
    }
    if (v.paused || v.ended) {
      v._xnUserPaused = false;
      if (v.ended) { try { v.currentTime = 0; } catch (e) { } }
      try { if (!v.muted || v._xnAutoMuted || pendingSoundVideos.indexOf(v) !== -1) { v.muted = false; v.volume = 0.7; } v._xnAutoMuted = false; } catch (e) { }
      var pr = v.play();
      if (pr && pr.catch) pr.catch(function () {
        /* 사용자가 그새 일시정지했거나 다른 이유로 재생을 원치 않으면(play() 약속이 AbortError로 거절) 다시 재생하지 않습니다. */
        if (v._xnUserPaused || v.ended) return;
        try { v.muted = true; v._xnAutoMuted = true; } catch (e) { }
        var p2 = v.play(); if (p2 && p2.catch) p2.catch(function () { });
        syncSndBtn(v);
      });
    } else {
      v._xnUserPaused = true;
      v.pause();
      if (a) a.pause();
    }
    syncSndBtn(v);
    syncPlayBtn(v);
    dbg('video', { id: v.id, paused: v.paused, ended: v.ended, muted: v.muted });
  }

  /* 사용자가 버튼을 누르지 않아도 시작부터 소리가 나도록:
     소리 켠 재생을 먼저 시도하고, 브라우저가 막으면 무음으로 재생한 뒤
     다음 화면 터치에서 자동으로 소리를 켭니다.
     loop 없이 1회 재생 후 정지하며, 사용자가 멈췄거나 끝난 영상은 다시 재생하지 않습니다. */
  function armVideoSound(v) {
    if (!v) return;
    if (v.ended || v._xnUserPaused) { syncSndBtn(v); syncPlayBtn(v); return; }
    try { v.volume = 0.7; v.muted = false; } catch (e) { }
    var pr = v.play();
    if (pr && pr.catch) pr.catch(function () {
      if (v.ended || v._xnUserPaused) return;
      try { v.muted = true; v._xnAutoMuted = true; } catch (e) { }
      var p2 = v.play(); if (p2 && p2.catch) p2.catch(function () { });
      if (pendingSoundVideos.indexOf(v) === -1) pendingSoundVideos.push(v);
      syncSndBtn(v);
    });
    if (!v._xnArmed) {
      v._xnArmed = true;
      v.addEventListener('volumechange', function () { syncSndBtn(v); });
      ['play', 'playing', 'pause', 'ended', 'loadeddata', 'emptied'].forEach(function (ev) {
        v.addEventListener(ev, function () { syncSndBtn(v); syncPlayBtn(v); });
      });
    }
    syncSndBtn(v);
    syncPlayBtn(v);
  }
  function flushPendingSound() {
    if (!pendingSoundVideos.length) return;
    var arr = pendingSoundVideos.slice();
    pendingSoundVideos.length = 0;
    arr.forEach(function (v) {
      if (v.ended || v._xnUserPaused) return;
      var wasPaused = v.paused;
      try { v.muted = false; v.volume = 0.7; v._xnAutoMuted = false; } catch (e) { }
      var pr = v.play();
      if (pr && pr.catch) pr.catch(function () { });
      if (wasPaused) v._xnFlushedAt = Date.now();
      syncSndBtn(v);
    });
  }

  function bindVideoFallback(scope) {
    $$('video.vmp4', scope || document).forEach(function (v) {
      var box = v.parentNode;
      var img = box ? box.querySelector('img.vfall') : null;
      var fail = function () { v.hidden = true; if (img) img.hidden = false; syncPlayBtn(v); };
      v.addEventListener('error', fail);
      var src = v.querySelector('source');
      if (src) src.addEventListener('error', fail);
      v.addEventListener('playing', function () { if (img) img.hidden = true; });
      v.addEventListener('loadeddata', function () { if (img) img.hidden = true; });
      var pp = box ? box.querySelector('.pp') : null;
      if (pp && !pp._xnBound) {
        pp._xnBound = true;
        pp.onclick = function () { toggleVideoPlay(v); };
      }
      var au = box ? box.querySelector('audio') : null;
      if (au && !au._xnBound) {
        au._xnBound = true;
        ['play', 'playing', 'pause', 'ended'].forEach(function (ev) {
          au.addEventListener(ev, function () { if (v.hidden) syncPlayBtn(v); });
        });
      }
      armVideoSound(v);
      if (window.IntersectionObserver) {
        try {
          var io = new IntersectionObserver(function (es) {
            es.forEach(function (e) {
              if (!e.isIntersecting) return;
              if (v.ended || v._xnUserPaused) return;
              armVideoSound(v);
            });
          }, { threshold: 0.2 }); io.observe(v);
        } catch (e) { }
      }
    });
  }

  function bindSound(scope) {
    $$('[data-snd]', scope || document).forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-snd');
        var v = document.getElementById(b.getAttribute('data-vid') || ('vid-' + id));
        var a = document.getElementById(b.getAttribute('data-aud') || ('aud-' + id));
        if (v && !v.hidden) {
          if (v.muted) {
            v.muted = false; v.volume = 0.7; v._xnAutoMuted = false;
            var pl = v.play(); if (pl && pl.catch) pl.catch(function () { });
            if (a) a.pause();
          } else {
            v.muted = true; v._xnAutoMuted = false;
          }
          syncSndBtn(v); syncPlayBtn(v);
          dbg('video', { id: v.id, muted: v.muted, volume: v.volume, paused: v.paused });
          return;
        }
        if (!a) return;
        if (a.paused) {
          a.volume = 0.7;
          a.play().then(function () { b.textContent = '🔊'; b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); if (v) syncPlayBtn(v); })
            .catch(function () { });
        } else {
          a.pause(); b.textContent = '🔈'; b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); if (v) syncPlayBtn(v);
        }
      };
    });
  }

  function promptTags(txt, base) {
    var out = base.slice();
    if (!txt) return out;
    var words = txt.replace(/[^\w가-힣\s]/g, ' ').split(/\s+/).filter(function (w) { return w.length > 1; }).slice(0, 3);
    words.forEach(function (w) { out.push('#' + w); });
    out.push(T('prompt.custom'));
    return out;
  }

  /* ═════════════════ AI 영상 백엔드 (Vercel + fal.ai) ═════════════════
     VIDEO_API_BASE: 공식 Vercel 주소가 기본값. window.XENARIO_API_BASE 또는 ?api=주소 또는 아래 입력칸으로 덮어쓸 수 있습니다.
     /api/health 가 configured:false 이거나 실패하면 기존 사전 제작 MP4(assets/clip-*.mp4)로 폴백합니다. */
  var DEFAULT_API_BASE = 'https://xenario-alpha.vercel.app';
  var VIDEO_API_BASE = '';
  var VIDEO_API_TOKEN = '';
  try {
    var qApi = new URLSearchParams(location.search).get('api');
    if (qApi) save('xn.apiBase', qApi);
    var savedApi = load('xn.apiBase', null);
    VIDEO_API_BASE = String(qApi || window.XENARIO_API_BASE || (savedApi != null ? savedApi : DEFAULT_API_BASE) || '').trim().replace(/\/+$/, '');
  } catch (e) { VIDEO_API_BASE = DEFAULT_API_BASE; }
  try {
    var qTok = new URLSearchParams(location.search).get('token');
    if (qTok) save('xn.apiToken', qTok);
    VIDEO_API_TOKEN = String(qTok || load('xn.apiToken', '') || '');
  } catch (e) { VIDEO_API_TOKEN = ''; }

  var API = { checked: false, on: false, info: null, reach: false, at: 0 };
  var genBusy = false, apiAutoBusy = false;

  function apiHeaders() {
    var h = { 'Content-Type': 'application/json' };
    if (VIDEO_API_TOKEN) h['x-xenario-token'] = VIDEO_API_TOKEN;
    return h;
  }

  function jsonFetchUrl(url, opts, ms) {
    var o = {}, k;
    for (k in (opts || {})) o[k] = opts[k];
    o.cache = o.cache || 'no-store';
    var ctrl = null, timer = null;
    try {
      ctrl = new AbortController();
      o.signal = ctrl.signal;
      timer = setTimeout(function () { try { ctrl.abort(); } catch (e) { } }, ms || 10000);
    } catch (e) { }
    return fetch(url, o).then(function (r) {
      if (timer) clearTimeout(timer);
      return r.text().then(function (t) {
        var j;
        try { j = t ? JSON.parse(t) : {}; } catch (e) { j = { raw: t }; }
        j = j || {};
        if (r.status >= 500 && j.ok === undefined) j.ok = false;
        j.__http = r.status;
        return j;
      });
    }, function (e) { if (timer) clearTimeout(timer); throw e; });
  }

  function apiJson(path, opts, ms) {
    if (!VIDEO_API_BASE) return Promise.reject(new Error('no_backend'));
    return jsonFetchUrl(VIDEO_API_BASE + path, opts, ms);
  }

  function apiHealth(force) {
    if (!VIDEO_API_BASE) return Promise.resolve(false);
    if (API.checked && !force) return Promise.resolve(API.on);
    return apiJson('/api/health', { method: 'GET' }, 12000).then(function (j) {
      API.checked = true; API.reach = true; API.on = !!(j && j.configured); API.info = j || null; API.at = Date.now();
      return API.on;
    }, function () {
      API.checked = true; API.reach = false; API.on = false; API.info = null; API.at = Date.now();
      return false;
    });
  }

  function apiStatusText() {
    if (!VIDEO_API_BASE) return T('api.none');
    if (API.on) return T('api.on');
    if (API.checked && API.reach) return T('api.noKey');
    if (API.checked) return T('api.fail');
    return T('api.checking');
  }

  /* 화면을 열면 기본 백엔드(/api/health)를 자동 확인하고 상태 문구를 갱신합니다.
     콜드 스타트 등으로 첫 확인이 실패하면, 5초 뒤 재진입 시 한 번 더 자동으로 확인합니다. */
  function autoApiCheck() {
    if (!VIDEO_API_BASE || apiAutoBusy) return;
    if (API.checked && API.reach) return;
    if (API.checked && !API.reach && Date.now() - API.at < 5000) return;
    apiAutoBusy = true;
    apiHealth(true).then(function () {
      apiAutoBusy = false;
      var s = $('#apiSt'); if (s) s.textContent = apiStatusText();
    });
  }

  function connectApi() {
    var inp = $('#apiIn'); if (!inp) return;
    var v = inp.value.trim().replace(/\/+$/, '');
    VIDEO_API_BASE = v;
    save('xn.apiBase', v);
    API.checked = false; API.on = false; API.reach = false;
    var st = $('#apiSt');
    if (!v) { if (st) st.textContent = apiStatusText(); toast(T('api.toastEmpty')); return; }
    if (st) st.textContent = T('api.checking');
    apiHealth(true).then(function (on) {
      var s = $('#apiSt'); if (s) s.textContent = apiStatusText();
      toast(on ? T('api.toastOn') : (API.reach ? T('api.toastNoKey') : T('api.toastFail')));
    });
  }

  function absUrl(p) {
    try {
      if (!p) return '';
      var u = new URL(p, location.href);
      return /^https?:$/.test(u.protocol) ? u.href : '';
    } catch (e) { return ''; }
  }

  /* 장면 데이터 → fal.ai 프롬프트 (장소·시간·장면 대사·연출 + 사용자 입력) */
  /* 캐스트별 영문 외형 설명 — 영상 모델에는 한국어 대사/자막을 절대 넣지 않습니다.
     (한국어 문장이 프롬프트에 들어가면 모델이 화면에 깨진 한글 자막을 그립니다.) */
  var CAST_LOOK = {
    seoyeon: 'a 24-year-old Korean woman, long dark hair, black leather trench coat, guarded eyes',
    harin: 'a 22-year-old Korean woman, wavy brown hair, oversized cream knit sweater, warm and bright',
    jiwoo: 'a 30-year-old Korean woman doctor, hair in a low bun, navy blazer over a white shirt, tired but composed',
    luna: 'a young Korean woman with silver-lavender hair, translucent raincoat, calm synthetic gaze',
    chaea: 'a young Korean woman in pale hanbok with long black hair, translucent sleeves, serene'
  };
  var NO_TEXT = 'ABSOLUTELY NO text anywhere in the frame: no Korean or English letters, no subtitles, no captions, no signs with words, no watermark, no logo, no UI, no timestamp. Clean cinematic footage only.';

  function visualOnly(t) {
    return String(t || '')
      .replace(/[가-힣ㄱ-ㅎㅏ-ㅣ]+/g, ' ')
      .replace(/[“”"『』]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function videoPromptOf(c, sc, extra) {
    var p = [];
    p.push('Cinematic single shot from an interactive Korean drama film, 16:9.');
    p.push('Character: ' + (CAST_LOOK[c.id] || 'a Korean woman') + '.');
    var vis = visualOnly(sc.vis || '');
    if (vis) p.push(vis);
    else p.push('Setting: a cinematic Korean drama location at night, practical lighting.');
    p.push('Slow subtle camera move, shallow depth of field, 35mm film grain, moody practical lighting, 24fps.');
    var ex = visualOnly(extra);
    if (ex) p.push('Additional visual direction: ' + ex + '.');
    p.push(NO_TEXT);
    return p.join(' ').replace(/\s+/g, ' ').trim().slice(0, 1300);
  }

  function genBoxHTML(tag) {
    return '<div class="shots"></div>' +
      '<div class="gt"><span class="spin"></span><span id="genTag">' + tag + '</span></div>' +
      '<div class="msg" id="genMsg"></div><div class="pbar"><i id="genBar"></i></div>';
  }
  function setGenMsg(t) { var m = $('#genMsg'); if (m) m.textContent = t; }
  function setGenBar(pct) { var b = $('#genBar'); if (b) b.style.width = Math.max(0, Math.min(100, pct)) + '%'; }
  function dropGenBox(ctx) { if (ctx && ctx.box && ctx.box.parentNode) ctx.box.parentNode.removeChild(ctx.box); }

  function startGen(kind) {
    if (genTimer || genBusy) return;
    var st = scBySid(UI.sid), c = byId(st.castId), p = playOfSid(st.sid), sc = st.sc.scenes[p.s];
    var pin = $('#promptIn');
    var host = $('#mediaHost'); if (!host) return;
    var box = document.createElement('div');
    box.className = 'genbox';
    box.innerHTML = genBoxHTML(kind === 'photo' ? 'IMAGE ENGINE · STILL' : (VIDEO_API_BASE ? 'AI VIDEO · FAL.AI' : 'VIDEO ENGINE · 5 SEC'));
    host.insertBefore(box, host.firstChild);
    var ctx = { kind: kind, c: c, sc: sc, prompt: pin ? pin.value.trim() : '', box: box };
    if (kind === 'video' && VIDEO_API_BASE) aiVideo(ctx);
    else fakeGen(ctx, kind === 'photo' ? 2300 : 3200);
  }

  /* 사전 제작 컷(또는 폴백) 생성 연출 — 기존 동작 유지 */
  function fakeGen(ctx, ms) {
    if (!ctx.box || !ctx.box.parentNode) {
      var host = $('#mediaHost'); if (!host) return;
      var box = document.createElement('div');
      box.className = 'genbox';
      ctx.box = box;
      box.innerHTML = genBoxHTML(ctx.kind === 'photo' ? 'IMAGE ENGINE · STILL' : 'VIDEO ENGINE · 5 SEC');
      host.insertBefore(box, host.firstChild);
    }
    var tag = $('#genTag');
    if (tag) tag.textContent = ctx.kind === 'photo' ? 'IMAGE ENGINE · STILL' : 'VIDEO ENGINE · 5 SEC';
    var msgs = ctx.kind === 'photo'
      ? [T('gen.read'), T('gen.angle'), T('gen.render'), T('gen.grade')]
      : [T('gen.motion'), T('gen.cut'), T('gen.stitch'), T('gen.encode')];
    var pct = 0, mi = 0;
    setGenMsg(msgs[0]);
    setGenBar(2);
    genTick = setInterval(function () {
      pct = Math.min(96, pct + 7 + Math.random() * 9);
      setGenBar(pct);
      var m = Math.floor(pct / 25); if (m !== mi && msgs[m]) { mi = m; setGenMsg(msgs[m]); }
    }, 320);
    genTimer = setTimeout(function () {
      clearInterval(genTick); genTick = null; genTimer = null;
      setGenBar(100);
      commitGen(ctx, null);
    }, ms);
  }

  /* 실제 AI 영상 생성 — 실패하면 사전 제작 컷으로 자연스럽게 넘어갑니다. */
  function aiVideo(ctx) {
    genBusy = true;
    var started = Date.now(), pct = 4, tick = null;
    setGenMsg(T('api.checking'));
    setGenBar(pct);
    tick = setInterval(function () { pct = Math.min(93, pct + 1.4); setGenBar(pct); }, 900);

    var stopTick = function () { if (tick) clearInterval(tick); tick = null; };
    var fallback = function (code) {
      stopTick(); genBusy = false;
      dropGenBox(ctx);
      var msg = code === 'not_configured' ? T('gen.fbNoKey')
        : code === 'rate_limited' ? T('gen.fbRate')
          : code === 'timeout' ? T('gen.fbTimeout')
            : T('gen.fbFail');
      toast(msg);
      fakeGen(ctx, 2600);
    };

    apiHealth().then(function (on) {
      if (!on) throw { code: 'not_configured' };
      setGenMsg(T('gen.request'));
      setGenBar(8);
      var payload = {
        prompt: videoPromptOf(ctx.c, ctx.sc, ctx.prompt),
        image_url: WEB ? absUrl(ctx.c.still) : '',
        duration: 5,
        scene: { n: ctx.sc.n, place: ctx.sc.place, time: ctx.sc.time, cast: ctx.c.id }
      };
      return apiJson('/api/generate-video', { method: 'POST', headers: apiHeaders(), body: JSON.stringify(payload) }, 12000);
    }).then(function (j) {
      if (!j || j.ok === false || !j.request_id) throw { code: (j && (j.error || j.message)) || 'submit_failed' };
      setGenMsg(T('gen.queued'));
      return pollVideo(j, started);
    }).then(function (video) {
      stopTick(); genBusy = false;
      setGenBar(100);
      commitGen(ctx, { videoUrl: video.url });
    }, function (err) {
      fallback((err && (err.code || err.message)) || 'error');
    });
  }

  function pollVideo(sub, startedAt) {
    var tries = 0;
    return new Promise(function (resolve, reject) {
      var loop = function () {
        var elapsed = Date.now() - (startedAt || Date.now());
        if (elapsed > 8 * 60 * 1000 || tries > 220) return reject({ code: 'timeout' });
        tries++;
        var qs = '?request_id=' + encodeURIComponent(sub.request_id) +
          (sub.status_url ? '&status_url=' + encodeURIComponent(sub.status_url) : '') +
          (sub.response_url ? '&response_url=' + encodeURIComponent(sub.response_url) : '');
        apiJson('/api/video-status' + qs, { method: 'GET', headers: apiHeaders() }, 12000).then(function (j) {
          if (!j || j.ok === false) {
            if (tries < 3) { setTimeout(loop, 4000); return; }
            return reject({ code: (j && j.error) || 'status_failed' });
          }
          if (j.status === 'COMPLETED' && j.video && j.video.url) return resolve(j.video);
          if (j.status === 'FAILED') return reject({ code: 'generation_failed' });
          var sec = Math.round(elapsed / 1000);
          if (j.status === 'IN_QUEUE') {
            var pos = typeof j.queue_position === 'number' ? j.queue_position : 0;
            setGenMsg(T('gen.queuePos', { p: pos + 1, s: sec }));
          } else {
            setGenMsg(T('gen.frames', { s: sec }));
          }
          setTimeout(loop, tries < 20 ? 3000 : 6000);
        }, function () {
          if (tries > 220) return reject({ code: 'timeout' });
          setTimeout(loop, 5000);
        });
      };
      loop();
    });
  }

  function commitGen(ctx, opt) {
    var c = ctx.c, sc = ctx.sc, kind = ctx.kind, prompt = ctx.prompt;
    var ai = !!(opt && opt.videoUrl);
    var base = kind === 'photo' ? sc.photo : sc.video;
    var key = 'xn.gen.' + c.id + '.' + sc.n;
    var stt = load(key, { photo: null, video: null });
    var item = {
      id: kind + '-' + c.id + '-' + sc.n,
      c: c.id, kind: kind,
      asset: kind === 'photo' ? c.still : (ai ? (absUrl(c.still) || c.clip) : c.clip),
      scene: sc.n,
      cap: prompt ? base.cap + ' — “' + prompt + '”' : base.cap,
      tags: promptTags(prompt, (base.tags || []).concat(ai ? [T('prompt.aiTag'), '#fal'] : [])),
      crop: base.crop || { x: '50%', y: '40%', z: 1 },
      prompt: prompt || '', at: todayLabel() + ' ' + nowHM(), src: 'scene', ver: 2,
      place: sc.place
    };
    if (ai) { item.videoUrl = opt.videoUrl; item.ai = true; }
    stt[kind] = item; save(key, stt);
    var added;
    if (ai) { if (collFind(item.id)) collRemove(item.id); added = collAdd(item); }
    else added = collAdd(item);
    dropGenBox(ctx);
    mediaHostRender(stt);
    toast(added ? (ai ? T('toast.aiDone') : T('toast.genDone')) : T('toast.already'));
  }

  /* ═════════════════ 음성 (미리 녹음된 여성 MP3 · Web Audio) ═════════════════
     모든 대화 문장은 assets/voice/*.mp3 로 캐스트별 고정 여성 목소리로 미리 녹음되어 있습니다.
     재생은 Web Audio를 써서, 첫 터치로 오디오가 열린 뒤에는 자동재생 정책에 막히지 않습니다.
     MP3가 없는 문장만 Web Speech(한국어 여성 음성 고정)로 읽습니다. */
  var AC = window.AudioContext || window.webkitAudioContext;
  var actx = null, audioUnlocked = false, bufCache = {}, bufPending = {}, bufOrder = [];
  var voiceQueue = [], voicePlaying = false, voiceToken = 0, voiceSrcNode = null;
  var pendingSoundVideos = [];
  /* 신경망 음성(Vercel /api/tts) — 사전 녹음 팩에 없는 대사, 즉 1:1 채팅의 모든 말풍선은
     서버에서 만든 신경망 보이스로 읽습니다. 같은 문장은 메모리 캐시로 재과금 없이 재생됩니다. */
  var TTS_CACHE_MAX = 26;
  var ttsCache = {}, ttsOrder = [], ttsPending = {};
  var ttsEl = null, ttsPrimed = false, ttsMeta = {};
  var SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAgD4AAAB9AAACABAAZGF0YQAAAAA='; 
  var VOICE_TUNE = {
    seoyeon: { rate: 0.92, pitch: 0.86 },
    harin: { rate: 1.06, pitch: 1.18 },
    jiwoo: { rate: 1.0, pitch: 1.0 },
    luna: { rate: 0.97, pitch: 1.06 },
    chaea: { rate: 0.9, pitch: 1.12 },
    seokju: { rate: 0.95, pitch: 0.72 }
  };
  function dbg(kind, obj) {
    try {
      var d = window.__XN_DEBUG = window.__XN_DEBUG || { voice: [], chat: [], video: [] };
      (d[kind] = d[kind] || []).push(obj);
    } catch (e) { }
  }

  function audioCtx() {
    if (!AC) return null;
    if (!actx) { try { actx = new AC(); } catch (e) { actx = null; } }
    return actx;
  }
  /* 첫 터치(클릭·키)에서 오디오를 열어 둡니다 — 이후 응답 음성이 자동으로 재생됩니다. */
  function unlockAudio() {
    var a = audioCtx();
    if (a) {
      if (a.state === 'suspended') { try { a.resume(); } catch (e) { } }
      if (!audioUnlocked) {
        audioUnlocked = true;
        try {
          var b = a.createBuffer(1, 1, 22050), s = a.createBufferSource();
          s.buffer = b; s.connect(a.destination); s.start(0);
        } catch (e) { }
      }
    }
    /* 신경망 음성은 <audio> 로 재생합니다. 첫 터치 때 무음 한 번을 재생해 두면
       (특히 iOS 사파리에서) 응답 뒤 자동 재생이 막히지 않습니다. */
    if (!ttsPrimed) {
      var el = ttsAudioEl();
      if (el) {
        ttsPrimed = true;
        try {
          el.src = SILENT_WAV;
          var p = el.play();
          if (p && p.catch) p.catch(function () { });
        } catch (e) { }
      }
    }
    flushPendingSound();
  }
  function ttsAudioEl() {
    if (ttsEl) return ttsEl;
    try {
      ttsEl = new Audio();
      ttsEl.preload = 'auto';
      ttsEl.setAttribute('playsinline', '');
      ttsEl.id = 'ttsAudio';
      /* iOS 사파리는 DOM에 붙지 않은 <audio> 재생을 막는 경우가 있어 화면 밖에 붙여 둡니다. */
      ttsEl.style.display = 'none';
      if (document.body) document.body.appendChild(ttsEl);
      /* 첫 소리가 난 순간을 기록합니다 — 요청 → 첫 음절까지의 실제 시간(TTFA) 측정용 */
      try {
        ttsEl.addEventListener('playing', function () {
          var lv = liveVoice;
          if (!lv || lv.firstAudioAt) return;
          lv.firstAudioAt = xnNow();
          var it = lv.items[lv.next] || {};
          dbg('voice', {
            cast: lv.c && lv.c.id, kind: 'ttfa',
            ms: Math.round(lv.firstAudioAt - lv.t0),
            sentence_index: lv.next, text: it.text || ''
          });
        });
      } catch (e) { }
    } catch (e) { ttsEl = null; }
    return ttsEl;
  }
  function ttsTarget() {
    /* 미니앱은 자체 백엔드(app.py)가 Vercel로 중계하고, 웹은 Vercel /api/tts를 바로 부릅니다.
       백엔드 주소가 비어 있는 웹 배포(GitHub Pages)에서는 정적 호스트로 POST 하지 않고 폴백합니다. */
    if (!WEB || typeof window.initialData !== 'undefined') return 'api/tts';
    return VIDEO_API_BASE ? VIDEO_API_BASE + '/api/tts' : '';
  }
  function ttsKeyOf(c, text) { return LANG + '\u0001' + c.id + '\u0001' + text; }
  function ttsRemember(key, obj) {
    ttsCache[key] = obj; ttsOrder.push(key);
    while (ttsOrder.length > TTS_CACHE_MAX) {
      var k = ttsOrder.shift();
      if (k === key) continue;
      var old = ttsCache[k]; delete ttsCache[k];
      if (old && old.url) { try { URL.revokeObjectURL(old.url); } catch (e) { } }
    }
  }
  /* 한 번 실패(5xx·네트워크)하면 짧게 기다렸다가 한 번만 더 시도합니다. */
  function ttsPost(init) {
    var target = ttsTarget();
    if (!target) return Promise.reject(new Error('no_backend'));
    return fetch(target, init).then(function (r) {
      if (r.ok) return r;
      return r.text().then(function (t) {
        var j = null;
        try { j = JSON.parse(t); } catch (e) { }
        var err = new Error('tts_' + r.status);
        err.status = r.status;
        err.detail = (j && (j.detail || j.error || j.fal_status)) || '';
        throw err;
      }, function () {
        var e2 = new Error('tts_' + r.status); e2.status = r.status; throw e2;
      });
    });
  }
  function ttsFetch(c, text) {
    var key = ttsKeyOf(c, text);
    if (ttsCache[key]) return Promise.resolve(ttsCache[key]);
    if (ttsPending[key]) return ttsPending[key];
    var init = { method: 'POST', headers: apiHeaders(), body: JSON.stringify({ cast: c.id, text: text, lang: LANG }) };
    var t0 = Date.now();
    var ctrl = null, timer = null;
    try {
      ctrl = new AbortController(); init.signal = ctrl.signal;
      timer = setTimeout(function () { try { ctrl.abort(); } catch (e) { } }, 26000);
    } catch (e) { }
    var clear = function () { if (timer) { clearTimeout(timer); timer = null; } };
    ttsPending[key] = ttsPost(init).catch(function (e) {
      if (e && e.message === 'no_backend') throw e;
      if (!e || !e.status || e.status >= 500 || e.name === 'AbortError') {
        return new Promise(function (res) { setTimeout(res, 800); }).then(function () { return ttsPost(init); });
      }
      throw e;
    }).then(function (r) {
      var voice = r.headers.get('x-tts-voice') || '';
      var model = r.headers.get('x-tts-model') || '';
      return r.blob().then(function (b) {
        if (!b || b.size < 900) throw new Error('tts_empty');
        var obj = { url: URL.createObjectURL(b), bytes: b.size, voice: voice, model: model, ms: Date.now() - t0 };
        ttsRemember(key, obj);
        ttsMeta[c.id] = { voice: voice, model: model };
        return obj;
      });
    });
    ttsPending[key] = ttsPending[key].then(function (o) { clear(); delete ttsPending[key]; return o; },
      function (e) {
        clear();
        delete ttsPending[key];
        dbg('voice', { cast: c.id, text: text, kind: 'neural_fail', error: String((e && e.message) || e), detail: (e && e.detail) || '' });
        throw e;
      });
    return ttsPending[key];
  }
  /* ── 실시간 스트리밍 음성 ─────────────────────────────────────────────
     AI 답변이 문장 단위로 도착하는 즉시, 그 문장만 /api/tts?stream=1 로 보내 첫 음절부터 재생합니다.
     서버가 fal 의 오디오 스트림을 그대로 흘려보내므로 완성 MP3(3~6초)를 기다리지 않습니다.
     - 첫 문장: <audio src=주소> 로 받는 즉시 재생(가장 빠름)
     - 다음 문장: 도착하자마자 미리 받아(blob) 끊김 없이 이어 재생, 같은 문장은 캐시로 재과금 없음 */
  var liveVoice = null;

  function xnNow() { return (window.performance && performance.now) ? performance.now() : Date.now(); }

  function ttsStreamUrl(c, text) {
    var t = ttsTarget();
    if (!t) return '';
    return t + '?cast=' + encodeURIComponent(c.id) + '&text=' + encodeURIComponent(text) + '&lang=' + encodeURIComponent(LANG) + '&stream=1';
  }

  /* lib/sentences.js 와 같은 규칙 — 문장부호 뒤 공백, 긴 덩어리는 쉼표/70자에서 자릅니다. */
  function xnCutAt(buf) {
    var END = '…。？！!?.', SOFT = ',、', CJK_END = '。？！';
    for (var i = 0; i < buf.length; i++) {
      var ch = buf.charAt(i), next = buf.charAt(i + 1);
      if (CJK_END.indexOf(ch) >= 0) return i + 1;
      if (END.indexOf(ch) >= 0) {
        if (next === ' ' || next === '\n') return i + 1;
        continue;
      }
      if (SOFT.indexOf(ch) >= 0 && i >= 44) return i + 1;
      if (i >= 70 && ch === ' ') return i + 1;
    }
    return -1;
  }
  function xnCleanSent(s) {
    s = String(s == null ? '' : s).trim();
    if (!s) return '';
    s = s.replace(/^[\s"'“”‘’「」『』]+/, '').replace(/[\s"'“”‘’「」『』]+$/, '');
    s = s.replace(/\*[^*\n]{1,60}\*/g, ' ');
    s = s.replace(/^[\s…]+/, function (m) { return /…/.test(m) ? '…' : ''; });
    s = s.replace(/\s{2,}/g, ' ').trim();
    if (!s || s === '…' || s === '.' || s === ',') return '';
    return s;
  }
  function xnSplitSentences(text) {
    var buf = String(text == null ? '' : text), out = [];
    for (;;) {
      var k = xnCutAt(buf);
      if (k < 0) break;
      var piece = buf.slice(0, k); buf = buf.slice(k);
      var s = xnCleanSent(piece);
      if (s) out.push(s);
    }
    var last = xnCleanSent(buf);
    if (last) out.push(last);
    return out;
  }

  function stopLiveVoice() {
    var lv = liveVoice;
    if (!lv) return;
    liveVoice = null;
    (lv.items || []).forEach(function (it) {
      if (it.ctrl) { try { it.ctrl.abort(); } catch (e) { } }
    });
  }

  function startLiveVoice(c, msgIdx, t0) {
    stopLiveVoice();
    liveVoice = { c: c, idx: msgIdx, items: [], next: 0, busy: false, t0: t0 || xnNow(), firstAudioAt: 0 };
  }

  /* 다음 문장 오디오를 미리 받아 둡니다(blob). 같은 문장은 캐시에 남겨 재클릭 시 즉시 재생. */
  function prefetchLive(it) {
    var c = it.c, text = it.text;
    var key = ttsKeyOf(c, text);
    if (ttsCache[key]) { it.blob = ttsCache[key].url; it.ready = true; return; }
    if (!it.url) return;
    var ctrl = null;
    try { ctrl = new AbortController(); it.ctrl = ctrl; } catch (e) { }
    it.promise = fetch(it.url, ctrl ? { signal: ctrl.signal } : {}).then(function (r) {
      if (!r.ok) throw new Error('tts_' + r.status);
      return r.blob();
    }).then(function (b) {
      if (!b || b.size < 900) throw new Error('tts_empty');
      it.blob = URL.createObjectURL(b);
      it.ready = true;
      ttsRemember(key, { url: it.blob, bytes: b.size, voice: '', model: 'stream', ms: 0 });
      return it;
    });
    it.promise.catch(function (e) {
      dbg('voice', { cast: c.id, text: text, kind: 'stream_prefetch_fail', error: String((e && e.message) || e) });
    });
  }

  /* 문장 하나 재생 — 끝나면 cb. 자동재생이 막히면 그 문장만 Web Speech 로 읽습니다. */
  function playLiveItem(it, cb) {
    var el = ttsAudioEl();
    var src = it.blob || it.url;
    if (!el || !src) { cb(); return; }
    var done = false;
    var end = function () { if (done) return; done = true; el.onended = null; el.onerror = null; cb(); };
    el.onended = end;
    el.onerror = function () {
      /* 스트림 주소 재생이 실패하면 받아 둔 blob 으로 한 번 더 시도합니다. */
      if (it.blob && it.blob !== src) {
        src = it.blob;
        el.onerror = end;
        try { el.src = it.blob; el.play(); } catch (e) { end(); }
        return;
      }
      end();
    };
    try { el.pause(); } catch (e) { }
    try { el.src = src; } catch (e) { end(); return; }
    var p = null;
    try { p = el.play(); } catch (e) { }
    if (p && p.catch) {
      p.catch(function () {
        if (done) return;
        dbg('voice', { cast: it.c.id, text: it.text, kind: 'stream_blocked' });
        webSay(it.c, it.text, null, end);
      });
    }
  }

  function livePump() {
    var lv = liveVoice;
    if (!lv || lv.busy) return;
    if (lv.next >= lv.items.length) return;   /* 아직 다음 문장이 오지 않음 */
    var it = lv.items[lv.next];
    lv.busy = true;
    lvCur = lv;
    markVoice(lv.idx == null ? null : lv.idx);
    var proceed = function () {
      if (liveVoice !== lv) return;
      lv.busy = false;
      lv.next++;
      if (lv.next >= lv.items.length) { markVoice(null); dbg('voice', { cast: lv.c && lv.c.id, kind: 'live_done', sentences: lv.items.length }); }
      livePump();
    };
    if (it.pack) return playPackLive(it, proceed);
    if (it.ready && it.blob) return playLiveItem(it, proceed);
    if (it.promise) {
      /* 미리 받아 둔 오디오를 기다리되, 너무 늦으면(서버 콜드스타트 등) 스트림 주소로 바로 재생합니다. */
      var decided = false;
      var decide = function () {
        if (decided || liveVoice !== lv) return;
        decided = true;
        playLiveItem(it, proceed);
      };
      var timer = setTimeout(decide, 900);
      it.promise.then(function () { if (decided) return; clearTimeout(timer); decide(); },
                      function () { if (decided) return; clearTimeout(timer); decide(); });
      return;
    }
    playLiveItem(it, proceed);
  }

  /* voicePack 캐스트(석주) — 문장이 사전 녹음 팩(실제 클로닝 목소리)에 있으면 그 팩 구간을 재생합니다.
     팩에 없는 문장(실시간 AI 답변 등)만 /api/tts 신경망 음성으로 넘어갑니다. */
  function playPackLive(it, cb) {
    var a = audioCtx();
    var done = false;
    var end = function () {
      if (done) return; done = true;
      dbg('voice', { cast: it.c.id, text: it.text, src: it.pack.p, start: +(it.pack.s || 0).toFixed(2), dur: +(it.pack.d || 0).toFixed(2), kind: 'mp3' });
      cb();
    };
    if (!a || !it.pack || !it.pack.p) { webSay(it.c, it.text, null, end); return; }
    if (a.state === 'suspended') { try { a.resume(); } catch (e) { } }
    loadBuf(it.pack.p).then(function (buf) {
      if (liveVoice !== lvCur) { cb(); return; }
      var src = a.createBufferSource();
      src.buffer = buf; src.connect(a.destination);
      voiceSrcNode = src;
      src.onended = end;
      try { src.start(0, it.pack.s || 0, it.pack.d || undefined); }
      catch (e) { try { src.start(0); } catch (e2) { end(); } }
    }, function () {
      /* 팩을 읽지 못하면 신경망 음성으로 폴백 */
      it.pack = null; it.url = ttsStreamUrl(it.c, it.text);
      if (!it.url) { webSay(it.c, it.text, null, cb); return; }
      playLiveItem(it, cb);
    });
  }
  var lvCur = null;

  /* 문장 하나를 큐에 넣고, 놀고 있으면 바로 재생을 시작합니다. */
  function pushLiveSentence(c, text, idx) {
    if (!liveVoice) startLiveVoice(c, idx);
    var lv = liveVoice;
    if (lv && idx != null) lv.idx = idx;
    var pk = c.voicePack ? voiceSrc(c, text) : null;
    var it = { c: c, text: text, url: pk ? '' : ttsStreamUrl(c, text), pack: pk || null };
    lv.items.push(it);
    /* 첫 문장은 브라우저가 스트림을 받는 즉시 재생하고, 그다음 문장부터 미리 받아 둡니다. */
    if (lv.items.length > 1 && !it.pack) prefetchLive(it);
    livePump();
  }

  function ttsMark(i, state) {
    if (i == null) return;
    $$('#thread .vb').forEach(function (b) {
      if (b.getAttribute('data-v') !== String(i)) return;
      if (state === 'load') { b.classList.add('load'); b.textContent = T('voice.ready'); }
      else { b.classList.remove('load'); b.textContent = T('voice.label'); }
    });
  }
  /* 신경망 음성 재생 — 먼저 스트리밍 주소로 바로 틀어 보고, 안 되면 완성본 경로로 폴백합니다. */
  function neuralSay(c, text, i, token, done) {
    ttsMark(i, 'load');
    var hit = ttsCache[ttsKeyOf(c, text)];
    if (hit && hit.url) {
      var el0 = ttsAudioEl();
      if (el0) { playSimple(c, text, i, token, done, hit.url); return; }
    }
    var url = ttsStreamUrl(c, text);
    var el = ttsAudioEl();
    if (!url || !el) { neuralSayBlob(c, text, i, token, done); return; }
    var settled = false;
    var fin = function (ok) {
      if (settled) return;
      settled = true;
      try { el.onended = null; el.onerror = null; } catch (e) { }
      ttsMark(i, 'done');
      if (!ok) { neuralSayBlob(c, text, i, token, done); return; }
      if (token === voiceToken && done) done();
    };
    el.onended = function () { fin(true); };
    el.onerror = function () { fin(false); };
    try { el.pause(); } catch (e) { }
    try { el.src = url; } catch (e) { fin(false); return; }
    dbg('voice', { cast: c.id, text: text, src: url, kind: 'neural_stream' });
    var p = null;
    try { p = el.play(); } catch (e) { }
    if (p && p.then) {
      p.then(function () { ttsMark(i, 'done'); }, function () {
        if (settled) return;
        settled = true;
        try { el.onended = null; el.onerror = null; } catch (e) { }
        ttsMark(i, 'done');
        dbg('voice', { cast: c.id, text: text, src: '', kind: 'webspeech' });
        webSay(c, text, i, done);
      });
    }
  }

  /* blob/캐시 주소 재생 */
  function playSimple(c, text, i, token, done, url) {
    var el = ttsAudioEl();
    if (!el) { ttsMark(i, 'done'); webSay(c, text, i, done); return; }
    var done2 = function () { ttsMark(i, 'done'); if (token === voiceToken && done) done(); };
    try { el.pause(); } catch (e) { }
    el.onended = done2;
    el.onerror = function () { ttsMark(i, 'done'); if (token === voiceToken && done) done(); };
    try { el.src = url; el.play(); } catch (e) { done2(); }
  }

  /* 완성본(한 번에 만든 MP3) 경로 — 스트리밍이 안 되는 환경의 폴백 */
  function neuralSayBlob(c, text, i, token, done) {
    ttsMark(i, 'load');
    ttsFetch(c, text).then(function (o) {
      if (token !== voiceToken) { ttsMark(i, 'done'); return; }
      var el = ttsAudioEl();
      if (!el) { ttsMark(i, 'done'); webSay(c, text, i, done); return; }
      var a = audioCtx();
      if (a && a.state === 'suspended') { try { a.resume(); } catch (e) { } }
      try { el.pause(); } catch (e) { }
      el.onended = function () { ttsMark(i, 'done'); if (done) done(); };
      el.onerror = function () { ttsMark(i, 'done'); if (done) done(); };
      el.src = o.url;
      dbg('voice', { cast: c.id, text: text, src: o.url, kind: 'neural', voice: o.voice, model: o.model, bytes: o.bytes, ms: o.ms });
      var p = null;
      try { p = el.play(); } catch (e) { }
      /* 재생이 시작되면 버튼 라벨을 되돌립니다(.on 표시는 markVoice가 담당). */
      if (p && p.then) {
        p.then(function () { ttsMark(i, 'done'); }, function () { ttsMark(i, 'done'); webSay(c, text, i, done); });
      } else {
        ttsMark(i, 'done');
      }
    }, function () {
      if (token !== voiceToken) { ttsMark(i, 'done'); return; }
      ttsMark(i, 'done');
      dbg('voice', { cast: c.id, text: text, src: '', kind: 'webspeech' });
      webSay(c, text, i, done);
    });
  }
  function voiceSrc(c, text) {
    /* 외국어(en·ja·zh·vi)로 보는 중에는 그 언어 전용 팩(석주)을 먼저 찾습니다.
       없으면 기존 한국어 팩(다른 캐스트 시나리오용)을 그대로 봅니다. */
    var all = window.XN_VOICES || {};
    var m = (LANG !== 'ko' && all[c.id + ':' + LANG]) ? all[c.id + ':' + LANG] : (all[c.id] || {});
    return m[text] || (c.voices && c.voices[text]) || null;
  }
  function loadBuf(url) {
    if (bufCache[url]) return Promise.resolve(bufCache[url]);
    if (bufPending[url]) return bufPending[url];
    var a = audioCtx();
    if (!a) return Promise.reject(new Error('no_audio_ctx'));
    bufPending[url] = fetch(url, { cache: 'force-cache' }).then(function (r) {
      if (!r.ok) throw new Error('http_' + r.status);
      return r.arrayBuffer();
    }).then(function (ab) {
      return new Promise(function (res, rej) {
        var p = a.decodeAudioData(ab, res, rej);
        if (p && p.then) p.then(res, rej);
      });
    }).then(function (buf) {
      bufCache[url] = buf;
      bufOrder.push(url);
      while (bufOrder.length > 2) { var old = bufOrder.shift(); if (old !== url) delete bufCache[old]; }
      delete bufPending[url];
      return buf;
    }, function (e) { delete bufPending[url]; throw e; });
    return bufPending[url];
  }

  var voiceList = [];
  function refreshVoices() {
    try { voiceList = window.speechSynthesis ? window.speechSynthesis.getVoices() : []; } catch (e) { voiceList = []; }
  }
  var WS_LANG = { ko: 'ko-KR', en: 'en-US', ja: 'ja-JP', zh: 'zh-CN', vi: 'vi-VN' };
  var WS_PREF = { ko: /female|여성|Heami|Yuna|Sora|SunHi|Google/i, en: /female|Samantha|Jenny|Aria|Google|Natural/i, ja: /female|Kyoko|Nanami|Google|Natural/i, zh: /female|Tingting|Xiaoxiao|Google|Natural/i, vi: /female|Hoai|Google|Natural/i };
  function wsVoiceFor(lang) {
    if (!voiceList.length) refreshVoices();
    var L = lang || LANG;
    var pre = { ko: 'ko', en: 'en', ja: 'ja', zh: 'zh', vi: 'vi' }[L] || L;
    var list = voiceList.filter(function (v) { return new RegExp('^' + pre, 'i').test(v.lang || ''); });
    if (!list.length) return null;
    var pref = list.filter(function (v) { return (WS_PREF[L] || WS_PREF.ko).test(v.name || ''); });
    return pref[0] || list[0];
  }
  function koFemale() { return wsVoiceFor('ko'); }
  function stopVoice() {
    voiceToken++;
    voiceQueue = [];
    voicePlaying = false;
    stopLiveVoice();
    if (voiceSrcNode) { try { voiceSrcNode.onended = null; voiceSrcNode.stop(0); } catch (e) { } voiceSrcNode = null; }
    if (ttsEl) { try { ttsEl.onended = null; ttsEl.onerror = null; ttsEl.pause(); ttsEl.currentTime = 0; } catch (e) { } }
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { }
    markVoice(null);
  }
  function markVoice(i) {
    $$('#thread .vb').forEach(function (b) {
      var on = i != null && b.getAttribute('data-v') === String(i);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  /* MP3가 없을 때만 쓰는 Web Speech 폴백 — 지금 언어에 맞는 음성을 고정합니다(한국어면 한국어 여성 음성). */
  function webSay(c, text, i, done) {
    if (!window.speechSynthesis) { toast(T('voice.noSynth')); if (done) done(); return; }
    var clean = String(text).replace(/[“”"]/g, '').replace(/…/g, ', ').trim();
    var u = new SpeechSynthesisUtterance(clean);
    var v = wsVoiceFor(LANG); if (v) u.voice = v;
    u.lang = WS_LANG[LANG] || 'ko-KR';
    var tune = VOICE_TUNE[c.id] || { rate: 1, pitch: 1 };
    u.rate = tune.rate; u.pitch = (LANG === 'ko') ? tune.pitch : 1;
    u.onstart = function () { markVoice(i); };
    u.onend = function () { markVoice(null); if (done) done(); };
    u.onerror = function () { markVoice(null); if (done) done(); };
    try { window.speechSynthesis.speak(u); } catch (e) { if (done) done(); }
  }
  function playQueue(token) {
    if (token !== voiceToken) return;
    var job = voiceQueue.shift();
    if (!job) { voicePlaying = false; markVoice(null); return; }
    markVoice(job.idx);
    /* 1:1 채팅처럼 사전 녹음 팩을 쓰지 않는 대사는 신경망 음성(/api/tts)으로 재생합니다. */
    if (job.kind === 'neural') {
      neuralSay(job.c, job.text, job.idx, token, function () { if (token === voiceToken) playQueue(token); });
      return;
    }
    var a = audioCtx();
    if (!a || !job.url) { dbg('voice', { cast: job.c.id, text: job.text, src: '', kind: 'webspeech' }); webSay(job.c, job.text, job.idx, function () { playQueue(token); }); return; }
    if (a.state === 'suspended') { try { a.resume(); } catch (e) { } }
    loadBuf(job.url).then(function (buf) {
      if (token !== voiceToken) return;
      var src = a.createBufferSource();
      src.buffer = buf; src.connect(a.destination);
      voiceSrcNode = src;
      src.onended = function () { if (token !== voiceToken) return; voiceSrcNode = null; playQueue(token); };
      try { src.start(0, job.start || 0, job.dur || undefined); } catch (e) { src.start(0); }
      dbg('voice', { cast: job.c.id, text: job.text, src: job.url, start: +(job.start || 0).toFixed(2), dur: +(job.dur || 0).toFixed(2), kind: 'mp3' });
    }, function () {
      if (token !== voiceToken) return;
      dbg('voice', { cast: job.c.id, text: job.text, src: job.url || '', kind: 'webspeech' });
      webSay(job.c, job.text, job.idx, function () { if (token === voiceToken) playQueue(token); });
    });
  }
  /* 문장 배열을 순서대로 읽습니다. append=true면 재생 중인 큐 뒤에 이어 붙입니다. */
  function speak(c, lines, idxs, append, forceNeural) {
    unlockAudio();
    if (!append) stopVoice();
    var token = voiceToken;
    for (var k = 0; k < lines.length; k++) {
      var text = lines[k]; if (!text) continue;
      /* voicePack 캐스트(석주)는 사전 녹음한 실제 클로닝 팩을 먼저 재생합니다. 기존 5인은 그대로 신경망 음성. */
      var ent = (forceNeural && !c.voicePack) ? null : voiceSrc(c, text);
      var url = ent && ent.p ? ent.p : ent;
      voiceQueue.push({
        c: c, text: text, url: url, kind: ent ? 'mp3' : 'neural',
        start: (ent && ent.s) || 0, dur: (ent && ent.d) || 0,
        idx: idxs ? idxs[k] : null
      });
    }
    if (!voicePlaying && voiceQueue.length) { voicePlaying = true; playQueue(token); }
  }
  function speakLine(c, text, i) { speak(c, [text], [i], false); }

  /* ═════════════════ chat ═════════════════ */
  var HEY = {
    ko: { seoyeon: '형사님', harin: '선배', jiwoo: '선생님', luna: '손님', chaea: '공자님', seokju: '작가님' },
    en: { seoyeon: 'Detective', harin: 'Sunbae', jiwoo: 'Doctor', luna: 'Customer', chaea: 'Scholar', seokju: 'Writer' },
    ja: { seoyeon: '刑事さん', harin: '先輩', jiwoo: '先生', luna: '客', chaea: '公子', seokju: '作家さん' },
    zh: { seoyeon: '刑警先生', harin: '前辈', jiwoo: '老师', luna: '客人', chaea: '公子', seokju: '编剧' },
    vi: { seoyeon: 'anh cảnh sát', harin: 'tiền bối', jiwoo: 'bác sĩ', luna: 'khách', chaea: 'công tử', seokju: 'nhà biên kịch' }
  };
  function heyOf(c) { var m = HEY[LANG] || HEY.ko; return m[c.id] || c.name; }
  function plusOf(c) { return (XND.chatplus || {})[c.id] || { ask: [], short: [], sad: [], happy: [], angry: [], bridge: [], question: [], name: [], topic: [], bye: [], hi: [] }; }

  function renderChat() {
    var c = cur(), st = chatOf(c);
    if (!st.m.length) {
      c.chat.greeting.forEach(function (t) {
        st.m.push({ r: 'her', t: t, ts: nowHM() });
      });
      save(chatKey(c), st);
    }
    var pn = photosOf(c).length;
    var bubbles = st.m.map(function (m, i) {
      if (m.img) {
        return '<div class="msg pic"><div class="av2"><img src="' + c.portrait + '" alt=""></div>' +
          '<div class="bub"><img src="' + m.img + '" alt=""><div class="cap">' + esc(m.cap || '') + '</div></div></div>';
      }
      if (m.r === 'me') return '<div class="msg me"><div class="bub">' + esc(m.t) + '<span class="t">' + esc(m.ts || '') + '</span></div></div>';
      return '<div class="msg"><div class="av2"><img src="' + c.portrait + '" alt=""></div>' +
        '<div class="bub">' + esc(m.t) + '<span class="t">' + esc(m.ts || '') + '</span>' +
        '<button class="vb" data-v="' + i + '" aria-pressed="false" title="' + esc(T('voice.title')) + '">' + esc(T('voice.label')) + '</button></div></div>';
    }).join('');

    var plus = plusOf(c);
    var ctx = st.ctx || {};
    var chips = c.chat.sug.slice();
    if (ctx.lastTopic != null && c.chat.rules[ctx.lastTopic]) {
      var cl = [T('chat.talkAbout'), c.chat.sug[0], T('chat.whatNow')];
      chips = cl.filter(function (x, j) { return cl.indexOf(x) === j; }).slice(0, 3);
    }

    $('#view-chat').innerHTML =
      '<div class="chattop">' +
        '<button class="mini-b" id="chatGalA" aria-label="' + esc(T('chat.photoAria', { name: c.name })) + '"><img class="mini" src="' + c.portrait + '" alt=""></button>' +
        '<div class="who"><b>' + esc(c.name) + (LANG === 'ko' ? ', ' : ' · ') + c.age + '</b><span>' + esc(T('chat.sub', { genre: c.genre, n: pn })) + '</span></div>' +
        '<div class="acts">' +
          '<button class="iconbtn vtg' + (VOICE_ON ? ' on' : '') + '" id="voiceTg" aria-pressed="' + (VOICE_ON ? 'true' : 'false') + '" title="' + esc(T('chat.voiceTitle')) + '">' + (VOICE_ON ? '🔊' : '🔇') + '</button>' +
          '<button class="iconbtn" id="chatGal" title="' + esc(T('chat.galTitle', { n: pn })) + '">🖼</button>' +
          '<button class="iconbtn" id="chatPlay" title="' + esc(T('chat.scTitle')) + '">🎭</button>' +
          '<button class="iconbtn" id="chatCam" title="' + esc(T('chat.photoTitle')) + '">📸</button>' +
        '</div></div>' +
      (VOICE_ON
        ? '<div class="vbar">' + T('chat.vbarOn') + '</div>'
        : '<div class="vbar off">' + T('chat.vbarOff') + '</div>') +
      '<div class="thread" id="thread"><div class="daymark">' + esc(T('chat.daymark', { date: todayLabel() })) + '</div>' + bubbles + '</div>' +
      '<div class="sugs" id="sugs">' + chips.map(function (s) { return '<button class="sug">' + esc(s) + '</button>'; }).join('') + '</div>' +
      '<div class="composer"><input id="chatIn" type="text" maxlength="200" placeholder="' + esc(T('chat.placeholder', { name: c.name })) + '"><button class="shot" id="chatShot">📸</button><button class="send" id="chatSend">↑</button></div>';

    $('#chatPlay').onclick = function () { openPlay(mainSid(c)); };
    $('#chatCam').onclick = function () { requestPhoto(); };
    $('#chatShot').onclick = function () { requestPhoto(); };
    $('#chatGal').onclick = function () { openGal(c.id, 0); };
    $('#chatGalA').onclick = function () { openCast(c.id, 0); };
    $('#voiceTg').onclick = function () {
      VOICE_ON = !VOICE_ON; save('xn.voice', VOICE_ON);
      if (!VOICE_ON) stopVoice();
      renderChat();
      toast(VOICE_ON ? T('toast.voiceOn') : T('toast.voiceOff'));
    };
    $('#chatSend').onclick = sendChat;
    $('#chatIn').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); sendChat(); } });
    $$('#sugs .sug').forEach(function (b) {
      b.onclick = function () { $('#chatIn').value = b.textContent; sendChat(); };
    });
    $$('#thread .vb').forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        var i = parseInt(b.getAttribute('data-v'), 10);
        var m = st.m[i]; if (!m) return;
        if (b.classList.contains('on')) { stopVoice(); return; }
        speak(c, [m.t], [i], false, true);
      };
    });
    var last = st.m[st.m.length - 1];
    scrollThread();
    return { st: st, last: last };
  }

  function scrollThread() {
    setTimeout(function () { try { window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }); } catch (e) { } }, 60);
  }

  function pushMsg(c, m) {
    var st = chatOf(c);
    m.ts = m.ts || nowHM();
    st.m.push(m);
    if (st.m.length > 200) st.m = st.m.slice(-200);
    save(chatKey(c), st);
    return st.m.length - 1;
  }

  function typing(on) {
    var t = $('#thread'); if (!t) return;
    var el = $('#typing');
    if (on) {
      if (el && el.parentNode) return;
      el = document.createElement('div'); el.id = 'typing'; el.className = 'msg';
      el.innerHTML = '<div class="av2"><img src="' + cur().portrait + '" alt=""></div><div class="bub typing" role="status" aria-label="' + esc(T('chat.typing')) + '"><span class="tt">' + esc(T('chat.typing')) + '…</span><i></i><i></i><i></i></div>';
      t.appendChild(el); scrollThread();
    } else if (el && el.parentNode) { el.parentNode.removeChild(el); }
  }

  /* ── 대화 엔진 v2 ─────────────────────────────────────────────
     키워드 주제 · 감정 · 질문 · 짧은 대답 · 호칭 · 맥락(직전 주제/질문)을 함께 보고
     1~2개의 말풍선을 고릅니다. 최근에 쓴 문장은 다시 쓰지 않고(중복 방지),
     대화가 끊기지 않도록 되묻기 질문을 자연스럽게 섞습니다. */
  var EMOTION_RES = {
    sad: /(슬프|슬퍼|우울|외로|힘들|지쳐|지친|피곤|속상|불안|무서|걱정|아파|아프|눈물|포기|그만두|sad|tired|lonely|depress|hard|hurt|안 잡|つら|疲|寂|悲|难过|累|孤独|buồn|mệt|cô đơn)/i,
    happy: /(기뻐|기쁘|행복|신나|즐거|웃겨|좋은 일|잘 됐|성공|합격|뿌듯|설레|칭찬|happy|great|good news|excited|glad|fun|嬉し|楽しい|幸せ|うれし|开心|高兴|太好了|幸福|vui|hạnh phúc|tốt quá)/i,
    angry: /(화나|화가|짜증|빡치|열받|싫어|미워|억울|분해|angry|annoy|furious|hate|mad|怒|腹立|むかつ|生气|烦|讨厌|tức|giận|ghét)/i
  };
  var SHORT_RE = /^(응|어|아|음|흠|네|넵|예|그래|그래요|ㅇㅇ|ㅋㅋ|ㅎㅎ|아니|아니요|몰라|좋아|싫어|맞아|글쎄|뭐|왜|헐|ok|okay|yes|no|yeah|sure|hmm|mm|lol|うん|はい|え|いや|そう|嗯|是|不是|好|không|ừ|vâng|thôi)+$/i;
  var TALK_RE = /(아까|방금|그 얘기|그얘기|그거|그건|전에 말한|조금 전|earlier|before|that thing|you said|さっき|この前|그 말|刚才|之前|nãy|lúc nãy|vừa nói)/i;
  /* 1:1 채팅에서 사진을 보내 달라는 말 — 언어별 */
  var PHOTO_RE = /(사진|모습|보여|얼굴|셀카|photo|picture|pic|selfie|look like|写真|見せて|사진|照片|发张|看看你|ảnh|hình|gửi ảnh)/i;

  function isQuestion(t) {
    var s = String(t).trim();
    if (/[?？¿]/.test(s)) return true;
    if (/(\b(what|why|how|when|where|who|which|do you|did you|are you|can you|will you|could you|would you)\b|か？|ですか|ますか|吗|呢|什么|为什么|怎么|哪儿|谁|không\?|gì|sao|đâu|ai)\s*$/i.test(s)) return true;
    var core = s.replace(/[\s.!~ㅋㅎ]+$/, '').replace(/(요|까|죠|니|냐|래|지|오)\s*$/, '');
    return /(뭐|무슨|왜|어떻게|어때|언제|어디|누구|몇|맞|있|없|할래|줄래|싶|줄 수|할 수|인가|일까|건가)$/.test(core) ||
      /^(뭐|왜|어디|언제|누구)/.test(core);
  }
  function topicOf(c, text) {
    var t = String(text).toLowerCase().replace(/\s+/g, '');
    var best = -1, bestScore = 0;
    c.chat.rules.forEach(function (r, i) {
      var score = 0;
      r.kw.forEach(function (k) {
        var kk = String(k).toLowerCase().replace(/\s+/g, '');
        if (kk && t.indexOf(kk) !== -1) score += Math.min(3, kk.length / 2 + 0.5);
      });
      if (score > bestScore) { bestScore = score; best = i; }
    });
    return best;
  }
  function freshPick(ctx, pool, gap) {
    if (!pool || !pool.length) return null;
    var used = ctx.used || {};
    var turn = ctx.turn || 0;
    gap = gap || 24;
    var fresh = pool.filter(function (l) { return (turn - (used[l] == null ? -999 : used[l])) > gap; });
    var arr = fresh.length ? fresh : pool;
    if (arr.length > 3 && Math.random() < 0.65) {
      var sorted = arr.slice().sort(function (a, b) { return (used[a] == null ? -999 : used[a]) - (used[b] == null ? -999 : used[b]); });
      arr = sorted.slice(0, 3);
    }
    var line = arr[Math.floor(Math.random() * arr.length)];
    ctx.used = used; used[line] = turn;
    return line;
  }
  function composeReply(c, text, st) {
    var plus = plusOf(c);
    var ctx = st.ctx = st.ctx || { turn: 0, used: {}, lastTopic: null, lastAskTurn: null, lastMood: null };
    ctx.turn = (ctx.turn || 0) + 1;
    var t = String(text);
    var q = isQuestion(t);
    var short = t.replace(/\s/g, '').length <= 4 || SHORT_RE.test(t.replace(/[\s.!~ㅋㅎ]/g, ''));
    var mood = null;
    for (var k in EMOTION_RES) if (EMOTION_RES[k].test(t)) { mood = k; break; }
    var topic = topicOf(c, t);
    var callRe = new RegExp('^\\s*(' + c.name + '|' + heyOf(c) + ')(아|야|님)?\\s*[,.!~?！]*\\s*$', 'i');
    var nameHit = callRe.test(t);
    var talk = TALK_RE.test(t);

    var pool = null, kind = 'generic';
    var bye = /(잘 자|잘자|자러|굿나잇|good ?night|이제 잘|낮에 봐|내일 봐|바이|안녕히|잘 쉬|goodnight|good night|see you|bye|おやすみ|また明日|さよなら|おやす|晚安|再见|明天见|ngủ ngon|tạm biệt|mai gặp)/i.test(t);
    var hi = !bye && /(^|\s)(안녕|하이|ㅎㅇ|반가|왔어|왔어요|출근|퇴근|hi|hello|hey|good morning|good evening|こんにちは|こんばんは|おはよう|你好|早|晚上好|chào|xin chào)/i.test(t);
    if (bye && plus.bye && plus.bye.length) { pool = plus.bye; kind = 'bye'; }
    else if (hi && plus.hi && plus.hi.length) { pool = plus.hi; kind = 'hi'; }
    else if (nameHit && plus.name.length) { pool = plus.name; kind = 'name'; }
    else if (talk && ctx.lastTopic != null && plus.bridge.length && Math.random() < 0.75) { pool = plus.bridge; kind = 'bridge'; }
    else if (mood && plus[mood] && plus[mood].length) { pool = plus[mood]; kind = mood; }
    else if (topic >= 0) {
      var base = c.chat.rules[topic].r.slice();
      if (plus.topic && plus.topic[topic]) base.push(plus.topic[topic]);
      pool = base; kind = 'topic' + topic;
    }
    else if (q && plus.question.length) { pool = plus.question; kind = 'question'; }
    else if (short && plus.short.length) { pool = plus.short; kind = 'short'; }
    else { pool = c.chat.generic; kind = 'generic'; }

    var main = freshPick(ctx, pool);
    var lines = [main];

    var gap = ctx.lastAskTurn == null ? 9 : (ctx.turn - ctx.lastAskTurn);
    var wantAsk = !/[\?？]\s*$/.test(main || '') && gap >= 2 && (q || short || mood === 'sad' ? Math.random() < 0.75 : Math.random() < 0.45);
    if (wantAsk && plus.ask.length) {
      var ask = freshPick(ctx, plus.ask);
      if (ask && ask !== main) { lines.push(ask); ctx.lastAskTurn = ctx.turn; }
    }
    if (topic >= 0 && topic !== ctx.lastTopic) ctx.lastTopic = topic;
    else if (topic >= 0) ctx.lastTopic = topic;
    if (mood) ctx.lastMood = mood;
    if (ctx.turn > 500) { ctx.turn = 1; ctx.used = {}; }
    dbg('chat', { cast: c.id, user: t, lines: lines, kind: kind, mood: mood, topic: topic, turn: ctx.turn });
    return { lines: lines, kind: kind };
  }

  function herSay(c, line, autoplay, appendVoice) {
    var i = pushMsg(c, { r: 'her', t: line });
    renderChat();
    if (autoplay && VOICE_ON) speak(c, [line], [i], !!appendVoice, true);
    var i3 = $('#chatIn'); if (i3) i3.focus();
    return i;
  }

  /* ── 실시간 AI 일상대화 (Vercel /api/chat → fal.ai openrouter/router) ──
     이전 대화(history)를 함께 보내 문맥을 기억하게 하고, 응답이 오면 말풍선 + 음성(Web Speech)으로 읽어 줍니다.
     백엔드가 없거나 응답이 실패하면 아래 scriptedReply(기존 대사 엔진)로 자연스럽게 폴백합니다. */
  var chatSeq = 0;
  var CHAT_AI_TIMEOUT = 26000;

  /* 대화 문맥 — 지금 언어와 다른 문자(예: 다른 언어 세션)로 된 말풍선은 문맥에서 뺍니다.
     모델이 그 언어로 답해 버리는 것을 막기 위해서입니다. */
  function chatHistoryOf(st, maxN) {
    var arr = (st && st.m) || [];
    var out = [];
    for (var i = arr.length - 1; i >= 0 && out.length < (maxN || 14); i--) {
      var m = arr[i];
      if (!m || m.img || !m.t) continue;
      if (isWrongLang(String(m.t), LANG)) continue;
      out.unshift({ role: m.r === 'me' ? 'user' : 'assistant', content: String(m.t).slice(0, 350) });
    }
    return out;
  }

  function chatAi(c, message, history) {
    var init = {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({ cast: c.id, message: message, history: history, lang: LANG })
    };
    /* 미니앱은 페이지가 네트워크에서 차단되어 있어 자체 백엔드(app.py) api/chat으로 중계하고,
       웹(Vercel·GitHub Pages)에서는 Vercel /api/chat을 바로 부릅니다. */
    var p;
    if (!WEB || typeof window.initialData !== 'undefined') p = jsonFetchUrl('api/chat', init, CHAT_AI_TIMEOUT);
    else if (!VIDEO_API_BASE) return Promise.reject(new Error('no_backend'));
    else p = jsonFetchUrl(VIDEO_API_BASE + '/api/chat', init, CHAT_AI_TIMEOUT);
    return p.then(function (j) {
      if (!j || j.ok !== true || !j.reply || typeof j.reply !== 'string') {
        var e = new Error((j && j.error) || 'ai_failed');
        e.status = j && j.__http;
        throw e;
      }
      return { reply: String(j.reply).trim(), model: j.model || '', usage: j.usage || null };
    });
  }

  /* AI 응답을 받지 못했을 때의 폴백 — 기존 규칙 기반 대화 엔진(v2) */
  function scriptedReply(c, txt, seq) {
    var st = chatOf(c);
    var reply = composeReply(c, txt, st);
    save(chatKey(c), st);
    typing(true);
    clearTimeout(chatTimer);
    var base = 700 + Math.min(1300, txt.length * 45);
    chatTimer = setTimeout(function () {
      if (seq !== chatSeq) return;
      typing(false);
      herSay(c, reply.lines[0], true, false);
      if (reply.lines[1]) {
        typing(true);
        clearTimeout(chatTimer);
        chatTimer = setTimeout(function () {
          if (seq !== chatSeq) return;
          typing(false);
          herSay(c, reply.lines[1], true, true);
        }, 850 + Math.random() * 650);
      }
    }, base);
  }

  /* ── 스트리밍 대화: 문장이 도착하는 즉시 말풍선 + 음성 ───────────────────
     서버(/api/chat?stream=1)가 LLM 토큰을 받아 문장 단위로 흘려보내면, 첫 문장이 오는 즉시
     그 문장만 /api/tts?stream=1 로 보내 첫 음절부터 재생합니다(문장 단위 파이프라이닝).
     스트리밍이 막힌 백엔드(미니앱 중계·구버전)는 JSON 답을 문장으로 나눠 같은 방식으로 재생합니다. */
  function chatStreamUrl() {
    if (!WEB || typeof window.initialData !== 'undefined') return 'api/chat';
    return VIDEO_API_BASE ? VIDEO_API_BASE + '/api/chat' : '';
  }

  function chatStream(c, message, history, cb) {
    var url = chatStreamUrl();
    if (!url) return Promise.reject(new Error('no_backend'));
    var init = {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({ cast: c.id, message: message, history: history, lang: LANG, stream: 1 })
    };
    init.headers['Accept'] = 'text/event-stream, application/json';
    var ctrl = null, timer = null;
    var clear = function () { if (timer) { clearTimeout(timer); timer = null; } };
    try {
      ctrl = new AbortController(); init.signal = ctrl.signal;
      timer = setTimeout(function () { try { ctrl.abort(); } catch (e) { } }, CHAT_AI_TIMEOUT);
    } catch (e) { }

    var ended = false;
    function handle(j) {
      if (ended || !j) return;
      if (j.type === 's' && j.t) { cb.onSentence(String(j.t), typeof j.i === 'number' ? j.i : null); return; }
      if (j.type === 'e') { ended = true; cb.onDone(String(j.reply || ''), j); return; }
      if (j.type === 'err') {
        ended = true;
        var e = new Error(j.error || 'llm_failed');
        e.status = j.fal_status; e.detail = j.detail || '';
        cb.onError(e);
      }
    }

    return fetch(url, init).then(function (r) {
      if (!r.ok) {
        var err = new Error('chat_' + r.status);
        err.status = r.status;
        throw err;
      }
      var ct = String(r.headers.get('content-type') || '');
      if (ct.indexOf('text/event-stream') < 0) {
        /* 미니앱 중계나 구 백엔드가 JSON 으로 답한 경우 */
        return r.json().then(function (j) {
          if (!j || j.ok !== true || !j.reply) {
            var e2 = new Error((j && j.error) || 'ai_failed');
            e2.status = j && j.__http;
            throw e2;
          }
          var sens = (j.sentences && j.sentences.length) ? j.sentences : xnSplitSentences(j.reply);
          sens.forEach(function (s, i) { if (!ended) cb.onSentence(s, i); });
          if (!ended) { ended = true; cb.onDone(String(j.reply), j); }
        });
      }
      var reader = null;
      try { reader = (r.body && r.body.getReader) ? r.body.getReader() : null; } catch (e) { reader = null; }
      if (!reader) {
        return r.text().then(function (t) {
          String(t).split('\n').forEach(function (line) {
            line = line.trim();
            if (line.indexOf('data:') !== 0) return;
            var p = line.slice(5).trim(); if (!p) return;
            var j = null; try { j = JSON.parse(p); } catch (e) { return; }
            handle(j);
          });
          if (!ended) { ended = true; cb.onError(new Error('stream_incomplete')); }
        });
      }
      var dec = new TextDecoder();
      var buf = '';
      function pump() {
        if (ended) return Promise.resolve();
        return reader.read().then(function (res) {
          if (ended) { try { reader.cancel(); } catch (e) { } return; }
          if (res.done) {
            if (!ended) { ended = true; cb.onError(new Error('stream_incomplete')); }
            return;
          }
          buf += dec.decode(res.value, { stream: true });
          var nl;
          while ((nl = buf.indexOf('\n')) >= 0) {
            var line = buf.slice(0, nl).trim();
            buf = buf.slice(nl + 1);
            if (line.indexOf('data:') !== 0) continue;
            var p = line.slice(5).trim(); if (!p) continue;
            var j = null; try { j = JSON.parse(p); } catch (e) { continue; }
            handle(j);
            if (ended) return;
          }
          return pump();
        });
      }
      return pump();
    }).then(function () { clear(); }, function (e) { clear(); throw e; });
  }

  function sendChat() {
    var inp = $('#chatIn'); if (!inp) return;
    var txt = inp.value.trim(); if (!txt) return;
    var c = cur();
    stopVoice();
    if (PHOTO_RE.test(txt)) { inp.value = ''; pushMsg(c, { r: 'me', t: txt }); renderChat(); requestPhoto(true); return; }
    inp.value = '';
    var st0 = chatOf(c);
    var history = chatHistoryOf(st0, 14);
    pushMsg(c, { r: 'me', t: txt });
    renderChat();
    var i2 = $('#chatIn'); if (i2) i2.focus();
    typing(true);
    clearTimeout(chatTimer);
    var seq = ++chatSeq;
    var t0 = xnNow();
    var acc = '', msgIdx = -1, done = false, firstAt = 0, ttsAt = 0;

    function addSentence(text, n) {
      if (seq !== chatSeq || done || !text) return;
      /* 현재 언어와 다른 문자로 온 문장은 말풍선으로 내보내지 않습니다. */
      if (!scriptOK(String(text), LANG)) {
        dbg('chat', { cast: c.id, kind: 'drop_wrong_lang', t: String(text).slice(0, 80) });
        return;
      }
      if (!firstAt) firstAt = xnNow();
      if (msgIdx < 0) {
        typing(false);
        msgIdx = pushMsg(c, { r: 'her', t: '' });
        renderChat();
        if (VOICE_ON) startLiveVoice(c, msgIdx, t0);
      }
      acc = acc ? (acc + ' ' + text) : text;
      var st = chatOf(c);
      if (st.m[msgIdx]) { st.m[msgIdx].t = acc; save(chatKey(c), st); }
      renderChat();
      if (VOICE_ON) { ttsAt = xnNow(); pushLiveSentence(c, text, msgIdx); }
      dbg('chat', { cast: c.id, kind: 'stream_sentence', i: n, at: Math.round(xnNow() - t0), t: text });
    }

    function finish(reply, meta) {
      if (seq !== chatSeq || done) return;
      var finalText = String(reply || acc || '').trim();
      if (finalText && !scriptOK(finalText, LANG)) {
        finalText = (acc && scriptOK(acc, LANG)) ? String(acc).trim() : '';
      }
      if (!finalText) { fail(new Error(acc ? 'wrong_lang' : 'empty_reply')); return; }
      done = true;
      typing(false);
      if (msgIdx < 0) { herSay(c, finalText, false, false); }
      else {
        var st = chatOf(c);
        if (st.m[msgIdx]) { st.m[msgIdx].t = finalText; save(chatKey(c), st); }
        renderChat();
      }
      dbg('chat', {
        cast: c.id, user: txt, lines: [finalText], kind: 'ai_stream',
        model: (meta && meta.model) || '',
        first_sentence_ms: firstAt ? Math.round(firstAt - t0) : 0,
        ms: Math.round(xnNow() - t0)
      });
    }

    function fail(err) {
      if (seq !== chatSeq || done) return;
      if (acc) {   /* 일부 문장은 이미 읽어 줬습니다 — 그대로 두고 마칩니다. */
        done = true; typing(false);
        dbg('ai', { cast: c.id, ok: false, partial: true, error: String((err && err.message) || err), ms: Math.round(xnNow() - t0) });
        return;
      }
      done = true;
      dbg('ai', { cast: c.id, ok: false, kind: 'stream_fail', error: String((err && err.message) || err), status: err && err.status, detail: (err && err.detail) || '', ms: Math.round(xnNow() - t0) });
      /* 스트리밍이 안 되면 예전 비스트리밍 호출 → 그래도 안 되면 기존 대사 엔진 */
      chatAi(c, txt, history).then(function (r) {
        if (seq !== chatSeq) return;
        if (!scriptOK(r.reply, LANG)) { scriptedReply(c, txt, seq); return; }
        typing(false);
        var iLine = herSay(c, r.reply, false, false);
        if (VOICE_ON && cur().id === c.id) {
          startLiveVoice(c, iLine, t0);
          xnSplitSentences(r.reply).forEach(function (s) { pushLiveSentence(c, s, iLine); });
        }
        dbg('chat', { cast: c.id, user: txt, lines: [r.reply], kind: 'ai', model: r.model, ms: Math.round(xnNow() - t0) });
      }, function (err2) {
        if (seq !== chatSeq) return;
        dbg('ai', { cast: c.id, ok: false, error: String((err2 && err2.message) || err2), status: err2 && err2.status, ms: Math.round(xnNow() - t0) });
        scriptedReply(c, txt, seq);
      });
    }

    chatStream(c, txt, history, { onSentence: addSentence, onDone: finish, onError: fail }).catch(fail);
  }

  function requestPhoto(fromText) {
    var c = cur();
    if (!fromText) pushMsg(c, { r: 'me', t: T('chat.askPhoto') });
    renderChat();
    typing(true);
    clearTimeout(chatTimer);
    var seq = ++chatSeq;
    chatTimer = setTimeout(function () {
      if (seq !== chatSeq) return;
      typing(false);
      var ph = c.chat.photo[Math.floor(Math.random() * c.chat.photo.length)];
      var phs = photosOf(c);
      var shot = phs[Math.floor(Math.random() * Math.min(phs.length, 2))] || phs[0];
      pushMsg(c, { r: 'her', t: ph.line });
      var iLine = chatOf(c).m.length - 1;
      pushMsg(c, { r: 'her', img: shot.src, cap: ph.cap });
      renderChat();
      if (VOICE_ON) speak(c, [ph.line], [iLine], false, true);
      var n = load('xn.chatpic.' + c.id, 0) + 1;
      save('xn.chatpic.' + c.id, n);
      var item = {
        id: 'chat-' + c.id + '-' + n, c: c.id, kind: 'photo', asset: shot.src, scene: 0,
        cap: ph.cap, tags: [T('coll.picTag'), '#' + c.tag.toLowerCase(), T('coll.stillTag')],
        crop: { x: '50%', y: '26%', z: 1 }, prompt: '', at: todayLabel() + ' ' + nowHM(), src: 'chat', place: 'CHAT'
      };
      var added = collAdd(item);
      if (added) toast(T('toast.photoSaved'));
    }, 1100 + Math.random() * 700);
  }

  /* ═════════════════ 갤러리 (캐스트 사진 5장) ═════════════════ */
  function renderGal() {
    var host = $('#gal');
    if (!UI.gal) { host.classList.remove('on'); host.innerHTML = ''; return; }
    var c = byId(UI.gal.id), ps = photosOf(c);
    var i = Math.max(0, Math.min(ps.length - 1, UI.gal.i));
    var p = ps[i];
    host.innerHTML =
      '<div class="galh"><button class="galbrand" id="galHome" type="button" aria-label="' + esc(T('hdr.home')) + '"><img class="mark sm" src="assets/logo-xenario.svg" alt=""><span>XENARIO</span></button>' +
        '<div class="gw"><b>' + esc(c.name) + '</b><span>' + esc(c.genre) + ' · ' + ps.length + ' PHOTOS</span></div>' +
        '<button class="lbx" id="galX" aria-label="' + esc(T('aria.close')) + '">✕</button></div>' +
      '<div class="galm">' +
        '<img src="' + p.src + '" alt="' + esc(p.cap || c.name) + '">' +
        (ps.length > 1 ? '<button class="garn l" id="galPrev" aria-label="' + esc(T('cast.prev')) + '">‹</button><button class="garn r" id="galNext" aria-label="' + esc(T('cast.next')) + '">›</button>' : '') +
        '<span class="ganum">' + esc(p.k || 'PHOTO') + ' ' + ('0' + (i + 1)).slice(-2) + ' / ' + ('0' + ps.length).slice(-2) + '</span>' +
      '</div>' +
      '<div class="galf"><div class="cap">' + esc(p.cap || '') + '</div>' +
        '<div class="tags">' + (p.tags || []).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>' +
        '<div class="galdots">' + ps.map(function (x, j) { return '<button class="gd' + (j === i ? ' on' : '') + '" data-gd="' + j + '" aria-label="' + esc(T('gal.nth', { n: j + 1 })) + '"></button>'; }).join('') + '</div>' +
      '</div>' +
      '<div class="galts">' + ps.map(function (x, j) {
        return '<button class="gti' + (j === i ? ' on' : '') + '" data-gt="' + j + '"><img src="' + x.src + '" alt=""></button>';
      }).join('') + '</div>';
    host.classList.add('on');
    $('#galX').onclick = function () { stopVoice(); closeGal(); };
    $('#galHome').onclick = function () { stopVoice(); go('/play'); };
    var pv = $('#galPrev'), nx = $('#galNext');
    if (pv) pv.onclick = function () { galStep(-1); };
    if (nx) nx.onclick = function () { galStep(1); };
    $$('#gal [data-gd]').forEach(function (b) { b.onclick = function () { galAt(parseInt(b.getAttribute('data-gd'), 10)); }; });
    $$('#gal [data-gt]').forEach(function (b) { b.onclick = function () { galAt(parseInt(b.getAttribute('data-gt'), 10)); }; });
  }

  /* ═════════════════ collection ═════════════════ */
  function renderColl() {
    var all = collAll();
    var list = collFilter === 'all' ? all : all.filter(function (i) { return i.kind === collFilter; });
    var body;
    if (!list.length) {
      body = '<div class="empty"><b>' + esc(T('coll.emptyTitle')) + '</b><p>' + T('coll.emptyBody') + '</p></div>';
    } else {
      body = '<div class="grid">' + list.map(function (it) {
        var c = byId(it.c);
        var inner = it.kind === 'video'
          ? '<img src="' + it.asset + '" alt="">'
          : '<img src="' + it.asset + '" alt="" style="object-position:' + (it.crop ? it.crop.x : '50%') + ' ' + (it.crop ? it.crop.y : '30%') + '">';
        return '<button class="cell" data-it="' + it.id + '">' +
          '<span class="ci">' + inner + '</span>' +
          '<span class="kind ' + (it.kind === 'video' ? 'vid' : '') + '">' + (it.kind === 'video' ? (it.videoUrl ? '🎬 AI' : '🎬 5s') : '📷') + ' · ' + esc(c.name) + '</span>' +
          '<span class="cb"><b>' + esc(it.cap) + '</b><span>' + esc(it.at) + '</span></span></button>';
      }).join('') + '</div>';
    }

    $('#view-coll').innerHTML =
      '<div class="sec-h"><h2>' + esc(T('coll.title')) + '</h2><em>COLLECTION</em><span class="more">' + esc(T('coll.count', { n: all.length })) + '</span></div>' +
      '<div class="seg">' + [['all', T('coll.all')], ['photo', T('coll.photo')], ['video', T('coll.video')]].map(function (s) {
        return '<button class="' + (collFilter === s[0] ? 'on' : '') + '" data-f="' + s[0] + '">' + esc(s[1]) + '</button>';
      }).join('') + '</div>' + body +
      '<div class="footnote">' + esc(T('coll.note')) + '<br>' +
      '<a href="prompt:' + esc(T('prompt.addScene')) + '">' + esc(T('home.reqScene')) + '</a></div>';

    $$('#view-coll .seg button').forEach(function (b) {
      b.onclick = function () { collFilter = b.getAttribute('data-f'); renderColl(); };
    });
    $$('#view-coll .cell').forEach(function (b) { b.onclick = function () { openLb(b.getAttribute('data-it')); }; });
  }

  function openLb(id) {
    var it = collFind(id); if (!it) return;
    var c = byId(it.c);
    var lb = $('#lb');
    var media = it.kind === 'video'
      ? videoMediaHTML(it, c, 'lb-' + it.id) +
        '<div class="vctl">' +
          '<button class="snd big" type="button" data-snd="lb-' + it.id + '" data-vid="vid-lb-' + it.id + '" data-aud="aud-lb-' + it.id + '">🔈 ' + esc(T('media.sound')) + '</button>' +
          '<button class="pp big" type="button" aria-label="' + esc(T('media.play')) + '" aria-pressed="false">▶</button>' +
        '</div>' +
        (it.videoUrl ? '' : '<audio id="aud-lb-' + it.id + '" src="' + (c.clipAudio || '') + '" preload="none"></audio>')
      : '<img src="' + it.asset + '" alt="">';
    lb.innerHTML = '<div class="lbh"><button class="lbbrand" id="lbHome" type="button" aria-label="' + esc(T('hdr.home')) + '"><img class="mark sm" src="assets/logo-xenario.svg" alt=""><span>XENARIO</span></button>' +
      '<b>' + esc(c.name) + ' · ' + (it.kind === 'video' ? esc(T('coll.videoLabel')) : esc(T('coll.photoLabel'))) + '</b>' +
      '<button class="lbx" id="lbx">✕</button></div>' +
      '<div class="lbm">' + media + '</div>' +
      '<div class="lbf"><div class="cap">' + esc(it.cap) + '</div>' +
      '<div class="tags">' + (it.tags || []).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>' +
      '<div class="meta">' + esc(it.place || '') + ' · ' + esc(it.at) + (it.prompt ? ' · ' + esc(T('coll.promptUsed')) : '') + (it.videoUrl ? ' · ' + esc(T('coll.aiMade')) : '') +
      '<button class="del" id="lbDel">' + esc(T('coll.del')) + '</button></div></div>';
    lb.classList.add('on');
    bindSound(lb);
    bindVideoFallback(lb);
    $('#lbx').onclick = function () { lb.classList.remove('on'); lb.innerHTML = ''; };
    $('#lbHome').onclick = function () { lb.classList.remove('on'); lb.innerHTML = ''; go('/play'); };
    $('#lbDel').onclick = function () {
      collRemove(it.id); lb.classList.remove('on'); lb.innerHTML = '';
      toast(T('toast.deleted')); renderColl();
      var key = 'xn.gen.' + c.id + '.' + it.scene;
      if (it.src === 'scene') { var stt = load(key, { photo: null, video: null }); stt[it.kind] = null; save(key, stt); }
    };
  }

  /* ═════════════════ tabs / render ═════════════════ */
  function renderTabs() {
    var LAB = { play: T('nav.play'), chat: T('nav.chat'), coll: T('nav.coll') };
    $$('#navseg .nv').forEach(function (b) {
      var tab = b.getAttribute('data-tab');
      var lab = b.querySelector('i');
      if (lab && LAB[tab]) lab.textContent = LAB[tab];
      b.setAttribute('aria-label', LAB[tab] || tab);
      b.classList.toggle('on', tab === UI.tab);
      b.onclick = function () { setTab(tab); };
    });
  }

  function renderAll() {
    var c = cur();
    setAccent(c);
    renderStrip();
    renderTabs();
    var playing = UI.tab === 'play' && !!UI.sid;
    var casting = UI.tab === 'play' && !playing && !!UI.cast;
    $('#view-home').classList.toggle('on', UI.tab === 'play' && !playing && !casting);
    $('#view-cast').classList.toggle('on', casting);
    $('#view-play').classList.toggle('on', playing);
    $('#view-chat').classList.toggle('on', UI.tab === 'chat');
    $('#view-coll').classList.toggle('on', UI.tab === 'coll');
    if (UI.tab === 'play' && !playing && !casting) renderHome();
    if (casting) renderCast();
    if (playing) renderPlay();
    if (UI.tab === 'chat') renderChat();
    if (UI.tab === 'coll') renderColl();
    renderGal();
  }

  /* ═════════════════ boot ═════════════════ */
  function boot() {
    window.__XN_DEBUG = { voice: [], chat: [], video: [], version: XN.version || '', promptOf: videoPromptOf, castOf: byId };
    migrateLegacyChats();
    ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) {
      document.addEventListener(ev, unlockAudio, true);
    });
    refreshVoices();
    try { if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = refreshVoices; } catch (e) { }
    var h = location.hash || '';
    if (!h || h === '#' || h === '#/' || h === '#/play') {
      try { history.replaceState({ p: pathNow() }, '', location.pathname + location.search + '#' + pathNow()); } catch (e) { }
    }
    var bh = $('#brandHome'); if (bh) { bh.onclick = goHome; bh.setAttribute('aria-label', T('hdr.home')); }
    var ls = $('#langSel');
    if (ls) {
      ls.value = LANG;
      ls.setAttribute('aria-label', T('lang.label'));
      ls.onchange = function () { XNI.setLang(ls.value); };
    }
    try { document.title = 'XENARIO · Alpha Test · ' + XNI.label; } catch (e) { }
    window.addEventListener('popstate', applyRoute);
    window.addEventListener('hashchange', function () { applyRoute(); });
    document.addEventListener('keydown', function (e) {
      if (!UI.gal) return;
      if (e.key === 'Escape') closeGal();
      else if (e.key === 'ArrowLeft') galStep(-1);
      else if (e.key === 'ArrowRight') galStep(1);
    });
    applyRoute();
    autoApiCheck();
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && UI.tab === 'play' && UI.sid) renderPlay();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
