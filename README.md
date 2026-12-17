# XENARIO Alpha Test — 웹 데모

CAST 5인(서연·하린·지우·루나·채아)과 함께하는 인터랙티브 시나리오 플레이 · 1:1 채팅 · 장면 생성 보관함의 웹 데모입니다.
등장인물과 사건은 모두 허구이며, 생성 이미지·영상은 사전 제작 컷으로 렌더링됩니다.

- 공식 주소: https://xenario-alpha.vercel.app/
- 미러: https://chopd79.github.io/xenario-alpha/
- 구성: `index.html` · `styles.css` · `app.js` · `data.js` · `chatplus.js` · `voices.js` · `assets/` (인물/장면 이미지, 5초 MP4 클립 + WebP 폴백, 사운드, 대화 음성 팩 5개(324문장), 로고/파비콘)
- v0.2.0: **1:1 채팅 실시간 AI 일상대화** — `POST /api/chat`(fal.ai `openrouter/router`, 기본 `google/gemini-2.5-flash-lite`)이 캐스트별 세계관·성격·말투로 상대가 방금 한 말에 바로 반응하는 1~3문장 메신저 대화를 생성. 이전 대화(`history`) 문맥 유지 · 응답 중 `입력 중…` 타이핑 인디케이터 · 동적 대사는 Web Speech API(한국어 여성 음성)로 바로 읽기 · 실패 시 기존 대사 엔진 v2로 자동 폴백 · 추천 질문에 일상 질문 2종 추가 · 미니앱은 자체 백엔드 `app.py`(miniapps/xenario-beta)가 Vercel `/api/chat`으로 중계
- v0.1.9: 루나 5번째 무드 컷을 2099 네온 라운지의 `사이버글램`(홀로그램 크롭 재킷·하이슬릿 테크웨어 드레스·네온 라인 부츠)으로 새로 생성해 교체(ELEGANT → CYBER GLAM, 캡션·태그 갱신) · 모든 영상 플레이어를 무한 반복 → 1회 재생 후 정지로 변경하고 재생/일시정지(▶/⏸) 버튼 추가(시나리오 생성 카드·컬렉션 전체화면 공통)
- v0.1.8: CAST 5인 전원 실사 사진 5장씩 완성(대표 포트레이트·전신·스냅·스토리·섹시 무드 컷) — 하린·지우·루나·채아의 나머지 컷을 동일 인물 기준으로 새로 생성해 교체, 갤러리 캡션/태그 갱신
- v0.1.6: 시나리오 선택지에 `제나리오 추천 답변`(rec) 표시 + 반짝임 효과, 대화 엔진 v2(주제·감정·맥락·중복 방지·되묻기), 캐스트별 고정 여성 음성(사전 녹음 MP3를 Web Audio로 재생), 영상 시작부터 소리 재생(muted=false), 영상 프롬프트 영문 시각 묘사 전용(한글 자막 굽기 방지), XENARIO 심볼 로고·파비콘
- 웹에서는 원본 MP4(`assets/clip-*.mp4`)가 소리와 함께 자동 재생(1회 재생 후 정지)됩니다. 재생/일시정지(▶/⏸) 버튼으로 다시 재생하거나 멈출 수 있고, 끝난 뒤 ▶를 누르면 처음부터 다시 재생합니다. 브라우저가 소리 있는 자동재생을 막는 경우 무음으로 먼저 재생하고, 다음 화면 터치에서 자동으로 소리를 켭니다. 재생이 불가한 환경에서는 WebP 스틸로 자동 폴백합니다.
- 1:1 채팅의 모든 대사(캐스트당 64~65문장, 총 324문장)는 `assets/voice/pack-<cast>.mp3` 한 파일에 미리 녹음되어 있고, `voices.js`의 시작 시각·길이로 잘라 Web Audio로 이어 읽습니다. MP3가 없는 문장만 브라우저 음성 합성(한국어 여성 음성 고정)으로 대체합니다.

## AI 영상 생성 백엔드 (Vercel + fal.ai)

`api/` 아래 Serverless Functions 4개가 `🎬 장면 영상 생성`(실제 AI 영상)과 `💬 1:1 채팅`(실시간 AI 일상대화)을 처리합니다. 백엔드가 없거나 실패하면 기존 사전 제작 컷·규칙 기반 대사로 자동 폴백합니다.

| 엔드포인트 | 하는 일 |
| --- | --- |
| `POST /api/generate-video` | fal.ai 큐에 생성 요청 제출 → `request_id` · `status_url` · `response_url` 반환 (이미지 URL이 있으면 image-to-video, 없으면 text-to-video) |
| `GET /api/video-status?request_id=…` | `IN_QUEUE` · `IN_PROGRESS` · `COMPLETED` 상태와 완성된 MP4 `video.url` 반환 |
| `POST /api/chat` | `{ cast, message, history }` → 캐스트 페르소나 시스템 프롬프트 + 대화 문맥으로 fal.ai `openrouter/router` LLM 호출 → `{ ok:true, reply, cast, model, usage }` (실패 시 5xx → 클라이언트가 기존 대사로 폴백) |
| `GET /api/health` | `FAL_KEY` 등록 여부(`configured: true/false`)와 채팅 모델 설정 반환 — 키 값은 절대 노출하지 않음 |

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
| `XENARIO_API_TOKEN` | | 넣으면 `x-xenario-token` 헤더가 일치해야 통과(공개 엔드포인트 보호용) |

### 배포 3단계

1. `vercel.com/new` → `chopd79/xenario-alpha` Import → Framework Preset **Other**, Root Directory **./** 그대로 Deploy.
2. `fal.ai/dashboard/keys`에서 API 키 발급 → Vercel 프로젝트 **Settings → Environment Variables**에 `FAL_KEY` 추가 → **Deployments → Redeploy**.
3. 정적 페이지는 AI 백엔드 주소가 `https://xenario-alpha.vercel.app`로 기본 설정되어 있어 자동으로 `/api/health`를 확인합니다. 다른 주소로 바꿀 때만 `🎬 장면 영상 생성` 아래 **AI 백엔드 주소** 칸에 입력하고 **연결**(또는 `?api=https://…`)하면 되고, 주소는 `localStorage`에 남습니다.

비용 참고: 기본 모델(H3 Max Turbo)은 초당 $0.015로 5초 클립 1편 ≈ **$0.075**입니다. 생성은 보통 1~3분 걸리고, 화면은 그동안 `AI 영상 생성 중…`으로 상태를 보여줍니다.
