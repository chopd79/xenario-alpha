# XENARIO Alpha Test — 웹 데모

**v0.3.4 · 6인 캐스트 · 5개국어(한국어 · English · 日本語 · 中文 · Tiếng Việt)** — 헤더 오른쪽 언어 선택기에서 고르면 UI·캐스트·시나리오·1:1 대화·음성까지 그 언어로 바뀌고, 선택은 `localStorage(xn.lang)`에 남습니다. `?lang=en` 처럼 주소로도 지정할 수 있습니다.

> **v0.3.4 (build 0310) — 웹 잔재 링크 제거**: 웹 브라우저에서 동작하지 않는 피클 미니앱 전용 `prompt:` 프로토콜 링크(홈 하단 '＋ 새 캐스트 추가 요청', 생성 보관함 하단 '＋ 새 장면 소재 요청')를 `app.js`에서 제거하고, 5개국어 UI 문자열(`home.reqCast`·`home.reqScene`·`prompt.addCast`·`prompt.addScene`)도 `i18n/i18n.js`에서 함께 삭제. 정적 자산 캐시 버스터 v0310, 앱 버전 v0.3.4.

> **v0.3.4 — 석주 외국어(en·ja·zh·vi)도 강석주 대표 클로닝 보이스 + 딜레이 제거**: `lib/tts-casts.js`의 석주 Fish Audio 클로닝 모델(`c842598a324a440f8b751842849b2efc`, `s3-pro`)을 `ko` 전용에서 **5개 언어 전부**로 넓히고, `api/tts.js`가 Fish Audio `/v1/tts`의 chunked MP3 스트림을 첫 바이트부터 그대로 흘려보내도록(`latency: low`, 첫 바이트 약 0.25초) 바꿈. 4개국어 66문장(인사말·규칙·일반·사진·채팅 뱅크)을 같은 클로닝 목소리로 미리 생성해 `assets/voice/pack-seokju-{en,ja,zh,vi}.mp3`(각 66문장, 24kHz 모노 40kbps)로 묶고 `voices.js`에 `'seokju:en'` 같은 언어별 키로 매핑, `app.js`의 `voiceSrc()`가 지금 언어의 팩을 먼저 찾아 한국어처럼 0초 딜레이로 재생. `tts-casts.js`의 석주 외국어 MiniMax 보이스는 Fish 실패 시 폴백으로 유지. 정적 자산 캐시 버스터 v0309, 앱 버전 v0.3.4.

> **v0.3.3 — 석주 4개국어 번역 추가**: '석주'의 프로필·사진 6장 캡션·태그·시나리오 「라스트 테이크」 6화(제목·장면·대사·선택지·엔딩 3종)·1:1 채팅 인사말·추천 질문·규칙·사진 대사·채팅 뱅크(chatplus)를 en·ja·zh·vi 4개국어로 번역해 `i18n/xn-<lang>.js`에 추가. 이름·호칭·톤은 `lib/chat-personas.js` 페르소나와 맞췄고(Seokju / ソクジュ / 石柱 / Seokju · Writer / 作家さん / 编剧 / nhà biên kịch), 외국어 화면에서 석주의 대사는 한국어 음성 팩(`pack-seokju.mp3`, 한국어 문장 전용)을 타지 않고 선택 언어의 `/api/tts` 신경망 보이스로 재생됩니다(한국어는 종전대로 클로닝 팩 우선). 정적 자산 쿼리 v0308.

