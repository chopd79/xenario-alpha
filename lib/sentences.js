'use strict';
/* XENARIO · 문장 나르기 — 스트리밍 답변을 말풍선/음성 단위(문장)로 잘라 줍니다.
   api/chat.js(서버)가 LLM 토큰을 받는 동안 문장이 끝날 때마다 하나씩 흘려보내고,
   app.js(클라이언트)도 같은 규칙으로 한 번 더 나눠 첫 문장을 가장 먼저 읽습니다.
   규칙이 어긋나면 음성과 말풍선이 따로 놀기 때문에 두 곳의 규칙은 같게 유지해야 합니다. */

var END = '…。？！!?.';
var SOFT_END = ',、';

/* buf 안에서 "여기서 자르면 되는" 첫 위치(자를 글자 수, 포함)를 찾습니다. 없으면 -1. */
var CJK_END = '。？！';

function cutAt(buf, hard) {
  for (var i = 0; i < buf.length; i++) {
    var ch = buf.charAt(i);
    var next = buf.charAt(i + 1);
    if (CJK_END.indexOf(ch) >= 0) return i + 1;   /* 일본어·중국어는 띄어쓰기가 없어 바로 자릅니다 */
    if (END.indexOf(ch) >= 0) {
      /* 문장부호 뒤에 공백이 오면 문장이 끝난 것으로 봅니다.
         "…별거 없었어요" 처럼 앞에 붙은 말줄임은 다음 글자가 바로 이어지므로 자르지 않습니다. */
      if (next === ' ' || next === '\n') return i + 1;
      continue;
    }
    /* 쉼표 뒤라도 앞 덩어리가 길면(45자↑) 소리부터 먼저 내보냅니다. */
    if (SOFT_END.indexOf(ch) >= 0 && i >= 44) return i + 1;
    /* 문장부호가 아주 오래 없는 문장은 70자에서 단어 경계로 자릅니다. */
    if (i >= 70 && ch === ' ') return i + 1;
  }
  return -1;
}

/* 완성된 문장들 + 아직 끝나지 않은 나머지를 돌려줍니다. */
function take(buf) {
  var out = [];
  var rest = String(buf == null ? '' : buf);
  for (;;) {
    var k = cutAt(rest, false);
    if (k < 0) break;
    var piece = rest.slice(0, k);
    rest = rest.slice(k);
    var s = clean(piece);
    if (s) out.push(s);
  }
  return { out: out, rest: rest };
}

/* 남은 문자열을 마지막 문장까지 모두 잘라 냅니다. */
function all(text) {
  var t = String(text == null ? '' : text);
  var t1 = take(t);
  var out = t1.out.slice();
  var last = clean(t1.rest);
  if (last) out.push(last);
  return out;
}

/* 말풍선·TTS 에 쓰기 좋게 한 문장 다듬기 — 따옴표·별표 무대지시·중복 공백 정리 */
function clean(piece) {
  var s = String(piece == null ? '' : piece).trim();
  if (!s) return '';
  s = s.replace(/^[\s"'“”‘’「」『』]+/, '').replace(/[\s"'“”‘’「」『』]+$/, '');
  s = s.replace(/\*[^*\n]{1,60}\*/g, ' ');
  s = s.replace(/^[\s…]+/, function (m) { return /…/.test(m) ? '…' : ''; });
  s = s.replace(/\s{2,}/g, ' ').trim();
  if (!s || s === '…' || s === '.' || s === ',') return '';
  return s;
}

module.exports = { take: take, all: all, clean: clean };
