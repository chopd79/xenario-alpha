'use strict';
/* XENARIO · 캐스트별 신경망 보이스 설정 (api/tts.js 전용)
   - MiniMax Speech 2.8 의 한국어 전용 보이스를 캐릭터 성격에 맞춰 매핑합니다.
   - 목소리·속도·피치·감정·음색(voice_modify)을 캐스트마다 다르게 잡아
     5명이 서로 다른 사람처럼 들리게 합니다. (FAL_KEY만 있으면 동작)
   - data.js / lib/chat-personas.js 의 캐스트 id 와 1:1로 맞춰야 합니다. */

var CAST = {
  /* 서연 · 27 · 형사 · 느와르 — 차분하고 낮고 지적인 시크 톤 */
  seoyeon: {
    label: '차분·낮은 시크',
    voice_id: 'Korean_ColdGirl',
    speed: 0.93,
    pitch: -2,
    emotion: 'neutral',
    modify: { intensity: -12, timbre: -6 }
  },
  /* 하린 · 24 · 아이돌 — 밝고 맑고 또렷한 발랄한 톤 */
  harin: {
    label: '밝고 맑은 발랄',
    voice_id: 'Korean_CheerfulLittleSister',
    speed: 1.06,
    pitch: 2,
    emotion: 'happy',
    modify: { intensity: 10, timbre: 6 }
  },
  /* 지우 · 29 · 의사 — 따뜻하고 부드럽고 차분한 톤 */
  jiwoo: {
    label: '따뜻·부드러운 차분',
    voice_id: 'Korean_GentleWoman',
    speed: 0.98,
    pitch: 0,
    emotion: 'neutral',
    modify: { intensity: -4, timbre: 2 }
  },
  /* 루나 · 21 · 2099 기억 거래상 — 몽환적이고 나른하며 묘한 매력의 톤 */
  luna: {
    label: '몽환·나른한',
    voice_id: 'Korean_WiseElf',
    speed: 0.9,
    pitch: -1,
    emotion: 'neutral',
    modify: { intensity: -14, timbre: 10 }
  },
  /* 채아 · 23 · 고전 사극 — 단아하고 고아하며 은은한 울림이 있는 톤 */
  chaea: {
    label: '단아·고아한 울림',
    voice_id: 'Korean_ElegantPrincess',
    speed: 0.92,
    pitch: 0,
    emotion: 'neutral',
    modify: { intensity: -8, timbre: 8 }
  }
};

function get(id) {
  var k = String(id || '').trim().toLowerCase();
  return CAST[k] ? { id: k, cfg: CAST[k] } : null;
}

function list() {
  var out = {};
  Object.keys(CAST).forEach(function (k) { out[k] = CAST[k].voice_id; });
  return out;
}

/* TTS 로 읽기 좋게 다듬기 — 무대지시·이모지·따옴표를 걷어내고
   말줄임(…)은 실제 쉼으로, 웃음은 웃음 소리로 바꿉니다. */
function prep(text, max) {
  var s = String(text == null ? '' : text);
  s = s.replace(/<[^>\n]{1,40}>/g, ' ');                 /* 남아 있는 태그 제거 */
  s = s.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, ' '); /* 이모지 */
  s = s.replace(/[“”"‘’『』「」]/g, '');
  s = s.replace(/ㅋ{2,}/g, '(laughs)').replace(/ㅎ{2,}/g, '(laughs)');
  s = s.replace(/[~～]+/g, ' ');
  s = s.replace(/…+|\.{3,}/g, ' <#0.32#> ');
  s = s.replace(/[—–]+/g, ', ');
  s = s.replace(/[ \t\u00A0]+/g, ' ');
  s = s.replace(/\s*\n+\s*/g, ' ');
  s = s.replace(/(<#[\d.]+#>\s*)+$/,'').trim();
  if (max && s.length > max) s = s.slice(0, max).replace(/[ ,]+$/,'');
  return s;
}

module.exports = { CAST: CAST, get: get, list: list, prep: prep };
