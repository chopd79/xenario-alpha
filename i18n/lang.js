/* XENARIO · 언어 선택 부트스트랩 — data.js 보다 먼저 실행됩니다.
   ?lang= → localStorage(xn.lang) → 브라우저 언어 순으로 고르고,
   ko 가 아니면 그 언어의 번역 데이터(i18n/xn-<lang>.js)를 문서에 바로 끼워 넣습니다(동기 로드). */
(function () {
  'use strict';
  var CODES = ['ko', 'en', 'ja', 'zh', 'vi'];
  function norm(v) {
    var s = String(v == null ? '' : v).trim().toLowerCase();
    if (s.indexOf('zh') === 0) return 'zh';
    if (s.indexOf('ja') === 0) return 'ja';
    if (s.indexOf('vi') === 0) return 'vi';
    if (s.indexOf('en') === 0) return 'en';
    if (s.indexOf('ko') === 0) return 'ko';
    return '';
  }
  var q = '', saved = '', nav = '';
  try { q = norm(new URLSearchParams(location.search).get('lang')); } catch (e) { }
  try { saved = norm(localStorage.getItem('xn.lang')); } catch (e) { }
  try { nav = norm((navigator.language || navigator.userLanguage || '').slice(0, 2)); } catch (e) { }
  var lang = q || saved || nav || 'ko';
  if (CODES.indexOf(lang) < 0) lang = 'ko';
  window.XN_LANG = lang;
  window.XN_LANGS = CODES;
  if (lang !== 'ko') {
    var v = window.XN_BUILD || '0307';
    document.write('<script src="i18n/xn-' + lang + '.js?v=' + v + '"><\/script>');
  }
})();