> **v0.3.2 — 실제 IP 테스트 캐스트 '석주' 추가**: 영화감독·바이커(할리 스타일 오토바이 + 검은 가죽 재킷, 체격 큰 건장한 스타일) 캐릭터. 강석주 대표님 실제 얼굴 기반 실사 사진 6장(`cast-seokju-1~6.jpg`) + 장면 스틸(`scene-seokju.jpg`), 6화 시나리오 「라스트 테이크」(촬영 현장·심야 편집실·빗길 라이딩·심야 바·새벽 라스트 테이크), 1:1 대화 뱅크 66문장. 1:1 대화 음성은 Fish Audio 클로닝 모델(`XENARIO Seokju`, reference `c842598a324a440f8b751842849b2efc`, s3-pro)로 생성한 `assets/voice/pack-seokju.mp3`(66문장, 24kHz 모노 40kbps)를 `voices.js`에 초 단위로 매핑했고, `data.js`의 `voicePack: true` 캐스트는 1:1 채팅에서도 사전 녹음 팩(실제 클로닝 목소리)을 먼저 재생합니다. 실시간 AI 답변(팩에 없는 문장)은 `/api/tts` → `FISH_API_KEY`가 Vercel 환경변수에 있으면 Fish Audio 클로닝(s3-pro), 없으면 MiniMax `Korean_ConfidentBoss`로 폴백합니다. `/api/chat` 페르소나는 5개국어. 석주 콘텐츠(프로필·시나리오·대화)도 v0.3.3부터 4개국어(en·ja·zh·vi)로 번역되어 표시됩니다.

| 언어 | 화면 | 대화 LLM | 음성(TTS) |
| --- | --- | --- | --- |
| ko 한국어 | `data.js` 원본 | `lang:ko` | `lib/tts-casts.js` Korean_* 6인 보이스 (석주는 Fish Audio 클로닝 우선) |
| en English | `i18n/xn-en.js` | `lang:en` | English_CalmWoman · English_Upbeat_Woman · Charming_Lady · Serene_Woman · English_Graceful_Lady · English_Trustworthy_Man(석주 폴백, 평소 Fish Audio 클로닝) |
| ja 日本語 | `i18n/xn-ja.js` | `lang:ja` | Japanese_CalmLady · GracefulMaiden · KindLady · ColdQueen · DecisivePrincess · Japanese_IntellectualSenior(석주 폴백, 평소 Fish Audio 클로닝) |
| zh 中文 | `i18n/xn-zh.js` | `lang:zh` | female-chengshu · female-shaonv · Gentle_Senior · IntellectualGirl · female-yujie · Chinese (Mandarin)_Reliable_Executive(석주 폴백, 평소 Fish Audio 클로닝) |
| vi Tiếng Việt | `i18n/xn-vi.js` | `lang:vi` | Vietnamese_kindhearted_girl (좁은 피치 −2…+2와 속도로 6인 구분, 석주는 피치 −2 · 평소 Fish Audio 클로닝) |

- 번역 데이터: `_i18n_build/`의 언어별 JSON(캐릭터 5인 · 시나리오 2종 · 채팅 뱅크, 그리고 v0.3.3에서 추가한 석주 `{lang}-char5.json`·`{lang}-chatplus-seokju.json`)을 `i18n/xn-<lang>.js`에 굽습니다. 원본 `data.js`는 한국어 그대로 두고, 고른 언어만 위에 덮어씁니다(로드되는 번역 파일은 한 언어분).
- UI 문구: `i18n/i18n.js`의 언어별 사전(약 135키) — 네비게이션·버튼·상태·모달·로딩/에러 메시지.
- 언어를 바꾸면 `location.reload()`로 그 언어 데이터를 다시 읽습니다(해시 라우팅이라 보던 화면 유지).

CAST 6인(서연·하린·지우·루나·채아·석주)과 함께하는 인터랙티브 시나리오 플레이 · 1:1 채팅 · 장면 생성 보관함의 웹 데모입니다.
등장인물과 사건은 모두 허구이며, 생성 이미지·영상은 사전 제작 컷으로 렌더링됩니다.

