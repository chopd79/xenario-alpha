/* XENARIO · 다국어(i18n) — 언어별 UI 문구와 데이터 번역을 붙여 줍니다.
   lang.js 가 고른 언어(window.XN_LANG)에 맞춰 data.js(XN) · chatplus.js(XN_CHATPLUS) 위에
   번역 패치(i18n/xn-<lang>.js)를 덮어쓴 사본을 돌려주고, 화면 문구는 XNI.t('key') 로 꺼내 씁니다. */
(function () {
  'use strict';
  var LANGS = [
    { code: 'ko', label: '한국어', short: 'KO', html: 'ko' },
    { code: 'en', label: 'English', short: 'EN', html: 'en' },
    { code: 'ja', label: '日本語', short: 'JA', html: 'ja' },
    { code: 'zh', label: '中文', short: 'ZH', html: 'zh-Hans' },
    { code: 'vi', label: 'Tiếng Việt', short: 'VI', html: 'vi' }
  ];
  var LANG = String(window.XN_LANG || 'ko');
  if (!LANGS.some(function (l) { return l.code === LANG; })) LANG = 'ko';

  var U = {
    ko: {
      'lang.label': '언어',
      'nav.play': '시나리오', 'nav.chat': '1:1 채팅', 'nav.coll': '생성 보관함',
      'hdr.home': 'XENARIO 홈으로', 'hdr.alpha': 'ALPHA TEST', 'hdr.live': '5 CAST · LIVE',
      'btn.start': '시나리오 시작', 'btn.resume': '이어서 하기 · {n}화', 'btn.replay': '다시 플레이',
      'btn.chat': '1:1 채팅', 'btn.more': '{name}와 이야기 계속',
      'home.castSub': '5인의 캐스트', 'home.photoCount': '사진 {n}장', 'home.samples': '시나리오 샘플', 'home.samplesMore': '{n}개 · 바로 플레이',
      'home.footnote': 'XENARIO Alpha Test v{v} · 등장인물·사건은 모두 가상입니다.',
      'home.reqCast': '＋ 새 캐스트 추가 요청', 'home.reqScene': '＋ 새 장면 소재 요청',
      'prompt.addCast': '제나리오 알파 테스트에 새 캐스트를 한 명 추가해줘',
      'prompt.addScene': '제나리오 알파 테스트에 새 장면 영상과 사진을 더 만들어서 넣어줘',
      'card.aria': '{name} 프로필 · 사진 {n}장 보기',
      'card.goResume': '이어서', 'card.goProfile': '프로필', 'card.goAgain': '다시',
      'ep.count': '{n}화', 'ep.progress': '{i}/{n}화', 'ep.done': 'END',
      'cast.large': '⤢ 크게 보기', 'cast.prev': '이전 사진', 'cast.next': '다음 사진',
      'cast.hint': '사진을 누르면 선택 · 큰 사진을 누르면 전체 화면으로 확대됩니다',
      'cast.photoAria': '{name} 사진 {j}',
      'sc.done': '엔딩 완료', 'sc.inProgress': '{n}화 진행 중',
      'meter.hot': 'HOT · 호감도', 'meter.ten': 'TENSE · 긴장도',
      'rec.label': '제나리오 추천 답변', 'rec.aria': '제나리오 추천 답변: {t}',
      'free.placeholder': '직접 대사 입력 — 하고 싶은 말을 적어보세요',
      'next.ending': '엔딩 보기 ▸', 'next.scene': '다음 장면 ▸ ({n}화 {title})',
      'aria.back': '뒤로', 'aria.photo': '사진', 'aria.close': '닫기',
      'tools.title': 'SCENE GENERATION · 이 장면을 이미지/영상으로',
      'tools.photo': '📷 장면 사진 생성', 'tools.video': '🎬 장면 영상 생성',
      'tools.promptPh': '프롬프트 직접 입력 (예: 비 내리는 골목, 클로즈업, 시네마틱)',
      'tools.promptHint': '입력한 프롬프트가 캡션·태그에 반영됩니다. 비워두면 이 장면 기본 연출로 생성됩니다.',
      'api.placeholder': 'AI 백엔드 주소 (예: https://xenario-alpha.vercel.app)', 'api.connect': '연결',
      'end.aff': '호감도', 'end.ten': '긴장도', 'end.picks': '선택',
      'end.replay': '↺ 처음부터', 'end.coll': '🎞️ 컬렉션',
      'media.prevVer': '🎬 AI 5s · 이전 버전', 'media.clip': '🎬 5s CLIP',
      'media.stale': '이전 버전에서 만든 영상이라 자막이 함께 구워졌을 수 있어요 · 다시 생성하면 깨끗한 영상으로 만들어집니다',
      'media.saved': '🎞️ 컬렉션에 저장됨 · {at}', 'media.sound': '사운드', 'media.play': '재생',
      'media.pause': '일시정지', 'media.sndOn': '소리 끄기', 'media.sndOff': '소리 켜기',
      'media.still': 'STILL', 'media.video': 'VIDEO 5s',
      'api.none': 'AI 백엔드 미연결 · 지금은 사전 제작 5초 컷으로 재생됩니다.',
      'api.on': 'AI 연결됨 · fal.ai 실시간 생성 (완료까지 보통 1~3분)',
      'api.noKey': '백엔드는 응답하지만 FAL_KEY가 아직 없어요 · 사전 제작 컷으로 재생',
      'api.fail': 'AI 백엔드에 연결하지 못했어요 · 주소를 확인해 주세요',
      'api.checking': 'AI 백엔드 확인 중…',
      'api.toastEmpty': 'AI 백엔드 주소를 비웠어요 · 사전 제작 컷으로 재생',
      'api.toastOn': 'AI 영상 생성 연결됨 · fal.ai 실시간 생성',
      'api.toastNoKey': '백엔드는 응답하지만 FAL_KEY가 아직 없어요',
      'api.toastFail': 'AI 백엔드에 연결하지 못했어요 · 주소를 확인해 주세요',
      'gen.read': '장면의 빛과 그림자를 읽는 중…', 'gen.angle': '카메라 앵글을 잡는 중…',
      'gen.render': '프레임을 렌더링하는 중…', 'gen.grade': '색 보정 중…',
      'gen.motion': '장면의 움직임을 설계하는 중…', 'gen.cut': '시네마틱 컷을 만드는 중…',
      'gen.stitch': '프레임을 이어 붙이는 중…', 'gen.encode': '영상 인코딩 중…',
      'gen.request': 'AI 영상 생성 요청 중… · fal.ai', 'gen.queued': 'AI 영상 생성 중… 대기열에 들어갔어요',
      'gen.queuePos': 'AI 영상 생성 중… 대기열 {p}번째 · {s}초', 'gen.frames': 'AI 영상 생성 중… 프레임을 만드는 중 · {s}초',
      'gen.fbNoKey': 'AI 백엔드에 FAL_KEY가 아직 없어요 · 사전 제작 컷으로 재생합니다',
      'gen.fbRate': '요청이 너무 잦아요 · 사전 제작 컷으로 재생합니다',
      'gen.fbTimeout': 'AI 생성이 오래 걸려 멈췄어요 · 사전 제작 컷으로 재생합니다',
      'gen.fbFail': 'AI 생성 실패 · 사전 제작 컷으로 재생합니다',
      'toast.aiDone': 'AI 영상 완료 · 보관함에 저장했어요', 'toast.genDone': '생성 완료 · 컬렉션에 저장했어요',
      'toast.already': '컬렉션에 이미 저장된 장면이에요', 'toast.deleted': '보관함에서 삭제했어요',
      'voice.ready': '🔊 준비 중', 'voice.label': '🔊 음성', 'voice.title': '음성 듣기',
      'voice.noSynth': '이 브라우저에서는 음성 합성을 쓸 수 없어요',
      'chat.talkAbout': '아까 그 얘기 더 해줘', 'chat.whatNow': '지금 뭐 해요?',
      'chat.photoAria': '{name} 사진 보기', 'chat.sub': '{genre} · 사진 {n}장',
      'chat.voiceTitle': '음성 자동재생', 'chat.galTitle': '사진 {n}장', 'chat.scTitle': '시나리오', 'chat.photoTitle': '사진',
      'chat.vbarOn': '<span>🔊 음성 자동재생 켜짐 · 신경망 보이스</span><span>AI 답변은 캐릭터 전용 신경망 음성으로 읽어 줍니다 · <b>🔊 음성</b>을 누르면 다시 들을 수 있어요</span>',
      'chat.vbarOff': '<span>🔇 음성 자동재생 꺼짐</span><span><b>🔊 음성</b> 버튼으로 한 줄씩 신경망 음성으로 들을 수 있어요</span>',
      'chat.typing': '입력 중', 'chat.placeholder': '{name}에게 말 걸기', 'chat.daymark': '{date} · 1:1',
      'toast.voiceOn': '음성 자동재생 켜짐', 'toast.voiceOff': '음성 자동재생 꺼짐',
      'chat.askPhoto': '지금 모습 사진 보내줘', 'toast.photoSaved': '사진을 받았어요 · 컬렉션에 저장',
      'gal.nth': '{n}번째 사진',
      'coll.title': '생성 보관함', 'coll.count': '{n}개', 'coll.all': '전체', 'coll.photo': '📷 사진', 'coll.video': '🎬 영상',
      'coll.emptyTitle': '아직 생성한 장면이 없어요',
      'coll.emptyBody': '시나리오에서 <b style="display:inline;font-family:var(--f-body);font-size:12.5px">📷 장면 사진 생성</b> 또는 <b style="display:inline;font-family:var(--f-body);font-size:12.5px">🎬 장면 영상 생성</b>을 눌러 보세요.<br>1:1 채팅에서 받은 스틸컷도 여기에 쌓입니다.',
      'coll.note': 'AI 백엔드(Vercel + fal.ai)가 연결되면 장면 영상이 실시간으로 생성되고, 미연결이거나 실패하면 사전 제작 컷으로 재생됩니다.',
      'coll.del': '삭제', 'coll.videoLabel': '영상', 'coll.photoLabel': '사진',
      'coll.promptUsed': '프롬프트 반영', 'coll.aiMade': 'AI 생성(fal.ai)',
      'coll.picTag': '#1:1채팅', 'coll.stillTag': '#스틸컷',
      'prompt.custom': '#커스텀', 'prompt.aiTag': '#AI생성'
    },
    en: {
      'lang.label': 'Language',
      'nav.play': 'Scenario', 'nav.chat': '1:1 Chat', 'nav.coll': 'Collection',
      'hdr.home': 'XENARIO home', 'hdr.alpha': 'ALPHA TEST', 'hdr.live': '5 CAST · LIVE',
      'btn.start': 'Start the story', 'btn.resume': 'Continue · Ep.{n}', 'btn.replay': 'Play again',
      'btn.chat': '1:1 Chat', 'btn.more': 'Keep talking with {name}',
      'home.castSub': 'the five cast', 'home.photoCount': '{n} photos', 'home.samples': 'Scenario samples', 'home.samplesMore': '{n} · play now',
      'home.footnote': 'XENARIO Alpha Test v{v} · All characters and events are fictional.',
      'home.reqCast': '＋ Request a new cast member', 'home.reqScene': '＋ Request new scene material',
      'prompt.addCast': 'Add one new cast member to the XENARIO alpha test',
      'prompt.addScene': 'Make and add more scene videos and photos to the XENARIO alpha test',
      'card.aria': '{name} profile · view {n} photos',
      'card.goResume': 'Continue', 'card.goProfile': 'Profile', 'card.goAgain': 'Again',
      'ep.count': 'Ep.{n}', 'ep.progress': '{i}/{n}', 'ep.done': 'END',
      'cast.large': '⤢ View large', 'cast.prev': 'Previous photo', 'cast.next': 'Next photo',
      'cast.hint': 'Tap a photo to select it · tap the large photo for full screen',
      'cast.photoAria': '{name} photo {j}',
      'sc.done': 'ending reached', 'sc.inProgress': 'on Ep.{n}',
      'meter.hot': 'HOT · Affection', 'meter.ten': 'TENSE · Tension',
      'rec.label': 'XENARIO pick', 'rec.aria': 'XENARIO pick: {t}',
      'free.placeholder': 'Type your own line — say what you want',
      'next.ending': 'See the ending ▸', 'next.scene': 'Next scene ▸ (Ep.{n} {title})',
      'aria.back': 'Back', 'aria.photo': 'Photos', 'aria.close': 'Close',
      'tools.title': 'SCENE GENERATION · this scene as image or video',
      'tools.photo': '📷 Generate scene photo', 'tools.video': '🎬 Generate scene video',
      'tools.promptPh': 'Optional prompt (e.g. rainy alley, close-up, cinematic)',
      'tools.promptHint': 'Your prompt is added to the caption and tags. Leave it empty to use this scene\'s default direction.',
      'api.placeholder': 'AI backend URL (e.g. https://xenario-alpha.vercel.app)', 'api.connect': 'Connect',
      'end.aff': 'Affection', 'end.ten': 'Tension', 'end.picks': 'Choices',
      'end.replay': '↺ From the start', 'end.coll': '🎞️ Collection',
      'media.prevVer': '🎬 AI 5s · older version', 'media.clip': '🎬 5s CLIP',
      'media.stale': 'This clip was made by an older version, so subtitles may be burned in · generating again gives a clean video',
      'media.saved': '🎞️ Saved to collection · {at}', 'media.sound': 'Sound', 'media.play': 'Play',
      'media.pause': 'Pause', 'media.sndOn': 'Mute', 'media.sndOff': 'Unmute',
      'media.still': 'STILL', 'media.video': 'VIDEO 5s',
      'api.none': 'No AI backend connected · playing the pre-made 5-second clips.',
      'api.on': 'AI connected · live fal.ai generation (usually 1–3 min)',
      'api.noKey': 'The backend answers but FAL_KEY isn\'t set · playing pre-made clips',
      'api.fail': 'Couldn\'t reach the AI backend · check the address',
      'api.checking': 'Checking the AI backend…',
      'api.toastEmpty': 'Cleared the AI backend URL · playing pre-made clips',
      'api.toastOn': 'AI video generation connected · live fal.ai',
      'api.toastNoKey': 'The backend answers but FAL_KEY isn\'t set',
      'api.toastFail': 'Couldn\'t reach the AI backend · check the address',
      'gen.read': 'Reading the light and shadow…', 'gen.angle': 'Setting the camera angle…',
      'gen.render': 'Rendering frames…', 'gen.grade': 'Grading the color…',
      'gen.motion': 'Designing the movement…', 'gen.cut': 'Building the cinematic cut…',
      'gen.stitch': 'Joining the frames…', 'gen.encode': 'Encoding the video…',
      'gen.request': 'Requesting AI video… · fal.ai', 'gen.queued': 'Generating AI video… in the queue',
      'gen.queuePos': 'Generating AI video… queue #{p} · {s}s', 'gen.frames': 'Generating AI video… building frames · {s}s',
      'gen.fbNoKey': 'The AI backend has no FAL_KEY yet · playing pre-made clips',
      'gen.fbRate': 'Too many requests · playing pre-made clips',
      'gen.fbTimeout': 'AI generation took too long · playing pre-made clips',
      'gen.fbFail': 'AI generation failed · playing pre-made clips',
      'toast.aiDone': 'AI video ready · saved to your collection', 'toast.genDone': 'Done · saved to your collection',
      'toast.already': 'This scene is already in your collection', 'toast.deleted': 'Removed from your collection',
      'voice.ready': '🔊 Loading', 'voice.label': '🔊 Voice', 'voice.title': 'Play the voice',
      'voice.noSynth': 'Speech synthesis isn\'t available in this browser',
      'chat.talkAbout': 'Tell me more about that', 'chat.whatNow': 'What are you doing now?',
      'chat.photoAria': 'View {name}\'s photos', 'chat.sub': '{genre} · {n} photos',
      'chat.voiceTitle': 'Voice autoplay', 'chat.galTitle': '{n} photos', 'chat.scTitle': 'Scenario', 'chat.photoTitle': 'Photos',
      'chat.vbarOn': '<span>🔊 Voice autoplay on · neural voice</span><span>Replies are read with each character\'s own neural voice · tap <b>🔊 Voice</b> to hear a line again</span>',
      'chat.vbarOff': '<span>🔇 Voice autoplay off</span><span>Tap <b>🔊 Voice</b> on a message to hear it in the neural voice</span>',
      'chat.typing': 'typing', 'chat.placeholder': 'Message {name}', 'chat.daymark': '{date} · 1:1',
      'toast.voiceOn': 'Voice autoplay on', 'toast.voiceOff': 'Voice autoplay off',
      'chat.askPhoto': 'Send me what you look like right now', 'toast.photoSaved': 'Photo received · saved to your collection',
      'gal.nth': 'Photo {n}',
      'coll.title': 'Collection', 'coll.count': '{n} items', 'coll.all': 'All', 'coll.photo': '📷 Photos', 'coll.video': '🎬 Videos',
      'coll.emptyTitle': 'No generated scenes yet',
      'coll.emptyBody': 'In a scenario, tap <b style="display:inline;font-family:var(--f-body);font-size:12.5px">📷 Generate scene photo</b> or <b style="display:inline;font-family:var(--f-body);font-size:12.5px">🎬 Generate scene video</b>.<br>Stills you receive in 1:1 chat collect here too.',
      'coll.note': 'With the AI backend (Vercel + fal.ai) connected, scene videos are generated live; otherwise the pre-made clips play.',
      'coll.del': 'Delete', 'coll.videoLabel': 'video', 'coll.photoLabel': 'photo',
      'coll.promptUsed': 'prompt applied', 'coll.aiMade': 'AI generated (fal.ai)',
      'coll.picTag': '#1on1chat', 'coll.stillTag': '#still',
      'prompt.custom': '#custom', 'prompt.aiTag': '#AIgenerated'
    },
    ja: {
      'lang.label': '言語',
      'nav.play': 'シナリオ', 'nav.chat': '1対1チャット', 'nav.coll': 'コレクション',
      'hdr.home': 'XENARIO ホームへ', 'hdr.alpha': 'ALPHA TEST', 'hdr.live': '5 CAST · LIVE',
      'btn.start': 'シナリオを始める', 'btn.resume': '続きから · 第{n}話', 'btn.replay': 'もう一度',
      'btn.chat': '1対1チャット', 'btn.more': '{name}と話を続ける',
      'home.castSub': '5人のキャスト', 'home.photoCount': '写真{n}枚', 'home.samples': 'シナリオサンプル', 'home.samplesMore': '{n}本 · すぐ遊べる',
      'home.footnote': 'XENARIO Alpha Test v{v} · 登場人物・出来事はすべて架空です。',
      'home.reqCast': '＋ 新しいキャストを追加してほしい', 'home.reqScene': '＋ 新しい場面の素材をリクエスト',
      'prompt.addCast': 'XENARIOアルファテストに新しいキャストを一人追加して',
      'prompt.addScene': 'XENARIOアルファテストに新しい場面の映像と写真をもっと作って入れて',
      'card.aria': '{name} プロフィール · 写真{n}枚を見る',
      'card.goResume': '続き', 'card.goProfile': 'プロフィール', 'card.goAgain': 'もう一度',
      'ep.count': '第{n}話', 'ep.progress': '第{i}/{n}話', 'ep.done': 'END',
      'cast.large': '⤢ 大きく見る', 'cast.prev': '前の写真', 'cast.next': '次の写真',
      'cast.hint': '写真を押すと選択 · 大きな写真を押すと全画面になります',
      'cast.photoAria': '{name} 写真{j}',
      'sc.done': 'エンディング到達', 'sc.inProgress': '第{n}話 進行中',
      'meter.hot': 'HOT · 好感度', 'meter.ten': 'TENSE · 緊張度',
      'rec.label': 'XENARIOおすすめの返答', 'rec.aria': 'XENARIOおすすめの返答: {t}',
      'free.placeholder': '自分の台詞を入力 — 言いたいことを書いてください',
      'next.ending': 'エンディングを見る ▸', 'next.scene': '次の場面 ▸（第{n}話 {title}）',
      'aria.back': '戻る', 'aria.photo': '写真', 'aria.close': '閉じる',
      'tools.title': 'SCENE GENERATION · この場面を画像・映像に',
      'tools.photo': '📷 場面写真を生成', 'tools.video': '🎬 場面映像を生成',
      'tools.promptPh': 'プロンプトを入力（例: 雨の路地、クローズアップ、シネマティック）',
      'tools.promptHint': '入力したプロンプトはキャプションとタグに反映されます。空欄ならこの場面の既定の演出で生成します。',
      'api.placeholder': 'AIバックエンドのURL（例: https://xenario-alpha.vercel.app）', 'api.connect': '接続',
      'end.aff': '好感度', 'end.ten': '緊張度', 'end.picks': '選択',
      'end.replay': '↺ 最初から', 'end.coll': '🎞️ コレクション',
      'media.prevVer': '🎬 AI 5s · 旧バージョン', 'media.clip': '🎬 5s CLIP',
      'media.stale': '旧バージョンで作った映像のため字幕が焼き込まれている場合があります · 作り直すとクリーンな映像になります',
      'media.saved': '🎞️ コレクションに保存 · {at}', 'media.sound': 'サウンド', 'media.play': '再生',
      'media.pause': '一時停止', 'media.sndOn': '消音', 'media.sndOff': '音を出す',
      'media.still': 'STILL', 'media.video': 'VIDEO 5s',
      'api.none': 'AIバックエンド未接続 · 今は事前制作の5秒カットで再生します。',
      'api.on': 'AI接続済み · fal.ai でリアルタイム生成（通常1〜3分）',
      'api.noKey': 'バックエンドは応答しますがFAL_KEYが未設定です · 事前制作カットで再生',
      'api.fail': 'AIバックエンドに接続できませんでした · URLを確認してください',
      'api.checking': 'AIバックエンドを確認中…',
      'api.toastEmpty': 'AIバックエンドのURLを空にしました · 事前制作カットで再生',
      'api.toastOn': 'AI映像生成に接続しました · fal.ai リアルタイム生成',
      'api.toastNoKey': 'バックエンドは応答しますがFAL_KEYが未設定です',
      'api.toastFail': 'AIバックエンドに接続できませんでした · URLを確認してください',
      'gen.read': '場面の光と影を読み取っています…', 'gen.angle': 'カメラアングルを決めています…',
      'gen.render': 'フレームをレンダリングしています…', 'gen.grade': '色を調整しています…',
      'gen.motion': '場面の動きを設計しています…', 'gen.cut': 'シネマティックカットを作っています…',
      'gen.stitch': 'フレームをつないでいます…', 'gen.encode': '映像をエンコードしています…',
      'gen.request': 'AI映像をリクエスト中… · fal.ai', 'gen.queued': 'AI映像を生成中… 待ち行列に入りました',
      'gen.queuePos': 'AI映像を生成中… 待ち{p}番目 · {s}秒', 'gen.frames': 'AI映像を生成中… フレームを作成中 · {s}秒',
      'gen.fbNoKey': 'AIバックエンドにFAL_KEYがまだありません · 事前制作カットで再生します',
      'gen.fbRate': 'リクエストが多すぎます · 事前制作カットで再生します',
      'gen.fbTimeout': 'AI生成に時間がかかり停止しました · 事前制作カットで再生します',
      'gen.fbFail': 'AI生成に失敗しました · 事前制作カットで再生します',
      'toast.aiDone': 'AI映像が完成 · コレクションに保存しました', 'toast.genDone': '生成完了 · コレクションに保存しました',
      'toast.already': 'この場面はすでにコレクションにあります', 'toast.deleted': 'コレクションから削除しました',
      'voice.ready': '🔊 準備中', 'voice.label': '🔊 音声', 'voice.title': '音声を聴く',
      'voice.noSynth': 'このブラウザでは音声合成を使えません',
      'chat.talkAbout': 'さっきの話をもっと聞かせて', 'chat.whatNow': '今、何してる？',
      'chat.photoAria': '{name}の写真を見る', 'chat.sub': '{genre} · 写真{n}枚',
      'chat.voiceTitle': '音声の自動再生', 'chat.galTitle': '写真{n}枚', 'chat.scTitle': 'シナリオ', 'chat.photoTitle': '写真',
      'chat.vbarOn': '<span>🔊 音声の自動再生オン · ニューラルボイス</span><span>返答はキャラクター専用のニューラルボイスで読み上げます · <b>🔊 音声</b>を押すとまた聴けます</span>',
      'chat.vbarOff': '<span>🔇 音声の自動再生オフ</span><span><b>🔊 音声</b>ボタンで一行ずつニューラルボイスで聴けます</span>',
      'chat.typing': '入力中', 'chat.placeholder': '{name}にメッセージ', 'chat.daymark': '{date} · 1対1',
      'toast.voiceOn': '音声の自動再生をオンにしました', 'toast.voiceOff': '音声の自動再生をオフにしました',
      'chat.askPhoto': '今の姿の写真を送って', 'toast.photoSaved': '写真を受け取りました · コレクションに保存',
      'gal.nth': '{n}枚目の写真',
      'coll.title': '生成コレクション', 'coll.count': '{n}件', 'coll.all': 'すべて', 'coll.photo': '📷 写真', 'coll.video': '🎬 映像',
      'coll.emptyTitle': 'まだ生成した場面がありません',
      'coll.emptyBody': 'シナリオで<b style="display:inline;font-family:var(--f-body);font-size:12.5px">📷 場面写真を生成</b>または<b style="display:inline;font-family:var(--f-body);font-size:12.5px">🎬 場面映像を生成</b>を押してみてください。<br>1対1チャットで受け取ったスチルもここに溜まります。',
      'coll.note': 'AIバックエンド（Vercel + fal.ai）が接続されると場面映像がリアルタイムで生成され、未接続や失敗時は事前制作カットで再生されます。',
      'coll.del': '削除', 'coll.videoLabel': '映像', 'coll.photoLabel': '写真',
      'coll.promptUsed': 'プロンプト反映', 'coll.aiMade': 'AI生成(fal.ai)',
      'coll.picTag': '#1対1チャット', 'coll.stillTag': '#スチル',
      'prompt.custom': '#カスタム', 'prompt.aiTag': '#AI生成'
    },
    zh: {
      'lang.label': '语言',
      'nav.play': '剧情', 'nav.chat': '1对1聊天', 'nav.coll': '生成收藏',
      'hdr.home': 'XENARIO 主页', 'hdr.alpha': 'ALPHA TEST', 'hdr.live': '5 CAST · LIVE',
      'btn.start': '开始剧情', 'btn.resume': '继续 · 第{n}集', 'btn.replay': '再玩一次',
      'btn.chat': '1对1聊天', 'btn.more': '继续和{name}聊',
      'home.castSub': '五位角色', 'home.photoCount': '照片{n}张', 'home.samples': '剧情示例', 'home.samplesMore': '{n}个 · 马上玩',
      'home.footnote': 'XENARIO Alpha Test v{v} · 角色与事件均为虚构。',
      'home.reqCast': '＋ 申请新增一位角色', 'home.reqScene': '＋ 申请新的场景素材',
      'prompt.addCast': '在XENARIO alpha测试里再加一位新角色',
      'prompt.addScene': '再制作一些新场景的影像和照片加进XENARIO alpha测试',
      'card.aria': '{name} 档案 · 查看{n}张照片',
      'card.goResume': '继续', 'card.goProfile': '档案', 'card.goAgain': '再来',
      'ep.count': '第{n}集', 'ep.progress': '第{i}/{n}集', 'ep.done': 'END',
      'cast.large': '⤢ 放大查看', 'cast.prev': '上一张', 'cast.next': '下一张',
      'cast.hint': '点照片选择 · 点大图可全屏查看',
      'cast.photoAria': '{name} 照片{j}',
      'sc.done': '已到结局', 'sc.inProgress': '第{n}集进行中',
      'meter.hot': 'HOT · 好感度', 'meter.ten': 'TENSE · 紧张度',
      'rec.label': 'XENARIO推荐回答', 'rec.aria': 'XENARIO推荐回答：{t}',
      'free.placeholder': '自己输入台词 — 写下你想说的话',
      'next.ending': '查看结局 ▸', 'next.scene': '下一场 ▸（第{n}集 {title}）',
      'aria.back': '返回', 'aria.photo': '照片', 'aria.close': '关闭',
      'tools.title': 'SCENE GENERATION · 把这个场景生成图像／影像',
      'tools.photo': '📷 生成场景照片', 'tools.video': '🎬 生成场景影像',
      'tools.promptPh': '可输入提示词（例：下雨的小巷、特写、电影感）',
      'tools.promptHint': '输入的提示词会反映在说明和标签里。留空则按这个场景的默认演出生成。',
      'api.placeholder': 'AI后端地址（例：https://xenario-alpha.vercel.app）', 'api.connect': '连接',
      'end.aff': '好感度', 'end.ten': '紧张度', 'end.picks': '选择',
      'end.replay': '↺ 从头开始', 'end.coll': '🎞️ 收藏',
      'media.prevVer': '🎬 AI 5s · 旧版本', 'media.clip': '🎬 5s CLIP',
      'media.stale': '这是旧版本生成的影像，字幕可能已经烧进画面 · 重新生成会得到干净的视频',
      'media.saved': '🎞️ 已保存到收藏 · {at}', 'media.sound': '声音', 'media.play': '播放',
      'media.pause': '暂停', 'media.sndOn': '静音', 'media.sndOff': '取消静音',
      'media.still': 'STILL', 'media.video': 'VIDEO 5s',
      'api.none': '未连接AI后端 · 现在播放预先制作的5秒片段。',
      'api.on': 'AI已连接 · fal.ai 实时生成（通常1~3分钟）',
      'api.noKey': '后端有响应，但还没有FAL_KEY · 播放预制作片段',
      'api.fail': '无法连接AI后端 · 请检查地址',
      'api.checking': '正在检查AI后端…',
      'api.toastEmpty': '已清空AI后端地址 · 播放预制作片段',
      'api.toastOn': '已连接AI影像生成 · fal.ai 实时生成',
      'api.toastNoKey': '后端有响应，但还没有FAL_KEY',
      'api.toastFail': '无法连接AI后端 · 请检查地址',
      'gen.read': '正在读取场景的光影…', 'gen.angle': '正在确定机位…',
      'gen.render': '正在渲染画面…', 'gen.grade': '正在调色…',
      'gen.motion': '正在设计场景的运动…', 'gen.cut': '正在制作电影感镜头…',
      'gen.stitch': '正在拼接画面…', 'gen.encode': '正在编码视频…',
      'gen.request': '正在请求AI影像… · fal.ai', 'gen.queued': '正在生成AI影像… 已进入队列',
      'gen.queuePos': '正在生成AI影像… 队列第{p}位 · {s}秒', 'gen.frames': '正在生成AI影像… 正在造画面 · {s}秒',
      'gen.fbNoKey': 'AI后端还没有FAL_KEY · 播放预制作片段',
      'gen.fbRate': '请求太频繁 · 播放预制作片段',
      'gen.fbTimeout': 'AI生成太久已停止 · 播放预制作片段',
      'gen.fbFail': 'AI生成失败 · 播放预制作片段',
      'toast.aiDone': 'AI影像完成 · 已保存到收藏', 'toast.genDone': '生成完成 · 已保存到收藏',
      'toast.already': '这个场景已在收藏里', 'toast.deleted': '已从收藏删除',
      'voice.ready': '🔊 准备中', 'voice.label': '🔊 语音', 'voice.title': '听语音',
      'voice.noSynth': '这个浏览器无法使用语音合成',
      'chat.talkAbout': '刚才那件事再讲讲', 'chat.whatNow': '现在在做什么？',
      'chat.photoAria': '查看{name}的照片', 'chat.sub': '{genre} · 照片{n}张',
      'chat.voiceTitle': '语音自动播放', 'chat.galTitle': '照片{n}张', 'chat.scTitle': '剧情', 'chat.photoTitle': '照片',
      'chat.vbarOn': '<span>🔊 语音自动播放已开启 · 神经语音</span><span>回答会用角色专属的神经语音朗读 · 点<b>🔊 语音</b>可以再听一遍</span>',
      'chat.vbarOff': '<span>🔇 语音自动播放已关闭</span><span>点消息上的<b>🔊 语音</b>，可以一句一句用神经语音听</span>',
      'chat.typing': '正在输入', 'chat.placeholder': '给{name}发消息', 'chat.daymark': '{date} · 1对1',
      'toast.voiceOn': '语音自动播放已开启', 'toast.voiceOff': '语音自动播放已关闭',
      'chat.askPhoto': '发一张现在的样子', 'toast.photoSaved': '收到照片 · 已存进收藏',
      'gal.nth': '第{n}张照片',
      'coll.title': '生成收藏', 'coll.count': '{n}个', 'coll.all': '全部', 'coll.photo': '📷 照片', 'coll.video': '🎬 影像',
      'coll.emptyTitle': '还没有生成过场景',
      'coll.emptyBody': '在剧情里点<b style="display:inline;font-family:var(--f-body);font-size:12.5px">📷 生成场景照片</b>或<b style="display:inline;font-family:var(--f-body);font-size:12.5px">🎬 生成场景影像</b>试试。<br>1对1聊天里收到的剧照也会累积到这里。',
      'coll.note': '连接AI后端（Vercel + fal.ai）后场景影像会实时生成，未连接或失败时播放预制作片段。',
      'coll.del': '删除', 'coll.videoLabel': '影像', 'coll.photoLabel': '照片',
      'coll.promptUsed': '已应用提示词', 'coll.aiMade': 'AI生成(fal.ai)',
      'coll.picTag': '#1对1聊天', 'coll.stillTag': '#剧照',
      'prompt.custom': '#自定义', 'prompt.aiTag': '#AI生成'
    },
    vi: {
      'lang.label': 'Ngôn ngữ',
      'nav.play': 'Kịch bản', 'nav.chat': 'Chat 1:1', 'nav.coll': 'Bộ sưu tập',
      'hdr.home': 'Trang chủ XENARIO', 'hdr.alpha': 'ALPHA TEST', 'hdr.live': '5 CAST · LIVE',
      'btn.start': 'Bắt đầu câu chuyện', 'btn.resume': 'Tiếp tục · Tập {n}', 'btn.replay': 'Chơi lại',
      'btn.chat': 'Chat 1:1', 'btn.more': 'Nói tiếp với {name}',
      'home.castSub': 'năm nhân vật', 'home.photoCount': '{n} ảnh', 'home.samples': 'Kịch bản mẫu', 'home.samplesMore': '{n} · chơi ngay',
      'home.footnote': 'XENARIO Alpha Test v{v} · Nhân vật và sự kiện đều là hư cấu.',
      'home.reqCast': '＋ Xin thêm một nhân vật', 'home.reqScene': '＋ Xin thêm chất liệu cảnh mới',
      'prompt.addCast': 'Thêm một nhân vật mới vào bản thử nghiệm XENARIO alpha',
      'prompt.addScene': 'Làm thêm video và ảnh cảnh mới cho bản thử nghiệm XENARIO alpha',
      'card.aria': 'Hồ sơ {name} · xem {n} ảnh',
      'card.goResume': 'Tiếp', 'card.goProfile': 'Hồ sơ', 'card.goAgain': 'Lại',
      'ep.count': 'Tập {n}', 'ep.progress': '{i}/{n}', 'ep.done': 'END',
      'cast.large': '⤢ Xem lớn', 'cast.prev': 'Ảnh trước', 'cast.next': 'Ảnh sau',
      'cast.hint': 'Chạm ảnh để chọn · chạm ảnh lớn để xem toàn màn hình',
      'cast.photoAria': '{name} ảnh {j}',
      'sc.done': 'đã tới kết', 'sc.inProgress': 'đang ở tập {n}',
      'meter.hot': 'HOT · Thiện cảm', 'meter.ten': 'TENSE · Căng thẳng',
      'rec.label': 'Gợi ý của XENARIO', 'rec.aria': 'Gợi ý của XENARIO: {t}',
      'free.placeholder': 'Tự nhập lời thoại — viết điều bạn muốn nói',
      'next.ending': 'Xem kết thúc ▸', 'next.scene': 'Cảnh tiếp ▸ (Tập {n} {title})',
      'aria.back': 'Quay lại', 'aria.photo': 'Ảnh', 'aria.close': 'Đóng',
      'tools.title': 'SCENE GENERATION · cảnh này thành ảnh/video',
      'tools.photo': '📷 Tạo ảnh cảnh', 'tools.video': '🎬 Tạo video cảnh',
      'tools.promptPh': 'Nhập prompt (ví dụ: hẻm mưa, cận cảnh, điện ảnh)',
      'tools.promptHint': 'Prompt bạn nhập sẽ vào phần mô tả và thẻ. Để trống thì dùng chỉ đạo mặc định của cảnh này.',
      'api.placeholder': 'Địa chỉ AI backend (ví dụ: https://xenario-alpha.vercel.app)', 'api.connect': 'Kết nối',
      'end.aff': 'Thiện cảm', 'end.ten': 'Căng thẳng', 'end.picks': 'Lựa chọn',
      'end.replay': '↺ Từ đầu', 'end.coll': '🎞️ Bộ sưu tập',
      'media.prevVer': '🎬 AI 5s · bản cũ', 'media.clip': '🎬 5s CLIP',
      'media.stale': 'Video này do bản cũ tạo nên có thể đã ghi phụ đề vào hình · tạo lại sẽ ra video sạch',
      'media.saved': '🎞️ Đã lưu vào bộ sưu tập · {at}', 'media.sound': 'Âm thanh', 'media.play': 'Phát',
      'media.pause': 'Tạm dừng', 'media.sndOn': 'Tắt tiếng', 'media.sndOff': 'Bật tiếng',
      'media.still': 'STILL', 'media.video': 'VIDEO 5s',
      'api.none': 'Chưa kết nối AI backend · đang phát clip 5 giây dựng sẵn.',
      'api.on': 'Đã kết nối AI · fal.ai tạo trực tiếp (thường 1–3 phút)',
      'api.noKey': 'Backend có phản hồi nhưng chưa có FAL_KEY · phát clip dựng sẵn',
      'api.fail': 'Không kết nối được AI backend · kiểm tra địa chỉ',
      'api.checking': 'Đang kiểm tra AI backend…',
      'api.toastEmpty': 'Đã xoá địa chỉ AI backend · phát clip dựng sẵn',
      'api.toastOn': 'Đã kết nối tạo video AI · fal.ai trực tiếp',
      'api.toastNoKey': 'Backend có phản hồi nhưng chưa có FAL_KEY',
      'api.toastFail': 'Không kết nối được AI backend · kiểm tra địa chỉ',
      'gen.read': 'Đang đọc ánh sáng và bóng…', 'gen.angle': 'Đang chọn góc máy…',
      'gen.render': 'Đang render khung hình…', 'gen.grade': 'Đang chỉnh màu…',
      'gen.motion': 'Đang thiết kế chuyển động…', 'gen.cut': 'Đang dựng cảnh điện ảnh…',
      'gen.stitch': 'Đang nối các khung…', 'gen.encode': 'Đang mã hoá video…',
      'gen.request': 'Đang gửi yêu cầu video AI… · fal.ai', 'gen.queued': 'Đang tạo video AI… đã vào hàng đợi',
      'gen.queuePos': 'Đang tạo video AI… hàng đợi thứ {p} · {s} giây', 'gen.frames': 'Đang tạo video AI… dựng khung hình · {s} giây',
      'gen.fbNoKey': 'AI backend chưa có FAL_KEY · phát clip dựng sẵn',
      'gen.fbRate': 'Yêu cầu quá nhiều · phát clip dựng sẵn',
      'gen.fbTimeout': 'Tạo AI quá lâu nên dừng · phát clip dựng sẵn',
      'gen.fbFail': 'Tạo AI thất bại · phát clip dựng sẵn',
      'toast.aiDone': 'Video AI xong · đã lưu vào bộ sưu tập', 'toast.genDone': 'Xong · đã lưu vào bộ sưu tập',
      'toast.already': 'Cảnh này đã có trong bộ sưu tập', 'toast.deleted': 'Đã xoá khỏi bộ sưu tập',
      'voice.ready': '🔊 Đang chuẩn bị', 'voice.label': '🔊 Giọng', 'voice.title': 'Nghe giọng',
      'voice.noSynth': 'Trình duyệt này không dùng được tổng hợp giọng nói',
      'chat.talkAbout': 'Kể thêm chuyện lúc nãy đi', 'chat.whatNow': 'Giờ đang làm gì?',
      'chat.photoAria': 'Xem ảnh của {name}', 'chat.sub': '{genre} · {n} ảnh',
      'chat.voiceTitle': 'Tự động phát giọng', 'chat.galTitle': '{n} ảnh', 'chat.scTitle': 'Kịch bản', 'chat.photoTitle': 'Ảnh',
      'chat.vbarOn': '<span>🔊 Đang bật tự động phát · giọng neural</span><span>Câu trả lời được đọc bằng giọng neural riêng của nhân vật · nhấn <b>🔊 Giọng</b> để nghe lại</span>',
      'chat.vbarOff': '<span>🔇 Đã tắt tự động phát</span><span>Nhấn <b>🔊 Giọng</b> trên tin nhắn để nghe từng câu bằng giọng neural</span>',
      'chat.typing': 'đang nhập', 'chat.placeholder': 'Nhắn cho {name}', 'chat.daymark': '{date} · 1:1',
      'toast.voiceOn': 'Đã bật tự động phát giọng', 'toast.voiceOff': 'Đã tắt tự động phát giọng',
      'chat.askPhoto': 'Gửi ảnh bây giờ của em đi', 'toast.photoSaved': 'Đã nhận ảnh · lưu vào bộ sưu tập',
      'gal.nth': 'Ảnh thứ {n}',
      'coll.title': 'Bộ sưu tập', 'coll.count': '{n} mục', 'coll.all': 'Tất cả', 'coll.photo': '📷 Ảnh', 'coll.video': '🎬 Video',
      'coll.emptyTitle': 'Chưa có cảnh nào được tạo',
      'coll.emptyBody': 'Trong kịch bản, hãy nhấn <b style="display:inline;font-family:var(--f-body);font-size:12.5px">📷 Tạo ảnh cảnh</b> hoặc <b style="display:inline;font-family:var(--f-body);font-size:12.5px">🎬 Tạo video cảnh</b>.<br>Ảnh nhận trong chat 1:1 cũng được lưu ở đây.',
      'coll.note': 'Khi kết nối AI backend (Vercel + fal.ai), video cảnh được tạo trực tiếp; chưa kết nối hoặc lỗi thì phát clip dựng sẵn.',
      'coll.del': 'Xoá', 'coll.videoLabel': 'video', 'coll.photoLabel': 'ảnh',
      'coll.promptUsed': 'đã áp prompt', 'coll.aiMade': 'AI tạo (fal.ai)',
      'coll.picTag': '#chat1on1', 'coll.stillTag': '#ảnh',
      'prompt.custom': '#tuỳchỉnh', 'prompt.aiTag': '#AItạo'
    }
  };

  function clone(o) { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return o; } }
  function merge(dst, patch) {
    if (!patch) return dst;
    if (Array.isArray(patch)) {
      if (!Array.isArray(dst)) dst = [];
      for (var i = 0; i < patch.length; i++) {
        var v = patch[i];
        if (v && typeof v === 'object') { dst[i] = merge(dst[i], v); }
        else if (v !== undefined) dst[i] = v;
      }
      return dst;
    }
    if (typeof patch === 'object') {
      if (!dst || typeof dst !== 'object' || Array.isArray(dst)) dst = {};
      for (var k in patch) {
        if (!Object.prototype.hasOwnProperty.call(patch, k)) continue;
        var pv = patch[k];
        if (pv && typeof pv === 'object') dst[k] = merge(dst[k], pv);
        else dst[k] = pv;
      }
      return dst;
    }
    return patch;
  }

  var mem = null;
  function data() {
    if (mem) return mem;
    /* data.js 는 `const XN` (전역 어휘 바인딩) 이라 window.XN 이 비어 있을 수 있습니다. */
    var raw = null;
    try { raw = (typeof XN !== 'undefined' && XN) ? XN : (window.XN || null); } catch (e) { raw = window.XN || null; }
    raw = raw || {};
    var base = { chars: raw.chars || [], samples: raw.samples || [], version: raw.version || '' };
    var cp = window.XN_CHATPLUS || {};
    if (LANG !== 'ko' && window.XN_I18N && window.XN_I18N[LANG]) {
      var p = window.XN_I18N[LANG];
      base = merge(clone(base), p.xn || {});
      cp = merge(clone(cp), p.cp || {});
    }
    mem = { chars: base.chars || [], samples: base.samples || [], version: base.version || '', chatplus: cp };
    return mem;
  }

  function t(key, vars) {
    var dict = U[LANG] || U.ko;
    var s = dict[key];
    if (s == null) s = U.ko[key];
    if (s == null) return key;
    if (vars) {
      s = String(s).replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? vars[k] : m; });
    }
    return s;
  }

  function setLang(code) {
    var c = String(code || '').toLowerCase();
    if (LANGS.some(function (l) { return l.code === c; })) {
      try { localStorage.setItem('xn.lang', c); } catch (e) { }
      /* 주소에 ?lang=이 남아 있으면 그것이 저장값을 이기므로, 직접 고른 뒤에는 지웁니다. */
      try {
        var u = new URL(location.href);
        if (u.searchParams.has('lang')) { u.searchParams.delete('lang'); history.replaceState(history.state, '', u.toString()); }
      } catch (e) { }
      window.XN_LANG = c;
      location.reload();
    }
  }

  function byId(id) {
    var ch = data().chars;
    for (var i = 0; i < ch.length; i++) if (ch[i].id === id) return ch[i];
    return ch[0];
  }

  window.XNI = {
    lang: LANG,
    langs: LANGS,
    label: (LANGS.filter(function (l) { return l.code === LANG; })[0] || LANGS[0]).label,
    htmlLang: (LANGS.filter(function (l) { return l.code === LANG; })[0] || LANGS[0]).html,
    t: t, data: data, setLang: setLang, byId: byId
  };
  try { document.documentElement.setAttribute('lang', window.XNI.htmlLang); } catch (e) { }
})();
