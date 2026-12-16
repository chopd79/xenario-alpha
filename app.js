/* XENARIO ALPHA — app */
(function () {
  'use strict';

  var CH = XN.chars;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]; }); };

  /* ── storage ── */
  function load(k, d) {
    try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; }
  }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  function ss(k, d) { try { var v = sessionStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function ssSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { } }

  var UI = {
    tab: ss('xn.tab', 'play'),
    char: ss('xn.char', CH[0].id),
    playOpen: ss('xn.playOpen', '0') === '1'
  };
  var genTimer = null, genTick = null, chatTimer = null;
  var collFilter = 'all';

  /* 웹 배포 환경 판별 — http(s)에서는 원본 MP4를 먼저 재생, 실패하면 WebP로 폴백 */
  var WEB = location.protocol === 'http:' || location.protocol === 'https:';
  function mp4Of(c) { return c.clipMp4 || ('assets/clip-' + c.id + '.mp4'); }

  function byId(id) { for (var i = 0; i < CH.length; i++) if (CH[i].id === id) return CH[i]; return CH[0]; }
  function cur() { return byId(UI.char); }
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

  /* ── play state ── */
  function playOf(c) {
    var p = load('xn.play.' + c.id, null);
    if (!p) p = newPlay();
    return p;
  }
  function newPlay() { return { s: 0, aff: 20, ten: 12, done: false, react: null, end: null, picks: 0 }; }
  function savePlay(c, p) { save('xn.play.' + c.id, p); }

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
      b.onclick = function () {
        UI.char = b.getAttribute('data-av'); ssSet('xn.char', UI.char);
        if (UI.tab === 'play') { UI.playOpen = false; ssSet('xn.playOpen', '0'); }
        renderAll();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      };
    });
  }

  /* ═════════════════ home ═════════════════ */
  function renderHome() {
    var c = cur(), p = playOf(c);
    var sc = c.scenario.scenes[0];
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
      '<div class="sec-h"><h2>가상 IP · 5인</h2><em>CAST</em><span class="more">' + esc(c.scenario.title) + '</span></div>' +
      '<div class="cards">' + CH.map(function (x) {
        var xp = playOf(x), prog = xp.done ? 6 : xp.s + (xp.react ? 0 : 0);
        return '<button class="card" data-open="' + x.id + '">' +
          '<span class="thumb"><img src="' + x.portrait + '" alt=""></span>' +
          '<span class="body">' +
            '<span class="top"><span class="cn">' + esc(x.name) + '<small>' + x.age + '</small></span>' +
              '<span class="chip acc">' + esc(x.tag) + '</span></span>' +
            '<span class="tagline">' + esc(x.genre) + ' · ' + esc(x.tagline) + '</span>' +
            '<span class="meta">' +
              '<span class="dots">' + [1, 2, 3, 4, 5, 6].map(function (n) { return '<i class="' + (n <= (xp.done ? 6 : xp.s + 1) ? 'f' : '') + '"></i>'; }).join('') + '</span>' +
              (xp.done ? 'END' : (xp.s + 1) + '/6화') +
              '<span class="go">' + (xp.done ? '다시' : (xp.s > 0 || xp.react ? '이어서' : '시작')) + ' ▸</span>' +
            '</span>' +
          '</span></button>';
      }).join('') + '</div>' +
      '<div class="footnote">XENARIO Alpha Test v' + XN.version + ' · 등장인물·사건은 모두 가상입니다.<br>' +
      '<a href="prompt:제나리오 알파 테스트에 새 캐릭터 IP를 한 명 추가해줘">＋ 새 IP 추가 요청</a></div>';

    $('#heroPlay').onclick = function () { openPlay(c.id); };
    $('#heroChat').onclick = function () { UI.tab = 'chat'; ssSet('xn.tab', 'chat'); renderAll(); };
    $$('#view-home .card').forEach(function (b) { b.onclick = function () { openPlay(b.getAttribute('data-open')); }; });
  }

  /* ═════════════════ play ═════════════════ */
  function openPlay(id) {
    UI.char = id; ssSet('xn.char', id);
    UI.playOpen = true; ssSet('xn.playOpen', '1');
    UI.tab = 'play'; ssSet('xn.tab', 'play');
    var c = byId(id), p = playOf(c);
    if (p.done) { savePlay(c, newPlay()); }
    renderAll();
    window.scrollTo({ top: 0 });
  }
  function closePlay() { UI.playOpen = false; ssSet('xn.playOpen', '0'); renderAll(); window.scrollTo({ top: 0 }); }

  function meters(p) {
    var a = Math.max(0, Math.min(100, p.aff)), t = Math.max(0, Math.min(100, p.ten));
    return '<div class="meters">' +
      '<div class="meter aff"><div class="mh">HOT · 호감도<b>' + a + '</b></div><div class="bar"><i style="width:' + a + '%"></i></div></div>' +
      '<div class="meter ten"><div class="mh">TENSE · 긴장도<b>' + t + '</b></div><div class="bar"><i style="width:' + t + '%"></i></div></div>' +
      '</div>';
  }

  function renderPlay() {
    var c = cur(), p = playOf(c), sc = c.scenario.scenes[p.s];
    var host = $('#view-play');

    if (p.done) { host.innerHTML = endingHTML(c, p); bindEnding(c, p); return; }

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
        (p.s >= c.scenario.scenes.length - 1 ? '엔딩 보기 ▸' : '다음 장면 ▸ (' + (sc.n + 1) + '화 ' + esc(c.scenario.scenes[p.s + 1].title) + ')') +
        '</button></div>';
    }

    var media = mediaFor(c, sc);

    host.innerHTML =
      '<div class="playtop"><button class="ibtn" id="backBtn">←</button>' +
        '<div class="ttl"><b>' + esc(c.scenario.title) + '</b><span>' + esc(c.name) + ' · ' + esc(c.genre) + '</span></div>' +
        '<span class="chip acc">' + esc(sc.ch) + '</span></div>' +
      '<div class="play-wrap">' +
        '<div class="stage">' +
          '<div class="bgi"><img src="' + c.portrait + '" alt=""></div>' +
          '<div class="stage-in">' +
            '<div class="stage-top"><span class="loc">' + esc(sc.place) + '</span>' +
              '<span class="tc"><b>' + esc(sc.time) + '</b>SCENE ' + ('  0' + sc.n).slice(-2) + '</span></div>' +
            '<div class="stage-spacer"></div>' +
            '<div class="sceneid">' + esc(c.scenario.tag) + ' · ' + ('0' + sc.n) + ' / ' + ('0' + c.scenario.scenes.length).slice(-2) + '</div>' +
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
          '</div>' +
          '<div id="mediaHost"></div>' +
        '</div>' +
      '</div>';

    mediaHostRender(media);

    $('#backBtn').onclick = closePlay;
    $$('[data-ch]').forEach(function (b) {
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
    var pin = $('#promptIn');
    if (pin) pin.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
  }

  function pick(i) {
    var c = cur(), p = playOf(c), sc = c.scenario.scenes[p.s], ch = sc.choices[i];
    p.aff = Math.max(0, Math.min(100, p.aff + (ch.aff || 0)));
    p.ten = Math.max(0, Math.min(100, p.ten + (ch.ten || 0)));
    p.react = { t: 'choice', i: i };
    p.picks = (p.picks || 0) + 1;
    savePlay(c, p);
    renderPlay();
    var r = $('#view-play .react');
    if (r) r.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function freeSay() {
    var inp = $('#freeIn'); if (!inp) return;
    var txt = inp.value.trim(); if (!txt) return;
    var c = cur(), p = playOf(c), sc = c.scenario.scenes[p.s];
    p.aff = Math.max(0, Math.min(100, p.aff + 3));
    p.ten = Math.max(0, Math.min(100, p.ten + 2));
    p.react = { t: 'free', text: txt, i: Math.floor(Math.random() * (sc.free || [1]).length) };
    p.picks = (p.picks || 0) + 1;
    savePlay(c, p);
    renderPlay();
    var me = $('#view-play .react');
    if (me) me.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function nextScene() {
    var c = cur(), p = playOf(c);
    var max = c.scenario.scenes.length - 1;
    if (p.s >= max) {
      p.done = true;
      var end = c.scenario.endings[0];
      for (var i = 0; i < c.scenario.endings.length; i++) if (p.aff >= c.scenario.endings[i].min) { end = c.scenario.endings[i]; break; }
      p.end = end.id;
      savePlay(c, p); renderPlay(); window.scrollTo({ top: 0 });
      return;
    }
    p.s += 1; p.react = null; savePlay(c, p);
    renderPlay(); window.scrollTo({ top: 0 });
  }

  function endingHTML(c, p) {
    var e = null;
    for (var i = 0; i < c.scenario.endings.length; i++) if (c.scenario.endings[i].id === p.end) e = c.scenario.endings[i];
    if (!e) e = c.scenario.endings[c.scenario.endings.length - 1];
    return '<div class="playtop"><button class="ibtn" id="backBtn">←</button>' +
        '<div class="ttl"><b>' + esc(c.scenario.title) + '</b><span>ENDING · ' + esc(c.name) + '</span></div>' +
        '<span class="chip acc">' + esc(e.id) + ' END</span></div>' +
      '<div class="ending">' +
        '<div class="end-top"><span class="eb">XENARIO · ' + esc(c.scenario.tag) + '</span>' +
          '<h2>' + esc(e.title) + '</h2><span class="tag">' + esc(e.tag) + '</span></div>' +
        '<div class="etext">' + e.text.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>' +
        '<div class="estats">' +
          '<div><span>호감도</span><b style="color:#FF8EA8">' + p.aff + '</b></div>' +
          '<div><span>긴장도</span><b style="color:#8FB4FF">' + p.ten + '</b></div>' +
          '<div><span>선택</span><b>' + (p.picks || 0) + '</b></div>' +
        '</div>' +
        '<div class="eacts">' +
          '<button class="btn sm" id="chatGo">💬 ' + esc(c.name) + '와 이야기 계속</button>' +
          '<button class="btn ghost sm" id="replay">↺ 처음부터</button>' +
          '<button class="btn ghost sm" id="collGo">🎞️ 컬렉션</button>' +
        '</div>' +
      '</div>';
  }

  function bindEnding(c, p) {
    $('#backBtn').onclick = closePlay;
    $('#chatGo').onclick = function () { UI.tab = 'chat'; ssSet('xn.tab', 'chat'); UI.playOpen = false; renderAll(); window.scrollTo({ top: 0 }); };
    $('#replay').onclick = function () { savePlay(c, newPlay()); renderPlay(); window.scrollTo({ top: 0 }); };
    $('#collGo').onclick = function () { UI.tab = 'coll'; ssSet('xn.tab', 'coll'); UI.playOpen = false; renderAll(); window.scrollTo({ top: 0 }); };
  }

  /* ═════════════════ media generation ═════════════════ */
  function mediaFor(c, sc) {
    var key = 'xn.gen.' + c.id + '.' + sc.n;
    return load(key, { photo: null, video: null });
  }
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
      inner = '<div class="fimg clip">' + clipMediaHTML(it.id, c0, it.asset) +
        '<span class="vbadge">🎬 5s LOOP</span>' +
        '<button class="snd" data-snd="' + it.id + '" data-vid="vid-' + it.id + '" data-aud="aud-' + it.id + '" aria-label="사운드">🔈</button>' +
        '<audio id="aud-' + it.id + '" src="' + (c0.clipAudio || '') + '" loop preload="none"></audio></div>';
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

  /* 영상 프레임: 웹이면 MP4 우선, 실패/미지원 시 WebP 스틸로 폴백 */
  function clipMediaHTML(sfx, c, poster) {
    if (!WEB || !c) return '<img src="' + poster + '" alt="">';
    var vid = 'vid-' + sfx;
    var fb = 'fb-' + sfx;
    return '<video id="' + vid + '" class="vmp4" autoplay loop muted playsinline preload="auto" poster="' + poster + '">' +
      '<source src="' + mp4Of(c) + '" type="video/mp4"></video>' +
      '<img id="' + fb + '" class="vfall" src="' + poster + '" alt="" hidden>';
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
      /* 자동재생: 스크립트 재생 시도 + 화면에 들어올 때 다시 재생 (모바일/백그라운드 지연 대응) */
      var tryPlay = function () { var pr = v.play(); if (pr && pr.catch) pr.catch(function () { }); };
      tryPlay();
      if (window.IntersectionObserver) {
        try { var io = new IntersectionObserver(function (es) {
          es.forEach(function (e) { if (e.isIntersecting) tryPlay(); });
        }, { threshold: 0.2 }); io.observe(v); } catch (e) { }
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

  function startGen(kind) {
    if (genTimer) return;
    var c = cur(), p = playOf(c), sc = c.scenario.scenes[p.s];
    var pin = $('#promptIn');
    var prompt = pin ? pin.value.trim() : '';
    var host = $('#mediaHost');
    var box = document.createElement('div');
    box.className = 'genbox';
    box.innerHTML = '<div class="shots"></div>' +
      '<div class="gt"><span class="spin"></span>' + (kind === 'photo' ? 'IMAGE ENGINE' : 'VIDEO ENGINE') + ' · ' + (kind === 'photo' ? 'STILL' : '5 SEC') + '</div>' +
      '<div class="msg" id="genMsg"></div><div class="pbar"><i id="genBar"></i></div>';
    host.insertBefore(box, host.firstChild);

    var msgs = kind === 'photo'
      ? ['장면의 빛과 그림자를 읽는 중…', '카메라 앵글을 잡는 중…', '프레임을 렌더링하는 중…', '색 보정 중…']
      : ['장면의 움직임을 설계하는 중…', '시네마틱 컷을 만드는 중…', '프레임을 이어 붙이는 중…', '영상 인코딩 중…'];
    var pct = 0, mi = 0;
    $('#genMsg').textContent = msgs[0];    genTick = setInterval(function () {
      pct = Math.min(96, pct + 7 + Math.random() * 9);
      var bar = $('#genBar'); if (bar) bar.style.width = pct + '%';
      var m = Math.floor(pct / 25); if (m !== mi && msgs[m]) { mi = m; var el = $('#genMsg'); if (el) el.textContent = msgs[m]; }
    }, 320);

    genTimer = setTimeout(function () {
      clearInterval(genTick); genTick = null; genTimer = null;
      var bar = $('#genBar'); if (bar) bar.style.width = '100%';
      var asset = kind === 'photo' ? c.still : c.clip;
      var base = kind === 'photo' ? sc.photo : sc.video;
      var key = 'xn.gen.' + c.id + '.' + sc.n;
      var st = load(key, { photo: null, video: null });
      var item = {
        id: kind + '-' + c.id + '-' + sc.n,
        c: c.id, kind: kind, asset: asset, scene: sc.n,
        cap: prompt ? base.cap + ' — “' + prompt + '”' : base.cap,
        tags: promptTags(prompt, base.tags),
        crop: base.crop || { x: '50%', y: '40%', z: 1 },
        prompt: prompt || '', at: todayLabel() + ' ' + nowHM(), src: 'scene',
        place: sc.place
      };
      st[kind] = item; save(key, st);
      var added = collAdd(item);
      if (box.parentNode) box.parentNode.removeChild(box);
      mediaHostRender(st);
      toast(added ? '생성 완료 · 컬렉션에 저장했어요' : '컬렉션에 이미 저장된 장면이에요');
    }, kind === 'photo' ? 2300 : 3200);
  }

  /* ═════════════════ chat ═════════════════ */
  function hey(c) { return { seoyeon: '형사님', harin: '선배', jiwoo: '선생님', luna: '손님', chaea: '공자님' }[c.id] || '당신'; }

  function renderChat() {
    var c = cur(), st = chatOf(c);
    if (!st.m.length) {
      c.chat.greeting.forEach(function (t, i) {
        st.m.push({ r: 'her', t: t, ts: nowHM() });
      });
      save('xn.chat.' + c.id, st);
    }
    var bubbles = st.m.map(function (m) {
      if (m.img) {
        return '<div class="msg pic"><div class="av2"><img src="' + c.portrait + '" alt=""></div>' +
          '<div class="bub"><img src="' + m.img + '" alt=""><div class="cap">' + esc(m.cap || '') + '</div></div></div>';
      }
      if (m.r === 'me') return '<div class="msg me"><div class="bub">' + esc(m.t) + '<span class="t">' + esc(m.ts || '') + '</span></div></div>';
      return '<div class="msg"><div class="av2"><img src="' + c.portrait + '" alt=""></div>' +
        '<div class="bub">' + esc(m.t) + '<span class="t">' + esc(m.ts || '') + '</span></div></div>';
    }).join('');

    $('#view-chat').innerHTML =
      '<div class="chattop"><img class="mini" src="' + c.portrait + '" alt="">' +
        '<div class="who"><b>' + esc(c.name) + ', ' + c.age + '</b><span>' + esc(c.genre) + '</span></div>' +
        '<div class="acts"><button class="iconbtn" id="chatPlay" title="시나리오">🎭</button>' +
        '<button class="iconbtn" id="chatCam" title="사진">📸</button></div></div>' +
      '<div class="thread" id="thread"><div class="daymark">' + todayLabel() + ' · 1:1</div>' + bubbles + '</div>' +
      '<div class="sugs" id="sugs">' + c.chat.sug.map(function (s) { return '<button class="sug">' + esc(s) + '</button>'; }).join('') + '</div>' +
      '<div class="composer"><input id="chatIn" type="text" maxlength="200" placeholder="' + esc(c.name) + '에게 말 걸기"><button class="shot" id="chatShot">📸</button><button class="send" id="chatSend">↑</button></div>';

    $('#chatPlay').onclick = function () { openPlay(c.id); };
    $('#chatCam').onclick = function () { requestPhoto(); };
    $('#chatShot').onclick = function () { requestPhoto(); };
    $('#chatSend').onclick = sendChat;
    $('#chatIn').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); sendChat(); } });
    $$('#sugs .sug').forEach(function (b) {
      b.onclick = function () { $('#chatIn').value = b.textContent; sendChat(); };
    });
    scrollThread();
  }

  function scrollThread() {
    setTimeout(function () { window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }); }, 60);
  }

  function pushMsg(c, m) {
    var st = load('xn.chat.' + c.id, { m: [] });
    m.ts = m.ts || nowHM();
    st.m.push(m);
    if (st.m.length > 200) st.m = st.m.slice(-200);
    save('xn.chat.' + c.id, st);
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

  function sendChat() {
    var inp = $('#chatIn'); if (!inp) return;
    var txt = inp.value.trim(); if (!txt) return;
    var c = cur();
    if (/사진|모습|보여|얼굴|셀카/.test(txt)) { inp.value = ''; pushMsg(c, { r: 'me', t: txt }); renderChat(); requestPhoto(true); return; }
    inp.value = '';
    pushMsg(c, { r: 'me', t: txt });
    renderChat();
    var i2 = $('#chatIn'); if (i2) i2.focus();
    typing(true);
    clearTimeout(chatTimer);
    chatTimer = setTimeout(function () {
      typing(false);
      var p = playOf(c);
      var line = replyOf(c, txt);
      if (p.s > 0 && !p.done && Math.random() < 0.28) {
        var sc = c.scenario.scenes[p.s];
        line = line + ' ' + (c.id === 'seoyeon' ? '아까 ' + sc.place + '에서 한 얘기, 아직 마음에 걸려요.' :
          c.id === 'harin' ? '아까 ' + sc.place + '에서 들려준 이야기, 계속 생각나요.' :
            c.id === 'jiwoo' ? '아까 ' + sc.place + '에서 한 말, 아직 생각 중이에요.' :
              c.id === 'luna' ? '아까 ' + sc.place + '에서 본 거, 자꾸 떠올라요.' :
                '아까 ' + sc.place + '에서의 일, 잊히지 않습니다.');
      }
      pushMsg(c, { r: 'her', t: line });
      renderChat();
      var i3 = $('#chatIn'); if (i3) i3.focus();
      if (Math.random() < 0.22 && c.chat.generic.length) {
        clearTimeout(chatTimer);
        chatTimer = setTimeout(function () {
          typing(false);
          pushMsg(c, { r: 'her', t: replyOf(c, txt + ' ' + line) });
          renderChat();
        }, 900 + Math.random() * 700);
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
      pushMsg(c, { r: 'her', t: ph.line });
      pushMsg(c, { r: 'her', img: c.portrait, cap: ph.cap });
      renderChat();
      var n = load('xn.chatpic.' + c.id, 0) + 1;
      save('xn.chatpic.' + c.id, n);
      var item = {
        id: 'chat-' + c.id + '-' + n, c: c.id, kind: 'photo', asset: c.portrait, scene: 0,
        cap: ph.cap, tags: ['#1:1채팅', '#' + c.tag.toLowerCase(), '#스틸컷'],
        crop: { x: '50%', y: '26%', z: 1 }, prompt: '', at: todayLabel() + ' ' + nowHM(), src: 'chat', place: 'CHAT'
      };
      var added = collAdd(item);
      if (added) toast('사진을 받았어요 · 컬렉션에 저장');
    }, 1300 + Math.random() * 900);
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
          '<span class="kind ' + (it.kind === 'video' ? 'vid' : '') + '">' + (it.kind === 'video' ? '🎬 5s' : '📷') + ' · ' + esc(c.name) + '</span>' +
          '<span class="cb"><b>' + esc(it.cap) + '</b><span>' + esc(it.at) + '</span></span></button>';
      }).join('') + '</div>';
    }

    $('#view-coll').innerHTML =
      '<div class="sec-h"><h2>생성 보관함</h2><em>COLLECTION</em><span class="more">' + all.length + '개</span></div>' +
      '<div class="seg">' + [['all', '전체'], ['photo', '📷 사진'], ['video', '🎬 영상']].map(function (s) {
        return '<button class="' + (collFilter === s[0] ? 'on' : '') + '" data-f="' + s[0] + '">' + s[1] + '</button>';
      }).join('') + '</div>' + body +
      '<div class="footnote">생성된 이미지·영상은 XENARIO Alpha Test의 사전 제작 컷으로 렌더링됩니다.<br>' +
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
      ? clipMediaHTML('lb-' + it.id, c, it.asset) +
        '<button class="snd big" data-snd="lb-' + it.id + '" data-vid="vid-lb-' + it.id + '" data-aud="aud-lb-' + it.id + '">🔈 사운드</button>' +
        '<audio id="aud-lb-' + it.id + '" src="' + (c.clipAudio || '') + '" loop preload="none"></audio>'
      : '<img src="' + it.asset + '" alt="">';
    lb.innerHTML = '<div class="lbh"><b>' + esc(c.name) + ' · ' + (it.kind === 'video' ? '영상' : '사진') + '</b>' +
      '<button class="lbx" id="lbx">✕</button></div>' +
      '<div class="lbm">' + media + '</div>' +
      '<div class="lbf"><div class="cap">' + esc(it.cap) + '</div>' +
      '<div class="tags">' + (it.tags || []).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>' +
      '<div class="meta">' + esc(it.place || '') + ' · ' + esc(it.at) + (it.prompt ? ' · 프롬프트 반영' : '') +
      '<button class="del" id="lbDel">삭제</button></div></div>';
    lb.classList.add('on');
    bindSound(lb);
    bindVideoFallback(lb);
    $('#lbx').onclick = function () { lb.classList.remove('on'); lb.innerHTML = ''; };
    $('#lbDel').onclick = function () {
      collRemove(it.id); lb.classList.remove('on'); lb.innerHTML = '';
      toast('보관함에서 삭제했어요'); renderColl();
      var p = playOf(c), key = 'xn.gen.' + c.id + '.' + it.scene;
      if (it.src === 'scene') { var st = load(key, { photo: null, video: null }); st[it.kind] = null; save(key, st); }
    };
  }

  /* ═════════════════ tabs ═════════════════ */
  function setTab(t) {
    UI.tab = t; ssSet('xn.tab', t);
    if (t !== 'play') { UI.playOpen = false; ssSet('xn.playOpen', '0'); }
    renderAll(); window.scrollTo({ top: 0 });
  }

  function renderTabs() {
    var nav = $('#navseg');
    if (nav) $$('.nv', nav).forEach(function (b) {
      var on = b.getAttribute('data-tab') === UI.tab;
      b.classList.toggle('on', on);
      b.onclick = function () { setTab(b.getAttribute('data-tab')); };
    });
    else $$('.nv').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-tab') === UI.tab);
      b.onclick = function () { setTab(b.getAttribute('data-tab')); };
    });
  }

  function renderAll() {
    var c = cur();
    setAccent(c);
    renderStrip();
    renderTabs();
    var playOn = UI.tab === 'play' && UI.playOpen;
    $('#view-home').classList.toggle('on', UI.tab === 'play' && !playOn);
    $('#view-play').classList.toggle('on', playOn);
    $('#view-chat').classList.toggle('on', UI.tab === 'chat');
    $('#view-coll').classList.toggle('on', UI.tab === 'coll');
    if (UI.tab === 'play' && !playOn) renderHome();
    if (playOn) renderPlay();
    if (UI.tab === 'chat') renderChat();
    if (UI.tab === 'coll') renderColl();
  }

  /* ═════════════════ boot ═════════════════ */
  document.addEventListener('DOMContentLoaded', function () {
    $('#toast') && ($('#toast').textContent = '');
    renderAll();
    // 화면이 다시 보일 때 진행 상태 갱신
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && UI.tab === 'play' && UI.playOpen) renderPlay();
    });
  });
})();
