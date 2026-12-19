'use strict';
/* XENARIO · 캐스트별 신경망 보이스 설정 (api/tts.js 전용) — 5개 언어
   - 언어마다 그 언어의 MiniMax Speech 2.8 보이스를 캐릭터 성격에 맞춰 매핑합니다.
   - 5인이 서로 다른 사람처럼 들리도록 voice_id + speed + pitch(+ emotion)를 캐스트마다 다르게 잡았습니다.
     2026-12-19 실측(같은 문장 · 스트리밍 turbo · 음성 F0 중앙값 Hz):
       ko 서연 189 · 루나 216 · 지우 241 · 채아 258 · 하린 302   (2026-12-17 HD 실측)
       en 서연 146 · 채아 178 · 지우 183 · 루나 235 · 하린 308
       ja 서연 182 · 루나 195 · 지우 215 · 채아 271 · 하린 327
       zh 서연 170 · 루나 193 · 지우 219 · 채아 267 · 하린 314
       vi 서연 204 · 루나 235 · 지우 254 · 채아 294 · 하린 356   (같은 보이스 + 피치 5단)
   - 베트남어는 MiniMax 시스템 보이스가 Vietnamese_kindhearted_girl 하나뿐이라,
     피치(-4…+4)와 속도로 5인을 구분합니다(실측 간격 19Hz 이상).
   - voice_modify(음색 슬기)는 합성 시간이 2배로 늘어 대화 지연이 커져 쓰지 않습니다.
   - data.js / data-i18n-*.js / lib/chat-personas.js 의 캐스트 id 와 1:1로 맞춰야 합니다. */

var CAST = {
  /* 서연 · 느와르 형사물 — 차분하고 낮고 지적인 시크 톤 (가장 낮은 목소리) */
  seoyeon: {
    label: '차분·낮은 시크',
    voices: {
      ko: { voice_id: 'Korean_CalmLady', speed: 0.94, pitch: -2, emotion: 'neutral' },
      en: { voice_id: 'English_CalmWoman', speed: 0.95, pitch: -2, emotion: 'neutral' },
      ja: { voice_id: 'Japanese_CalmLady', speed: 0.94, pitch: -2, emotion: 'neutral' },
      zh: { voice_id: 'female-chengshu', speed: 0.94, pitch: -3, emotion: 'neutral' },
      vi: { voice_id: 'Vietnamese_kindhearted_girl', speed: 0.94, pitch: -4, emotion: 'neutral' }
    }
  },
  /* 하린 · 감성 로맨스 — 밝고 맑고 또렷한 발랄한 톤 (가장 밝고 빠른 목소리) */
  harin: {
    label: '밝고 맑은 발랄',
    voices: {
      ko: { voice_id: 'Korean_SassyGirl', speed: 1.04, pitch: 0, emotion: 'happy' },
      en: { voice_id: 'English_Upbeat_Woman', speed: 1.04, pitch: 1, emotion: 'happy' },
      ja: { voice_id: 'Japanese_GracefulMaiden', speed: 1.04, pitch: 1, emotion: 'happy' },
      zh: { voice_id: 'female-shaonv', speed: 1.04, pitch: 1, emotion: 'happy' },
      vi: { voice_id: 'Vietnamese_kindhearted_girl', speed: 1.04, pitch: 4, emotion: 'happy' }
    }
  },
  /* 지우 · 메디컬 — 따뜻하고 부드럽고 차분한 톤 */
  jiwoo: {
    label: '따뜻·부드러운 차분',
    voices: {
      ko: { voice_id: 'Korean_CaringWoman', speed: 0.99, pitch: -2, emotion: 'neutral' },
      en: { voice_id: 'Charming_Lady', speed: 0.98, pitch: -2, emotion: 'neutral' },
      ja: { voice_id: 'Japanese_KindLady', speed: 0.99, pitch: -1, emotion: 'neutral' },
      zh: { voice_id: 'Chinese (Mandarin)_Gentle_Senior', speed: 0.99, pitch: 0, emotion: 'neutral' },
      vi: { voice_id: 'Vietnamese_kindhearted_girl', speed: 0.99, pitch: 0, emotion: 'neutral' }
    }
  },
  /* 루나 · 네오서울 SF — 몽환적이고 나른하며 묘한 매력의 톤 */
  luna: {
    label: '몽환·나른한',
    voices: {
      ko: { voice_id: 'Korean_WiseElf', speed: 0.88, pitch: -1, emotion: 'neutral' },
      en: { voice_id: 'Serene_Woman', speed: 0.90, pitch: -2, emotion: 'neutral' },
      ja: { voice_id: 'Japanese_ColdQueen', speed: 0.88, pitch: -2, emotion: 'neutral' },
      zh: { voice_id: 'Chinese (Mandarin)_IntellectualGirl', speed: 0.90, pitch: -2, emotion: 'neutral' },
      vi: { voice_id: 'Vietnamese_kindhearted_girl', speed: 0.90, pitch: -1, emotion: 'neutral' }
    }
  },
  /* 채아 · 동양 판타지 — 단아하고 고아하며 은은한 울림이 있는 톤 */
  chaea: {
    label: '단아·고아한 울림',
    voices: {
      ko: { voice_id: 'Korean_ElegantPrincess', speed: 0.92, pitch: 2, emotion: 'neutral' },
      en: { voice_id: 'English_Graceful_Lady', speed: 0.92, pitch: 2, emotion: 'neutral' },
      ja: { voice_id: 'Japanese_DecisivePrincess', speed: 0.92, pitch: 2, emotion: 'neutral' },
      zh: { voice_id: 'female-yujie', speed: 0.92, pitch: 1, emotion: 'neutral' },
      vi: { voice_id: 'Vietnamese_kindhearted_girl', speed: 0.92, pitch: 2, emotion: 'neutral' }
    }
  }
};

/* 언어 → MiniMax language_boost */
var BOOST = { ko: 'Korean', en: 'English', ja: 'Japanese', zh: 'Chinese', vi: 'Vietnamese' };

function normLang(v) {
  var s = String(v == null ? '' : v).trim().toLowerCase();
  if (s.indexOf('zh') === 0) return 'zh';
  if (s.indexOf('ja') === 0) return 'ja';
  if (s.indexOf('vi') === 0) return 'vi';
  if (s.indexOf('en') === 0) return 'en';
  return 'ko';
}

function get(id, lang) {
  var k = String(id || '').trim().toLowerCase();
  if (!CAST[k]) return null;
  var L = normLang(lang);
  var cfg = CAST[k].voices[L] || CAST[k].voices.ko;
  var out = { voice_id: cfg.voice_id, speed: cfg.speed, pitch: cfg.pitch, emotion: cfg.emotion || 'neutral', modify: {} };
  return { id: k, lang: L, boost: BOOST[L], cfg: out };
}

function list(lang) {
  var out = {};
  Object.keys(CAST).forEach(function (k) { out[k] = get(k, lang).cfg.voice_id; });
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

module.exports = { CAST: CAST, BOOST: BOOST, normLang: normLang, get: get, list: list, prep: prep };