- 공식 주소: https://xenario-alpha.vercel.app/
- 미러: https://chopd79.github.io/xenario-alpha/
- 구성: `index.html` · `styles.css` · `app.js` · `data.js` · `chatplus.js` · `voices.js` · `i18n/`(언어 부트스트랩·UI 사전·번역 데이터) · `assets/` (인물/장면 이미지, 5초 MP4 클립 + WebP 폴백, 사운드, 대화 음성 팩 5개(324문장, v0.2.1부터 1:1 채팅은 /api/tts 신경망 보이스 사용), 로고/파비콘)
- v0.3.1: **1:1 대화 언어 분리 · 보이스 일관성 수정** — 대화 기록을 언어별 키(`xn.chat.<lang>.<castId>`)로 분리해 언어를 바꿔도 그 언어의 첫인사·대화만 보입니다(이전 단일 키 기록은 한국어만 `ko`로 옮기고 버림). AI 답변이 선택 언어와 다른 문자로 오면 말풍선으로 내보내지 않고 그 언어의 대사 엔진으로 폴백합니다(서버 `cleanReply`·`/api/chat` history 필터에서도 검사). `/api/tts` 는 텍스트 문자권으로 `lang` 을 한 번 더 보정(`detectLang`)하고, 스트리밍·완성본 모두 같은 모델(기본 `speech-2.8-hd`)을 써서 경로에 따라 음색이 바뀌지 않게 했습니다. 피치는 모든 언어 −2…+2 안으로 좁혔고, Web Speech 폴백도 현재 언어 음성으로 읽습니다.
- v0.3.0: **5개국어 글로벌 업그레이드** — 언어 선택기(ko/en/ja/zh/vi) · UI·캐스트·시나리오·채팅 뱅크 전면 번역(`i18n/`) · `/api/chat`·`/api/tts` 에 `lang` 파라미터(언어별 페르소나·보이스·language_boost·캐시 키) · 추천 답변도 선택 언어로.
- v0.2.2: **1:1 음성 대화 실시간화(문장 단위 스트리밍 파이프라이닝)** — AI 답변이 문장 단위로 흘러나오고(`POST /api/chat?stream=1`, `text/event-stream`), 첫 문장이 도착하는 즉시 그 문장만 `GET /api/tts?stream=1`로 보내 fal의 오디오 스트림(`fal-ai/minimax/speech-2.8-turbo`, mp3 바이트)을 받는 대로 브라우저에 흘려보냅니다. 첫 음성이 나오기까지 **중간값 4.2초 → 2.1초**(실측 8회 1.9~2.3초, 캐시된 문장 0.9초). 첫 문장은 `<audio src>`로 받는 즉시 재생, 다음 문장들은 도착하자마자 미리 받아(blob) 끊김 없이 이어 재생하며, 같은 문장은 서버·브라우저 캐시로 재과금 없이 재생됩니다. 캐릭터별 음색·속도·피치·감정(`lib/tts-casts.js`)은 그대로입니다. 스트리밍이 막힌 환경(미니앱 중계·구버전 백엔드·일부 브라우저)은 완성 JSON + 문장별 완성 MP3 → Web Speech 순서로 자동 폴백합니다.
- v0.2.1: **1:1 채팅 전용 신경망 보이스(5인 각자 목소리)** — `POST /api/tts`(fal.ai `fal-ai/minimax/speech-2.8-hd`, 폴백 `speech-2.8-turbo`)가 캐스트별 한국어 전용 보이스(MiniMax `Korean_*`)로 말풍선을 읽어 줍니다. 서연 `Korean_CalmLady`(차분·낮음, speed .94/pitch -2) · 하린 `Korean_SassyGirl`(밝고 발랄, 1.04/0 · 감정 happy) · 지우 `Korean_CaringWoman`(따뜻·차분, .99/-2) · 루나 `Korean_WiseElf`(몽환·나른, .88/-1) · 채아 `Korean_ElegantPrincess`(단아·고아, .92/+2). 실측 F0 중앙값 189·302·241·216·258Hz로 5인이 구분되고, 생성 음성을 다시 받아써(wizper) 한국어 발음이 그대로 들리는 것을 확인했습니다. 다음 말풍선은 **메모리 캐시**(최대 26문장)로 재과금 없이 즉시 재생, 문장을 만드는 동안 버튼이 `🔊 준비 중`으로 바뀌고, 실패하면 그 문장만 Web Speech로 폴백합니다. iOS 자동재생을 위해 첫 터치에서 무음 프라이밍을 합니다.
- v0.2.0: **1:1 채팅 실시간 AI 일상대화** — `POST /api/chat`(fal.ai `openrouter/router`, 기본 `google/gemini-2.5-flash-lite`)이 캐스트별 세계관·성격·말투로 상대가 방금 한 말에 바로 반응하는 1~3문장 메신저 대화를 생성. 이전 대화(`history`) 문맥 유지 · 응답 중 `입력 중…` 타이핑 인디케이터 · 동적 대사는 Web Speech API(한국어 여성 음성)로 바로 읽기 · 실패 시 기존 대사 엔진 v2로 자동 폴백 · 추천 질문에 일상 질문 2종 추가 · 미니앱은 자체 백엔드 `app.py`(miniapps/xenario-beta)가 Vercel `/api/chat`으로 중계
- v0.1.9: 루나 5번째 무드 컷을 2099 네온 라운지의 `사이버글램`(홀로그램 크롭 재킷·하이슬릿 테크웨어 드레스·네온 라인 부츠)으로 새로 생성해 교체(ELEGANT → CYBER GLAM, 캡션·태그 갱신) · 모든 영상 플레이어를 무한 반복 → 1회 재생 후 정지로 변경하고 재생/일시정지(▶/⏸) 버튼 추가(시나리오 생성 카드·컬렉션 전체화면 공통)
- v0.1.8: CAST 5인 전원 실사 사진 5장씩 완성(대표 포트레이트·전신·스냅·스토리·섹시 무드 컷) — 하린·지우·루나·채아의 나머지 컷을 동일 인물 기준으로 새로 생성해 교체, 갤러리 캡션/태그 갱신
- v0.1.6: 시나리오 선택지에 `제나리오 추천 답변`(rec) 표시 + 반짝임 효과, 대화 엔진 v2(주제·감정·맥락·중복 방지·되묻기), 캐스트별 고정 여성 음성(사전 녹음 MP3를 Web Audio로 재생), 영상 시작부터 소리 재생(muted=false), 영상 프롬프트 영문 시각 묘사 전용(한글 자막 굽기 방지), XENARIO 심볼 로고·파비콘
- 웹에서는 원본 MP4(`assets/clip-*.mp4`)가 소리와 함께 자동 재생(1회 재생 후 정지)됩니다. 재생/일시정지(▶/⏸) 버튼으로 다시 재생하거나 멈출 수 있고, 끝난 뒤 ▶를 누르면 처음부터 다시 재생합니다. 브라우저가 소리 있는 자동재생을 막는 경우 무음으로 먼저 재생하고, 다음 화면 터치에서 자동으로 소리를 켭니다. 재생이 불가한 환경에서는 WebP 스틸로 자동 폴백합니다.
- 1:1 채팅의 말풍선은 v0.2.1부터 **캐스트별 신경망 보이스(`POST /api/tts`)** 로 읽습니다. 사전 녹음 팩(`assets/voice/pack-<cast>.mp3`, 324문장)은 시나리오·구버전 호환용으로 남아 있고, 백엔드가 없거나 실패하면 브라우저 음성 합성(한국어 여성 음성 고정)으로 폴백합니다.

