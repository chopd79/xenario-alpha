/* XENARIO ALPHA — app v0.1.2
   CAST 5인 · 실사 갤러리 · 1:1 음성 채팅 · 해시 라우팅(뒤로가기 안전) · 시나리오 샘플 3종
   v0.1.2: 🎬 장면 영상 생성 → Vercel(fal.ai) 실시간 생성 연동 + 사전 제작 컷 폴백 */
(function () {
  'use strict';

  var CH = XN.chars;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]; }); };

  /* ── 시나리오 레지스트리 (캐스트별 메인 + 샘플) ── */
  var SC = [];
  CH.forEach(function (c) { SC.push({ sid: c.id + '-main', castId: c.id, sc: c.scenario, main: true }); });
  (XN.samples || []).forEach(function (s) { SC.push({ sid: s.id, castId: s.castId, sc: s, main: false }); });
  function scBySid(sid) { for (var i = 0; i < SC.length; i++) if (SC[i].sid === sid) return SC[i]; return SC[0]; }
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

  /* ── chat state ── */
  function chatOf(c) {
    var st = load('xn.chat.' + c.id, null);
    if (!st) { st = { m: [] }; save('xn.chat.' + c.id, st); }
    return st;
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
      return '<div class="card" data-cast="' + x.id + '" role="button" tabindex="0" aria-label="' + esc(x.name) + ' 프로필 · 사진 ' + pn + '장 보기">' +
        '<span class="thumb">' +
          '<img src="' + x.portrait + '" alt="' + esc(x.name) + '">' +
          '<span class="pc">📷 ' + pn + '</span></span>' +
        '<div class="body">' +
          '<div class="top"><span class="cn">' + esc(x.name) + '<small>' + x.age + '</small></span>' +
            '<span class="chip acc">' + esc(x.tag) + '</span></div>' +
          '<div class="tagline">' + esc(x.genre) + ' · ' + esc(x.tagline) + '</div>' +
          '<div class="meta">' +
            '<span class="dots">' + [1, 2, 3, 4, 5, 6].map(function (n) { return '<i class="' + (n <= (xp.done ? 6 : xp.s + 1) ? 'f' : '') + '"></i>'; }).join('') + '</span>' +
            (xp.done ? 'END' : (xp.s + 1) + '/' + x.scenario.scenes.length + '화') +
            '<span class="go">' + (xp.done ? '다시' : (xp.s > 0 || xp.react ? '이어서' : '프로필')) + ' ▸</span>' +
          '</div>' +
        '</div></div>';
    }).join('');

    var samplesHTML = SAMPLES.map(function (sid, k) {
      var st = scBySid(sid), cc = byId(st.castId), sp = playOfSid(sid);
      return '<button class="sample" data-sid="' + sid + '">' +
        '<span class="sno">SAMPLE ' + ('0' + (k + 1)).slice(-2) + '</span>' +
        '<span class="sth"><img src="' + cc.portrait + '" alt=""></span>' +
        '<span class="sbody"><b>' + esc(st.sc.title) + '</b>' +
          '<span class="sl">' + esc(cc.name) + ' · ' + esc(st.sc.tag) + ' · ' + st.sc.scenes.length + '화</span>' +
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
            '<button class="btn" id="heroPlay">' + (p.done ? '다시 플레이' : (p.s > 0 ? '이어서 하기 · ' + (p.s + 1) + '화' : '시나리오 시작')) + '</button>' +
            '<button class="btn ghost" id="heroChat">1:1 채팅</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="sec-h"><h2>CAST</h2><em>5인의 캐스트</em><span class="more">사진 25장</span></div>' +
      '<div class="cards">' + cardsHTML + '</div>' +
      '<div class="sec-h"><h2>시나리오 샘플</h2><em>PLAYABLE</em><span class="more">3개 · 바로 플레이</span></div>' +
      '<div class="samples">' + samplesHTML + '</div>' +
      '<div class="footnote">XENARIO Alpha Test v' + XN.version + ' · 등장인물·사건은 모두 가상입니다.<br>' +
      '<a href="prompt:제나리오 알파 테스트에 새 캐스트를 한 명 추가해줘">＋ 새 캐스트 추가 요청</a></div>';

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
      return '<button class="cv-thumb' + (j === i ? ' on' : '') + '" data-cv="' + j + '" aria-label="' + esc(c.name) + ' 사진 ' + (j + 1) + ' ' + esc(x.k || 'PHOTO') + '" aria-pressed="' + (j === i ? 'true' : 'false') + '">' +
        '<img src="' + x.src + '" alt=""><span class="tn">' + ('0' + (j + 1)).slice(-2) + '</span></button>';
    }).join('');
    var tags = (p.tags || []).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('');
    var playLabel = mp.done ? '다시 플레이' : (mp.s > 0 ? '이어서 하기 · ' + (mp.s + 1) + '화' : '시나리오 시작');

    host.innerHTML =
      '<div class="casttop">' +
        '<button class="ibtn" id="castBack" aria-label="홈으로">←</button>' +
        '<div class="ct-t"><b>' + esc(c.name) + '</b><span>' + esc(c.genre) + ' · ' + esc(c.tag) + '</span></div>' +
        '<span class="chip acc">' + n + ' PHOTOS</span>' +
      '</div>' +
      '<div class="cast-wrap">' +
        '<div class="cv">' +
          '<div class="cv-stage">' +
            '<img id="cvImg" src="' + p.src + '" alt="' + esc(p.cap || c.name) + '">' +
            '<span class="cv-num">' + esc(p.k || 'PHOTO') + ' ' + ('0' + (i + 1)).slice(-2) + ' / ' + ('0' + n).slice(-2) + '</span>' +
            '<button class="cv-zoom" id="cvZoom" type="button">⤢ 크게 보기</button>' +
            (n > 1 ? '<button class="cv-arn l" id="cvPrev" type="button" aria-label="이전 사진">‹</button><button class="cv-arn r" id="cvNext" type="button" aria-label="다음 사진">›</button>' : '') +
          '</div>' +
          '<div class="cv-cap"><div class="cct"><div class="cap">' + esc(p.cap || '') + '</div><div class="tags">' + tags + '</div></div></div>' +
          '<div class="cv-thumbs">' + thumbs + '</div>' +
          '<div class="cv-hint">사진을 누르면 선택 · 큰 사진을 누르면 전체 화면으로 확대됩니다</div>' +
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
            '<button class="btn ghost" id="castChat">1:1 채팅</button>' +
          '</div>' +
          '<div class="cast-sc">' +
            '<div class="sc-k">SCENARIO · ' + esc(c.scenario.tag) + '</div>' +
            '<b>' + esc(c.scenario.title) + '</b>' +
            '<p>' + esc(c.scenario.logline) + '</p>' +
            '<div class="sc-meta">' + c.scenario.scenes.length + '화 · ' + (mp.done ? '엔딩 완료' : (mp.s + 1) + '화 진행 중') + '</div>' +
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
      '<div class="meter aff"><div class="mh">HOT · 호감도<b>' + a + '</b></div><div class="bar"><i style="width:' + a + '%"></i></div></div>' +
      '<div class="meter ten"><div class="mh">TENSE · 긴장도<b>' + t + '</b></div><div class="bar"><i style="width:' + t + '%"></i></div></div>' +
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
      if (d.w === '나') return '<div class="dlg me"><div class="txt"><div class="nm">YOU</div><div class="ln">' + esc(d.t) + '</div></div></div>';
      return '<div class="dlg"><div class="who"><img src="' + c.portrait + '" alt=""></div>' +
        '<div class="txt"><div class="nm">' + esc(d.w) + '</div><div class="ln">' + esc(d.t) + '</div></div></div>';
    }).join('');

    var choicesHTML = '';
    if (!p.react) {
      choicesHTML = '<div class="choices">' + sc.choices.map(function (ch, i) {
        return '<button class="ch" data-ch="' + i + '"><span class="n">0' + (i + 1) + '</span><span>' + esc(ch.t) + '</span><span class="arw">▸</span></button>';
      }).join('') + '</div>' +
        '<div class="freerow"><input id="freeIn" type="text" maxlength="120" placeholder="직접 대사 입력 — 하고 싶은 말을 적어보세요"><button class="send" id="freeSend">↑</button></div>';
    } else {
      choicesHTML = '<div class="nextrow"><button class="nextbtn" id="nextBtn">' +
        (p.s >= sc0.scenes.length - 1 ? '엔딩 보기 ▸' : '다음 장면 ▸ (' + (sc.n + 1) + '화 ' + esc(sc0.scenes[p.s + 1].title) + ')') +
        '</button></div>';
    }

    var media = mediaFor(c, sc);

    host.innerHTML =
      '<div class="playtop"><button class="ibtn" id="backBtn" aria-label="뒤로">←</button>' +
        '<div class="ttl"><b>' + esc(sc0.title) + '</b><span>' + esc(c.name) + ' · ' + esc(st.main ? c.genre : sc0.tag) + '</span></div>' +
        '<button class="ibtn" id="playGal" aria-label="사진">📷</button>' +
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
            '<div class="th"><i></i>SCENE GENERATION · 이 장면을 이미지/영상으로</div>' +
            '<div class="tbtn-row">' +
              '<button class="tbtn" id="genPhoto">📷 장면 사진 생성</button>' +
              '<button class="tbtn vid" id="genVideo">🎬 장면 영상 생성</button>' +
            '</div>' +
            '<div class="promptbox" id="promptBox"><input id="promptIn" type="text" maxlength="120" placeholder="프롬프트 직접 입력 (예: 비 내리는 골목, 클로즈업, 시네마틱)">' +
            '<div class="hint">입력한 프롬프트가 캡션·태그에 반영됩니다. 비워두면 이 장면 기본 연출로 생성됩니다.</div></div>' +
            '<div class="apibox"><input id="apiIn" type="text" spellcheck="false" placeholder="AI 백엔드 주소 (예: https://xenario-alpha.vercel.app)" value="' + esc(VIDEO_API_BASE) + '">' +
              '<button class="tbtn" id="apiGo">연결</button></div>' +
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
          '<div><span>호감도</span><b style="color:#FF8EA8">' + p.aff + '</b></div>' +
          '<div><span>긴장도</span><b style="color:#FF9B8A">' + p.ten + '</b></div>' +
          '<div><span>선택</span><b>' + (p.picks || 0) + '</b></div>' +
        '</div>' +
        '<div class="eacts">' +
          '<button class="btn sm" id="chatGo">💬 ' + esc(c.name) + '와 이야기 계속</button>' +
          '<button class="btn ghost sm" id="replay">↺ 처음부터</button>' +
          '<button class="btn ghost sm" id="collGo">🎞️ 컬렉션</button>' +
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
        '<span class="vbadge">' + (it.videoUrl ? '🎬 AI 5s · FAL' : '🎬 5s LOOP') + '</span>' +
        '<button class="snd" data-snd="' + it.id + '" data-vid="vid-' + it.id + '" data-aud="aud-' + it.id + '" aria-label="사운드">🔈</button>' +
        (it.videoUrl ? '' : '<audio id="aud-' + it.id + '" src="' + (c0.clipAudio || '') + '" loop preload="none"></audio>') + '</div>';
    } else {
      var cr = it.crop || { x: '50%', y: '40%', z: 1 };
      inner = '<div class="fimg photo"><img src="' + it.asset + '" alt="" style="object-position:' + cr.x + ' ' + cr.y + ';transform:scale(' + cr.z + ');transform-origin:' + cr.x + ' ' + cr.y + '"></div>';
    }
    var tags = (it.tags || []).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('');
    return '<div class="frame">' + inner +
      '<div class="fbody"><div class="fh"><span class="live">● GENERATED</span> · SCENE ' + ('0' + it.scene).slice(-2) + ' · ' + (it.kind === 'video' ? 'VIDEO 5s' : 'STILL') + '</div>' +
      '<div class="cap">' + esc(it.cap) + '</div><div class="tags">' + tags + '</div>' +
      '<div class="save">🎞️ 컬렉션에 저장됨 · ' + esc(it.at) + '</div></div></div>';
  }

  function clipMediaHTML(sfx, c, poster) {
    if (!WEB || !c) return '<img src="' + poster + '" alt="">';
    var vid = 'vid-' + sfx;
    var fb = 'fb-' + sfx;
    return '<video id="' + vid + '" class="vmp4" autoplay loop muted playsinline preload="auto" poster="' + poster + '">' +
      '<source src="' + mp4Of(c) + '" type="video/mp4"></video>' +
      '<img id="' + fb + '" class="vfall" src="' + poster + '" alt="" hidden>';
  }

  /* AI가 만든 MP4(videoUrl)가 있으면 그것을, 없으면 사전 제작 MP4를 씁니다. */
  function videoMediaHTML(it, c, sfx) {
    var pre = sfx || it.id;
    if (!it.videoUrl) return clipMediaHTML(pre, c, it.asset);
    var poster = it.asset || '';
    return '<video id="vid-' + pre + '" class="vmp4" autoplay loop muted playsinline preload="auto" poster="' + poster + '" src="' + esc(it.videoUrl) + '"></video>' +
      '<img id="fb-' + pre + '" class="vfall" src="' + poster + '" alt="" hidden>';
  }

  function bindVideoFallback(scope) {
    $$('video.vmp4', scope || document).forEach(function (v) {
      var box = v.parentNode;
      var img = box ? box.querySelector('img.vfall') : null;
      var fail = function () { v.hidden = true; if (img) img.hidden = false; };
      v.addEventListener('error', fail);
      var src = v.querySelector('source');
      if (src) src.addEventListener('error', fail);
      v.addEventListener('playing', function () { if (img) img.hidden = true; });
      v.addEventListener('loadeddata', function () { if (img) img.hidden = true; });
      var tryPlay = function () { var pr = v.play(); if (pr && pr.catch) pr.catch(function () { }); };
      tryPlay();
      if (window.IntersectionObserver) {
        try {
          var io = new IntersectionObserver(function (es) {
            es.forEach(function (e) { if (e.isIntersecting) tryPlay(); });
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
            v.muted = false; v.volume = 0.7;
            var pl = v.play(); if (pl && pl.catch) pl.catch(function () { });
            if (a) a.pause();
            b.textContent = '🔊'; b.classList.add('on');
          } else {
            v.muted = true; b.textContent = '🔈'; b.classList.remove('on');
          }
          return;
        }
        if (!a) return;
        if (a.paused) { a.volume = 0.7; a.play().then(function () { b.textContent = '🔊'; b.classList.add('on'); }).catch(function () { }); }
        else { a.pause(); b.textContent = '🔈'; b.classList.remove('on'); }
      };
    });
  }

  function promptTags(txt, base) {
    var out = base.slice();
    if (!txt) return out;
    var words = txt.replace(/[^\w가-힣\s]/g, ' ').split(/\s+/).filter(function (w) { return w.length > 1; }).slice(0, 3);
    words.forEach(function (w) { out.push('#' + w); });
    out.push('#커스텀');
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

  function apiJson(path, opts, ms) {
    if (!VIDEO_API_BASE) return Promise.reject(new Error('no_backend'));
    var o = {}, k;
    for (k in (opts || {})) o[k] = opts[k];
    o.cache = o.cache || 'no-store';
    var ctrl = null, timer = null;
    try {
      ctrl = new AbortController();
      o.signal = ctrl.signal;
      timer = setTimeout(function () { try { ctrl.abort(); } catch (e) { } }, ms || 10000);
    } catch (e) { }
    return fetch(VIDEO_API_BASE + path, o).then(function (r) {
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
    if (!VIDEO_API_BASE) return 'AI 백엔드 미연결 · 지금은 사전 제작 5초 컷으로 재생됩니다.';
    if (API.on) return 'AI 연결됨 · fal.ai 실시간 생성 (완료까지 보통 1~3분)';
    if (API.checked && API.reach) return '백엔드는 응답하지만 FAL_KEY가 아직 없어요 · 사전 제작 컷으로 재생';
    if (API.checked) return 'AI 백엔드에 연결하지 못했어요 · 주소를 확인해 주세요';
    return 'AI 백엔드 확인 중…';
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
    if (!v) { if (st) st.textContent = apiStatusText(); toast('AI 백엔드 주소를 비웠어요 · 사전 제작 컷으로 재생'); return; }
    if (st) st.textContent = 'AI 백엔드 확인 중…';
    apiHealth(true).then(function (on) {
      var s = $('#apiSt'); if (s) s.textContent = apiStatusText();
      toast(on ? 'AI 영상 생성 연결됨 · fal.ai 실시간 생성'
        : (API.reach ? '백엔드는 응답하지만 FAL_KEY가 아직 없어요' : 'AI 백엔드에 연결하지 못했어요 · 주소를 확인해 주세요'));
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
  function videoPromptOf(c, sc, extra) {
    var p = [];
    p.push('Cinematic single shot from an interactive Korean drama film.');
    p.push('Character: ' + c.name + ' (' + (c.genre || 'drama') + ').');
    p.push('Setting: ' + sc.place + ', ' + sc.time + '.');
    p.push('Scene: ' + sc.title + ((sc.nar && sc.nar[0]) ? ' — ' + sc.nar[0] : '') + '.');
    if (sc.video && sc.video.cap) p.push(sc.video.cap + '.');
    p.push('Slow subtle camera move, shallow depth of field, 35mm film grain, moody practical lighting, 24fps.');
    if (extra) p.push('Additional direction: ' + extra + '.');
    p.push('No on-screen text, no subtitles, no watermark.');
    return p.join(' ').replace(/\s+/g, ' ').trim().slice(0, 1200);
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
      ? ['장면의 빛과 그림자를 읽는 중…', '카메라 앵글을 잡는 중…', '프레임을 렌더링하는 중…', '색 보정 중…']
      : ['장면의 움직임을 설계하는 중…', '시네마틱 컷을 만드는 중…', '프레임을 이어 붙이는 중…', '영상 인코딩 중…'];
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
    setGenMsg('AI 백엔드 확인 중…');
    setGenBar(pct);
    tick = setInterval(function () { pct = Math.min(93, pct + 1.4); setGenBar(pct); }, 900);

    var stopTick = function () { if (tick) clearInterval(tick); tick = null; };
    var fallback = function (code) {
      stopTick(); genBusy = false;
      dropGenBox(ctx);
      var msg = code === 'not_configured' ? 'AI 백엔드에 FAL_KEY가 아직 없어요 · 사전 제작 컷으로 재생합니다'
        : code === 'rate_limited' ? '요청이 너무 잦아요 · 사전 제작 컷으로 재생합니다'
          : code === 'timeout' ? 'AI 생성이 오래 걸려 멈췄어요 · 사전 제작 컷으로 재생합니다'
            : 'AI 생성 실패 · 사전 제작 컷으로 재생합니다';
      toast(msg);
      fakeGen(ctx, 2600);
    };

    apiHealth().then(function (on) {
      if (!on) throw { code: 'not_configured' };
      setGenMsg('AI 영상 생성 요청 중… · fal.ai');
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
      setGenMsg('AI 영상 생성 중… 대기열에 들어갔어요');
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
            setGenMsg('AI 영상 생성 중… 대기열 ' + (pos + 1) + '번째 · ' + sec + '초');
          } else {
            setGenMsg('AI 영상 생성 중… 프레임을 만드는 중 · ' + sec + '초');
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
      tags: promptTags(prompt, (base.tags || []).concat(ai ? ['#AI생성', '#fal'] : [])),
      crop: base.crop || { x: '50%', y: '40%', z: 1 },
      prompt: prompt || '', at: todayLabel() + ' ' + nowHM(), src: 'scene',
      place: sc.place
    };
    if (ai) { item.videoUrl = opt.videoUrl; item.ai = true; }
    stt[kind] = item; save(key, stt);
    var added;
    if (ai) { if (collFind(item.id)) collRemove(item.id); added = collAdd(item); }
    else added = collAdd(item);
    dropGenBox(ctx);
    mediaHostRender(stt);
    toast(added ? (ai ? 'AI 영상 완료 · 보관함에 저장했어요' : '생성 완료 · 컬렉션에 저장했어요') : '컬렉션에 이미 저장된 장면이에요');
  }

  /* ═════════════════ 음성 (TTS mp3 + Web Speech 폴백) ═════════════════ */
  var VOICE_TUNE = {
    seoyeon: { rate: 0.92, pitch: 0.86 },
    harin: { rate: 1.06, pitch: 1.18 },
    jiwoo: { rate: 1.0, pitch: 1.0 },
    luna: { rate: 0.97, pitch: 1.06 },
    chaea: { rate: 0.9, pitch: 1.12 }
  };
  var voiceList = [];
  function refreshVoices() {
    try { voiceList = window.speechSynthesis ? window.speechSynthesis.getVoices() : []; } catch (e) { voiceList = []; }
  }
  function koFemale() {
    if (!voiceList.length) refreshVoices();
    var ko = voiceList.filter(function (v) { return /^ko/i.test(v.lang); });
    if (!ko.length) return null;
    var pref = ko.filter(function (v) { return /female|여성|Heami|Yuna|Sora|Google|SunHi/i.test(v.name); });
    return pref[0] || ko[0];
  }
  function audioSrcOf(c, text) { return (c.voices && c.voices[text]) || null; }
  function stopVoice() {
    try { var a = $('#vaudio'); a.pause(); a.currentTime = 0; } catch (e) { }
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
  function webSay(c, text, i) {
    if (!window.speechSynthesis) { toast('이 브라우저에서는 음성 합성을 쓸 수 없어요'); return; }
    var clean = String(text).replace(/[“”"]/g, '').replace(/…/g, ' ').trim();
    var u = new SpeechSynthesisUtterance(clean);
    var v = koFemale(); if (v) u.voice = v;
    u.lang = 'ko-KR';
    var tune = VOICE_TUNE[c.id] || { rate: 1, pitch: 1 };
    u.rate = tune.rate; u.pitch = tune.pitch;
    u.onstart = function () { markVoice(i); };
    u.onend = function () { markVoice(null); };
    u.onerror = function () { markVoice(null); };
    window.speechSynthesis.speak(u);
  }
  function speakLine(c, text, i) {
    stopVoice();
    var src = audioSrcOf(c, text);
    if (src) {
      var a = $('#vaudio');
      a.src = src; a.volume = 0.95; a.currentTime = 0;
      a.onended = function () { markVoice(null); };
      a.onerror = function () { webSay(c, text, i); };
      var pr = a.play();
      if (pr && pr.catch) pr.catch(function () { webSay(c, text, i); });
      markVoice(i);
      return;
    }
    webSay(c, text, i);
  }

  /* ═════════════════ chat ═════════════════ */
  function heyOf(c) { return { seoyeon: '형사님', harin: '선배', jiwoo: '선생님', luna: '손님', chaea: '공자님' }[c.id] || '당신'; }

  function renderChat() {
    var c = cur(), st = chatOf(c);
    if (!st.m.length) {
      c.chat.greeting.forEach(function (t) {
        st.m.push({ r: 'her', t: t, ts: nowHM() });
      });
      save('xn.chat.' + c.id, st);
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
        '<button class="vb" data-v="' + i + '" aria-pressed="false" title="음성 듣기">🔊 음성</button></div></div>';
    }).join('');

    $('#view-chat').innerHTML =
      '<div class="chattop">' +
        '<button class="mini-b" id="chatGalA" aria-label="' + esc(c.name) + ' 사진 보기"><img class="mini" src="' + c.portrait + '" alt=""></button>' +
        '<div class="who"><b>' + esc(c.name) + ', ' + c.age + '</b><span>' + esc(c.genre) + ' · 사진 ' + pn + '장</span></div>' +
        '<div class="acts">' +
          '<button class="iconbtn vtg' + (VOICE_ON ? ' on' : '') + '" id="voiceTg" aria-pressed="' + (VOICE_ON ? 'true' : 'false') + '" title="음성 자동재생">' + (VOICE_ON ? '🔊' : '🔇') + '</button>' +
          '<button class="iconbtn" id="chatGal" title="사진 ' + pn + '장">🖼</button>' +
          '<button class="iconbtn" id="chatPlay" title="시나리오">🎭</button>' +
          '<button class="iconbtn" id="chatCam" title="사진">📸</button>' +
        '</div></div>' +
      (VOICE_ON
        ? '<div class="vbar"><span>🔊 음성 자동재생 켜짐</span><span>말풍선의 <b>🔊 음성</b>을 누르면 다시 들을 수 있어요</span></div>'
        : '<div class="vbar off"><span>🔇 음성 자동재생 꺼짐</span><span><b>🔊 음성</b> 버튼으로 한 줄씩 들을 수 있어요</span></div>') +
      '<div class="thread" id="thread"><div class="daymark">' + todayLabel() + ' · 1:1</div>' + bubbles + '</div>' +
      '<div class="sugs" id="sugs">' + c.chat.sug.map(function (s) { return '<button class="sug">' + esc(s) + '</button>'; }).join('') + '</div>' +
      '<div class="composer"><input id="chatIn" type="text" maxlength="200" placeholder="' + esc(c.name) + '에게 말 걸기"><button class="shot" id="chatShot">📸</button><button class="send" id="chatSend">↑</button></div>';

    $('#chatPlay').onclick = function () { openPlay(mainSid(c)); };
    $('#chatCam').onclick = function () { requestPhoto(); };
    $('#chatShot').onclick = function () { requestPhoto(); };
    $('#chatGal').onclick = function () { openGal(c.id, 0); };
    $('#chatGalA').onclick = function () { openCast(c.id, 0); };
    $('#voiceTg').onclick = function () {
      VOICE_ON = !VOICE_ON; save('xn.voice', VOICE_ON);
      if (!VOICE_ON) stopVoice();
      renderChat();
      toast(VOICE_ON ? '음성 자동재생 켜짐' : '음성 자동재생 꺼짐');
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
        speakLine(c, m.t, i);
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
    var st = load('xn.chat.' + c.id, { m: [] });
    m.ts = m.ts || nowHM();
    st.m.push(m);
    if (st.m.length > 200) st.m = st.m.slice(-200);
    save('xn.chat.' + c.id, st);
    return st.m.length - 1;
  }

  function typing(on) {
    var t = $('#thread'); if (!t) return;
    var el = $('#typing');
    if (on) {
      if (el && el.parentNode) return;
      el = document.createElement('div'); el.id = 'typing'; el.className = 'msg';
      el.innerHTML = '<div class="av2"><img src="' + cur().portrait + '" alt=""></div><div class="bub typing"><i></i><i></i><i></i></div>';
      t.appendChild(el); scrollThread();
    } else if (el && el.parentNode) { el.parentNode.removeChild(el); }
  }

  function replyOf(c, text) {
    var t = String(text).toLowerCase().replace(/\s+/g, '');
    var rules = c.chat.rules;
    for (var i = 0; i < rules.length; i++) {
      for (var k = 0; k < rules[i].kw.length; k++) {
        if (t.indexOf(rules[i].kw[k].toLowerCase()) !== -1) {
          var arr = rules[i].r; return arr[Math.floor(Math.random() * arr.length)];
        }
      }
    }
    var g = c.chat.generic.slice();
    return g[Math.floor(Math.random() * g.length)];
  }

  function herSay(c, line, autoplay) {
    var i = pushMsg(c, { r: 'her', t: line });
    renderChat();
    if (autoplay && VOICE_ON) speakLine(c, line, i);
    var i3 = $('#chatIn'); if (i3) i3.focus();
  }

  function sendChat() {
    var inp = $('#chatIn'); if (!inp) return;
    var txt = inp.value.trim(); if (!txt) return;
    var c = cur();
    stopVoice();
    if (/사진|모습|보여|얼굴|셀카/.test(txt)) { inp.value = ''; pushMsg(c, { r: 'me', t: txt }); renderChat(); requestPhoto(true); return; }
    inp.value = '';
    pushMsg(c, { r: 'me', t: txt });
    renderChat();
    var i2 = $('#chatIn'); if (i2) i2.focus();
    typing(true);
    clearTimeout(chatTimer);
    chatTimer = setTimeout(function () {
      typing(false);
      var mp = playOfSid(mainSid(c));
      var line = replyOf(c, txt);
      if (mp.s > 0 && !mp.done && Math.random() < 0.28) {
        var sc = c.scenario.scenes[mp.s];
        line = line + ' ' + (c.id === 'seoyeon' ? '아까 ' + sc.place + '에서 한 얘기, 아직 마음에 걸려요.' :
          c.id === 'harin' ? '아까 ' + sc.place + '에서 들려준 이야기, 계속 생각나요.' :
            c.id === 'jiwoo' ? '아까 ' + sc.place + '에서 한 말, 아직 생각 중이에요.' :
              c.id === 'luna' ? '아까 ' + sc.place + '에서 본 거, 자꾸 떠올라요.' :
                '아까 ' + sc.place + '에서의 일, 잊히지 않습니다.');
      }
      herSay(c, line, true);
      if (Math.random() < 0.22 && c.chat.generic.length) {
        clearTimeout(chatTimer);
        chatTimer = setTimeout(function () {
          typing(false);
          herSay(c, replyOf(c, txt + ' ' + line), true);
        }, 1200 + Math.random() * 800);
      }
    }, 900 + Math.min(1600, txt.length * 55));
  }

  function requestPhoto(fromText) {
    var c = cur();
    if (!fromText) pushMsg(c, { r: 'me', t: '지금 모습 사진 보내줘' });
    renderChat();
    typing(true);
    clearTimeout(chatTimer);
    chatTimer = setTimeout(function () {
      typing(false);
      var ph = c.chat.photo[Math.floor(Math.random() * c.chat.photo.length)];
      var phs = photosOf(c);
      var shot = phs[Math.floor(Math.random() * Math.min(phs.length, 2))] || phs[0];
      pushMsg(c, { r: 'her', t: ph.line });
      pushMsg(c, { r: 'her', img: shot.src, cap: ph.cap });
      renderChat();
      if (VOICE_ON) speakLine(c, ph.line, load('xn.chat.' + c.id, { m: [] }).m.length - 2);
      var n = load('xn.chatpic.' + c.id, 0) + 1;
      save('xn.chatpic.' + c.id, n);
      var item = {
        id: 'chat-' + c.id + '-' + n, c: c.id, kind: 'photo', asset: shot.src, scene: 0,
        cap: ph.cap, tags: ['#1:1채팅', '#' + c.tag.toLowerCase(), '#스틸컷'],
        crop: { x: '50%', y: '26%', z: 1 }, prompt: '', at: todayLabel() + ' ' + nowHM(), src: 'chat', place: 'CHAT'
      };
      var added = collAdd(item);
      if (added) toast('사진을 받았어요 · 컬렉션에 저장');
    }, 1300 + Math.random() * 900);
  }

  /* ═════════════════ 갤러리 (캐스트 사진 5장) ═════════════════ */
  function renderGal() {
    var host = $('#gal');
    if (!UI.gal) { host.classList.remove('on'); host.innerHTML = ''; return; }
    var c = byId(UI.gal.id), ps = photosOf(c);
    var i = Math.max(0, Math.min(ps.length - 1, UI.gal.i));
    var p = ps[i];
    host.innerHTML =
      '<div class="galh"><button class="galbrand" id="galHome" type="button" aria-label="XENARIO 홈으로">XENARIO</button>' +
        '<div class="gw"><b>' + esc(c.name) + '</b><span>' + esc(c.genre) + ' · ' + ps.length + ' PHOTOS</span></div>' +
        '<button class="lbx" id="galX" aria-label="닫기">✕</button></div>' +
      '<div class="galm">' +
        '<img src="' + p.src + '" alt="' + esc(p.cap || c.name) + '">' +
        (ps.length > 1 ? '<button class="garn l" id="galPrev" aria-label="이전 사진">‹</button><button class="garn r" id="galNext" aria-label="다음 사진">›</button>' : '') +
        '<span class="ganum">' + esc(p.k || 'PHOTO') + ' ' + ('0' + (i + 1)).slice(-2) + ' / ' + ('0' + ps.length).slice(-2) + '</span>' +
      '</div>' +
      '<div class="galf"><div class="cap">' + esc(p.cap || '') + '</div>' +
        '<div class="tags">' + (p.tags || []).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>' +
        '<div class="galdots">' + ps.map(function (x, j) { return '<button class="gd' + (j === i ? ' on' : '') + '" data-gd="' + j + '" aria-label="' + (j + 1) + '번째 사진"></button>'; }).join('') + '</div>' +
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
      body = '<div class="empty"><b>아직 생성한 장면이 없어요</b><p>시나리오에서 <b style="display:inline;font-family:var(--f-body);font-size:12.5px">📷 장면 사진 생성</b> 또는 <b style="display:inline;font-family:var(--f-body);font-size:12.5px">🎬 장면 영상 생성</b>을 눌러 보세요.<br>1:1 채팅에서 받은 스틸컷도 여기에 쌓입니다.</p></div>';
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
      '<div class="sec-h"><h2>생성 보관함</h2><em>COLLECTION</em><span class="more">' + all.length + '개</span></div>' +
      '<div class="seg">' + [['all', '전체'], ['photo', '📷 사진'], ['video', '🎬 영상']].map(function (s) {
        return '<button class="' + (collFilter === s[0] ? 'on' : '') + '" data-f="' + s[0] + '">' + s[1] + '</button>';
      }).join('') + '</div>' + body +
      '<div class="footnote">AI 백엔드(Vercel + fal.ai)가 연결되면 장면 영상이 실시간으로 생성되고, 미연결이거나 실패하면 사전 제작 컷으로 재생됩니다.<br>' +
      '<a href="prompt:제나리오 알파 테스트에 새 장면 영상과 사진을 더 만들어서 넣어줘">＋ 새 장면 소재 요청</a></div>';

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
        '<button class="snd big" data-snd="lb-' + it.id + '" data-vid="vid-lb-' + it.id + '" data-aud="aud-lb-' + it.id + '">🔈 사운드</button>' +
        (it.videoUrl ? '' : '<audio id="aud-lb-' + it.id + '" src="' + (c.clipAudio || '') + '" loop preload="none"></audio>')
      : '<img src="' + it.asset + '" alt="">';
    lb.innerHTML = '<div class="lbh"><button class="lbbrand" id="lbHome" type="button" aria-label="XENARIO 홈으로">XENARIO</button>' +
      '<b>' + esc(c.name) + ' · ' + (it.kind === 'video' ? '영상' : '사진') + '</b>' +
      '<button class="lbx" id="lbx">✕</button></div>' +
      '<div class="lbm">' + media + '</div>' +
      '<div class="lbf"><div class="cap">' + esc(it.cap) + '</div>' +
      '<div class="tags">' + (it.tags || []).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>' +
      '<div class="meta">' + esc(it.place || '') + ' · ' + esc(it.at) + (it.prompt ? ' · 프롬프트 반영' : '') + (it.videoUrl ? ' · AI 생성(fal.ai)' : '') +
      '<button class="del" id="lbDel">삭제</button></div></div>';
    lb.classList.add('on');
    bindSound(lb);
    bindVideoFallback(lb);
    $('#lbx').onclick = function () { lb.classList.remove('on'); lb.innerHTML = ''; };
    $('#lbHome').onclick = function () { lb.classList.remove('on'); lb.innerHTML = ''; go('/play'); };
    $('#lbDel').onclick = function () {
      collRemove(it.id); lb.classList.remove('on'); lb.innerHTML = '';
      toast('보관함에서 삭제했어요'); renderColl();
      var key = 'xn.gen.' + c.id + '.' + it.scene;
      if (it.src === 'scene') { var stt = load(key, { photo: null, video: null }); stt[it.kind] = null; save(key, stt); }
    };
  }

  /* ═════════════════ tabs / render ═════════════════ */
  function renderTabs() {
    $$('#navseg .nv').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-tab') === UI.tab);
      b.onclick = function () { setTab(b.getAttribute('data-tab')); };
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
    refreshVoices();
    try { if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = refreshVoices; } catch (e) { }
    var h = location.hash || '';
    if (!h || h === '#' || h === '#/' || h === '#/play') {
      try { history.replaceState({ p: pathNow() }, '', location.pathname + location.search + '#' + pathNow()); } catch (e) { }
    }
    var bh = $('#brandHome'); if (bh) bh.onclick = goHome;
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