## AI 영상 생성 백엔드 (Vercel + fal.ai)

`api/` 아래 Serverless Functions 4개가 `🎬 장면 영상 생성`(실제 AI 영상)과 `💬 1:1 채팅`(실시간 AI 일상대화)을 처리합니다. 백엔드가 없거나 실패하면 기존 사전 제작 컷·규칙 기반 대사로 자동 폴백합니다.

| 엔드포인트 | 하는 일 |
| --- | --- |
| `POST /api/generate-video` | fal.ai 큐에 생성 요청 제출 → `request_id` · `status_url` · `response_url` 반환 (이미지 URL이 있으면 image-to-video, 없으면 text-to-video) |
| `GET /api/video-status?request_id=…` | `IN_QUEUE` · `IN_PROGRESS` · `COMPLETED` 상태와 완성된 MP4 `video.url` 반환 |
| `POST /api/chat` | `{ cast, message, history, lang?, stream? }` → 캐스트 페르소나 시스템 프롬프트 + 대화 문맥으로 fal.ai `openrouter/router` LLM 호출 → `{ ok:true, reply, cast, model, usage, sentences }`. `stream=1`이면 `text/event-stream`으로 문장이 끝날 때마다 `{"type":"s","i":0,"t":"…"}` 를 흘려보내고 마지막에 `{"type":"e","reply","model"}` (실패 시 5xx → 클라이언트가 기존 대사로 폴백) |
| `POST/GET /api/tts` | `{ cast, text, lang?, stream? }` → 캐스트 전용 **신경망 보이스 MP3**(`audio/mpeg`, `X-TTS-Voice`·`X-TTS-Model`·`X-TTS-Duration` 헤더). MiniMax Speech 2.8 한국어 보이스 + 캐스트별 속도/피치/감정, 문장 캐시, 실패 시 502 JSON → 클라이언트가 Web Speech로 폴백. `stream=1`(또는 `GET /api/tts?cast=…&text=…&stream=1`)이면 fal `/stream`의 mp3 바이트를 받는 대로 중계(첫 음절 ~0.7초)하고 완성된 오디오는 서버 캐시에 채웁니다 (미니앱은 `app.py`가 중계) |
| `GET /api/health` | `FAL_KEY` 등록 여부(`configured: true/false`)·채팅 모델·TTS 모델/보이스 설정 반환 — 키 값은 절대 노출하지 않음 |

모든 `/api/*` 응답에 CORS 헤더가 붙습니다(`https://chopd79.github.io`는 오리진 에코, 그 외에는 `*`, `OPTIONS` preflight 포함).

### 환경변수 (Vercel → Settings → Environment Variables)

| 이름 | 필수 | 설명 |
| --- | --- | --- |
| `FAL_KEY` | ✅ | fal.ai API 키 (`fal.ai/dashboard/keys`) |
| `FAL_VIDEO_MODEL_I2V` | | 기본 `minimax/h3-max-turbo/image-to-video` |
| `FAL_VIDEO_MODEL_T2V` | | 기본 `minimax/h3-max-turbo/text-to-video` |
| `FAL_VIDEO_RESOLUTION` | | `480P` · `768P` · `1080P` (기본 `768P`) |
| `FAL_CHAT_MODEL` | | `/api/chat` 기본 모델 (기본 `google/gemini-2.5-flash-lite`) |
| `FAL_CHAT_MODEL_FALLBACK` | | 첫 모델 실패 시 재시도 모델 (기본 `google/gemini-3.8-flash`) |
| `FAL_TTS_MODEL` | | `/api/tts` 기본 모델 (기본 `fal-ai/minimax/speech-2.8-hd`) |
| `FAL_TTS_MODEL_FALLBACK` | | TTS 실패 시 재시도 모델 (기본 `fal-ai/minimax/speech-2.8-turbo`) |
| `FAL_TTS_STREAM_MODEL` | | 스트리밍 TTS 모델 (기본은 `FAL_TTS_MODEL`·`speech-2.8-hd` 와 같은 모델) — 완성본과 같은 음색 유지를 위해 비워 둡니다 |
| `XENARIO_API_TOKEN` | | 넣으면 `x-xenario-token` 헤더가 일치해야 통과(공개 엔드포인트 보호용) |

### 배포 3단계

1. `vercel.com/new` → `chopd79/xenario-alpha` Import → Framework Preset **Other**, Root Directory **./** 그대로 Deploy.
2. `fal.ai/dashboard/keys`에서 API 키 발급 → Vercel 프로젝트 **Settings → Environment Variables**에 `FAL_KEY` 추가 → **Deployments → Redeploy**.
3. 정적 페이지는 AI 백엔드 주소가 `https://xenario-alpha.vercel.app`로 기본 설정되어 있어 자동으로 `/api/health`를 확인합니다. 다른 주소로 바꿀 때만 `🎬 장면 영상 생성` 아래 **AI 백엔드 주소** 칸에 입력하고 **연결**(또는 `?api=https://…`)하면 되고, 주소는 `localStorage`에 남습니다.

비용 참고: 영상 기본 모델(H3 Max Turbo)은 초당 $0.015로 5초 클립 1편 ≈ **$0.075**, 음성은 MiniMax Speech 2.8 HD $0.10/1,000자 · Turbo $0.06/1,000자로 한 문장(약 40자) ≈ **$0.004**입니다. 같은 문장은 서버·브라우저 캐시로 다시 과금되지 않습니다. 생성은 보통 1~3분 걸리고, 화면은 그동안 `AI 영상 생성 중…`으로 상태를 보여줍니다.
