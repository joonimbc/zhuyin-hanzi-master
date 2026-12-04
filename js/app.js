import {
  ZHUYIN_SYMBOLS,
  ZHUYIN_GROUPS,
  ZHUYIN_TONES,
  parseZhuyinSyllable,
  getSymbolInfo
} from './data/zhuyinData.js';
import { getZhuyinStrokeGuide } from './data/zhuyinStrokeData.js?v=25';
import {
  BUILTIN_HANZI,
  HANZI_LEVELS,
  HANZI_MILESTONES
} from './data/hanziData.js?v=18';
import {
  speakMandarin,
  speakMandarinAsync,
  playPingPongComparison,
  playAudioUrlAsync,
  stopAllPlayback,
  getAudioPrefs,
  setVoiceGender,
  cycleSpeechSpeed,
  registerChunkAudioMap,
  registerExtraAudioMap,
  setServerTtsAvailable,
  VoiceRecorder,
  FreeMandarinSpeechListener
} from './services/audioService.js?v=29';
import {
  checkServerGeminiStatus,
  hasActiveAiKey,
  analyzePronunciationWithGemini,
  buildSimulatedCoachFeedback,
  evaluateFreeSpeechFeedback
} from './services/geminiCoach.js?v=31';
import { StrokeTracePad } from './services/strokeTracer.js?v=25';
import {
  buildDictionaryIndex,
  queryLocalDictionary,
  getElementaryWordsForChar,
  getWordContextDetail,
  getChunksForQuery,
  recognizeHandwrittenChar,
  preloadHandwritingModel
} from './services/dictService.js?v=28';
import { ROOT_PICTOGRAM_SVGS } from './data/pictogramData.js';
import { HANZI_ETYMOLOGY, PHONETIC_FAMILIES, RADICAL_FAMILIES } from './data/etymologyData.js';
import { getCharacterVisualScene } from './services/visualSceneEngine.js';
import { CHUNK_CATEGORIES, TAIWAN_CHUNKS } from './data/chunkData.js';
import { TEXTBOOK_PUBLISHERS, TEXTBOOK_LESSONS } from './data/textbookData.js?v=19';
import { getOrBuildLessonPassage } from './data/textbookPassages.js?v=19';
import { TEXTBOOK_AUDIO_MAP } from './data/textbookAudioMap.js?v=21';
import {
  listWorksheets,
  saveWorksheet,
  deleteWorksheet,
  updateWorksheetItem,
  appendWorksheetItem,
  processImageToDataUrl,
  cropWorksheetRegions
} from './services/worksheetStore.js?v=34';
import {
  analyzeWorksheetImage,
  setLocalGeminiKey
} from './services/worksheetAnalyzer.js?v=34';
import { renderWorksheetTab } from './views/worksheetView.js?v=34';

const STORAGE_STATE_KEY = 'bopomofo_hanzi_app_state_v1';

const INITIAL_FAMILIES = [
  { id: 'all', label: '모든 성모', symbols: null },
  { id: 'labial', label: '입술 ㄅㄆㄇㄈ', symbols: ['ㄅ', 'ㄆ', 'ㄇ', 'ㄈ'] },
  { id: 'alveolar', label: '혀끝 ㄉㄊㄋㄌ', symbols: ['ㄉ', 'ㄊ', 'ㄋ', 'ㄌ'] },
  { id: 'velar', label: '혀뿌리 ㄍㄎㄏ', symbols: ['ㄍ', 'ㄎ', 'ㄏ'] },
  { id: 'palatal', label: '혓바닥 ㄐㄑㄒ', symbols: ['ㄐ', 'ㄑ', 'ㄒ'] },
  { id: 'retroflex', label: '혀말이 ㄓㄔㄕㄖ', symbols: ['ㄓ', 'ㄔ', 'ㄕ', 'ㄖ'] },
  { id: 'sibilant', label: '앞니 ㄗㄘㄙ', symbols: ['ㄗ', 'ㄘ', 'ㄙ'] },
  { id: 'zero', label: '영성모 ㄧㄨㄩ·모음', symbols: [''] }
];

function getTodayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function loadState() {
  const defaults = {
    targetGoal: 100,
    masteredZhuyin: [],
    masteredChunks: [],
    hanziStatus: {}, // { [id]: 'known' | 'learning' | 'again' }
    customHanzi: [],
    todayDate: getTodayStr(),
    todayIds: [],
    showPinyin: false
  };
  try {
    const raw = localStorage.getItem(STORAGE_STATE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    const merged = { ...defaults, ...parsed };
    if (merged.todayDate !== getTodayStr()) {
      merged.todayDate = getTodayStr();
      merged.todayIds = [];
    }
    return merged;
  } catch {
    return defaults;
  }
}

const appState = loadState();

function persistState() {
  localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(appState));
  updateHeaderSummary();
}

// 런타임 UI 상태
const ui = {
  activeTab: 'dashboard',

  // 주음 탭 ('chart' 바둑판 -> 클릭 시 'trace' 상하 50:50 따라쓰기)
  zhuyinMode: 'chart', // 'chart' | 'trace' | 'tones' | 'quiz'
  zhuyinGroup: 'all',
  zhuyinDeck: [], // 현재 학습 순서(순차 또는 셔플된 심볼 배열)
  zhuyinDeckPos: 0,
  zhuyinShuffled: false,
  zhuyinBlindTest: false,
  zhuyinRevealed: false,
  zhuyinQuiz: null,

  // 한자 탭 ('grid' 바둑판이 기본 -> 클릭 시 'trace' 상하 50:50 따라쓰기, 'textbook' 대만 교과서 모드)
  hanziMode: 'grid', // 'grid' | 'textbook' | 'trace' | 'spellquiz'
  traceReturnContext: null, // { tab: 'hanzi'|'dict', mode: 'grid'|'textbook', label: '← 南一 6과' }
  textbookPub: 'k', // 'k' (康軒) | 'n' (南一) | 'h' (翰林)
  textbookGrade: 1, // 1..6
  textbookLessonIdx: null, // null = 단원 목록, number = 선택된 단원 연습 화면
  textbookLessonTab: 'passage', // 'passage' (본문) | 'vocab' (어휘) | 'hanzi' (생자쓰기)
  textbookShowZhuyin: true,
  textbookCustomMode: false, // true = 내 본문 붙여넣기 연습장
  textbookCustomActiveId: null,
  textbookPlaySession: 0,
  hanziLevelFilter: 'goal', // 'goal' (현재 목표 N자 범위) | 'all' (2,500자 전체) | 'unlearned' | 'review' | 1..6 (초등 1~6학년)
  hanziInitialFilter: 'all',
  hanziGridPage: 0, // 바둑판 100자 단위 고속 페이지 인덱스
  hanziDeckIds: [], // 순차 또는 셔플된 한자 ID 배열
  hanziDeckPos: 0,
  hanziShuffled: false,
  hanziBlindTest: false, // true면 백지 쓰기 테스트 모드 (밑그림 & 상단 한자 숨김)
  hanziAudioFirstStage: null, // null(꺼짐) | 0(소리만) | 1(주음공개) | 2(한자공개)
  hanziRevealed: false,
  showPictogramOverlay: true, // Feature 1: 뿌리 상형문자 SVG 그림 패드 오버레이
  writeStreak: 0,
  spellQuiz: null,

  // 🔍 옥편·검색 탭 (방안 A 키패드·통합검색 + 방안 B 무AI 손글씨 인식)
  dictMode: 'type', // 'type' (방안 A) | 'draw' (방안 B)
  dictQuery: '',
  showZhuyinKeypad: true,
  hwScope: 'all', // 'all' | 'hanzi' | 'zhuyin'
  hwStrokes: [],
  hwCanvasSize: 240,
  hwCandidates: [],
  hwPickedChar: '',

  // 🎧 실전회화(청크) 섀도잉 & 발음 코치 탭
  coachCategory: 'chunk', // 'chunk' (실전 문장 100) | 'zhuyin' | 'hanzi'
  coachIndex: 0,

  // 📝 과목별 프린트물 스캔 & 오답노트 탭 (100% 로컬 IndexedDB)
  worksheets: [],
  wsSubTab: 'scan', // 'scan' | 'archive' | 'mistakes'
  wsActiveId: null,
  wsDraftSubject: 'auto',
  wsDraftImage: '',
  wsDraftTitle: '',
  wsAnalyzing: false,
  wsSubjectFilter: 'all',
  wsMistakeOnlyUnreviewed: true,
  chunkCatFilter: 'all',
  chunkGoalOnly: false,
  chunkShuffled: false,
  chunkDeckIds: [],
  chunkDeckPos: 0,
  chunkAudioFirst: true, // '소리 선행 → 주음 확인 → 한자 매칭' 3단계 모드 (기본 ON)
  chunkStage: 0, // 0: 소리만 -> 1: 주음 공개 -> 2: 한자+어원 공개
  autoPingPong: true, // 녹음 종료 즉시 '원어민 ➔ 내 목소리' 자동 교차 재생
  pingPongPhase: 'idle', // 'idle' | 'native' | 'user'
  livePitchPoints: [],
  isRecording: false,
  isAnalyzing: false,
  lastRecording: null,
  lastDiagnosis: null
};

const recorder = new VoiceRecorder();
const speechListener = new FreeMandarinSpeechListener();
let activeTracePad = null;

function destroyActiveTracePad() {
  if (activeTracePad) {
    activeTracePad.destroy();
    activeTracePad = null;
  }
}

const HANZI_PAGE_SIZE = 100;
let cachedAllHanzi = null;
let cachedHanziMap = null;

function invalidateHanziCache() {
  cachedAllHanzi = null;
  cachedHanziMap = null;
}

function getAllHanzi() {
  if (!cachedAllHanzi) {
    cachedAllHanzi = [...BUILTIN_HANZI, ...(appState.customHanzi || [])];
    cachedHanziMap = new Map(cachedAllHanzi.map((h) => [h.id, h]));
  }
  return cachedAllHanzi;
}

function getHanziById(id) {
  if (!cachedHanziMap) getAllHanzi();
  return cachedHanziMap.get(Number(id)) || null;
}

function getKnownHanziCount() {
  return Object.values(appState.hanziStatus).filter((s) => s === 'known').length;
}

function getReviewHanziCount() {
  return Object.values(appState.hanziStatus).filter((s) => s === 'learning' || s === 'again').length;
}

function markStudiedToday(tag) {
  if (!appState.todayIds.includes(tag)) {
    appState.todayIds.push(tag);
  }
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let toastTimer = null;
function showToast(message) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.add('hidden');
  }, 2300);
}

function updateHeaderSummary() {
  const known = getKnownHanziCount();
  const sub = document.getElementById('headerGoalSummary');
  if (sub) {
    sub.textContent = `목표 ${appState.targetGoal}자 중 ${known}자 암기 · 주음 ${appState.masteredZhuyin.length}/37`;
  }
}

/**
 * 대만 교과서 표준 세로 주음 루비 박스 HTML 생성
 */
function renderTwCharBox(hanzi, zhuyinRaw, { maskHanzi = false, hideZhuyin = false } = {}) {
  const parsed = parseZhuyinSyllable(zhuyinRaw);
  const displayChar = maskHanzi ? '？' : hanzi;
  const charStyle = maskHanzi ? 'color: var(--primary); opacity: 0.45;' : '';

  if (hideZhuyin) {
    return `
      <div class="tw-char-box">
        <span class="tw-hanzi-main" style="${charStyle}">${escapeHtml(displayChar)}</span>
        <div class="tw-zhuyin-vertical">
          <div class="tw-zhuyin-phonetics" style="color: var(--text-muted);">？</div>
        </div>
      </div>
    `;
  }

  const isNeutral = parsed.tone === '˙';
  const sideTone = !isNeutral && parsed.tone ? parsed.tone : '';

  return `
    <div class="tw-char-box">
      <span class="tw-hanzi-main" style="${charStyle}">${escapeHtml(displayChar)}</span>
      <div class="tw-zhuyin-vertical">
        ${isNeutral ? `<span class="neutral-dot">˙</span>` : ''}
        <div class="tw-zhuyin-phonetics">
          ${parsed.phoneticList.map((ch) => `<span>${escapeHtml(ch)}</span>`).join('')}
        </div>
        ${sideTone ? `<span class="tw-zhuyin-tone-side">${escapeHtml(sideTone)}</span>` : ''}
      </div>
    </div>
  `;
}

// ============================================================================
// 덱(순차 / 셔플) 관리 헬퍼
// ============================================================================
function getFilteredZhuyinList() {
  return ui.zhuyinGroup === 'all'
    ? ZHUYIN_SYMBOLS
    : ZHUYIN_SYMBOLS.filter((s) => s.type === ui.zhuyinGroup);
}

function syncZhuyinDeck({ shuffle = false, focusSymbol = null } = {}) {
  const base = getFilteredZhuyinList().map((s) => s.symbol);
  ui.zhuyinShuffled = shuffle;
  ui.zhuyinDeck = shuffle ? shuffleArray(base) : base;
  if (focusSymbol) {
    const idx = ui.zhuyinDeck.indexOf(focusSymbol);
    ui.zhuyinDeckPos = idx >= 0 ? idx : 0;
  } else {
    ui.zhuyinDeckPos = 0;
  }
  ui.zhuyinRevealed = false;
}

function getFilteredHanziList() {
  let list = getAllHanzi();

  if (ui.hanziLevelFilter === 'goal') {
    list = list.filter((h) => h.id <= appState.targetGoal || h.isCustom);
  } else if (ui.hanziLevelFilter === 'pictogram') {
    list = list.filter((h) => Boolean(ROOT_PICTOGRAM_SVGS[h.trad]));
  } else if (ui.hanziLevelFilter === 'unlearned') {
    list = list.filter((h) => appState.hanziStatus[h.id] !== 'known');
  } else if (ui.hanziLevelFilter === 'review') {
    list = list.filter((h) => appState.hanziStatus[h.id] === 'learning' || appState.hanziStatus[h.id] === 'again');
  } else if (ui.hanziLevelFilter !== 'all') {
    const lv = Number(ui.hanziLevelFilter);
    list = list.filter((h) => h.level === lv);
  }

  if (ui.hanziInitialFilter !== 'all') {
    const fam = INITIAL_FAMILIES.find((f) => f.id === ui.hanziInitialFilter);
    if (fam && fam.symbols) {
      list = list.filter((h) => {
        const p = parseZhuyinSyllable(h.zhuyin);
        return fam.symbols.includes(p.initial);
      });
    }
  }

  return list;
}

function syncHanziDeck({ shuffle = false, focusId = null } = {}) {
  const baseIds = getFilteredHanziList().map((h) => h.id);
  ui.hanziShuffled = shuffle;
  ui.hanziDeckIds = shuffle ? shuffleArray(baseIds) : baseIds;
  if (focusId != null) {
    const idx = ui.hanziDeckIds.indexOf(focusId);
    ui.hanziDeckPos = idx >= 0 ? idx : 0;
  } else {
    ui.hanziDeckPos = 0;
  }
  ui.hanziRevealed = false;
}

// ============================================================================
// TAB 1: 대시보드 (숫자 목표 & 학습 현황)
// ============================================================================
function renderDashboard() {
  const knownCount = getKnownHanziCount();
  const reviewCount = getReviewHanziCount();
  const totalAvailable = getAllHanzi().length;
  const goal = appState.targetGoal;
  const pct = Math.min(100, Math.round((knownCount / goal) * 100));
  const remain = Math.max(0, goal - knownCount);
  const zhuyinCount = appState.masteredZhuyin.length;
  const zhuyinPct = Math.round((zhuyinCount / 37) * 100);

  return `
    <section class="card hero-card">
      <div class="hero-top">
        <div>
          <div style="font-size:12.5px; opacity:0.9; font-weight:700;">나의 누적 암기 한자 수</div>
          <div class="big-counter" style="margin-top:4px;">
            ${knownCount} <small>/ 목표 ${goal}자 (${pct}%)</small>
          </div>
        </div>
        <div style="font-size:34px;">🏆</div>
      </div>

      <div class="progress-track">
        <div class="progress-fill" style="width:${pct}%"></div>
      </div>
      <div style="display:flex; justify-content:space-between; font-size:12px; opacity:0.92;">
        <span>${remain === 0 ? `🎉 목표 ${goal}자를 달성했습니다! 다음 목표에 도전하세요!` : `목표 ${goal}자까지 ${remain}자 남았어요!`}</span>
        <span>수록 ${totalAvailable}자</span>
      </div>

      <div class="goal-selector" aria-label="목표 한자 수 선택">
        ${HANZI_MILESTONES.map(
          (m) => `
          <button type="button" class="goal-chip ${goal === m.target ? 'active' : ''}" data-action="set-goal" data-goal="${m.target}">
            ${escapeHtml(m.shortLabel || `목표 ${m.target}자`)}
          </button>`
        ).join('')}
      </div>
    </section>

    <div class="stat-grid-3">
      <div class="stat-box">
        <div class="num">${zhuyinCount}<span style="font-size:12px;color:var(--text-muted)">/37</span></div>
        <div class="lbl">주음부호 암기</div>
      </div>
      <div class="stat-box">
        <div class="num">${appState.todayIds.length}</div>
        <div class="lbl">오늘 학습 항목</div>
      </div>
      <div class="stat-box">
        <div class="num" style="color:var(--amber);">${reviewCount}</div>
        <div class="lbl">복습 필요 한자</div>
      </div>
    </div>

    <section class="card">
      <h2 class="section-title">
        <span>✍️ 바둑판 & 따라쓰기 바로 시작</span>
        <span class="badge primary">초등 1~6학년 ${totalAvailable}자</span>
      </h2>
      <div style="margin-bottom:12px;">
        <div style="display:flex; justify-content:space-between; font-size:12.5px; font-weight:700;">
          <span>STEP 1. 주음부호 37자 완성도</span>
          <span style="color:var(--primary);">${zhuyinPct}% (${zhuyinCount}/37자)</span>
        </div>
        <div class="progress-track light">
          <div class="progress-fill" style="width:${zhuyinPct}%"></div>
        </div>
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <button type="button" class="primary-btn" data-action="goto-tab" data-tab="zhuyin">ㄅㄆ 주음 37자</button>
        <button type="button" class="primary-btn" style="background:#0284c7;" data-action="open-goal-hanzi">漢字 목표 ${goal}자</button>
        <button type="button" class="primary-btn" style="background:#0f766e;" data-action="open-textbook">📚 대만 교과서</button>
        <button type="button" class="primary-btn" style="background:#475569;" data-action="goto-tab" data-tab="dict">🔍 옥편 · 손글씨</button>
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:8px;">
        <button type="button" class="soft-btn" data-action="quick-hanzi-shuffle">🔀 ${goal}자 셔플 테스트</button>
        <button type="button" class="soft-btn" style="background:#fffbeb; border-color:#fde68a; color:#92400e;" data-action="open-pictogram-course">🎨 상형그림 뿌리</button>
      </div>
    </section>

    <section class="card" style="background:linear-gradient(135deg, #eef2ff 0%, #f0f9ff 100%); border-color:#c7d2fe;">
      <div class="section-title">
        <span>🎧 소리 선행 · 대만 실전 청크 섀도잉</span>
        <span class="badge primary">체화 ${(appState.masteredChunks || []).length}/${TAIWAN_CHUNKS.length}문장</span>
      </div>
      <p style="font-size:12px; color:#312e81; line-height:1.45; margin:-2px 0 10px;">
        한자를 가린 채 <strong>① 원어민 소리 → ② 주음부호(ㄅㄆ) → ③ 번체 한자</strong> 순서로 말문을 틔우고, 녹음 즉시 <strong>원어민↔내 목소리 자동 교차 비교 & 성조 높낮이 그래프</strong>를 확인해보세요!
      </p>
      <button type="button" class="primary-btn full-w" data-action="open-chunk-coach">
        🎧 실전 문장 100선 소리선행 훈련 시작하기 →
      </button>
    </section>

    <section class="card">
      <div class="section-title">
        <span>📈 한자 숫자 정복 로드맵 (클릭 시 목표 적용·학습)</span>
        <button type="button" class="soft-btn" style="padding:5px 10px; font-size:11.5px;" data-action="open-add-hanzi">+ 한자 추가</button>
      </div>
      <p style="font-size:11.5px; color:var(--text-sub); margin:-4px 0 10px;">
        위쪽 목표 버튼과 아래 로드맵은 동일하게 연동됩니다. 이미 선택된 목표를 한 번 더 누르면 해당 범위 바둑판으로 바로 이동합니다.
      </p>
      <div class="milestone-list">
        ${HANZI_MILESTONES.map((m) => {
          const achieved = knownCount >= m.target;
          const isSelected = goal === m.target;
          return `
            <button type="button" class="milestone-item ${achieved ? 'achieved' : ''} ${isSelected ? 'selected' : ''}"
                    data-action="set-goal" data-goal="${m.target}">
              <div>
                <div style="font-weight:800; font-size:13.5px; color:var(--text-main);">
                  ${escapeHtml(m.badge)} — ${escapeHtml(m.title)}
                </div>
                <div style="font-size:11.5px; color:var(--text-sub); margin-top:2px;">${escapeHtml(m.desc)}</div>
              </div>
              <span class="badge ${achieved ? 'good' : isSelected ? 'primary' : ''}">
                ${isSelected ? `선택됨 · 학습 →` : achieved ? '달성!' : `${Math.min(knownCount, m.target)}/${m.target}`}
              </span>
            </button>
          `;
        }).join('')}
      </div>
    </section>
  `;
}

// ============================================================================
// TAB 2: 주음부호 37자 (바둑판 기본 -> 클릭 시 상·하 50:50 따라쓰기 & 셔플)
// ============================================================================
function generateZhuyinQuizQuestion() {
  const target = ZHUYIN_SYMBOLS[Math.floor(Math.random() * ZHUYIN_SYMBOLS.length)];
  const distractors = ZHUYIN_SYMBOLS.filter((s) => s.symbol !== target.symbol)
    .sort(() => Math.random() - 0.5)
    .slice(0, 3);
  const choices = [target, ...distractors].sort(() => Math.random() - 0.5);
  const askBySound = Math.random() < 0.5;
  return { target, choices, askBySound, answered: null };
}

function renderZhuyinSplitTraceView() {
  if (!ui.zhuyinDeck.length) {
    syncZhuyinDeck({ shuffle: ui.zhuyinShuffled });
  }
  const symChar = ui.zhuyinDeck[ui.zhuyinDeckPos] || ZHUYIN_SYMBOLS[0].symbol;
  const item = getSymbolInfo(symChar) || ZHUYIN_SYMBOLS[0];
  const strokeGuide = getZhuyinStrokeGuide(item.symbol);
  const strokeTotal = strokeGuide ? strokeGuide.strokeCount : 1;
  const strokeSteps = strokeGuide ? strokeGuide.steps : [];
  const mastered = appState.masteredZhuyin.includes(item.symbol);
  const maskShape = ui.zhuyinBlindTest && !ui.zhuyinRevealed;

  return `
    <!-- 상단 절반: 선택한 주음부호 1개 집중 설명 + 필순 단계 가이드 -->
    <section class="split-top-half">
      <div class="split-toolbar">
        <button type="button" class="chip-action" data-action="zhuyin-back-grid">⊞ 바둑판</button>
        <div style="display:flex; gap:4px; align-items:center;">
          <button type="button" class="chip-action ${ui.zhuyinShuffled ? 'shuffle-on' : 'active'}" data-action="zhuyin-toggle-shuffle">
            ${ui.zhuyinShuffled ? `🔀 셔플 (${ui.zhuyinDeckPos + 1}/${ui.zhuyinDeck.length})` : `🔢 순차 (${ui.zhuyinDeckPos + 1}/${ui.zhuyinDeck.length})`}
          </button>
          ${ui.zhuyinShuffled ? `<button type="button" class="chip-action" data-action="zhuyin-reshuffle" title="다시 섞기">🔄</button>` : ''}
          <button type="button" class="chip-action ${ui.zhuyinBlindTest ? 'active' : ''}" data-action="zhuyin-toggle-blind">
            ${ui.zhuyinBlindTest ? '📝 백지테스트' : '👁️ 밑그림ON'}
          </button>
        </div>
      </div>

      <div class="split-char-showcase">
        <div class="tw-char-box" style="min-width:92px;">
          <span class="tw-hanzi-main" style="${maskShape ? 'color:var(--primary);opacity:0.4;' : 'color:var(--primary);'}">
            ${maskShape ? '？' : escapeHtml(item.symbol)}
          </span>
        </div>
        <div class="split-char-info">
          <div style="display:flex; gap:5px; align-items:center; flex-wrap:wrap; margin-bottom:2px;">
            <span class="badge primary">${escapeHtml(item.subGroup)}</span>
            <span class="badge">총 ${strokeTotal}획</span>
            ${mastered ? '<span class="badge good">✅ 암기됨</span>' : ''}
          </div>
          <div class="hun">${escapeHtml(item.readSound)} · 병음 [${escapeHtml(item.pinyin)}]</div>
          <div class="mean">🧠 ${escapeHtml(item.mnemonic)}</div>
          <div class="sub-meta">대표 한자: <strong class="zh-font">${escapeHtml(item.sample.hanzi)}</strong> (${escapeHtml(item.sample.zhuyin)} · ${escapeHtml(item.sample.meaning)})</div>
        </div>
      </div>

      ${
        strokeSteps.length
          ? `
        <div class="stroke-step-bar" id="topStrokeStepBar" aria-label="주음부호 쓰는 순서 가이드">
          <span style="font-size:11px; font-weight:800; color:var(--primary-dark); flex-shrink:0;">✍️ 필순:</span>
          ${strokeSteps
            .map(
              (desc, idx) => `
            <button type="button" class="stroke-step-chip ${idx === 0 ? 'current' : ''}"
                    data-action="preview-stroke-step" data-idx="${idx}">
              ${escapeHtml(desc)}
            </button>`
            )
            .join('')}
        </div>`
          : ''
      }

      <div class="split-quick-actions">
        <button type="button" data-action="speak-symbol" data-symbol="${escapeHtml(item.symbol)}">🔊 기본발음</button>
        <button type="button" data-action="speak-symbol-slow" data-symbol="${escapeHtml(item.symbol)}">🐢 느리게</button>
        <button type="button" data-action="open-symbol" data-symbol="${escapeHtml(item.symbol)}">👄 입모양팁</button>
        <button type="button" data-action="coach-this-symbol" data-symbol="${escapeHtml(item.symbol)}">🎙️ AI교정</button>
      </div>
    </section>

    <!-- 하단 절반: 번호·화살표 가이드가 포함된 터치 따라쓰기 패드 -->
    <section class="split-bottom-half">
      <div class="trace-header-bar">
        <div class="trace-status-text" id="traceStatusLabel">
          ${maskShape ? `📝 소리와 힌트만 보고 총 ${strokeTotal}획 순서대로 써보세요!` : `✏️ 1 / ${strokeTotal}획 — ①번 원에서 화살표 방향으로 따라 쓰세요`}
        </div>
        <div class="trace-tools">
          <button type="button" data-action="trace-demo">▶️ 획순</button>
          <button type="button" data-action="trace-hint">💡 힌트</button>
          <button type="button" data-action="trace-clear">🧹 지우기</button>
        </div>
      </div>

      <div class="trace-canvas-holder" id="activeTraceHolder"
           data-trace-kind="zhuyin"
           data-trace-char="${escapeHtml(item.symbol)}"
           data-trace-strokes="${strokeTotal}"
           data-trace-ghost="${!maskShape}">
      </div>

      <div class="split-nav-footer">
        <button type="button" style="background:var(--surface-soft); color:var(--text-main);" data-action="zhuyin-prev">← 이전</button>
        <button type="button" style="background:var(--emerald); color:#fff;" data-action="zhuyin-master-next" data-symbol="${escapeHtml(item.symbol)}">
          🎯 암기완료 & 다음 →
        </button>
        <button type="button" style="background:var(--primary-light); color:var(--primary-dark);" data-action="zhuyin-next">다음 →</button>
      </div>
    </section>
  `;
}

function renderZhuyinTab() {
  if (ui.zhuyinMode === 'trace') {
    return renderZhuyinSplitTraceView();
  }

  const modeTabs = `
    <div class="pill-tabs">
      <button type="button" class="pill-btn ${ui.zhuyinMode === 'chart' ? 'active' : ''}" data-action="zhuyin-mode" data-mode="chart">⊞ 37자 바둑판</button>
      <button type="button" class="pill-btn ${ui.zhuyinMode === 'tones' ? 'active' : ''}" data-action="zhuyin-mode" data-mode="tones">🎵 5성조 가이드</button>
      <button type="button" class="pill-btn ${ui.zhuyinMode === 'quiz' ? 'active' : ''}" data-action="zhuyin-mode" data-mode="quiz">⚡ 4지선다 퀴즈</button>
    </div>
  `;

  if (ui.zhuyinMode === 'tones') {
    return `
      ${modeTabs}
      <div class="card">
        <h2 class="section-title">대만 주음부호 5성조 표기 규칙</h2>
        <p style="font-size:12.5px; color:var(--text-sub); margin:0 0 12px;">
          병음과 달리 주음부호는 <strong>제1성에 성조 기호를 생략</strong>하고, 경성(˙)은 글자 맨 위(세로쓰기)나 앞에 점을 찍습니다.
        </p>
        <div class="diagnosis-list">
          ${ZHUYIN_TONES.map(
            (t) => `
            <div class="diag-card good" style="border-left-color:var(--primary);">
              <div class="diag-head">
                <span>${escapeHtml(t.name)} <strong class="zh-font" style="color:var(--rose);">${escapeHtml(t.displayMark)}</strong></span>
                <button type="button" class="soft-btn" style="padding:4px 9px; font-size:11.5px;" data-action="speak-hanzi" data-text="${escapeHtml(t.example.hanzi)}">
                  🔊 ${escapeHtml(t.example.hanzi)} (${escapeHtml(t.example.zhuyin)})
                </button>
              </div>
              <div style="font-size:12px; font-weight:700; color:var(--primary-dark); margin-bottom:4px;">음높이: ${escapeHtml(t.contour)} · ${escapeHtml(t.pitchDesc)}</div>
              <div style="font-size:12px; color:var(--text-sub);">💡 ${escapeHtml(t.tip)}</div>
            </div>
          `
          ).join('')}
        </div>
      </div>
    `;
  }

  if (ui.zhuyinMode === 'quiz') {
    if (!ui.zhuyinQuiz) ui.zhuyinQuiz = generateZhuyinQuizQuestion();
    const q = ui.zhuyinQuiz;
    return `
      ${modeTabs}
      <div class="card" style="text-align:center;">
        <div class="hanzi-meta-row">
          <span class="badge primary">주음부호 순발력 테스트</span>
          <span>마스터: ${appState.masteredZhuyin.length} / 37자</span>
        </div>

        ${
          q.askBySound
            ? `
            <p style="font-size:13px; color:var(--text-sub); margin:6px 0;">아래 발음·연상 힌트에 해당하는 주음부호는?</p>
            <div style="font-size:22px; font-weight:800; color:var(--primary-dark); margin:12px 0 6px;">
              [${escapeHtml(q.target.readSound)}] · 대표한자 ${escapeHtml(q.target.sample.hanzi)}(${escapeHtml(q.target.sample.meaning)})
            </div>
            <button type="button" class="soft-btn" data-action="speak-symbol" data-symbol="${escapeHtml(q.target.symbol)}">🔊 소리 다시 듣기</button>
          `
            : `
            <p style="font-size:13px; color:var(--text-sub); margin:6px 0;">이 주음부호의 올바른 소리와 대표 한자는?</p>
            <div class="zh-font" style="font-size:68px; font-weight:900; color:var(--primary); line-height:1.1; margin:8px 0;">
              ${escapeHtml(q.target.symbol)}
            </div>
            <div style="font-size:12px; color:var(--text-sub);">유래 힌트: ${escapeHtml(q.target.originHanzi)}</div>
          `
        }

        <div class="quiz-choices">
          ${q.choices
            .map((c) => {
              let cls = '';
              if (q.answered) {
                if (c.symbol === q.target.symbol) cls = 'correct';
                else if (c.symbol === q.answered) cls = 'wrong';
              }
              const label = q.askBySound
                ? `<span class="zh-font" style="font-size:28px;">${escapeHtml(c.symbol)}</span>`
                : `<div>${escapeHtml(c.readSound)}</div><div style="font-size:12px; color:var(--text-sub); margin-top:2px;">${escapeHtml(c.sample.hanzi)} (${escapeHtml(c.sample.meaning)})</div>`;
              return `
                <button type="button" class="quiz-choice-btn ${cls}" data-action="answer-zhuyin-quiz" data-symbol="${escapeHtml(c.symbol)}" ${q.answered ? 'disabled' : ''}>
                  ${label}
                </button>
              `;
            })
            .join('')}
        </div>

        ${
          q.answered
            ? `
            <div style="margin-top:14px; padding:12px; background:var(--surface-soft); border-radius:12px; text-align:left; font-size:12.5px;">
              <strong>${q.answered === q.target.symbol ? '🎉 정답입니다! 암기 목록에 반영되었어요.' : `💡 정답은 ${q.target.symbol} [${q.target.readSound}] 입니다.`}</strong>
              <div style="margin-top:4px; color:var(--text-sub);">연상법: ${escapeHtml(q.target.mnemonic)}</div>
            </div>
            <button type="button" class="primary-btn full-w" style="margin-top:12px;" data-action="next-zhuyin-quiz">다음 문제 풀기 →</button>
          `
            : ''
        }
      </div>
    `;
  }

  // 바둑판 기본 모드
  const filtered = getFilteredZhuyinList();

  return `
    ${modeTabs}
    <div class="pill-tabs" style="margin-top:-4px;">
      ${ZHUYIN_GROUPS.map(
        (g) => `
        <button type="button" class="pill-btn ${ui.zhuyinGroup === g.id ? 'active' : ''}" data-action="zhuyin-group" data-group="${g.id}">
          ${escapeHtml(g.label)}
        </button>`
      ).join('')}
    </div>

    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:12px;">
      <button type="button" class="primary-btn" style="padding:10px;" data-action="start-zhuyin-seq">🔢 순서대로 따라쓰기</button>
      <button type="button" class="primary-btn" style="padding:10px; background:#7c3aed;" data-action="start-zhuyin-shuffle">🔀 셔플 무작위 테스트</button>
    </div>

    <p style="font-size:12px; color:var(--text-sub); margin:0 0 10px;">
      글자를 누르면 <strong>상단 설명 + 하단 손가락 따라쓰기 화면</strong>이 열립니다. (${appState.masteredZhuyin.length}/37 암기 완료)
    </p>

    <div class="zhuyin-grid">
      ${filtered
        .map((item) => {
          const mastered = appState.masteredZhuyin.includes(item.symbol);
          return `
            <button type="button" class="zhuyin-tile ${mastered ? 'mastered' : ''}" data-action="select-zhuyin-tile" data-symbol="${escapeHtml(item.symbol)}">
              ${mastered ? '<span class="check-mark">✅</span>' : ''}
              <div class="sym">${escapeHtml(item.symbol)}</div>
              <div class="pin">${escapeHtml(item.readSound)}</div>
              <div class="ex">${escapeHtml(item.sample.hanzi)} ${escapeHtml(item.sample.zhuyin)}</div>
            </button>
          `;
        })
        .join('')}
    </div>
  `;
}

function openSymbolDetailModal(symbolChar) {
  const item = getSymbolInfo(symbolChar);
  if (!item) return;
  const mastered = appState.masteredZhuyin.includes(item.symbol);
  const modal = document.getElementById('symbolModal');
  const body = document.getElementById('symbolModalBody');

  body.innerHTML = `
    <div class="sheet-header">
      <div>
        <span class="badge primary">${escapeHtml(item.subGroup)}</span>
        <h3 id="symbolModalTitle" style="margin-top:6px;">주음부호 <span class="zh-font" style="color:var(--primary); font-size:24px;">${escapeHtml(item.symbol)}</span> — ${escapeHtml(item.readSound)}</h3>
      </div>
      <button class="close-btn" data-close="symbolModal" type="button">✕</button>
    </div>

    <div class="diag-card good" style="margin-bottom:10px; border-left-color:var(--primary);">
      <div class="diag-head"><span>🧠 한자 유래 & 초고속 연상법</span></div>
      <div style="font-size:13px;"><strong>유래 한자:</strong> ${escapeHtml(item.originHanzi)}</div>
      <div style="font-size:13px; margin-top:4px; color:var(--primary-dark); font-weight:700;">${escapeHtml(item.mnemonic)}</div>
    </div>

    <div class="diag-card warn" style="margin-bottom:14px;">
      <div class="diag-head"><span>👄 입모양·혀 위치 & 한국인 주의 포인트</span></div>
      <div style="font-size:12.5px; margin-bottom:5px;">${escapeHtml(item.articulation)}</div>
      <div style="font-size:12px; color:#92400e;">⚠️ ${escapeHtml(item.commonMistake)}</div>
    </div>

    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
      <button type="button" class="soft-btn" style="border-color:var(--primary); color:var(--primary);" data-action="coach-this-symbol" data-symbol="${escapeHtml(item.symbol)}">
        🎙️ AI 발음 교정받기
      </button>
      <button type="button" class="primary-btn" style="background:${mastered ? 'var(--emerald)' : 'var(--primary)'};" data-action="toggle-master-zhuyin" data-symbol="${escapeHtml(item.symbol)}">
        ${mastered ? '✅ 암기 완료됨' : '암기 완료 체크하기'}
      </button>
    </div>
  `;

  modal.classList.remove('hidden');
}

// ============================================================================
// TAB 3: 기초한자 (바둑판식 배열 기본 -> 클릭 시 상·하 50:50 따라쓰기 & 셔플 테스트)
// ============================================================================
function buildSpellQuiz(hanziPool) {
  const pool = hanziPool.length ? hanziPool : getAllHanzi();
  const target = pool[Math.floor(Math.random() * pool.length)];
  const parsed = parseZhuyinSyllable(target.zhuyin);

  const expectedSeq =
    parsed.tone === '˙'
      ? ['˙', ...parsed.phoneticList]
      : [...parsed.phoneticList, ...(parsed.tone ? [parsed.tone] : [])];

  const allSymbols = ZHUYIN_SYMBOLS.map((s) => s.symbol);
  const distractors = [];
  while (distractors.length < Math.max(4, 10 - expectedSeq.length)) {
    const pick = allSymbols[Math.floor(Math.random() * allSymbols.length)];
    if (!expectedSeq.includes(pick) && !distractors.includes(pick)) {
      distractors.push(pick);
    }
  }
  const phoneticPad = [...new Set([...parsed.phoneticList, ...distractors])].slice(0, 10).sort(() => Math.random() - 0.5);

  return {
    target,
    expectedSeq,
    currentInput: [],
    phoneticPad,
    solved: false,
    wrongAttempt: false
  };
}

function renderHanziSplitTraceView() {
  const all = getAllHanzi();
  if (!ui.hanziDeckIds.length) {
    syncHanziDeck({ shuffle: ui.hanziShuffled });
  }
  if (!ui.hanziDeckIds.length) {
    ui.hanziMode = 'grid';
    return renderHanziTab();
  }

  if (ui.hanziDeckPos >= ui.hanziDeckIds.length) ui.hanziDeckPos = 0;
  if (ui.hanziDeckPos < 0) ui.hanziDeckPos = ui.hanziDeckIds.length - 1;

  const targetId = ui.hanziDeckIds[ui.hanziDeckPos];
  const item = getHanziById(targetId) || getAllHanzi()[0];
  const parsed = parseZhuyinSyllable(item.zhuyin);
  const status = appState.hanziStatus[item.id];
  const isAudioFirstOn = ui.hanziAudioFirstStage !== null;
  const hideZyForAudioFirst = isAudioFirstOn && ui.hanziAudioFirstStage < 1 && !ui.hanziRevealed;
  const maskForTest =
    (ui.hanziBlindTest && !ui.hanziRevealed) ||
    (isAudioFirstOn && ui.hanziAudioFirstStage < 2 && !ui.hanziRevealed);
  const etym = HANZI_ETYMOLOGY[item.trad] || null;
  const visualScene = getCharacterVisualScene(item.trad);

  // [ctype, radBase, radVar, radIcon, radKor, compCh, compZy, compHun, story]
  const etymBadgeType = etym ? etym[0] : '한자';
  const radBase = etym ? etym[1] : '';
  const radVar = etym ? etym[2] : '';
  const radIcon = etym ? etym[3] : '💡';
  const radKor = etym ? etym[4] : '';
  const compCh = etym ? etym[5] : '';
  const compZy = etym ? etym[6] : '';
  const etymStoryFull = etym ? etym[8] : `${item.korHunEum} (${item.meaning})`;

  const compEntry = compCh ? getAllHanzi().find((h) => h.trad === compCh) || null : null;

  // 클릭 없이 바로 상단에 펼쳐지는 고구마 줄기 형제 한자 목록 (소리 블록 가족 우선 -> 없으면 부수 가족)
  const phonKey = compCh && PHONETIC_FAMILIES[compCh] ? compCh : PHONETIC_FAMILIES[item.trad] ? item.trad : '';
  const inlineSiblingIds = phonKey
    ? PHONETIC_FAMILIES[phonKey] || []
    : radBase
      ? (RADICAL_FAMILIES[radBase] || []).slice(0, 10)
      : [];
  const inlineSiblings = inlineSiblingIds.map((id) => getHanziById(id)).filter(Boolean);
  const siblingGroupLabel = phonKey ? `🔗 [${phonKey}] 가족:` : `🎨 [${radVar}] 가족:`;
  const charElemWords = getElementaryWordsForChar(item.trad, all, { limit: 80 });
  const char2Words = charElemWords.filter((w) => w.kind === 'word');
  const charLongPhrases = charElemWords.filter((w) => w.kind === 'phrase' || w.kind === 'idiom');
  // 1줄 스트립을 간결하게 유지하면서 핵심 2자 단어(최대 6개) + 대표 3~4자 구문·관용구(최대 3개)를 함께 노출!
  const previewElemWords = [...char2Words.slice(0, 6), ...charLongPhrases.slice(0, 3)];

  return `
    <!-- 상단 절반: 클릭 없이 즉시 보이는 [그림+한자 듀얼카드 · 인라인 레고공식 · 전체 연상스토리 · 형제한자 바] -->
    <section class="split-top-half">
      <div class="split-toolbar">
        <button type="button" class="chip-action back-pill" data-action="hanzi-back-grid">
          ${escapeHtml(ui.traceReturnContext?.label || '← 바둑판')}
        </button>
        <div style="display:flex; gap:4px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
          <button type="button" class="chip-action ${ui.hanziShuffled ? 'shuffle-on' : 'active'}" data-action="hanzi-toggle-shuffle">
            ${ui.hanziShuffled ? `🔀 셔플 (${ui.hanziDeckPos + 1}/${ui.hanziDeckIds.length})` : `🔢 순차 (${ui.hanziDeckPos + 1}/${ui.hanziDeckIds.length})`}
          </button>
          ${ui.hanziShuffled ? `<button type="button" class="chip-action" data-action="hanzi-reshuffle" title="다시 섞기">🔄</button>` : ''}
          <button type="button" class="chip-action ${isAudioFirstOn ? 'active' : ''}" data-action="hanzi-toggle-audiofirst">
            ${isAudioFirstOn ? '🎧 소리선행ON' : '🎧 소리선행'}
          </button>
          <button type="button" class="chip-action ${ui.hanziBlindTest ? 'active' : ''}" data-action="hanzi-toggle-blind">
            ${ui.hanziBlindTest ? '📝 백지' : '👁️ 밑그림'}
          </button>
        </div>
      </div>

      <div class="split-char-showcase" style="gap:8px;">
        <!-- 좌측: 2,500자 전 범위 컬러 SVG 시각 연상 그림 카드 -->
        <div class="dual-visual-card" data-action="open-etymology-modal" data-id="${item.id}" title="크게 보기">
          ${
            isAudioFirstOn && maskForTest
              ? `<span style="font-size:26px;">🔊</span><span style="font-size:9.5px; font-weight:800; color:#92400e;">귀로 먼저!</span>`
              : `<svg viewBox="0 0 100 100" width="56" height="56">${visualScene.cardSvg}</svg>`
          }
        </div>

        <!-- 중앙: 대만식 세로 주음 + 번체 한자 -->
        ${renderTwCharBox(item.trad, item.zhuyin, { maskHanzi: maskForTest, hideZhuyin: hideZyForAudioFirst })}

        <!-- 우측: 훈음·뜻 + 즉시 노출된 레고 조립 블록 -->
        <div class="split-char-info">
          <div style="display:flex; gap:4px; align-items:center; flex-wrap:wrap;">
            <span class="badge primary" style="padding:2px 7px; font-size:10.5px;">${item.level}학년 #${item.id}</span>
            <span class="badge" style="padding:2px 7px; font-size:10.5px;">${item.strokes}획·${escapeHtml(etymBadgeType)}</span>
            ${status === 'known' ? '<span class="badge good" style="padding:2px 6px; font-size:10px;">✅</span>' : ''}
          </div>
          <div class="hun" style="margin-top:2px;">
            ${
              hideZyForAudioFirst
                ? `<span style="color:var(--primary-dark);">뜻 힌트: ${escapeHtml(item.meaning)}</span>`
                : `${escapeHtml(item.korHunEum)} <span style="font-size:12px; font-weight:600; color:var(--text-sub);">(${escapeHtml(item.meaning)})</span>`
            }
          </div>
          ${
            isAudioFirstOn && ui.hanziAudioFirstStage < 2 && !ui.hanziRevealed
              ? `
            <button type="button" class="primary-btn" style="margin-top:4px; padding:5px 10px; font-size:11.5px;" data-action="hanzi-advance-audiofirst">
              ${ui.hanziAudioFirstStage === 0 ? '👉 1단계: ㄅㄆ 주음 확인하기' : '👉 2단계: 漢字 정답·그림 공개'}
            </button>`
              : !maskForTest
                ? `
            <div class="inline-lego-pills">
              <span class="inline-lego-tag meaning">${escapeHtml(radIcon)} ${escapeHtml(radVar)} (${escapeHtml(radKor)})</span>
              ${
                compCh
                  ? `<span style="font-size:11px; color:var(--text-muted); font-weight:900;">+</span>
                     <button type="button" class="inline-lego-tag sound" ${compEntry ? `data-action="etym-jump-hanzi" data-id="${compEntry.id}"` : ''}>
                       🧩 ${escapeHtml(compCh)} ${escapeHtml(compZy)}
                     </button>`
                  : ''
              }
            </div>`
              : `<div class="sub-meta">그림과 주음·뜻을 보고 아래에 한자를 써보세요!</div>`
          }
        </div>
      </div>

      ${
        !maskForTest
          ? `
        <!-- 잘리지 않고 전체 문장이 한눈에 바로 보이는 연상 스토리 -->
        <div class="etym-story-open-box" data-action="open-etymology-modal" data-id="${item.id}" style="cursor:pointer;">
          ${escapeHtml(etymStoryFull)}
          <span style="font-size:10.5px; color:#b45309; text-decoration:underline; margin-left:4px;">크게보기▸</span>
        </div>

        <!-- 초등 1~6학년 저학년순 조합 단어 · 구문 · 관용구 바 (간결한 1줄 + 터치 시 뜻·예문 시트) -->
        ${
          previewElemWords.length
            ? `
          <div class="inline-words-strip" aria-label="초등 조합 단어 및 관용구">
            <span style="font-size:11px; font-weight:900; color:#0f766e; flex-shrink:0;">🧩 단어·관용구:</span>
            ${previewElemWords
              .map((w) => {
                const isLong = w.kind === 'idiom' || w.kind === 'phrase';
                return `
              <button type="button" class="word-mini-chip ${w.kind === 'idiom' ? 'idiom-chip' : ''}"
                      data-action="open-word-context"
                      data-word="${escapeHtml(w.word)}"
                      data-zy="${escapeHtml(w.zhuyin)}">
                <span class="w-grade">${isLong ? (w.kind === 'idiom' ? '관용' : '구문') : w.grade}</span>
                <span class="zh-font">${escapeHtml(w.word)}</span>
                <span class="zh-font w-zy">${escapeHtml(w.zhuyin)}</span>
              </button>`;
              })
              .join('')}
            <button type="button" class="word-mini-chip more-btn" data-action="open-char-words-modal" data-char="${escapeHtml(item.trad)}">
              전체·관용구 ${charElemWords.length}개▸
            </button>
          </div>`
            : ''
        }

        <!-- 모달을 열지 않아도 바로 눌러서 이동하는 형제 한자 가로 바 -->
        ${
          inlineSiblings.length >= 2
            ? `
          <div class="inline-siblings-strip" aria-label="형제 한자 바로 이동">
            <span style="font-size:11px; font-weight:900; color:var(--primary-dark); flex-shrink:0;">${escapeHtml(siblingGroupLabel)}</span>
            ${inlineSiblings
              .map(
                (sh) => `
              <button type="button" class="sib-mini-chip ${sh.id === item.id ? 'active' : ''}"
                      data-action="etym-jump-hanzi" data-id="${sh.id}">
                <span class="zh-font">${escapeHtml(sh.trad)}</span>
                <span class="zh-font" style="font-size:10px; opacity:0.85;">${escapeHtml(sh.zhuyin)}</span>
              </button>`
              )
              .join('')}
          </div>`
            : ''
        }`
          : ''
      }

      <div class="split-quick-actions">
        <button type="button" data-action="speak-hanzi" data-text="${escapeHtml(item.trad)}">🔊 발음(${escapeHtml(item.simp)})</button>
        <button type="button" data-action="speak-hanzi" data-text="${escapeHtml(item.word)}">🗣️ ${escapeHtml(item.word)}</button>
        <button type="button" data-action="open-etymology-modal" data-id="${item.id}">🔍 그림확대</button>
        <button type="button" data-action="coach-this-hanzi" data-id="${item.id}">🎙️ AI교정</button>
      </div>
    </section>

    <!-- 하단 절반 (밑에 절반): 2,500자 모든 한자에 컬러 SVG 그림 오버레이 지원! -->
    <section class="split-bottom-half">
      <div class="trace-header-bar">
        <div class="trace-status-text" id="traceStatusLabel">
          ✏️ 1 / ${item.strokes}획 — ${ui.showPictogramOverlay ? '배경 그림과 함께 번호대로 따라 쓰세요' : '번호 원에서 화살표 방향으로 따라 쓰세요'}
        </div>
        <div class="trace-tools">
          <button type="button" style="${ui.showPictogramOverlay ? 'background:#fef3c7;border-color:#fbbf24;color:#92400e;' : ''}" data-action="toggle-picto-overlay">
            🎨 그림${ui.showPictogramOverlay ? 'ON' : 'OFF'}
          </button>
          <button type="button" data-action="trace-demo">▶️ 획순</button>
          <button type="button" data-action="trace-hint">💡 힌트</button>
          <button type="button" data-action="trace-clear">🧹 지우기</button>
        </div>
      </div>

      <div class="trace-canvas-holder" id="activeTraceHolder"
           data-trace-kind="hanzi"
           data-trace-id="${item.id}"
           data-trace-char="${escapeHtml(item.trad)}"
           data-trace-strokes="${item.strokes}"
           data-trace-ghost="${!maskForTest}"
           data-trace-picto="${ui.showPictogramOverlay && !maskForTest}">
      </div>

      <div class="split-nav-footer">
        <button type="button" style="background:var(--surface-soft); color:var(--text-main);" data-action="hanzi-prev">← 이전</button>
        <button type="button" style="background:var(--emerald); color:#fff;" data-action="hanzi-master-next" data-id="${item.id}">
          🎯 암기완료(+1) & 다음 →
        </button>
        <button type="button" style="background:var(--primary-light); color:var(--primary-dark);" data-action="hanzi-next">다음 →</button>
      </div>
    </section>
  `;
}

const CUSTOM_PASSAGES_KEY = 'bopomofo_hanzi_custom_passages_v1';

function loadCustomPassages() {
  try {
    const raw = localStorage.getItem(CUSTOM_PASSAGES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCustomPassages(list) {
  try {
    localStorage.setItem(CUSTOM_PASSAGES_KEY, JSON.stringify(list));
  } catch {}
}

let cachedTradCharMap = null;
function getHanziByTradChar(ch) {
  const all = getAllHanzi();
  if (!cachedTradCharMap || cachedTradCharMap.size !== all.length) {
    cachedTradCharMap = new Map();
    for (const h of all) {
      if (!cachedTradCharMap.has(h.trad)) cachedTradCharMap.set(h.trad, h);
    }
  }
  return cachedTradCharMap.get(ch) || null;
}

function splitChineseSentences(rawText) {
  const cleaned = String(rawText || '').trim();
  if (!cleaned) return [];
  const rawLines = cleaned
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[。！？!?])/))
    .map((s) => s.trim())
    .filter(Boolean);
  return rawLines.slice(0, 60);
}

function renderRubyAnnotatedSentence(zhText, { showZhuyin = true } = {}) {
  const chars = Array.from(String(zhText || ''));
  return chars
    .map((ch) => {
      const code = ch.codePointAt(0) || 0;
      const isHanzi = (code >= 0x4e00 && code <= 0x9fff) || (code >= 0x3400 && code <= 0x4dbf);
      if (!isHanzi) {
        return `<span class="passage-punct zh-font">${escapeHtml(ch)}</span>`;
      }
      const entry = getHanziByTradChar(ch);
      const zy = entry ? entry.zhuyin : '';
      return `
        <button type="button" class="passage-char-tok" data-action="tb-inspect-char" data-char="${escapeHtml(ch)}">
          ${showZhuyin ? `<span class="passage-char-zy zh-font">${escapeHtml(zy || '·')}</span>` : ''}
          <span class="passage-char-hz zh-font">${escapeHtml(ch)}</span>
        </button>`;
    })
    .join('');
}

function getTextbookGradeLessons(pub, grade) {
  const all = TEXTBOOK_LESSONS[pub] || [];
  return all.filter((les) => les.g === grade);
}

function renderCustomPassageStudio(modeBar, pubTabs) {
  const saved = loadCustomPassages();
  const active =
    saved.find((p) => p.id === ui.textbookCustomActiveId) || saved[0] || null;
  const sentences = active ? splitChineseSentences(active.text) : [];

  return `
    ${modeBar}
    ${pubTabs}

    <section class="card" style="padding:16px 18px;">
      <div class="section-title">
        <span>📝 내 본문 붙여넣기 연습장 (자동 주음 루비 · 낭독)</span>
        <button type="button" class="chip-action ${ui.textbookShowZhuyin ? 'active' : ''}" data-action="tb-toggle-zhuyin">
          ${ui.textbookShowZhuyin ? '👁️ 주음 ON' : '🙈 주음 숨김'}
        </button>
      </div>
      <p style="margin:-4px 0 10px; font-size:12px; color:var(--text-sub); line-height:1.45;">
        가지고 계신 대만 교과서 본문이나 동화·기사 텍스트를 붙여넣으면 <strong>모든 한자에 대만 주음부호를 자동으로 달아주고</strong> 문장별 낭독과 한자 터치 학습을 바로 할 수 있습니다. (내 기기에만 저장됨)
      </p>

      <div class="form-stack">
        <input id="customPassageTitle" class="custom-passage-input" placeholder="제목 (예: 康軒 1학년 3과 본문)" value="" />
        <textarea id="customPassageText" class="custom-passage-textarea zh-font" rows="4" placeholder="여기에 대만 번체 중국어 본문을 붙여넣으세요. 예: 今天天氣真好，我和朋友一起去公園玩耍。"></textarea>
        <div style="display:flex; gap:8px;">
          <button type="button" class="primary-btn" style="flex:1; padding:10px 14px;" data-action="tb-save-custom">
            ✨ 자동 주음 달기 & 저장
          </button>
        </div>
      </div>
    </section>

    ${
      saved.length
        ? `
      <div class="pill-tabs" style="margin-top:-4px;">
        ${saved
          .map(
            (p) => `
          <button type="button" class="pill-btn ${active && active.id === p.id ? 'active' : ''}" data-action="tb-select-custom" data-id="${escapeHtml(p.id)}">
            📄 ${escapeHtml(p.title)}
          </button>`
          )
          .join('')}
      </div>`
        : ''
    }

    ${
      active
        ? `
      <section class="card" style="padding:16px 18px;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
          <h3 style="margin:0; font-size:17px; font-weight:900;">📖 ${escapeHtml(active.title)}</h3>
          <div style="display:flex; gap:6px; align-items:center;">
            <button type="button" class="chip-action active" data-action="tb-play-custom-all">▶️ 본문 전체 낭독</button>
            <button type="button" class="chip-action" data-action="tb-delete-custom" data-id="${escapeHtml(active.id)}">🗑️ 삭제</button>
          </div>
        </div>
        <div class="passage-lines-stack">
          ${sentences
            .map(
              (line, idx) => `
            <div class="passage-line-card">
              <div class="passage-ruby-row">${renderRubyAnnotatedSentence(line, { showZhuyin: ui.textbookShowZhuyin })}</div>
              <div class="passage-line-actions">
                <span class="badge">${idx + 1}문장</span>
                <div style="display:flex; gap:6px;">
                  <button type="button" class="chip-action" data-action="tb-speak-line" data-text="${escapeHtml(line)}">🔊 듣기</button>
                  <button type="button" class="chip-action" data-action="tb-speak-line-slow" data-text="${escapeHtml(line)}">🐢 천천히</button>
                </div>
              </div>
            </div>`
            )
            .join('')}
        </div>
      </section>`
        : `
      <div class="card" style="text-align:center; padding:22px 16px; color:var(--text-sub); font-size:13px;">
        아직 저장된 본문이 없습니다. 위 입력창에 번체 중국어 글을 붙여넣고 <strong>✨ 자동 주음 달기 & 저장</strong>을 눌러보세요!
      </div>`
    }
  `;
}

function renderTextbookView(modeBar) {
  const pubInfo = TEXTBOOK_PUBLISHERS.find((p) => p.id === ui.textbookPub) || TEXTBOOK_PUBLISHERS[0];
  const gradeLessons = getTextbookGradeLessons(ui.textbookPub, ui.textbookGrade);

  const pubTabs = `
    <div class="pill-tabs" style="margin-top:-4px;">
      ${TEXTBOOK_PUBLISHERS.map(
        (p) => `
        <button type="button" class="pill-btn ${!ui.textbookCustomMode && ui.textbookPub === p.id ? 'active' : ''}" data-action="tb-pub" data-pub="${p.id}">
          📚 ${escapeHtml(p.name)}
        </button>`
      ).join('')}
      <button type="button" class="pill-btn ${ui.textbookCustomMode ? 'active' : ''}" data-action="tb-open-custom">
        📝 내 본문 연습장
      </button>
    </div>
  `;

  if (ui.textbookCustomMode) {
    return renderCustomPassageStudio(modeBar, pubTabs);
  }

  const gradeTabs = `
    <div class="pill-tabs" style="margin-top:-6px;">
      ${[1, 2, 3, 4, 5, 6]
        .map((g) => {
          const cnt = getTextbookGradeLessons(ui.textbookPub, g).length;
          return `
            <button type="button" class="pill-btn ${ui.textbookGrade === g ? 'active' : ''}" data-action="tb-grade" data-grade="${g}">
              ${g}학년 (${cnt}과)
            </button>`;
        })
        .join('')}
    </div>
  `;

  // 단원 상세 연습 화면 (깔끔한 상단 뒤로가기 바 + 3단 세그먼트 탭으로 스크롤 최소화)
  if (ui.textbookLessonIdx !== null && gradeLessons[ui.textbookLessonIdx]) {
    const allHanzi = getAllHanzi();
    const lesson = gradeLessons[ui.textbookLessonIdx];
    const passage = getOrBuildLessonPassage(
      ui.textbookPub,
      ui.textbookGrade,
      ui.textbookLessonIdx,
      lesson,
      (w) => getWordContextDetail(w, allHanzi)?.meaning || ''
    );
    const lessonEntries = lesson.c.map(([ch, zy, word, wzy]) => {
      const h = getHanziByTradChar(ch);
      const status = h ? appState.hanziStatus[h.id] || 'new' : 'new';
      const wStr = word || ch;
      const wCtx = getWordContextDetail(wStr, allHanzi, wzy || zy);
      const shortMean = (wCtx?.meaning || (h ? h.meaning : '') || '').split(/[;,/]/)[0].trim();
      return {
        ch,
        zy,
        word: wStr,
        wzy: wzy || wCtx?.zhuyin || zy,
        h,
        status,
        wordMean: shortMean,
        wordKind: wCtx?.kind || (Array.from(wStr).length >= 4 ? 'idiom' : Array.from(wStr).length === 3 ? 'phrase' : 'word'),
        hasRichContext: Boolean(wCtx?.hasRichContext)
      };
    });
    // 본문 하단 브리지 바에 중복 없이 노출할 핵심 어휘·관용구 (3~4자 구문·관용구를 앞쪽에 배치)
    const uniqueLessonWords = [];
    const seenW = new Set();
    for (const e of lessonEntries) {
      if (!e.word || seenW.has(e.word)) continue;
      seenW.add(e.word);
      uniqueLessonWords.push(e);
    }
    uniqueLessonWords.sort((a, b) => {
      const aLong = a.wordKind === 'idiom' ? 2 : a.wordKind === 'phrase' ? 1 : 0;
      const bLong = b.wordKind === 'idiom' ? 2 : b.wordKind === 'phrase' ? 1 : 0;
      return bLong - aLong;
    });

    const masteredCnt = lessonEntries.filter((e) => e.status === 'known').length;
    const lessonTitle = lesson.t.includes('課') ? lesson.t : `제${ui.textbookLessonIdx + 1}과 ${lesson.t}`;
    const activeLessonTab = ui.textbookLessonTab || 'passage';

    return `
      <div class="tb-sticky-bar">
        <button type="button" class="chip-action back-pill" data-action="tb-back-list">← ${ui.textbookGrade}학년 목록</button>
        <div class="tb-sticky-title">
          <span class="tb-sticky-pub">${escapeHtml(pubInfo.short)} ${ui.textbookGrade}학년</span>
          <strong>${escapeHtml(lessonTitle)}</strong>
        </div>
        <span class="badge ${masteredCnt === lessonEntries.length && lessonEntries.length ? 'good' : 'primary'}">${masteredCnt}/${lessonEntries.length}자</span>
      </div>

      <div class="tb-segment-tabs" role="tablist">
        <button type="button" class="tb-seg-btn ${activeLessonTab === 'passage' ? 'active' : ''}" data-action="tb-lesson-tab" data-tab="passage">
          📖 본문 읽기
        </button>
        <button type="button" class="tb-seg-btn ${activeLessonTab === 'vocab' ? 'active' : ''}" data-action="tb-lesson-tab" data-tab="vocab">
          🗣️ 어휘·관용구 (${uniqueLessonWords.length})
        </button>
        <button type="button" class="tb-seg-btn ${activeLessonTab === 'hanzi' ? 'active' : ''}" data-action="tb-lesson-tab" data-tab="hanzi">
          ✍️ 생자 쓰기
        </button>
      </div>

      ${
        activeLessonTab === 'passage'
          ? `
        <section class="card" style="padding:16px 18px;">
          <div class="section-title" style="flex-wrap:wrap; gap:6px;">
            <span>${passage.hasBridgeExamples ? '📖 관용구·예문 브리지 본문' : passage.isCurated ? '📖 대만식 본문 읽기' : '📖 어휘 미니 본문'}</span>
            <div style="display:flex; gap:6px;">
              <button type="button" class="chip-action ${ui.textbookShowZhuyin ? 'active' : ''}" data-action="tb-toggle-zhuyin">
                ${ui.textbookShowZhuyin ? '👁️ 주음 ON' : '🙈 주음 숨김'}
              </button>
              <button type="button" class="chip-action active" data-action="tb-play-passage">▶️ 전체 낭독</button>
            </div>
          </div>
          <div class="passage-lines-stack">
            ${passage.lines
              .map(
                (line) => `
              <div class="passage-line-card">
                <div class="passage-ruby-row">${renderRubyAnnotatedSentence(line.zh, { showZhuyin: ui.textbookShowZhuyin })}</div>
                <div class="passage-ko-trans">${escapeHtml(line.ko)}</div>
                <div class="passage-line-actions">
                  <span style="font-size:11px; color:var(--text-muted);">한자 터치 → 발음·뜻</span>
                  <div style="display:flex; gap:6px;">
                    ${
                      line.highlightWord
                        ? `<button type="button" class="chip-action" style="background:#fffbeb; border-color:#fcd34d; color:#92400e;" data-action="open-word-context" data-word="${escapeHtml(line.highlightWord)}">💡 ${escapeHtml(line.highlightWord)} 해설</button>`
                        : ''
                    }
                    <button type="button" class="chip-action" data-action="tb-speak-line" data-text="${escapeHtml(line.zh)}">🔊 듣기</button>
                    <button type="button" class="chip-action" data-action="tb-speak-line-slow" data-text="${escapeHtml(line.zh)}">🐢 천천히</button>
                  </div>
                </div>
              </div>`
              )
              .join('')}
          </div>

          <div class="tb-bridge-strip">
            <div style="font-size:11.5px; font-weight:800; color:var(--text-sub); margin-bottom:4px;">
              🔗 이 과의 핵심 단어·관용구 (누르면 뜻 · 예문 · 글자 분해)
            </div>
            <div class="tb-bridge-chips">
              ${uniqueLessonWords
                .map(
                  (e) => `
                <button type="button" class="tb-bridge-chip ${e.wordKind === 'idiom' ? 'idiom' : ''}"
                        data-action="open-word-context"
                        data-word="${escapeHtml(e.word)}"
                        data-zy="${escapeHtml(e.wzy)}">
                  <span class="zh-font">${escapeHtml(e.word)}</span>
                  ${e.wordMean ? `<span class="b-mean">${escapeHtml(e.wordMean.slice(0, 10))}</span>` : ''}
                </button>`
                )
                .join('')}
            </div>
          </div>
        </section>`
          : ''
      }

      ${
        activeLessonTab === 'vocab'
          ? `
        <section class="card" style="padding:16px 18px;">
          <div class="section-title">
            <span>🗣️ 핵심 어휘·관용구 — 터치하면 발음 + 뜻·예문</span>
            <button type="button" class="chip-action active" data-action="tb-play-all-words">🔊 연속 듣기</button>
          </div>
          <div class="tb-vocab-grid">
            ${uniqueLessonWords
              .map(
                (e) => `
              <button type="button" class="tb-vocab-chip ${e.wordKind === 'idiom' ? 'is-idiom' : ''}"
                      data-action="open-word-context"
                      data-word="${escapeHtml(e.word)}"
                      data-zy="${escapeHtml(e.wzy)}">
                ${
                  e.wordKind === 'idiom'
                    ? '<span class="tb-vocab-tag">관용구·성어</span>'
                    : e.wordKind === 'phrase'
                      ? '<span class="tb-vocab-tag" style="background:#e0f2fe; color:#0369a1;">3자 구문</span>'
                      : ''
                }
                <span class="tb-vocab-zy zh-font">${escapeHtml(e.wzy)}</span>
                <span class="tb-vocab-word zh-font">${escapeHtml(e.word)}</span>
                ${e.wordMean ? `<span class="tb-vocab-mean">${escapeHtml(e.wordMean.slice(0, 16))}</span>` : ''}
              </button>`
              )
              .join('')}
          </div>
        </section>`
          : ''
      }

      ${
        activeLessonTab === 'hanzi'
          ? `
        <section class="card" style="padding:16px 18px;">
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:14px;">
            <button type="button" class="primary-btn" style="padding:11px 10px; font-size:13px;" data-action="tb-trace-lesson">
              ✍️ 순서대로 따라쓰기
            </button>
            <button type="button" class="soft-btn" style="padding:11px 10px; font-size:13px;" data-action="tb-shuffle-lesson">
              🔀 백지 셔플 테스트
            </button>
          </div>
          <div class="checkerboard-hanzi-grid">
            ${lessonEntries
              .map(
                (e, idx) => `
              <button type="button" class="checker-tile ${e.status}"
                      ${e.h ? `data-action="tb-trace-char" data-id="${e.h.id}"` : `data-action="tb-speak-word" data-word="${escapeHtml(e.ch)}"`}>
                <span class="seq-num">${idx + 1}</span>
                ${e.status === 'known' ? '<span class="done-dot">✅</span>' : ''}
                <div class="hz">${escapeHtml(e.ch)}</div>
                <div class="zy">${escapeHtml(e.zy)}</div>
                <div class="kr">${escapeHtml(e.word)}</div>
              </button>`
              )
              .join('')}
          </div>
        </section>`
          : ''
      }
    `;
  }

  // 단원 목록 화면
  const totalGradeChars = gradeLessons.reduce((acc, l) => acc + l.c.length, 0);
  return `
    ${modeBar}
    ${pubTabs}
    ${gradeTabs}

    <div class="card" style="padding:13px 16px; background:linear-gradient(135deg, #eff6ff 0%, #eef2ff 100%); border-color:#c7d2fe;">
      <div style="font-size:13.5px; font-weight:900; color:var(--primary-dark);">
        📚 ${escapeHtml(pubInfo.name)} · 초등 ${ui.textbookGrade}학년 (${gradeLessons.length}개 단원 · 총 ${totalGradeChars}자)
      </div>
      <div style="font-size:12px; color:var(--text-sub); margin-top:3px;">
        원하는 단원을 누르면 그 과의 실제 생자·대표 어휘 읽기 연습과 과별 따라쓰기 패드가 바로 열립니다.
      </div>
    </div>

    <div class="tb-lesson-grid">
      ${gradeLessons
        .map((les, idx) => {
          const mastered = les.c.filter(([ch]) => {
            const h = getHanziByTradChar(ch);
            return h && appState.hanziStatus[h.id] === 'known';
          }).length;
          const pct = les.c.length ? Math.round((mastered / les.c.length) * 100) : 0;
          const title = les.t.includes('課') ? les.t : `제${idx + 1}과 ${les.t}`;
          const preview = les.c.slice(0, 10).map(([ch]) => ch).join(' ');
          return `
            <button type="button" class="tb-lesson-card ${pct === 100 && les.c.length ? 'done' : ''}" data-action="tb-open-lesson" data-idx="${idx}">
              <div class="tb-lesson-head">
                <span class="tb-lesson-title">${escapeHtml(title)}</span>
                <span class="badge ${pct === 100 && les.c.length ? 'good' : 'primary'}">${mastered}/${les.c.length}자</span>
              </div>
              <div class="tb-lesson-preview zh-font">${escapeHtml(preview)}${les.c.length > 10 ? ' …' : ''}</div>
              <div class="progress-track light" style="height:6px; margin:6px 0 0;">
                <div class="progress-fill" style="width:${pct}%"></div>
              </div>
            </button>`;
        })
        .join('')}
    </div>
  `;
}

function renderHanziTab() {
  if (ui.hanziMode === 'trace') {
    return renderHanziSplitTraceView();
  }

  const knownCount = getKnownHanziCount();
  const modeBar = `
    <div class="pill-tabs">
      <button type="button" class="pill-btn ${ui.hanziMode === 'grid' ? 'active' : ''}" data-action="hanzi-mode" data-mode="grid">⊞ 바둑판 (${knownCount}/${appState.targetGoal}자)</button>
      <button type="button" class="pill-btn ${ui.hanziMode === 'textbook' ? 'active' : ''}" data-action="hanzi-mode" data-mode="textbook">📚 대만 교과서</button>
      <button type="button" class="pill-btn" data-action="start-hanzi-seq">✍️ 순서대로 따라쓰기</button>
      <button type="button" class="pill-btn" data-action="start-hanzi-shuffle">🔀 셔플 테스트</button>
      <button type="button" class="pill-btn ${ui.hanziMode === 'spellquiz' ? 'active' : ''}" data-action="hanzi-mode" data-mode="spellquiz">⌨️ 주음조합 퀴즈</button>
    </div>
  `;

  if (ui.hanziMode === 'textbook') {
    return renderTextbookView(modeBar);
  }

  const filterBar = `
    <div class="pill-tabs" style="margin-top:-4px;">
      <button type="button" class="pill-btn ${ui.hanziLevelFilter === 'goal' ? 'active' : ''}" data-action="hanzi-lv" data-lv="goal">🎯 목표 ${appState.targetGoal}자</button>
      <button type="button" class="pill-btn ${ui.hanziLevelFilter === 'pictogram' ? 'active' : ''}" data-action="hanzi-lv" data-lv="pictogram">🎨 상형그림 뿌리</button>
      <button type="button" class="pill-btn ${ui.hanziLevelFilter === 'all' ? 'active' : ''}" data-action="hanzi-lv" data-lv="all">전체 ${getAllHanzi().length}자</button>
      <button type="button" class="pill-btn ${ui.hanziLevelFilter === 'unlearned' ? 'active' : ''}" data-action="hanzi-lv" data-lv="unlearned">미암기만</button>
      <button type="button" class="pill-btn ${ui.hanziLevelFilter === 'review' ? 'active' : ''}" data-action="hanzi-lv" data-lv="review">복습필요</button>
      ${HANZI_LEVELS.map(
        (l) => `
        <button type="button" class="pill-btn ${String(ui.hanziLevelFilter) === String(l.level) ? 'active' : ''}" data-action="hanzi-lv" data-lv="${l.level}">
          초등 ${l.level}학년
        </button>`
      ).join('')}
    </div>

    <div class="pill-tabs" style="margin-top:-6px;">
      ${INITIAL_FAMILIES.map(
        (f) => `
        <button type="button" class="pill-btn ${ui.hanziInitialFilter === f.id ? 'active' : ''}" data-action="hanzi-init" data-init="${f.id}">
          ${escapeHtml(f.label)}
        </button>`
      ).join('')}
    </div>
  `;

  const list = getFilteredHanziList();

  if (ui.hanziMode === 'spellquiz') {
    if (!ui.spellQuiz) ui.spellQuiz = buildSpellQuiz(list);
    const sq = ui.spellQuiz;
    const h = sq.target;
    return `
      ${modeBar}
      <div class="card" style="text-align:center;">
        <div class="hanzi-meta-row">
          <span class="badge primary">주음부호로 한자 읽기 조합</span>
          <button type="button" class="soft-btn" style="padding:4px 9px; font-size:11.5px;" data-action="speak-hanzi" data-text="${escapeHtml(h.trad)}">🔊 발음 힌트</button>
        </div>

        <div class="zh-font" style="font-size:66px; font-weight:900; line-height:1.1;">${escapeHtml(h.trad)}</div>
        <div class="simp-compare">간체: <strong>${escapeHtml(h.simp)}</strong> · 총 ${h.strokes}획</div>
        <div class="huneum-title" style="font-size:17px;">${escapeHtml(h.korHunEum)} — ${escapeHtml(h.meaning)}</div>

        <div class="slot-display">
          ${sq.currentInput.length ? sq.currentInput.map((c) => `<span>${escapeHtml(c)}</span>`).join('') : '<span style="font-size:13px; color:var(--text-muted); font-family:var(--ui-font);">아래 주음 키를 순서대로 눌러 조합하세요 (1성은 성조 생략)</span>'}
        </div>

        <div class="bopomofo-keypad">
          ${sq.phoneticPad
            .map(
              (sym) => `
            <button type="button" class="key-btn" data-action="spell-key" data-key="${escapeHtml(sym)}" ${sq.solved ? 'disabled' : ''}>
              ${escapeHtml(sym)}
            </button>`
            )
            .join('')}
          <button type="button" class="key-btn" style="grid-column: span 2; font-family:var(--ui-font); font-size:13px;" data-action="spell-backspace" ${sq.solved ? 'disabled' : ''}>⌫ 지우기</button>
        </div>

        <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:6px; margin-top:8px;">
          ${['ˊ', 'ˇ', 'ˋ', '˙']
            .map(
              (t) => `
            <button type="button" class="key-btn tone-key" data-action="spell-key" data-key="${t}" ${sq.solved ? 'disabled' : ''}>
              ${t} (${t === 'ˊ' ? '2성' : t === 'ˇ' ? '3성' : t === 'ˋ' ? '4성' : '경성'})
            </button>`
            )
            .join('')}
        </div>

        ${
          sq.wrongAttempt && !sq.solved
            ? `<div style="margin-top:10px; font-size:12.5px; color:var(--rose); font-weight:700;">아쉬워요! 성모·운모 순서나 성조를 다시 확인해보세요. (경성 ˙은 맨 앞에 입력)</div>`
            : ''
        }

        ${
          sq.solved
            ? `
            <div style="margin-top:12px; padding:12px; background:var(--emerald-soft); border-radius:12px; color:#065f46; font-weight:700; font-size:13px;">
              🎉 정답! ${escapeHtml(h.trad)} = ${escapeHtml(h.zhuyin)} (${escapeHtml(h.word)} ${escapeHtml(h.wordZhuyin)}: ${escapeHtml(h.wordMeaning)})
            </div>
            <button type="button" class="primary-btn full-w" style="margin-top:10px;" data-action="next-spell-quiz">다음 한자 조합하기 →</button>
          `
            : `
            <button type="button" class="primary-btn full-w" style="margin-top:12px;" data-action="check-spell-quiz">정답 확인하기</button>
          `
        }
      </div>
    `;
  }

  // 기본 첫 화면: 바둑판식 배열!
  if (!list.length) {
    return `
      ${modeBar}
      ${filterBar}
      <div class="card" style="text-align:center; padding:30px 16px;">
        <div style="font-size:36px;">🎉</div>
        <h3 style="margin:8px 0;">선택한 조건의 모든 한자를 완료했어요!</h3>
        <button type="button" class="primary-btn" data-action="hanzi-lv" data-lv="all">전체 바둑판 보기</button>
      </div>
    `;
  }

  const totalPages = Math.max(1, Math.ceil(list.length / HANZI_PAGE_SIZE));
  if (ui.hanziGridPage >= totalPages) ui.hanziGridPage = totalPages - 1;
  if (ui.hanziGridPage < 0) ui.hanziGridPage = 0;

  const pageStart = ui.hanziGridPage * HANZI_PAGE_SIZE;
  const pageItems = list.slice(pageStart, pageStart + HANZI_PAGE_SIZE);

  const pageSelectorHtml =
    totalPages > 1
      ? `
      <div class="pill-tabs" style="margin-bottom:10px;" aria-label="바둑판 구간 이동">
        ${Array.from({ length: totalPages })
          .map((_, pIdx) => {
            const sNum = list[pIdx * HANZI_PAGE_SIZE]?.id || pIdx * HANZI_PAGE_SIZE + 1;
            const eItem = list[Math.min(list.length - 1, (pIdx + 1) * HANZI_PAGE_SIZE - 1)];
            const eNum = eItem ? eItem.id : (pIdx + 1) * HANZI_PAGE_SIZE;
            return `
              <button type="button" class="pill-btn ${ui.hanziGridPage === pIdx ? 'active' : ''}"
                      data-action="hanzi-grid-page" data-page="${pIdx}">
                #${sNum}~#${eNum}
              </button>`;
          })
          .join('')}
      </div>`
      : '';

  return `
    ${modeBar}
    ${filterBar}

    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:10px;">
      <button type="button" class="primary-btn" style="padding:10px;" data-action="start-hanzi-seq">
        🔢 순서대로 쓰기 (${list.length}자)
      </button>
      <button type="button" class="primary-btn" style="padding:10px; background:#7c3aed;" data-action="start-hanzi-shuffle">
        🔀 셔플 테스트 (${list.length}자)
      </button>
    </div>

    ${pageSelectorHtml}

    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
      <span style="font-size:12px; color:var(--text-sub);">
        현재 ${list.length}자 중 ${pageStart + 1}~${pageStart + pageItems.length}번째 표시 · 클릭 시 <strong>따라쓰기</strong>
      </span>
      <button type="button" class="soft-btn" style="padding:4px 9px; font-size:11px;" data-action="open-add-hanzi">+ 한자추가</button>
    </div>

    <div class="checkerboard-hanzi-grid">
      ${pageItems
        .map((h) => {
          const st = appState.hanziStatus[h.id] || '';
          const scene = getCharacterVisualScene(h.trad);
          return `
            <button type="button" class="checker-tile ${st}" data-action="select-hanzi-tile" data-id="${h.id}">
              <span class="seq-num">#${h.id}</span>
              ${st === 'known' ? '<span class="done-dot">✅</span>' : st ? '<span class="done-dot">📌</span>' : ''}
              <div style="display:flex; align-items:center; justify-content:center; gap:4px; margin-top:6px;">
                <svg class="checker-picto-mini" viewBox="0 0 100 100" aria-hidden="true">${scene.cardSvg}</svg>
                <div class="hz" style="margin-top:0;">${escapeHtml(h.trad)}</div>
              </div>
              <div class="zy">${escapeHtml(h.zhuyin)}</div>
              <div class="kr">${escapeHtml(h.korHunEum)}</div>
            </button>
          `;
        })
        .join('')}
    </div>

    ${
      totalPages > 1
        ? `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:12px; gap:8px;">
        <button type="button" class="soft-btn" data-action="hanzi-grid-page" data-page="${Math.max(0, ui.hanziGridPage - 1)}" ${ui.hanziGridPage === 0 ? 'disabled' : ''}>← 이전 100자</button>
        <span style="font-size:12px; font-weight:700; color:var(--text-sub);">${ui.hanziGridPage + 1} / ${totalPages} 페이지</span>
        <button type="button" class="soft-btn" data-action="hanzi-grid-page" data-page="${Math.min(totalPages - 1, ui.hanziGridPage + 1)}" ${ui.hanziGridPage >= totalPages - 1 ? 'disabled' : ''}>다음 100자 →</button>
      </div>`
        : ''
    }
  `;
}

// ============================================================================
// TAB 4: 🔍 무AI 초고속 옥편·검색 (방안 A 키패드·통합검색 + 방안 B 손글씨 필기 인식)
// ============================================================================
function renderSingleDictEntryCard(h) {
  const parsed = parseZhuyinSyllable(h.zhuyin);
  const st = appState.hanziStatus[h.id];
  const etym = HANZI_ETYMOLOGY[h.trad];
  return `
    <div class="dict-result-card">
      ${renderTwCharBox(h.trad, h.zhuyin)}
      <div style="flex:1; min-width:0;">
        <div style="display:flex; gap:5px; align-items:center; flex-wrap:wrap; margin-bottom:3px;">
          <span class="badge primary">초등 ${h.level}학년 · #${h.id}</span>
          <span class="badge">${h.strokes}획 · ${parsed.toneNumber === 5 ? '경성' : `${parsed.toneNumber}성`}</span>
          ${st === 'known' ? '<span class="badge good">✅ 암기됨</span>' : ''}
        </div>
        <div style="font-size:16px; font-weight:900; color:var(--primary-dark);">${escapeHtml(h.korHunEum)}</div>
        <div style="font-size:12.5px; color:var(--text-main); margin-top:1px;">뜻: <strong>${escapeHtml(h.meaning)}</strong></div>
        <div style="font-size:11.5px; color:var(--text-sub); margin-top:3px;">
          간체: <strong class="zh-font">${escapeHtml(h.simp)}</strong> · 활용: <strong class="zh-font">${escapeHtml(h.word)}</strong> (${escapeHtml(h.wordZhuyin)} ${escapeHtml(h.wordMeaning)})
        </div>
        ${etym ? `<div style="font-size:11px; color:#92400e; margin-top:4px; background:#fffbeb; padding:3px 7px; border-radius:6px;">${escapeHtml(etym[8])}</div>` : ''}
      </div>
      <div style="display:flex; flex-direction:column; gap:5px; flex-shrink:0;">
        <button type="button" class="soft-btn" style="padding:6px 9px; font-size:11.5px;" data-action="speak-hanzi" data-text="${escapeHtml(h.trad)}">🔊 발음</button>
        <button type="button" class="soft-btn" style="padding:6px 9px; font-size:11.5px; background:#fffbeb; border-color:#fde68a; color:#92400e;" data-action="open-etymology-modal" data-id="${h.id}">🧩 원리</button>
        <button type="button" class="primary-btn" style="padding:6px 9px; font-size:11.5px;" data-action="dict-jump-trace" data-id="${h.id}">✍️ 쓰기</button>
      </div>
    </div>
  `;
}

function renderDictSymbolCard(symInfo) {
  const sg = getZhuyinStrokeGuide(symInfo.symbol);
  return `
    <div class="dict-result-card" style="border-color:#818cf8; background:#f5f7ff;">
      <div class="tw-char-box" style="min-width:74px;">
        <span class="tw-hanzi-main" style="color:var(--primary);">${escapeHtml(symInfo.symbol)}</span>
      </div>
      <div style="flex:1; min-width:0;">
        <span class="badge primary">주음부호 · ${escapeHtml(symInfo.subGroup)} (${sg ? `${sg.strokeCount}획` : ''})</span>
        <div style="font-size:15.5px; font-weight:900; margin-top:3px;">소리: ${escapeHtml(symInfo.readSound)} · 병음 [${escapeHtml(symInfo.pinyin)}]</div>
        <div style="font-size:12px; color:var(--text-sub); margin-top:2px;">🧠 ${escapeHtml(symInfo.mnemonic)}</div>
        <div style="font-size:11.5px; color:var(--primary-dark); margin-top:2px;">대표 한자: <strong class="zh-font">${escapeHtml(symInfo.sample.hanzi)}</strong> (${escapeHtml(symInfo.sample.zhuyin)} · ${escapeHtml(symInfo.sample.meaning)})</div>
      </div>
      <div style="display:flex; flex-direction:column; gap:6px; flex-shrink:0;">
        <button type="button" class="soft-btn" style="padding:7px 10px; font-size:12px;" data-action="speak-symbol" data-symbol="${escapeHtml(symInfo.symbol)}">🔊 발음</button>
        <button type="button" class="primary-btn" style="padding:7px 10px; font-size:12px;" data-action="select-zhuyin-tile" data-symbol="${escapeHtml(symInfo.symbol)}">✍️ 쓰기</button>
      </div>
    </div>
  `;
}

function renderDictWordCard(w) {
  const isIdiom = w.kind === 'idiom';
  const isPhrase = w.kind === 'phrase';
  const badgeHtml = isIdiom
    ? `<span class="badge" style="padding:2px 7px; font-size:10.5px; background:#fef3c7; color:#b45309;">관용구·성어 · ${w.grade}학년</span>`
    : isPhrase
      ? `<span class="badge" style="padding:2px 7px; font-size:10.5px; background:#e0f2fe; color:#0369a1;">3자 구문 · ${w.grade}학년</span>`
      : `<span class="badge primary" style="padding:2px 7px; font-size:10.5px;">초등 ${w.grade}학년</span>`;

  return `
    <div class="word-result-card clickable-card ${isIdiom ? 'is-idiom' : isPhrase ? 'is-phrase' : ''}"
         data-action="open-word-context"
         data-word="${escapeHtml(w.word)}"
         data-zy="${escapeHtml(w.zhuyin || '')}">
      <div style="flex:1; min-width:0;">
        <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
          ${badgeHtml}
          <span class="zh-font" style="font-size:22px; font-weight:900; color:var(--text-main); line-height:1.15;">${escapeHtml(w.word)}</span>
          <span class="zh-font" style="font-size:12.5px; font-weight:800; color:var(--primary);">${escapeHtml(w.zhuyin)}</span>
        </div>
        ${
          w.displayMeaning
            ? `<div style="font-size:12.5px; color:var(--text-main); font-weight:600; margin-top:4px;">${escapeHtml(w.displayMeaning)}</div>`
            : ''
        }
        ${
          w.exampleZh
            ? `<div class="word-ex-preview"><span class="zh-font" style="color:var(--primary-dark); font-weight:700;">“${escapeHtml(w.exampleZh)}”</span> ${escapeHtml(w.exampleKo || '')}</div>`
            : ''
        }
      </div>
      <div style="display:flex; gap:5px; flex-shrink:0;">
        <button type="button" class="soft-btn" style="padding:6px 9px; font-size:12px;" data-action="speak-hanzi" data-text="${escapeHtml(w.word)}">🔊</button>
      </div>
    </div>
  `;
}

function openWordContextModal(word, fallbackZhuyin = '') {
  const ctx = getWordContextDetail(word, getAllHanzi(), fallbackZhuyin);
  if (!ctx) return;

  const modal = document.getElementById('etymologyModal');
  const body = document.getElementById('etymologyModalBody');
  if (!modal || !body) return;

  const kindLabel =
    ctx.kind === 'idiom'
      ? `관용구 · 성어 (초등 ${ctx.grade}학년)`
      : ctx.kind === 'phrase'
        ? `3자 실전 구문 (초등 ${ctx.grade}학년)`
        : `핵심 어휘 (초등 ${ctx.grade}학년)`;

  const charsHtml = Array.from(ctx.word)
    .map((ch) => {
      const h = getHanziByTradChar(ch);
      return `
        <button type="button" class="word-ctx-char-btn"
                ${h ? `data-action="open-etymology-modal" data-id="${h.id}"` : `data-action="speak-hanzi" data-text="${escapeHtml(ch)}"`}>
          <div class="zh-font" style="font-size:11px; font-weight:800; color:var(--primary);">${escapeHtml(h ? h.zhuyin : '')}</div>
          <div class="zh-font" style="font-size:24px; font-weight:900; line-height:1.15;">${escapeHtml(ch)}</div>
          <div style="font-size:10px; color:var(--text-sub); margin-top:2px;">${escapeHtml(h ? h.korHunEum : '')}</div>
        </button>`;
    })
    .join('');

  body.innerHTML = `
    <div class="sheet-header">
      <div>
        <span class="badge ${ctx.kind === 'idiom' ? 'warn' : 'primary'}">${escapeHtml(kindLabel)}</span>
        <div style="display:flex; align-items:baseline; gap:8px; flex-wrap:wrap; margin-top:5px;">
          <span class="zh-font" style="font-size:30px; font-weight:900; color:var(--text-main);">${escapeHtml(ctx.word)}</span>
          <span class="zh-font" style="font-size:15px; font-weight:800; color:var(--primary);">${escapeHtml(ctx.zhuyin)}</span>
        </div>
      </div>
      <button class="close-btn" data-close="etymologyModal" type="button">✕</button>
    </div>

    <div style="font-size:16px; font-weight:900; color:var(--primary-dark); margin:2px 0 8px;">
      ${escapeHtml(ctx.displayMeaning || '대만 실전 어휘')}
    </div>

    <div style="display:flex; gap:7px; margin-bottom:10px;">
      <button type="button" class="primary-btn" style="flex:1; padding:9px 12px; font-size:13px;" data-action="speak-hanzi" data-text="${escapeHtml(ctx.word)}">
        🔊 대만 발음 듣기
      </button>
      <button type="button" class="soft-btn" style="padding:9px 12px; font-size:13px;" data-action="speak-hanzi-slow" data-text="${escapeHtml(ctx.word)}">
        🐢 천천히
      </button>
    </div>

    ${
      ctx.nuance
        ? `<div class="word-ctx-nuance">💡 <strong>이렇게 써요:</strong> ${escapeHtml(ctx.nuance)}</div>`
        : ''
    }

    ${
      ctx.exampleZh
        ? `
      <div class="word-ctx-example-box">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
          <span style="font-size:11.5px; font-weight:900; color:var(--primary-dark);">💬 문맥 속 실전 예문</span>
          <div style="display:flex; gap:5px;">
            <button type="button" class="chip-action active" data-action="tb-speak-line" data-text="${escapeHtml(ctx.exampleZh)}">🔊 예문 듣기</button>
            <button type="button" class="chip-action" data-action="tb-speak-line-slow" data-text="${escapeHtml(ctx.exampleZh)}">🐢</button>
          </div>
        </div>
        <div class="passage-ruby-row">${renderRubyAnnotatedSentence(ctx.exampleZh, { showZhuyin: true })}</div>
        ${ctx.exampleKo ? `<div class="passage-ko-trans" style="margin-top:6px;">${escapeHtml(ctx.exampleKo)}</div>` : ''}
      </div>`
        : ''
    }

    <div style="margin-top:12px;">
      <div style="font-size:12px; font-weight:800; color:var(--text-sub);">🧩 글자별 뜻 분해 (터치하면 그림 어원 · 따라쓰기)</div>
      <div class="word-ctx-chars-row">${charsHtml}</div>
    </div>

    ${
      ctx.relatedIdioms && ctx.relatedIdioms.length
        ? `
      <div style="margin-top:14px;">
        <div style="font-size:12px; font-weight:800; color:#92400e; margin-bottom:6px;">🔗 같은 한자가 들어간 확장 구문 · 관용구</div>
        <div class="tb-bridge-chips">
          ${ctx.relatedIdioms
            .map(
              (r) => `
            <button type="button" class="tb-bridge-chip ${r.kind === 'idiom' ? 'idiom' : ''}"
                    data-action="open-word-context"
                    data-word="${escapeHtml(r.word)}"
                    data-zy="${escapeHtml(r.zhuyin)}">
              <span class="zh-font">${escapeHtml(r.word)}</span>
              <span class="b-mean">${escapeHtml((r.meaning || '').split(/[;,/]/)[0].slice(0, 12))}</span>
            </button>`
            )
            .join('')}
        </div>
      </div>`
        : ''
    }
  `;

  modal.classList.remove('hidden');
}

function openCharWordsModal(ch, filterTab = 'all') {
  if (!ch) return;
  const allHanzi = getAllHanzi();
  const allWords = getElementaryWordsForChar(ch, allHanzi, { limit: 100 });
  const twoChar = allWords.filter((w) => w.kind === 'word');
  const longPhrases = allWords.filter((w) => w.kind === 'phrase' || w.kind === 'idiom');
  const chunks = getChunksForQuery(ch, { limit: 10 });

  const modal = document.getElementById('etymologyModal');
  const body = document.getElementById('etymologyModalBody');
  if (!modal || !body) return;

  let listHtml = '';
  if (filterTab === 'chunk') {
    listHtml = chunks.length
      ? chunks
          .map(
            (c) => `
          <div class="word-result-card is-phrase">
            <div style="flex:1; min-width:0;">
              <div class="zh-font" style="font-size:18px; font-weight:900; color:var(--text-main);">${escapeHtml(c.trad)}</div>
              <div style="font-size:12.5px; color:var(--primary-dark); font-weight:700; margin-top:3px;">${escapeHtml(c.kor)}</div>
              <div style="font-size:11px; color:var(--text-sub); margin-top:2px;">${escapeHtml(c.situation)}</div>
            </div>
            <button type="button" class="soft-btn" style="padding:6px 10px; font-size:12px;" data-action="speak-hanzi" data-text="${escapeHtml(c.trad)}">🔊</button>
          </div>`
          )
          .join('')
      : `<div style="text-align:center; padding:18px; color:var(--text-sub); font-size:12.5px;">수록된 실전 회화 문장이 없습니다.</div>`;
  } else {
    const shown =
      filterTab === 'word'
        ? twoChar
        : filterTab === 'phrase_idiom'
          ? longPhrases
          : [...longPhrases.slice(0, 8), ...twoChar].slice(0, 60);
    listHtml = shown.length
      ? shown.map((w) => renderDictWordCard(w)).join('')
      : `<div style="text-align:center; padding:18px; color:var(--text-sub); font-size:12.5px;">해당 분류의 어휘가 없습니다.</div>`;
  }

  body.innerHTML = `
    <div class="sheet-header">
      <div>
        <span class="badge primary">단어 → 구문·관용구 → 실전 문장</span>
        <h3 style="margin-top:4px;">🧩 '<span class="zh-font">${escapeHtml(ch)}</span>' 확장 어휘·관용구</h3>
      </div>
      <button class="close-btn" data-close="etymologyModal" type="button">✕</button>
    </div>

    <div class="pill-tabs" style="margin:6px 0 10px;">
      <button type="button" class="pill-btn ${filterTab === 'all' ? 'active' : ''}" data-action="char-words-tab" data-char="${escapeHtml(ch)}" data-tab="all">전체 (${allWords.length})</button>
      <button type="button" class="pill-btn ${filterTab === 'phrase_idiom' ? 'active' : ''}" data-action="char-words-tab" data-char="${escapeHtml(ch)}" data-tab="phrase_idiom">✨ 구문·관용구 (${longPhrases.length})</button>
      <button type="button" class="pill-btn ${filterTab === 'word' ? 'active' : ''}" data-action="char-words-tab" data-char="${escapeHtml(ch)}" data-tab="word">2자 단어 (${twoChar.length})</button>
      <button type="button" class="pill-btn ${filterTab === 'chunk' ? 'active' : ''}" data-action="char-words-tab" data-char="${escapeHtml(ch)}" data-tab="chunk">💬 회화 (${chunks.length})</button>
    </div>

    <p class="sheet-desc" style="margin-bottom:10px;">카드를 누르면 <strong>발음 + 한국어 뉘앙스 + 실전 예문</strong>을 바로 볼 수 있습니다.</p>
    <div style="display:flex; flex-direction:column; gap:6px;">
      ${listHtml}
    </div>
  `;
  modal.classList.remove('hidden');
}

function renderDictResultsHtml(queryStr) {
  const res = queryLocalDictionary(queryStr, getAllHanzi());
  const wordResults = res.wordResults || [];

  if (res.mode === 'empty') {
    return `
      <div class="card" style="text-align:center; padding:18px 14px;">
        <div style="font-size:13px; font-weight:800; color:var(--primary-dark); margin-bottom:8px;">
          💡 AI·인터넷 없이 초등 3,098자 + 8,220개 단어를 0.001초 만에 찾아줍니다!
        </div>
        <div style="font-size:12px; color:var(--text-sub); margin-bottom:10px;">
          한자 1글자뿐 아니라 <strong>단어(火車·公車·學校), 한국어(버스·출근), 한글 발음(워쓰·니하오), 주음부호</strong>로 바로 검색해 보세요.
        </div>
        <div style="display:flex; gap:6px; justify-content:center; flex-wrap:wrap;">
          ${['火車', '公車', '버스', '워쓰', 'ㄒㄩㄝ', '學校', '배우다']
            .map(
              (sample) =>
                `<button type="button" class="soft-btn" style="font-size:12px; padding:6px 11px;" data-action="dict-quick-sample" data-q="${escapeHtml(sample)}">${escapeHtml(sample)}</button>`
            )
            .join('')}
        </div>
      </div>
    `;
  }

  let html = '';

  // 여러 한자 단어/문장 입력 시 문장 전체 주음 독음 요약 박스 표시
  if (res.sentenceBreakdown && res.sentenceBreakdown.length > 1) {
    const fullText = res.sentenceBreakdown.map((b) => b.inputChar).join('');
    html += `
      <div class="card" style="background:#eef2ff; border-color:#c7d2fe; padding:12px 14px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <span style="font-size:12px; font-weight:800; color:var(--primary-dark);">📖 입력한 한자 단어·문장 주음 분석</span>
          <button type="button" class="soft-btn" style="padding:4px 10px; font-size:11.5px; background:#fff;" data-action="speak-hanzi" data-text="${escapeHtml(fullText)}">🔊 전체 발음</button>
        </div>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          ${res.sentenceBreakdown
            .map(
              (b) => `
            <div style="background:#fff; border-radius:10px; padding:6px 10px; text-align:center; border:1px solid #e0e7ff;">
              <div class="zh-font" style="font-size:22px; font-weight:800;">${escapeHtml(b.entry ? b.entry.trad : b.inputChar)}</div>
              <div class="zh-font" style="font-size:12px; font-weight:800; color:var(--primary);">${escapeHtml(b.entry ? b.entry.zhuyin : '미수록')}</div>
              <div style="font-size:10.5px; color:var(--text-sub);">${escapeHtml(b.entry ? b.entry.korHunEum : '')}</div>
            </div>`
            )
            .join('')}
        </div>
      </div>
    `;
  }

  if (res.symbolHit) {
    html += renderDictSymbolCard(res.symbolHit);
  }

  if (!res.results.length && !wordResults.length && !res.symbolHit) {
    html += `
      <div class="card" style="text-align:center; padding:24px 14px;">
        <div style="font-size:28px;">🔎</div>
        <div style="font-size:14px; font-weight:800; margin-top:6px;">'${escapeHtml(queryStr)}'에 해당하는 한자·단어 항목이 없습니다.</div>
        <div style="font-size:12px; color:var(--text-sub); margin-top:4px;">주음부호는 성조 없이(예: ㄒㄩㄝ) 입력해도 1~4성이 모두 검색됩니다!</div>
      </div>
    `;
    return html;
  }

  // 📚 초등 단어 · 구문 · 관용구 검색 결과 (저학년순, 간결한 3단 필터 지원)
  if (wordResults.length) {
    const longCnt = wordResults.filter((w) => w.kind === 'phrase' || w.kind === 'idiom').length;
    const twoCnt = wordResults.length - longCnt;
    const curFilter = ui.dictWordFilter || 'all';
    const filteredWords =
      curFilter === 'phrase_idiom'
        ? wordResults.filter((w) => w.kind === 'phrase' || w.kind === 'idiom')
        : curFilter === 'word'
          ? wordResults.filter((w) => w.kind === 'word')
          : wordResults;

    html += `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; margin:6px 2px 8px;">
        <span style="font-size:12px; font-weight:800; color:#0f766e;">📚 어휘·관용구 ${wordResults.length}건 (카드 터치 → 예문)</span>
        ${
          longCnt > 0 && twoCnt > 0
            ? `
          <div style="display:flex; gap:4px;">
            <button type="button" class="chip-action ${curFilter === 'all' ? 'active' : ''}" data-action="dict-word-filter" data-filter="all">전체</button>
            <button type="button" class="chip-action ${curFilter === 'phrase_idiom' ? 'active' : ''}" data-action="dict-word-filter" data-filter="phrase_idiom">✨ 관용구·구문 (${longCnt})</button>
            <button type="button" class="chip-action ${curFilter === 'word' ? 'active' : ''}" data-action="dict-word-filter" data-filter="word">2자 (${twoCnt})</button>
          </div>`
            : ''
        }
      </div>
    `;
    html += filteredWords.map((w) => renderDictWordCard(w)).join('');
  }

  if (res.results.length) {
    html += `<div style="font-size:12px; font-weight:700; color:var(--text-sub); margin:10px 2px 8px;">漢字 한자 검색 결과 ${res.results.length}건 ${res.mode === 'zhuyin' && !res.hasExplicitTone ? '(1성→4성·경성 순)' : ''}</div>`;
    html += res.results.map((h) => renderSingleDictEntryCard(h)).join('');
  }

  return html;
}

function renderDictTab() {
  const modeBar = `
    <div class="pill-tabs">
      <button type="button" class="pill-btn ${ui.dictMode === 'type' ? 'active' : ''}" data-action="dict-mode" data-mode="type">⌨️ 주음·한자·뜻 즉시검색 (방안 A)</button>
      <button type="button" class="pill-btn ${ui.dictMode === 'draw' ? 'active' : ''}" data-action="dict-mode" data-mode="draw">✍️ 손으로 그려서 찾기 (방안 B)</button>
    </div>
  `;

  if (ui.dictMode === 'draw') {
    const pickedQuery = ui.hwPickedChar || (ui.hwCandidates[0]?.char ?? '');
    return `
      ${modeBar}
      <div class="card" style="padding:14px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <div style="display:flex; gap:4px;">
            <button type="button" class="chip-action ${ui.hwScope === 'all' ? 'active' : ''}" data-action="hw-scope" data-scope="all">전체</button>
            <button type="button" class="chip-action ${ui.hwScope === 'hanzi' ? 'active' : ''}" data-action="hw-scope" data-scope="hanzi">한자만</button>
            <button type="button" class="chip-action ${ui.hwScope === 'zhuyin' ? 'active' : ''}" data-action="hw-scope" data-scope="zhuyin">주음만</button>
          </div>
          <div style="display:flex; gap:5px;">
            <button type="button" class="soft-btn" style="padding:5px 9px; font-size:11.5px;" data-action="hw-undo">↩️ 한획취소</button>
            <button type="button" class="soft-btn" style="padding:5px 9px; font-size:11.5px;" data-action="hw-clear">🧹 지우기</button>
          </div>
        </div>

        <div class="hw-draw-wrap">
          <div class="hw-canvas-box" id="dictHwBox">
            <svg class="trace-grid-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <line x1="50" y1="0" x2="50" y2="100" stroke="#e2e8f0" stroke-width="0.7" stroke-dasharray="2.5,2.5" />
              <line x1="0" y1="50" x2="100" y2="50" stroke="#e2e8f0" stroke-width="0.7" stroke-dasharray="2.5,2.5" />
              <line x1="0" y1="0" x2="100" y2="100" stroke="#f1f5f9" stroke-width="0.6" stroke-dasharray="2,3" />
              <line x1="100" y1="0" x2="0" y2="100" stroke="#f1f5f9" stroke-width="0.6" stroke-dasharray="2,3" />
            </svg>
            <canvas id="dictHwCanvas"></canvas>
          </div>

          <div style="width:100%;">
            <div style="font-size:11.5px; font-weight:800; color:var(--text-sub);">
              ${ui.hwStrokes.length ? `👇 인식된 후보 글자 (${ui.hwStrokes.length}획 그림 — 글자를 누르면 뜻·주음 표시)` : '👆 모르는 한자나 주음부호를 위 네모 칸에 손가락으로 그려보세요!'}
            </div>
            <div class="hw-candidates-bar" id="hwCandidatesBar">
              ${ui.hwCandidates
                .map(
                  (c) => `
                <button type="button" class="hw-cand-btn ${pickedQuery === c.char ? 'picked' : ''}"
                        data-action="pick-hw-cand" data-char="${escapeHtml(c.char)}">
                  ${escapeHtml(c.char)}
                </button>`
                )
                .join('')}
            </div>
          </div>
        </div>
      </div>

      <div id="dictResultsContainer">
        ${pickedQuery ? renderDictResultsHtml(pickedQuery) : ''}
      </div>
    `;
  }

  // 방안 A: 주음 키패드 + 한자/뜻 통합 검색
  return `
    ${modeBar}
    <div class="card" style="padding:12px;">
      <div class="dict-search-bar">
        <span>🔍</span>
        <input id="dictSearchInput" type="text" value="${escapeHtml(ui.dictQuery)}"
               placeholder="한자·단어(火車/學校)·뜻(버스)·발음(워쓰)·주음(ㄒㄩㄝ)" autocomplete="off" />
        <button type="button" class="soft-btn" style="padding:4px 8px; font-size:11.5px;" data-action="dict-clear-query">✕</button>
        <button type="button" class="chip-action ${ui.showZhuyinKeypad ? 'active' : ''}" data-action="dict-toggle-keypad">
          ㄅㄆ 자판
        </button>
      </div>

      ${
        ui.showZhuyinKeypad
          ? `
        <div class="dict-keypad-box" aria-label="주음부호 입력 자판">
          <div class="dict-keypad-grid">
            ${ZHUYIN_SYMBOLS.map((s) => {
              const cls = s.type === 'medial' ? 'medial' : s.type === 'final' ? 'final' : '';
              return `<button type="button" class="dict-key ${cls}" data-action="dict-key" data-key="${escapeHtml(s.symbol)}">${escapeHtml(s.symbol)}</button>`;
            }).join('')}
            <button type="button" class="dict-key" style="grid-column: span 3; font-family:var(--ui-font); font-size:12px;" data-action="dict-backspace">⌫ 지우기</button>
          </div>
          <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:5px; margin-top:5px;">
            <button type="button" class="dict-key tone" data-action="dict-key" data-key="ˊ">ˊ (2성)</button>
            <button type="button" class="dict-key tone" data-action="dict-key" data-key="ˇ">ˇ (3성)</button>
            <button type="button" class="dict-key tone" data-action="dict-key" data-key="ˋ">ˋ (4성)</button>
            <button type="button" class="dict-key tone" data-action="dict-key" data-key="˙">˙ (경성)</button>
          </div>
        </div>`
          : ''
      }
    </div>

    <div id="dictResultsContainer">
      ${renderDictResultsHtml(ui.dictQuery)}
    </div>
  `;
}

// ============================================================================
// TAB 5: 🎧 소리 선행 3단계 실전 청크(문장) 섀도잉 & 무AI 성조 피치 코치
// ============================================================================
function getFilteredChunkList() {
  let list = TAIWAN_CHUNKS;
  if (ui.chunkGoalOnly) {
    list = list.filter((c) => c.goalTier <= Math.max(100, appState.targetGoal));
    if (!list.length) list = TAIWAN_CHUNKS.slice(0, 20);
  }
  if (ui.chunkCatFilter !== 'all') {
    list = list.filter((c) => c.cat === ui.chunkCatFilter);
  }
  return list.length ? list : TAIWAN_CHUNKS;
}

function syncChunkDeck({ shuffle = false, focusId = null } = {}) {
  const baseIds = getFilteredChunkList().map((c) => c.id);
  ui.chunkShuffled = shuffle;
  ui.chunkDeckIds = shuffle ? shuffleArray(baseIds) : baseIds;
  if (focusId != null) {
    const idx = ui.chunkDeckIds.indexOf(focusId);
    ui.chunkDeckPos = idx >= 0 ? idx : 0;
  } else {
    ui.chunkDeckPos = 0;
  }
  ui.chunkStage = ui.chunkAudioFirst ? 0 : 2;
  ui.lastDiagnosis = null;
  ui.lastRecording = null;
  ui.livePitchPoints = [];
}

function getCurrentChunk() {
  if (!ui.chunkDeckIds.length) {
    syncChunkDeck({ shuffle: ui.chunkShuffled });
  }
  if (ui.chunkDeckPos >= ui.chunkDeckIds.length) ui.chunkDeckPos = 0;
  if (ui.chunkDeckPos < 0) ui.chunkDeckPos = ui.chunkDeckIds.length - 1;
  const cid = ui.chunkDeckIds[ui.chunkDeckPos];
  return TAIWAN_CHUNKS.find((c) => c.id === cid) || TAIWAN_CHUNKS[0];
}

function buildUserPitchPathsSvg(points, width = 320) {
  if (!points || !points.length) return '';
  const padX = 18;
  const usableW = width - padX * 2;
  const segments = [];
  let cur = [];

  for (const pt of points) {
    if (pt.y === null || pt.y === undefined) {
      if (cur.length >= 2) segments.push(cur);
      cur = [];
    } else {
      const sx = (padX + pt.x * usableW).toFixed(1);
      const sy = Math.max(10, Math.min(88, pt.y)).toFixed(1);
      cur.push(`${sx},${sy}`);
    }
  }
  if (cur.length >= 2) segments.push(cur);

  return segments
    .map(
      (seg) =>
        `<polyline points="${seg.join(' ')}" fill="none" stroke="#34d399" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" />`
    )
    .join('');
}

function updateLivePitchDom(points) {
  const grp = document.getElementById('userPitchPathGroup');
  if (!grp) return;
  grp.innerHTML = buildUserPitchPathsSvg(points, 320);
}

/**
 * 목표 음절 배열([{ label, tone }])의 표준 성조 궤적(점선) + 내 실시간 음높이 궤적(초록 실선) SVG
 */
function renderPitchContourStudioHtml(syllables, userPitchPoints, { hideLabels = false } = {}) {
  const W = 320;
  const H = 96;
  const padX = 18;
  const usableW = W - padX * 2;
  const n = Math.max(1, syllables.length);
  const slotW = usableW / n;

  const targetShapes = syllables
    .map((syl, idx) => {
      const x0 = padX + idx * slotW + slotW * 0.14;
      const xMid = padX + idx * slotW + slotW * 0.5;
      const x1 = padX + idx * slotW + slotW * 0.86;
      const t = syl.tone || 1;
      let pathHtml = '';
      if (t === 1) {
        pathHtml = `<line x1="${x0.toFixed(1)}" y1="20" x2="${x1.toFixed(1)}" y2="20" stroke="#818cf8" stroke-width="2.6" stroke-dasharray="4 3" stroke-linecap="round" />`;
      } else if (t === 2) {
        pathHtml = `<line x1="${x0.toFixed(1)}" y1="60" x2="${x1.toFixed(1)}" y2="20" stroke="#818cf8" stroke-width="2.6" stroke-dasharray="4 3" stroke-linecap="round" />`;
      } else if (t === 3) {
        // 문장 중간 반3성(21) 또는 단독 3성(214)
        const endY = idx < n - 1 ? 72 : 44;
        pathHtml = `<path d="M ${x0.toFixed(1)} 54 Q ${xMid.toFixed(1)} 84 ${x1.toFixed(1)} ${endY}" fill="none" stroke="#818cf8" stroke-width="2.6" stroke-dasharray="4 3" stroke-linecap="round" />`;
      } else if (t === 4) {
        pathHtml = `<line x1="${x0.toFixed(1)}" y1="18" x2="${x1.toFixed(1)}" y2="78" stroke="#818cf8" stroke-width="2.6" stroke-dasharray="4 3" stroke-linecap="round" />`;
      } else {
        pathHtml = `<circle cx="${xMid.toFixed(1)}" cy="52" r="4" fill="#818cf8" opacity="0.85" />`;
      }

      const lbl = hideLabels ? `${idx + 1}` : syl.label || '';
      const fontSize = n > 8 ? '8.5' : n > 5 ? '9.5' : '10.5';
      return `
        ${pathHtml}
        <text x="${xMid.toFixed(1)}" y="92" text-anchor="middle" fill="#94a3b8" font-size="${fontSize}" font-weight="700">${escapeHtml(lbl)}</text>
      `;
    })
    .join('');

  const activeCurve = ui.isRecording ? ui.livePitchPoints : userPitchPoints || [];

  return `
    <div class="pitch-studio-box">
      <div class="pitch-studio-head">
        <span>🎵 무AI 성조 높낮이(Pitch) 비교 그래프</span>
        <span class="pitch-legend">
          <span style="color:#a5b4fc;">┄ 목표 성조</span>
          <span style="color:#34d399;">━ 내 목소리 음높이</span>
        </span>
      </div>
      <svg class="pitch-svg-canvas" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="성조 음높이 비교 그래프">
        <line x1="${padX}" y1="20" x2="${W - padX}" y2="20" stroke="rgba(148,163,184,0.16)" stroke-width="1" />
        <line x1="${padX}" y1="50" x2="${W - padX}" y2="50" stroke="rgba(148,163,184,0.16)" stroke-width="1" />
        <line x1="${padX}" y1="78" x2="${W - padX}" y2="78" stroke="rgba(148,163,184,0.16)" stroke-width="1" />
        <text x="4" y="23" fill="#64748b" font-size="8.5" font-weight="700">고</text>
        <text x="4" y="53" fill="#64748b" font-size="8.5" font-weight="700">중</text>
        <text x="4" y="81" fill="#64748b" font-size="8.5" font-weight="700">저</text>
        ${targetShapes}
        <g id="userPitchPathGroup">${buildUserPitchPathsSvg(activeCurve, W)}</g>
      </svg>
      ${
        ui.pingPongPhase !== 'idle'
          ? `
        <div class="pingpong-banner ${ui.pingPongPhase === 'user' ? 'user-turn' : ''}">
          ${
            ui.pingPongPhase === 'native'
              ? '🔊 1. 원어민 발음 재생 중... (곧 내 목소리가 바로 이어집니다!)'
              : '🎧 2. 내 녹음 목소리 재생 중! 원어민 억양과 비교해 들어보세요'
          }
        </div>`
          : ''
      }
    </div>
  `;
}

function evaluateChunkSpeechMatch(heardRaw, chunk) {
  const cleanTargetChars = chunk.tokens.filter((t) => !t.punct).map((t) => t.ch);
  const cleanHeard = String(heardRaw || '').replace(/[，。？！、…～\s]/g, '');
  if (!cleanHeard) {
    return {
      hasSpeechText: false,
      matchPct: 0,
      heardText: '',
      summary:
        '위 초록색 성조 곡선이 점선(목표 성조 높낮이) 흐름을 잘 따라갔는지 확인하고, 원어민↔내 목소리 교차 듣기로 리듬을 맞춰보세요!'
    };
  }
  let matched = 0;
  for (const ch of cleanTargetChars) {
    if (cleanHeard.includes(ch)) matched++;
  }
  const pct = Math.min(100, Math.round((matched / Math.max(1, cleanTargetChars.length)) * 100));
  let summary = '';
  if (pct >= 85) {
    summary = '🎉 대만 원어민 귀에도 완벽하게 들리는 발음입니다! 리듬이 아주 자연스러워요.';
  } else if (pct >= 50) {
    summary = '👍 핵심 단어가 잘 전달되었어요! 주음부호 연음 표시 구간을 살려 한 번 더 따라 해보세요.';
  } else {
    summary = '💡 천천히 듣기(🐢)로 성조 높낮이를 확인한 뒤 덩어리째 부드럽게 이어 말해보세요.';
  }
  return {
    hasSpeechText: true,
    matchPct: pct,
    heardText: cleanHeard,
    summary
  };
}

function getCurrentCoachTarget() {
  if (ui.coachCategory === 'chunk') {
    const chunk = getCurrentChunk();
    const sylTokens = chunk.tokens.filter((t) => !t.punct);
    return {
      isChunk: true,
      chunk,
      index: ui.chunkDeckPos,
      total: ui.chunkDeckIds.length,
      displayMain: chunk.trad,
      zhuyin: sylTokens.map((t) => t.spokenZy).join(' '),
      speakText: chunk.trad,
      meaning: chunk.kor,
      syllables: sylTokens.map((t) => ({ label: t.spokenZy, tone: t.tone }))
    };
  }
  if (ui.coachCategory === 'zhuyin') {
    const idx = Math.max(0, Math.min(ZHUYIN_SYMBOLS.length - 1, ui.coachIndex));
    const sym = ZHUYIN_SYMBOLS[idx];
    const p = parseZhuyinSyllable(sym.sample.zhuyin);
    return {
      isSymbol: true,
      index: idx,
      total: ZHUYIN_SYMBOLS.length,
      displayMain: sym.sample.hanzi,
      subtitle: `주음 ${sym.symbol} [${sym.readSound}] 연습용 대표 한자 (${sym.sample.meaning})`,
      zhuyin: sym.sample.zhuyin,
      speakText: sym.sample.hanzi,
      meaning: sym.sample.meaning,
      tip: `${sym.articulation} (${sym.commonMistake})`,
      syllables: [{ label: sym.sample.zhuyin, tone: p.toneNumber }]
    };
  } else {
    const all = getAllHanzi();
    const idx = Math.max(0, Math.min(all.length - 1, ui.coachIndex));
    const h = all[idx];
    const p = parseZhuyinSyllable(h.zhuyin);
    const initInfo = p.initial ? getSymbolInfo(p.initial) : null;
    return {
      isSymbol: false,
      index: idx,
      total: all.length,
      displayMain: h.trad,
      subtitle: `번체 ${h.trad} (간체 ${h.simp}) · ${h.korHunEum} · ${h.meaning}`,
      zhuyin: h.zhuyin,
      speakText: h.trad,
      meaning: h.meaning,
      tip: initInfo ? `성모 ${p.initial} 포인트: ${initInfo.articulation}` : '첫 모음의 입모양과 성조 높낮이를 선명하게 유지해보세요.',
      syllables: [{ label: h.zhuyin, tone: p.toneNumber }]
    };
  }
}

function statusBadgeHtml(status, score) {
  if (status === 'good') return `<span class="badge good">정확 ${score}점</span>`;
  if (status === 'warn') return `<span class="badge warn">다듬기 ${score}점</span>`;
  return `<span class="badge fix">교정필요 ${score}점</span>`;
}

function renderChunkCoachView(topTabsHtml) {
  const target = getCurrentCoachTarget();
  const chunk = target.chunk;
  const stage = ui.chunkAudioFirst ? ui.chunkStage : 2;
  const isMastered = (appState.masteredChunks || []).includes(chunk.id);
  const catObj = CHUNK_CATEGORIES.find((c) => c.id === chunk.cat) || CHUNK_CATEGORIES[0];
  const goalUnlockedCount = TAIWAN_CHUNKS.filter(
    (c) => c.goalTier <= Math.max(100, appState.targetGoal)
  ).length;

  let stageBodyHtml = '';
  if (stage === 0) {
    // 1단계: 한자·주음 모두 가리고 귀로 먼저 소리 듣기!
    stageBodyHtml = `
      <div class="chunk-reveal-stage">
        <div style="font-size:12.5px; font-weight:800; color:var(--primary-dark);">
          👂 한자를 보지 말고 원어민 소리를 먼저 들어보세요!
        </div>
        <div class="mystery-syllable-row" aria-label="음절 수 힌트">
          ${chunk.tokens
            .map((t) =>
              t.punct
                ? `<span class="chunk-punct">${escapeHtml(t.ch)}</span>`
                : `<span class="mystery-syl-box">🔊</span>`
            )
            .join('')}
        </div>
        <div style="display:flex; gap:8px; width:100%; justify-content:center;">
          <button type="button" class="soft-btn" style="font-weight:800; color:var(--primary-dark); background:#eef2ff;" data-action="speak-hanzi" data-text="${escapeHtml(chunk.trad)}">
            🔊 원어민 소리 듣기
          </button>
          <button type="button" class="soft-btn" data-action="speak-hanzi-slow" data-text="${escapeHtml(chunk.trad)}">
            🐢 천천히 듣기
          </button>
        </div>
        <button type="button" class="reveal-next-btn" data-action="chunk-next-stage">
          👉 2단계: 들리는 소리를 주음부호(ㄅㄆ)로 확인하기
        </button>
      </div>
    `;
  } else if (stage === 1) {
    // 2단계: 주음부호 + 실제 연음 성조만 공개 (한자음 간섭 완벽 차단!)
    stageBodyHtml = `
      <div class="chunk-reveal-stage">
        <div style="font-size:12px; font-weight:800; color:#4338ca;">
          ㄅㄆ 방금 들은 소리의 주음부호·성조 설계도입니다 (따라 읽어보세요!)
        </div>
        <div class="chunk-ruby-wrap">
          ${chunk.tokens
            .map((t) => {
              if (t.punct) return `<span class="chunk-punct">${escapeHtml(t.ch)}</span>`;
              const changed = t.spokenZy !== t.zy;
              return `
                <div class="chunk-token-card ${changed ? 'sandhi-changed' : ''}" data-action="speak-hanzi" data-text="${escapeHtml(t.ch)}">
                  <span class="chunk-token-zy ${changed ? 'sandhi' : ''}">${escapeHtml(t.spokenZy)}</span>
                  <span class="chunk-token-hz masked">？</span>
                  ${changed ? `<span class="chunk-token-kor" style="color:#b45309;">원래 ${escapeHtml(t.zy)}</span>` : ''}
                </div>
              `;
            })
            .join('')}
        </div>
        ${
          chunk.sandhiNotes?.length
            ? `<div class="sandhi-alert-box">💡 <strong>연음(성조 변화) 팁:</strong> ${chunk.sandhiNotes.map(escapeHtml).join(' · ')}</div>`
            : ''
        }
        <button type="button" class="reveal-next-btn" style="background:linear-gradient(135deg, #059669 0%, #0d9488 100%);" data-action="chunk-next-stage">
          👉 3단계: 번체 한자(漢字) 짠! 매칭하기
        </button>
      </div>
    `;
  } else {
    // 3단계: 번체 한자 + 주음 + 직역 어순 + 글자 클릭 시 그림/레고 모달 즉시 연동!
    stageBodyHtml = `
      <div class="chunk-reveal-stage final-open">
        <div style="font-size:11.5px; font-weight:800; color:#059669;">
          ✨ 글자를 터치하면 해당 한자의 상형그림 · 레고 분해 · 형제 한자를 바로 볼 수 있어요!
        </div>
        <div class="chunk-ruby-wrap">
          ${chunk.tokens
            .map((t) => {
              if (t.punct) return `<span class="chunk-punct">${escapeHtml(t.ch)}</span>`;
              const changed = t.spokenZy !== t.zy;
              return `
                <button type="button" class="chunk-token-card ${changed ? 'sandhi-changed' : ''}"
                        data-action="chunk-token-tap" data-hid="${t.hid || 0}" data-char="${escapeHtml(t.ch)}">
                  <span class="chunk-token-zy ${changed ? 'sandhi' : ''}">${escapeHtml(t.spokenZy)}</span>
                  <span class="chunk-token-hz">${escapeHtml(t.ch)}</span>
                  <span class="chunk-token-kor">${escapeHtml(t.kor || '')}</span>
                </button>
              `;
            })
            .join('')}
        </div>
        <div style="font-size:12px; font-weight:700; color:var(--primary-dark); background:#eef2ff; padding:6px 11px; border-radius:9px; width:100%; text-align:center;">
          🧩 어순 덩어리: ${escapeHtml(chunk.literal)}
        </div>
        ${
          chunk.sandhiNotes?.length
            ? `<div class="sandhi-alert-box">💡 <strong>실전 연음 법칙:</strong> ${chunk.sandhiNotes.map(escapeHtml).join(' · ')}</div>`
            : ''
        }
      </div>
    `;
  }

  const chunkEval = ui.lastDiagnosis?.isChunkEval ? ui.lastDiagnosis : null;

  return `
    ${topTabsHtml}

    <div class="pill-tabs" style="margin-top:-4px;">
      <button type="button" class="pill-btn ${ui.chunkGoalOnly ? 'active' : ''}" data-action="chunk-toggle-goal">
        🔓 목표 ${appState.targetGoal}자 맞춤 (${goalUnlockedCount})
      </button>
      ${CHUNK_CATEGORIES.map(
        (c) => `
        <button type="button" class="pill-btn ${ui.chunkCatFilter === c.id ? 'active' : ''}" data-action="chunk-cat" data-cat="${c.id}">
          ${c.icon} ${escapeHtml(c.label)}
        </button>`
      ).join('')}
    </div>

    <div class="card">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:8px;">
        <div style="display:flex; gap:5px; align-items:center;">
          <button type="button" class="chip-action ${ui.chunkAudioFirst ? 'active' : ''}" data-action="chunk-toggle-audiofirst">
            ${ui.chunkAudioFirst ? '👂 3단계 소리선행 ON' : '👁️ 한눈에 보기'}
          </button>
          <button type="button" class="chip-action ${ui.chunkShuffled ? 'shuffle-on' : ''}" data-action="chunk-toggle-shuffle">
            ${ui.chunkShuffled ? '🔀 셔플중' : '🔢 순차'}
          </button>
        </div>
        <span style="font-size:12px; font-weight:800; color:var(--text-sub);">
          ${target.index + 1} / ${target.total} ${isMastered ? '· ✅ 체화됨' : ''}
        </span>
      </div>

      <div class="chunk-situation-box">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
          <span class="badge primary">${catObj.icon} ${escapeHtml(catObj.label)}</span>
          <span class="badge" style="background:#fff;">핵심 ${chunk.goalTier}자권</span>
        </div>
        <div class="chunk-kor-meaning">“${escapeHtml(chunk.kor)}”</div>
        <div class="chunk-sit-desc">💬 ${escapeHtml(chunk.situation)}</div>
      </div>

      ${
        ui.chunkAudioFirst
          ? `
        <div class="chunk-stage-stepper" role="group" aria-label="소리 선행 3단계 선택">
          <button type="button" class="chunk-step-pill ${stage === 0 ? 'current' : 'reached'}" data-action="chunk-set-stage" data-stage="0">
            1️⃣ 🔊 소리 듣기
          </button>
          <button type="button" class="chunk-step-pill ${stage === 1 ? 'current' : stage > 1 ? 'reached' : ''}" data-action="chunk-set-stage" data-stage="1">
            2️⃣ ㄅㄆ 주음 확인
          </button>
          <button type="button" class="chunk-step-pill ${stage === 2 ? 'current' : ''}" data-action="chunk-set-stage" data-stage="2">
            3️⃣ 漢字 한자 매칭
          </button>
        </div>`
          : ''
      }

      ${stageBodyHtml}

      <!-- 실시간 성조 높낮이 그래프 + 즉각 원어민↔내 목소리 교차 섀도잉 스튜디오 -->
      ${renderPitchContourStudioHtml(target.syllables, ui.lastRecording?.pitchCurve, {
        hideLabels: stage === 0
      })}

      <div class="shadow-controls-grid">
        <button type="button" class="soft-btn" data-action="speak-hanzi" data-text="${escapeHtml(chunk.trad)}">
          🔊 원어민
        </button>
        <button type="button" class="soft-btn" data-action="speak-hanzi-slow" data-text="${escapeHtml(chunk.trad)}">
          🐢 느리게
        </button>
        <button type="button" class="shadow-mic-cta ${ui.isRecording ? 'recording' : ''}" data-action="toggle-record" ${ui.isAnalyzing ? 'disabled' : ''}>
          ${ui.isRecording ? '⏹️ 말하기 완료' : '🎙️ 따라 말하기'}
        </button>
      </div>

      <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-top:9px; flex-wrap:wrap;">
        <button type="button" class="chip-action ${ui.autoPingPong ? 'active' : ''}" data-action="toggle-auto-pingpong">
          ⚡ 녹음 후 자동 교차듣기(원어민➔나) ${ui.autoPingPong ? 'ON' : 'OFF'}
        </button>
        ${
          ui.lastRecording?.audioUrl
            ? `
          <div style="display:flex; gap:5px;">
            <button type="button" class="chip-action active" data-action="replay-pingpong">🔁 원어민↔나 비교</button>
            <button type="button" class="chip-action" data-action="play-my-audio">▶️ 내 소리만</button>
          </div>`
            : ''
        }
      </div>

      ${
        chunkEval
          ? `
        <div style="margin-top:10px; background:#f8fafc; border:1.5px solid #cbd5e1; border-radius:13px; padding:10px 12px; font-size:12px;">
          ${
            chunkEval.hasSpeechText
              ? `<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                   <span>🎙️ 인식된 발화: <strong class="zh-font" style="color:var(--primary-dark);">${escapeHtml(chunkEval.heardText)}</strong></span>
                   <span class="badge ${chunkEval.matchPct >= 80 ? 'good' : 'warn'}">전달력 ${chunkEval.matchPct}%</span>
                 </div>`
              : ''
          }
          <div style="color:var(--text-main); font-weight:700; line-height:1.45;">${escapeHtml(chunkEval.summary)}</div>
        </div>`
          : ''
      }

      <div class="split-nav-footer" style="margin-top:12px;">
        <button type="button" style="background:var(--surface-soft); color:var(--text-main);" data-action="chunk-prev">← 이전</button>
        <button type="button" style="background:var(--emerald); color:#fff;" data-action="chunk-master-next" data-id="${chunk.id}">
          ✅ 입에 붙음 완료 & 다음 →
        </button>
        <button type="button" style="background:var(--primary-light); color:var(--primary-dark);" data-action="chunk-next">다음 →</button>
      </div>
    </div>
  `;
}

function renderCoachTab() {
  const topTabsHtml = `
    <div class="pill-tabs">
      <button type="button" class="pill-btn ${ui.coachCategory === 'chunk' ? 'active' : ''}" data-action="coach-cat" data-cat="chunk">🎧 실전 문장(청크) 100</button>
      <button type="button" class="pill-btn ${ui.coachCategory === 'zhuyin' ? 'active' : ''}" data-action="coach-cat" data-cat="zhuyin">ㄅㄆ 주음 37 발음</button>
      <button type="button" class="pill-btn ${ui.coachCategory === 'hanzi' ? 'active' : ''}" data-action="coach-cat" data-cat="hanzi">漢字 한자 발음</button>
    </div>
  `;

  if (ui.coachCategory === 'chunk') {
    return renderChunkCoachView(topTabsHtml);
  }

  const target = getCurrentCoachTarget();
  const parsed = parseZhuyinSyllable(target.zhuyin);
  const diag = ui.lastDiagnosis && !ui.lastDiagnosis.isChunkEval ? ui.lastDiagnosis : null;

  return `
    ${topTabsHtml}

    <div class="card" style="text-align:center;">
      <div class="hanzi-meta-row">
        <span class="badge primary">
          🎙️ 원어민 교차 비교 & 성모·운모·성조 점검
        </span>
        <span>${target.index + 1} / ${target.total}</span>
      </div>

      ${renderTwCharBox(target.displayMain, target.zhuyin)}
      <div style="font-size:13.5px; font-weight:700; margin-top:10px; color:var(--primary-dark);">${escapeHtml(target.subtitle)}</div>

      <div class="decompose-chips">
        <span class="badge">성모: <strong>${escapeHtml(parsed.initial || '영성모')}</strong></span>
        <span class="badge">개음·운모: <strong>${escapeHtml((parsed.medial || '') + (parsed.final || '') || '단독음절')}</strong></span>
        <span class="badge">성조: <strong>${parsed.toneNumber === 5 ? '경성(˙)' : `${parsed.toneNumber}성(${parsed.tone || 'ˉ'})`}</strong></span>
      </div>

      <div style="background:var(--surface-soft); padding:10px 12px; border-radius:12px; font-size:12px; color:var(--text-sub); text-align:left; margin-bottom:10px;">
        💡 <strong>발음 전 체크:</strong> ${escapeHtml(target.tip)}
      </div>

      ${renderPitchContourStudioHtml(target.syllables, ui.lastRecording?.pitchCurve)}

      <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:6px; margin:10px 0 8px;">
        <button type="button" class="soft-btn" data-action="coach-prev">← 이전</button>
        <button type="button" class="soft-btn" data-action="speak-hanzi" data-text="${escapeHtml(target.speakText)}">🔊 원어민</button>
        <button type="button" class="soft-btn" data-action="speak-hanzi-slow" data-text="${escapeHtml(target.speakText)}">🐢 느리게</button>
        <button type="button" class="soft-btn" data-action="coach-next">다음 →</button>
      </div>

      <div class="record-stage">
        <button type="button" class="mic-record-btn ${ui.isRecording ? 'recording' : ''}" data-action="toggle-record" ${ui.isAnalyzing ? 'disabled' : ''} aria-label="음성 녹음 시작 또는 중지">
          ${ui.isRecording ? '⏹️' : '🎙️'}
        </button>
        <div class="waveform-bars" id="waveformBars">
          ${Array.from({ length: 16 })
            .map(() => '<span></span>')
            .join('')}
        </div>
        <div style="font-size:13px; font-weight:700; color:${ui.isRecording ? 'var(--rose)' : 'var(--text-sub)'};">
          ${
            ui.isAnalyzing
              ? '발음을 분석하고 있습니다...'
              : ui.isRecording
                ? '크고 또렷하게 발음한 뒤 ⏹️ 버튼을 눌러주세요!'
                : '마이크를 눌러 발음하면 원어민 소리와 자동으로 교차 비교해 줍니다!'
          }
        </div>
      </div>

      <div style="display:flex; justify-content:center; gap:8px; margin-top:8px; flex-wrap:wrap;">
        ${
          ui.lastRecording?.audioUrl
            ? `<button type="button" class="soft-btn" data-action="replay-pingpong">🔁 원어민↔내 목소리 교차듣기</button>
               <button type="button" class="soft-btn" data-action="play-my-audio">▶️ 내 소리만</button>`
            : ''
        }
        <button type="button" class="soft-btn" data-action="run-demo-coach">👄 입모양 가이드 보기</button>
      </div>
    </div>

    ${
      diag
        ? `
      <section class="card">
        <div class="section-title">
          <span>🎯 발음 점검 리포트</span>
          <span class="badge ${diag.overallScore >= 85 ? 'good' : diag.overallScore >= 65 ? 'warn' : 'fix'}" style="font-size:13px;">
            ${diag.overallScore}점
          </span>
        </div>

        <div style="display:flex; justify-content:space-between; background:var(--surface-soft); padding:10px 12px; border-radius:12px; font-size:12.5px; margin-bottom:10px;">
          <span>목표 주음: <strong class="zh-font" style="color:var(--primary);">${escapeHtml(target.zhuyin)}</strong></span>
          <span>인식 결과: <strong class="zh-font">${escapeHtml(diag.heardZhuyin)} (${escapeHtml(diag.heardTranscript)})</strong></span>
        </div>

        <div class="diagnosis-list">
          <div class="diag-card ${diag.initialFeedback.status}">
            <div class="diag-head">
              <span>1️⃣ 성모 (첫소리: ${escapeHtml(parsed.initial || '영성모')})</span>
              ${statusBadgeHtml(diag.initialFeedback.status, diag.initialFeedback.score)}
            </div>
            <div style="font-size:12.5px; color:var(--text-main);">${escapeHtml(diag.initialFeedback.detail)}</div>
          </div>

          <div class="diag-card ${diag.finalFeedback.status}">
            <div class="diag-head">
              <span>2️⃣ 개음·운모 (모음·받침: ${escapeHtml((parsed.medial || '') + (parsed.final || '') || '단독')})</span>
              ${statusBadgeHtml(diag.finalFeedback.status, diag.finalFeedback.score)}
            </div>
            <div style="font-size:12.5px; color:var(--text-main);">${escapeHtml(diag.finalFeedback.detail)}</div>
          </div>

          <div class="diag-card ${diag.toneFeedback.status}">
            <div class="diag-head">
              <span>3️⃣ 성조 (제${parsed.toneNumber}성 ${escapeHtml(parsed.tone || 'ˉ')})</span>
              ${statusBadgeHtml(diag.toneFeedback.status, diag.toneFeedback.score)}
            </div>
            <div style="font-size:12.5px; color:var(--text-main);">${escapeHtml(diag.toneFeedback.detail)}</div>
          </div>
        </div>

        <div style="margin-top:12px; padding:12px; background:#eef2ff; border-radius:12px; font-size:12.5px;">
          <div style="font-weight:800; color:var(--primary-dark); margin-bottom:4px;">👄 입모양·혀 위치 핵심 가이드</div>
          <div>${escapeHtml(diag.mouthCoaching)}</div>
          <div style="margin-top:6px; font-weight:700; color:var(--primary);">💬 ${escapeHtml(diag.oneLineSummary)}</div>
        </div>
      </section>
    `
        : ''
    }
  `;
}

// ============================================================================
// 설정 모달 (Gemini API 키 입력 제거 -> PWA 앱 설치 안내 & 진도 백업/복원)
// ============================================================================
const INSTALL_DISMISS_KEY = 'bopomofo_install_banner_dismissed_at';
let deferredInstallPrompt = null;
let activeGuideOsTab = null; // 'ios' | 'android'

const IOS_SHARE_ICON_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px;"><path d="M12 3v12"/><path d="m8 7 4-4 4 4"/><path d="M4 13v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6"/></svg>`;
const IOS_PLUS_BOX_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#4f46e5" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8"/><path d="M8 12h8"/></svg>`;

function detectInstallEnv() {
  const ua = navigator.userAgent || '';
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;
  const isIPad =
    /iPad/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isIOS = /iPad|iPhone|iPod/.test(ua) || isIPad;
  const isAndroid = /Android/i.test(ua);
  const isKakao = /KAKAOTALK/i.test(ua);
  const isInApp = /KAKAOTALK|Instagram|Line\/|NAVER\(inapp|FBAN|FBAV/i.test(ua);
  const isIOSNonSafari = isIOS && !isInApp && /CriOS|FxiOS|EdgiOS/i.test(ua);
  return { isStandalone, isIPad, isIOS, isAndroid, isKakao, isInApp, isIOSNonSafari };
}

function syncDeviceLayoutMode() {
  const { isIPad } = detectInstallEnv();
  const w = window.innerWidth || document.documentElement.clientWidth || 0;
  const h = window.innerHeight || document.documentElement.clientHeight || 0;
  const isTabletViewport = w >= 744;
  const deviceType = isIPad ? 'ipad' : isTabletViewport ? 'tablet' : 'mobile';
  const orientation = w >= h ? 'landscape' : 'portrait';

  document.documentElement.dataset.device = deviceType;
  document.documentElement.dataset.orientation = orientation;
  document.documentElement.classList.toggle('is-ipad', isIPad);
  document.documentElement.classList.toggle('is-tablet-layout', isTabletViewport);

  const hwCanvas = document.getElementById('dictHwCanvas');
  if (hwCanvas) {
    redrawHwStrokesOnCanvas(hwCanvas);
  }
}

function openExternalChromeOnAndroid() {
  const cleanUrl = location.href.replace(/^https?:\/\//, '');
  location.href = `intent://${cleanUrl}#Intent;scheme=https;package=com.android.chrome;end`;
}

async function triggerNativeInstallPrompt() {
  if (!deferredInstallPrompt) {
    openInstallGuideModal();
    return;
  }
  try {
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    if (choice?.outcome === 'accepted') {
      deferredInstallPrompt = null;
      hideInstallBanner(false);
      showToast('🎉 앱 설치가 시작되었습니다! 홈 화면을 확인해보세요.');
    }
  } catch {
    openInstallGuideModal();
  }
}

function hideInstallBanner(rememberDismiss = true) {
  const banner = document.getElementById('installBanner');
  if (banner) banner.classList.add('hidden');
  if (rememberDismiss) {
    try {
      localStorage.setItem(INSTALL_DISMISS_KEY, String(Date.now()));
    } catch {}
  }
}

function syncInstallHeaderButton() {
  const pill = document.getElementById('btnOpenInstallGuide');
  if (!pill) return;
  const { isStandalone } = detectInstallEnv();
  pill.classList.toggle('hidden', isStandalone);
}

function renderInstallBannerIfNeeded() {
  syncInstallHeaderButton();
  const banner = document.getElementById('installBanner');
  if (!banner) return;

  const env = detectInstallEnv();
  if (env.isStandalone) {
    banner.classList.add('hidden');
    return;
  }

  // 사용자가 ✕로 닫은 경우 3일간 자동 팝업만 쉬고, 상단 '📲 앱설치' 버튼은 계속 노출
  try {
    const dismissedAt = Number(localStorage.getItem(INSTALL_DISMISS_KEY) || 0);
    if (dismissedAt && Date.now() - dismissedAt < 3 * 24 * 60 * 60 * 1000) {
      return;
    }
  } catch {}

  let titleHtml = '';
  let subHtml = '';
  let primaryBtnHtml = '';
  let secondaryBtnHtml = '';

  if (env.isIOS && env.isInApp) {
    titleHtml = '🍎 아이폰 카톡·인앱 브라우저 안내';
    subHtml = `우측 하단 <strong>[공유 ${IOS_SHARE_ICON_SVG}] → [Safari로 열기]</strong> 후 홈 화면에 앱으로 추가해보세요!`;
    primaryBtnHtml = `<button type="button" class="install-cta-btn" data-action="open-install-guide" data-os="ios">3초 그림 가이드 보기</button>`;
  } else if (env.isIOS) {
    const posHint = env.isIOSNonSafari ? '주소창 우측 상단' : '화면 맨 아래';
    titleHtml = '🍎 아이폰에 진짜 앱으로 3초 설치하기';
    subHtml = `${posHint} <strong>[공유 ${IOS_SHARE_ICON_SVG}]</strong> 누르고 → <strong>[홈 화면에 추가 ➕]</strong> 하면 끝!`;
    primaryBtnHtml = `<button type="button" class="install-cta-btn" data-action="open-install-guide" data-os="ios">그림으로 쉽게 보기</button>`;
  } else if (env.isAndroid && env.isInApp) {
    titleHtml = '🤖 카톡에서는 Chrome으로 열면 1초 앱 설치!';
    subHtml = 'Chrome 브라우저로 열면 버튼 한 번으로 바탕화면 앱이 설치됩니다.';
    primaryBtnHtml = `<button type="button" class="install-cta-btn" data-action="open-android-chrome">🚀 Chrome으로 바로 열기</button>`;
    secondaryBtnHtml = `<button type="button" class="install-sub-btn" data-action="open-install-guide" data-os="android">방법 보기</button>`;
  } else if (deferredInstallPrompt) {
    titleHtml = '📲 주음·한자 마스터 앱 바로 설치';
    subHtml = '주소창 없이 전체화면 앱으로 오프라인에서도 바로 실행됩니다!';
    primaryBtnHtml = `<button type="button" class="install-cta-btn" data-action="trigger-pwa-install">📲 1초 만에 앱 설치</button>`;
    secondaryBtnHtml = `<button type="button" class="install-sub-btn" data-action="open-install-guide">설치 가이드</button>`;
  } else {
    titleHtml = '📲 스마트폰 홈 화면에 앱으로 설치해보세요';
    subHtml = '아이폰 · 안드로이드 모두 3초 만에 무료 학습 앱으로 추가됩니다!';
    primaryBtnHtml = `<button type="button" class="install-cta-btn" data-action="open-install-guide">쉬운 그림 가이드 보기</button>`;
  }

  banner.innerHTML = `
    <div class="install-banner-row">
      <div class="install-banner-icon" aria-hidden="true">ㄅ</div>
      <div class="install-banner-text">
        <div class="install-banner-title">${titleHtml}</div>
        <div class="install-banner-sub">${subHtml}</div>
      </div>
      <button type="button" class="install-close-x" data-action="dismiss-install-banner" aria-label="배너 닫기">✕</button>
    </div>
    <div class="install-banner-actions">
      ${secondaryBtnHtml}
      ${primaryBtnHtml}
    </div>
  `;
  banner.classList.remove('hidden');
}

function openInstallGuideModal(forceOs = null) {
  const env = detectInstallEnv();
  if (forceOs === 'ios' || forceOs === 'android') {
    activeGuideOsTab = forceOs;
  } else if (!activeGuideOsTab) {
    activeGuideOsTab = env.isAndroid ? 'android' : 'ios';
  }

  const modal = document.getElementById('installGuideModal');
  const body = document.getElementById('installGuideBody');
  if (!modal || !body) return;

  const isIosTab = activeGuideOsTab === 'ios';

  body.innerHTML = `
    <div class="sheet-header">
      <div>
        <span class="badge primary">무료 전체화면 앱 (PWA)</span>
        <h3 id="installGuideTitle" style="margin-top:4px;">📲 3초 만에 스마트폰 앱으로 설치하기</h3>
      </div>
      <button class="close-btn" data-close="installGuideModal" type="button">✕</button>
    </div>

    <div class="guide-os-tabs" role="tablist">
      <button type="button" class="guide-os-tab ${isIosTab ? 'active' : ''}" data-action="switch-guide-os" data-os="ios">
        🍎 아이폰 · 아이패드
      </button>
      <button type="button" class="guide-os-tab ${!isIosTab ? 'active' : ''}" data-action="switch-guide-os" data-os="android">
        🤖 안드로이드 (갤럭시 등)
      </button>
    </div>

    ${
      isIosTab
        ? `
      <div class="inapp-warn-box">
        💡 <strong>카카오톡 채팅방에서 여셨나요?</strong><br/>
        카톡 우측 하단 <strong>[⋯] 또는 [공유 ${IOS_SHARE_ICON_SVG}] → [Safari로 열기]</strong>를 먼저 누른 뒤 아래 1·2·3번을 따라 해주세요!
      </div>

      <div class="guide-step-card">
        <div class="guide-step-head">
          <span class="guide-step-num">1</span>
          <span>Safari 맨 아래 <strong>[공유] 아이콘</strong>을 터치하세요<br/><span style="font-size:11.5px; font-weight:600; color:var(--text-sub);">(아이패드·크롬은 주소창 오른쪽 위에 있어요)</span></span>
        </div>
        <div class="guide-visual-mock ios-toolbar-mock" aria-hidden="true">
          <span>‹</span>
          <span>›</span>
          <span class="ios-share-highlight">${IOS_SHARE_ICON_SVG} 공유 터치!</span>
          <span>📖</span>
          <span>⧉</span>
        </div>
      </div>

      <div class="guide-step-card">
        <div class="guide-step-head">
          <span class="guide-step-num">2</span>
          <span>올라온 메뉴에서 <strong>[홈 화면에 추가]</strong>를 누르세요</span>
        </div>
        <div class="guide-visual-mock" aria-hidden="true">
          <div class="ios-sheet-row-mock">
            <span>홈 화면에 추가</span>
            ${IOS_PLUS_BOX_SVG}
          </div>
        </div>
      </div>

      <div class="guide-step-card" style="margin-bottom:4px;">
        <div class="guide-step-head">
          <span class="guide-step-num">3</span>
          <span>오른쪽 위 파란색 <strong>[추가]</strong>를 누르면 바탕화면에 <strong>'주음한자'</strong> 앱 아이콘 생성 완료!</span>
        </div>
        <div class="guide-visual-mock" style="justify-content:space-between;" aria-hidden="true">
          <span style="display:inline-flex; align-items:center; gap:8px; font-size:13px; font-weight:800;">
            <span class="install-banner-icon" style="width:32px; height:32px; font-size:17px; border-radius:8px;">ㄅ</span>
            주음한자
          </span>
          <span style="background:#2563eb; color:#fff; padding:5px 12px; border-radius:8px; font-size:12.5px; font-weight:900;">추가</span>
        </div>
      </div>
    `
        : `
      ${
        env.isAndroid && env.isInApp
          ? `
        <div class="inapp-warn-box">
          💡 <strong>현재 카카오톡 인앱 브라우저입니다!</strong><br/>
          아래 버튼을 눌러 Chrome으로 열면 한 번의 터치로 앱이 설치됩니다.
          <button type="button" class="primary-btn full-w" style="margin-top:8px;" data-action="open-android-chrome">
            🚀 Chrome 브라우저로 바로 열기
          </button>
        </div>`
          : ''
      }

      ${
        deferredInstallPrompt
          ? `
        <div style="margin-bottom:12px;">
          <button type="button" class="primary-btn full-w" style="padding:13px; font-size:14.5px;" data-action="trigger-pwa-install">
            📲 여기를 눌러 1초 만에 앱 바로 설치하기
          </button>
        </div>`
          : ''
      }

      <div class="guide-step-card">
        <div class="guide-step-head">
          <span class="guide-step-num">1</span>
          <span>브라우저 우측 상단 <strong>메뉴 [⋮]</strong>를 누르세요<br/><span style="font-size:11.5px; font-weight:600; color:var(--text-sub);">(삼성 인터넷은 화면 우측 하단 <strong>[≡]</strong> 버튼)</span></span>
        </div>
      </div>

      <div class="guide-step-card" style="margin-bottom:4px;">
        <div class="guide-step-head">
          <span class="guide-step-num">2</span>
          <span>메뉴에서 <strong>[📲 앱 설치]</strong> 또는 <strong>[➕ 홈 화면에 추가]</strong>를 누르면 바탕화면에 앱 설치 완료!</span>
        </div>
      </div>
    `
    }
  `;

  modal.classList.remove('hidden');
}

function openSettingsModal() {
  const modal = document.getElementById('settingsModal');
  const box = document.getElementById('settingsContent');
  const knownCount = getKnownHanziCount();

  box.innerHTML = `
    <div style="background:var(--surface-soft); padding:13px 14px; border-radius:14px; font-size:12.5px; color:var(--text-sub); margin-bottom:14px;">
      <strong style="color:var(--text-main);">📱 스마트폰 홈 화면에 앱으로 설치하기 (무료 PWA)</strong>
      <div style="margin-top:5px; line-height:1.5;">
        아이폰(Safari)과 안드로이드 모두 앱스토어 없이 3초 만에 바탕화면 앱으로 설치할 수 있습니다.
      </div>
      <button type="button" class="primary-btn full-w" style="margin-top:10px;" data-action="open-install-guide">
        📲 아이폰 · 안드로이드 쉬운 그림 설치 가이드 열기
      </button>
    </div>

    <div style="background:#eef2ff; padding:13px 14px; border-radius:14px; font-size:12.5px; color:var(--text-main); margin-bottom:14px;">
      <strong>💾 내 학습 진도 백업 · 기기 이동</strong>
      <div style="font-size:11.5px; color:var(--text-sub); margin-top:3px;">
        현재 주음 ${appState.masteredZhuyin.length}/37자 · 한자 ${knownCount}자 암기 기록을 파일로 저장하거나 다른 기기에서 불러올 수 있습니다.
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:10px;">
        <button type="button" class="soft-btn" style="background:#fff;" data-action="export-backup">⬇️ 백업 파일 저장</button>
        <label class="soft-btn" style="background:#fff; text-align:center; display:inline-block;">
          ⬆️ 백업 불러오기
          <input type="file" id="importBackupInput" accept="application/json" style="display:none;" />
        </label>
      </div>
    </div>

    <button type="button" class="soft-btn" style="width:100%; color:var(--rose);" data-action="reset-progress">
      🗑️ 학습 기록 초기화
    </button>
  `;

  modal.classList.remove('hidden');

  const importInput = document.getElementById('importBackupInput');
  if (importInput) {
    importInput.onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed === 'object') {
          localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify({ ...appState, ...parsed }));
          showToast('✅ 학습 기록을 성공적으로 복원했습니다!');
          setTimeout(() => window.location.reload(), 500);
        }
      } catch {
        showToast('⚠️ 올바른 백업 JSON 파일이 아닙니다.');
      }
    };
  }
}

// ============================================================================
// Feature 1·2·3: 상형그림 · 레고분해 · 스토리 공식 · 형제한자 마인드맵 모달
// ============================================================================
function openEtymologyModal(hanziId) {
  const item = getHanziById(hanziId);
  if (!item) return;

  const etym = HANZI_ETYMOLOGY[item.trad];
  // [ctype, radBase, radVar, radIcon, radKor, compCh, compZy, compHun, story]
  const ctype = etym ? etym[0] : '한자';
  const radBase = etym ? etym[1] : '';
  const radVar = etym ? etym[2] : '';
  const radIcon = etym ? etym[3] : '💡';
  const radKor = etym ? etym[4] : '';
  const compCh = etym ? etym[5] : '';
  const compZy = etym ? etym[6] : '';
  const compHun = etym ? etym[7] : '';
  const story = etym ? etym[8] : `${item.korHunEum} (${item.meaning})`;

  const sceneObj = getCharacterVisualScene(item.trad);

  // 소리/핵심 부품 공유 형제 한자 가족 (본인이 뿌리 부품인 경우 포함)
  const phonKey = compCh && PHONETIC_FAMILIES[compCh] ? compCh : PHONETIC_FAMILIES[item.trad] ? item.trad : '';
  const phonSiblingIds = phonKey ? PHONETIC_FAMILIES[phonKey] || [] : [];
  const phonSiblings = phonSiblingIds.map((id) => getHanziById(id)).filter(Boolean);

  // 같은 그림 부수를 공유하는 초등 필수 한자 가족
  const radSiblingIds = radBase ? RADICAL_FAMILIES[radBase] || [] : [];
  const radSiblings = radSiblingIds.map((id) => getHanziById(id)).filter(Boolean).slice(0, 12);

  const compEntry = compCh
    ? getAllHanzi().find((h) => h.trad === compCh) || null
    : null;

  const modal = document.getElementById('etymologyModal');
  const body = document.getElementById('etymologyModalBody');

  body.innerHTML = `
    <div class="sheet-header">
      <div>
        <span class="badge primary">${escapeHtml(ctype)}문자 · 초등 ${item.level}학년 (#${item.id})</span>
        <h3 style="margin-top:6px;">
          <span class="zh-font" style="color:var(--primary); font-size:26px;">${escapeHtml(item.trad)}</span>
          <span class="zh-font" style="font-size:15px; color:var(--rose);">${escapeHtml(item.zhuyin)}</span>
          — ${escapeHtml(item.korHunEum)}
        </h3>
      </div>
      <button class="close-btn" data-close="etymologyModal" type="button">✕</button>
    </div>

    <!-- Feature 1: 2,500자 전 범위 컬러 SVG 그림 ↔ 한자 겹쳐보기 -->
    <div style="font-size:12.5px; font-weight:800; color:#92400e; margin-bottom:6px;">
      🎨 [Feature 1] 시각 이미지 ↔ 한자 겹쳐보기 (${escapeHtml(sceneObj.title)})
    </div>
    <div class="picto-compare-stage">
      <div style="text-align:center;">
        <div class="picto-preview-box">
          <svg viewBox="0 0 100 100" width="84" height="84">${sceneObj.cardSvg}</svg>
        </div>
        <div style="font-size:10.5px; color:var(--text-sub); margin-top:4px;">시각 이미지</div>
      </div>
      <div style="font-size:18px; font-weight:900; color:var(--amber);">➔</div>
      <div style="text-align:center;">
        <div class="picto-preview-box">
          <svg viewBox="0 0 100 100" width="84" height="84" style="position:absolute; inset:6px;">${sceneObj.padSvg}</svg>
          <span class="zh-font" style="position:relative; font-size:56px; font-weight:900; color:#1e1b4b;">${escapeHtml(item.trad)}</span>
        </div>
        <div style="font-size:10.5px; color:var(--primary-dark); font-weight:800; margin-top:4px;">그림 위 겹친 한자</div>
      </div>
    </div>

    <!-- Feature 2 & 3: 그림 뜻부수 + 주음 소리부품 레고 블록 분해 & 스토리 공식 -->
    <div style="font-size:12.5px; font-weight:800; color:var(--primary-dark); margin-bottom:6px;">
      🧩 [Feature 2·3] 레고 블록 조립 공식 & 연상 스토리
    </div>
    <div class="lego-equation">
      <div class="lego-block meaning-block">
        <div style="font-size:18px;">${escapeHtml(radIcon)}</div>
        <div class="b-char">${escapeHtml(radVar || item.trad)}</div>
        <div class="b-role">뜻 뿌리 (${escapeHtml(radKor)})</div>
      </div>
      ${
        compCh
          ? `
        <div style="font-size:18px; font-weight:900; color:var(--text-muted);">➕</div>
        <button type="button" class="lego-block sound-block"
                ${compEntry ? `data-action="etym-jump-hanzi" data-id="${compEntry.id}"` : ''}>
          <div style="font-size:13px; font-weight:900; color:#1d4ed8;" class="zh-font">${escapeHtml(compZy || '핵심부품')}</div>
          <div class="b-char">${escapeHtml(compCh)}</div>
          <div class="b-role">소리·형태 블록 (${escapeHtml(compHun || compCh)})</div>
        </button>`
          : ''
      }
      <div style="font-size:18px; font-weight:900; color:var(--text-muted);">＝</div>
      <div class="lego-block" style="border-color:var(--primary); background:#eef2ff;">
        <div style="font-size:13px; font-weight:900; color:var(--rose);" class="zh-font">${escapeHtml(item.zhuyin)}</div>
        <div class="b-char" style="color:var(--primary-dark);">${escapeHtml(item.trad)}</div>
        <div class="b-role">${escapeHtml(item.korHunEum)}</div>
      </div>
    </div>

    <div style="background:#eef2ff; border-left:4px solid var(--primary); padding:10px 12px; border-radius:10px; font-size:13px; font-weight:700; color:var(--text-main); margin-bottom:14px;">
      💡 ${escapeHtml(story)}
    </div>

    ${
      phonSiblings.length >= 2
        ? `
      <!-- Feature 2-A: 같은 소리/핵심 부품 공유 형제 한자 마인드맵 -->
      <div style="margin-bottom:14px;">
        <div style="font-size:12.5px; font-weight:800; color:#1d4ed8;">
          🔗 고구마 줄기 암기! [${escapeHtml(phonKey)}] 블록이 들어간 형제 한자 (${phonSiblings.length}자)
        </div>
        <div style="font-size:11px; color:var(--text-sub); margin-top:2px;">
          글자를 누르면 바로 해당 한자의 따라쓰기 화면으로 이동해 한 묶음으로 외울 수 있습니다.
        </div>
        <div class="sibling-mindmap-grid">
          ${phonSiblings
            .map((sh) => {
              const shEtym = HANZI_ETYMOLOGY[sh.trad];
              const shIcon = shEtym ? shEtym[3] : '';
              return `
                <button type="button" class="sibling-node ${sh.id === item.id ? 'current-char' : ''}"
                        data-action="etym-jump-hanzi" data-id="${sh.id}">
                  <div style="font-size:10px;">${escapeHtml(shIcon)} #${sh.id}</div>
                  <div class="s-hz">${escapeHtml(sh.trad)}</div>
                  <div class="s-zy">${escapeHtml(sh.zhuyin)}</div>
                  <div class="s-kr">${escapeHtml(sh.korHunEum)}</div>
                </button>`;
            })
            .join('')}
        </div>
      </div>`
        : ''
    }

    ${
      radSiblings.length >= 2
        ? `
      <!-- Feature 2-B: 같은 그림 부수 공유 한자 가족 -->
      <div>
        <div style="font-size:12.5px; font-weight:800; color:#047857;">
          ${escapeHtml(radIcon)} 같은 그림 부수 [${escapeHtml(radVar)} · ${escapeHtml(radKor)}] 가족 한자
        </div>
        <div class="sibling-mindmap-grid">
          ${radSiblings
            .map(
              (rh) => `
              <button type="button" class="sibling-node ${rh.id === item.id ? 'current-char' : ''}"
                      data-action="etym-jump-hanzi" data-id="${rh.id}">
                <div style="font-size:10px; color:var(--text-muted);">#${rh.id}</div>
                <div class="s-hz">${escapeHtml(rh.trad)}</div>
                <div class="s-zy">${escapeHtml(rh.zhuyin)}</div>
                <div class="s-kr">${escapeHtml(rh.korHunEum)}</div>
              </button>`
            )
            .join('')}
        </div>
      </div>`
        : ''
    }
  `;

  modal.classList.remove('hidden');
}

// ============================================================================
// 터치 따라쓰기 캔버스 마운트 연동
// ============================================================================
function mountTracePadIfNeeded() {
  const holder = document.getElementById('activeTraceHolder');
  if (!holder) return;

  const kind = holder.dataset.traceKind;
  const char = holder.dataset.traceChar;
  const strokes = Number(holder.dataset.traceStrokes || 1);
  const showGhost = holder.dataset.traceGhost === 'true';
  const showPictogram = holder.dataset.tracePicto === 'true';

  activeTracePad = new StrokeTracePad({
    container: holder,
    char,
    expectedStrokes: strokes,
    showGhost,
    showHintMarker: showGhost,
    showPictogram,
    onProgress: ({ current, total, completed, hasVectorOrder, steps, hint }) => {
      // 상단 필순 스텝 칩 실시간 하이라이트 동기화 (벡터 획수와 상단 칩 개수 자동 일치)
      const stepBar = document.getElementById('topStrokeStepBar');
      if (stepBar) {
        let chips = stepBar.querySelectorAll('.stroke-step-chip');
        if (kind === 'hanzi' && total > 0 && chips.length !== total) {
          stepBar.innerHTML =
            '<span style="font-size:11px; font-weight:800; color:var(--primary-dark); flex-shrink:0;">✍️ 필순:</span>' +
            Array.from({ length: total })
              .map(
                (_, idx) =>
                  `<button type="button" class="stroke-step-chip" data-action="preview-stroke-step" data-idx="${idx}">${idx + 1}획</button>`
              )
              .join('');
          chips = stepBar.querySelectorAll('.stroke-step-chip');
        }
        chips.forEach((chip, idx) => {
          chip.classList.toggle('done', completed || idx < current);
          chip.classList.toggle('current', !completed && idx === current);
        });
        const activeChip = stepBar.querySelector('.stroke-step-chip.current');
        if (activeChip) {
          activeChip.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }
      }

      const label = document.getElementById('traceStatusLabel');
      if (!label) return;
      if (hint) {
        label.textContent = hint;
      } else if (completed) {
        label.textContent = `🎉 ${total}획 모두 정확한 순서로 완성했습니다!`;
      } else if (hasVectorOrder) {
        const stepGuide = steps && steps[current] ? steps[current] : `${current + 1} / ${total}획 차례`;
        label.textContent = showGhost
          ? `✏️ ${stepGuide}`
          : `📝 ${current + 1} / ${total}획 — 기억을 떠올려 순서대로 써보세요!`;
      }
    },
    onComplete: () => {
      if (kind === 'hanzi') {
        ui.writeStreak += 1;
        markStudiedToday(`hz:${holder.dataset.traceId}`);
        speakMandarin(char, { rate: 0.85 });
        if (ui.hanziBlindTest && !ui.hanziRevealed) {
          ui.hanziRevealed = true;
          // 상단 가려진 한자 즉시 공개
          const mainCharEl = document.querySelector('.split-top-half .tw-hanzi-main');
          if (mainCharEl) {
            mainCharEl.textContent = char;
            mainCharEl.style.opacity = '1';
          }
        }
        persistState();
        showToast(`🎉 '${char}' 획순 완성! (암기완료 & 다음 버튼을 눌러보세요)`);
      } else {
        markStudiedToday(`zy:${char}`);
        speakMandarin(char, { rate: 0.85, isIsolatedSymbol: true });
        if (ui.zhuyinBlindTest && !ui.zhuyinRevealed) {
          ui.zhuyinRevealed = true;
          const mainCharEl = document.querySelector('.split-top-half .tw-hanzi-main');
          if (mainCharEl) {
            mainCharEl.textContent = char;
            mainCharEl.style.opacity = '1';
          }
        }
        persistState();
        showToast(`🎉 주음 '${char}' 따라쓰기 완성!`);
      }
    },
    onMistake: () => {
      if (kind === 'hanzi' && ui.hanziBlindTest) {
        ui.writeStreak = 0;
      }
    }
  });
}

// ============================================================================
// 메인 렌더 및 이벤트 처리
// ============================================================================
function render() {
  destroyActiveTracePad();
  updateHeaderSummary();

  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === ui.activeTab);
  });

  const isSplitScreen =
    (ui.activeTab === 'hanzi' && ui.hanziMode === 'trace') ||
    (ui.activeTab === 'zhuyin' && ui.zhuyinMode === 'trace');

  const main = document.getElementById('mainContent');
  main.classList.toggle('split-mode', isSplitScreen);

  if (ui.activeTab === 'dashboard') main.innerHTML = renderDashboard();
  else if (ui.activeTab === 'zhuyin') main.innerHTML = renderZhuyinTab();
  else if (ui.activeTab === 'hanzi') main.innerHTML = renderHanziTab();
  else if (ui.activeTab === 'worksheets') {
    main.innerHTML = renderWorksheetTab(ui, {
      renderRubyAnnotatedSentence,
      escapeHtml,
      hasServerKey: hasActiveAiKey()
    });
  }
  else if (ui.activeTab === 'dict') main.innerHTML = renderDictTab();
  else if (ui.activeTab === 'coach') main.innerHTML = renderCoachTab();

  mountTracePadIfNeeded();
  mountDictTabInteractive();
}

function redrawHwStrokesOnCanvas(canvas) {
  if (!canvas) return;
  const rect = canvas.parentElement.getBoundingClientRect();
  const size = Math.max(180, Math.floor(Math.min(rect.width, rect.height)));
  const dpr = window.devicePixelRatio || 1;
  ui.hwCanvasSize = size;
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);

  ctx.strokeStyle = '#1e1b4b';
  ctx.lineWidth = Math.max(8, size * 0.042);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const poly of ui.hwStrokes) {
    if (!poly.length) continue;
    ctx.beginPath();
    ctx.moveTo(poly[0].x, poly[0].y);
    if (poly.length === 1) {
      ctx.lineTo(poly[0].x + 0.5, poly[0].y + 0.5);
    } else {
      for (let i = 1; i < poly.length; i++) {
        ctx.lineTo(poly[i].x, poly[i].y);
      }
    }
    ctx.stroke();
  }
}

function refreshHwRecognition() {
  if (!ui.hwStrokes.length) {
    ui.hwCandidates = [];
    ui.hwPickedChar = '';
    return;
  }
  ui.hwCandidates = recognizeHandwrittenChar(ui.hwStrokes, ui.hwCanvasSize, {
    targetScope: ui.hwScope,
    topK: 10
  });
  ui.hwPickedChar = ui.hwCandidates[0]?.char || '';
}

function mountDictTabInteractive() {
  if (ui.activeTab !== 'dict') return;

  // 방안 A: 실시간 텍스트 입력 이벤트 (포커스 유지한 채 결과만 즉시 갱신)
  const searchInput = document.getElementById('dictSearchInput');
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      ui.dictQuery = searchInput.value;
      const resBox = document.getElementById('dictResultsContainer');
      if (resBox) {
        resBox.innerHTML = renderDictResultsHtml(ui.dictQuery);
      }
    });
  }

  // 방안 B: 손글씨 필기 캔버스 포인터 이벤트
  const hwCanvas = document.getElementById('dictHwCanvas');
  if (hwCanvas) {
    redrawHwStrokesOnCanvas(hwCanvas);

    let drawing = false;
    let curPoly = [];

    const getPt = (e) => {
      const r = hwCanvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    hwCanvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      hwCanvas.setPointerCapture(e.pointerId);
      drawing = true;
      curPoly = [getPt(e)];
      ui.hwStrokes.push(curPoly);
      redrawHwStrokesOnCanvas(hwCanvas);
    });

    hwCanvas.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      e.preventDefault();
      const pt = getPt(e);
      const prev = curPoly[curPoly.length - 1];
      if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 2.2) {
        curPoly.push(pt);
        redrawHwStrokesOnCanvas(hwCanvas);
      }
    });

    const endDraw = (e) => {
      if (!drawing) return;
      e.preventDefault();
      drawing = false;
      refreshHwRecognition();
      render();
    };

    hwCanvas.addEventListener('pointerup', endDraw);
    hwCanvas.addEventListener('pointercancel', endDraw);
  }
}

async function runPingPongForCurrentTarget() {
  if (!ui.lastRecording?.audioUrl) return;
  const target = getCurrentCoachTarget();
  await playPingPongComparison(target.speakText, ui.lastRecording.audioUrl, {
    rate: 0.85,
    onPhaseChange: (phase) => {
      ui.pingPongPhase = phase;
      render();
    }
  });
}

async function handleToggleRecording() {
  const target = getCurrentCoachTarget();

  if (!ui.isRecording) {
    try {
      stopAllPlayback();
      ui.pingPongPhase = 'idle';
      ui.lastDiagnosis = null;
      ui.livePitchPoints = [];
      speechListener.start();
      await recorder.start(
        (bars) => {
          const container = document.getElementById('waveformBars');
          if (!container) return;
          const spans = container.querySelectorAll('span');
          bars.forEach((h, idx) => {
            if (spans[idx]) spans[idx].style.height = `${Math.max(6, Math.round((h / 100) * 34))}px`;
          });
        },
        (livePitchPts) => {
          ui.livePitchPoints = livePitchPts;
          updateLivePitchDom(livePitchPts);
        }
      );
      ui.isRecording = true;
      render();
    } catch (err) {
      showToast(`⚠️ 마이크 실행 불가: ${err.message}`);
    }
    return;
  }

  try {
    ui.isRecording = false;
    ui.isAnalyzing = true;
    render();

    const [recResult, heardText] = await Promise.all([
      recorder.stop(),
      speechListener.stop()
    ]);
    ui.lastRecording = recResult;
    markStudiedToday(`coach:${target.displayMain}`);
    persistState();

    if (target.isChunk) {
      ui.lastDiagnosis = {
        isChunkEval: true,
        ...evaluateChunkSpeechMatch(heardText, target.chunk)
      };
    } else if (hasActiveAiKey()) {
      const result = await analyzePronunciationWithGemini({
        base64Audio: recResult.base64,
        mimeType: recResult.mimeType,
        targetLabel: target.displayMain,
        targetZhuyin: target.zhuyin,
        meaning: target.meaning
      });
      ui.lastDiagnosis = result;
    } else {
      ui.lastDiagnosis = evaluateFreeSpeechFeedback({
        recognizedText: heardText,
        targetLabel: target.displayMain,
        targetZhuyin: target.zhuyin,
        lookupZhuyinByChar: (ch) => {
          const hit = getAllHanzi().find((h) => h.trad === ch || h.simp === ch);
          return hit ? hit.zhuyin : '';
        }
      });
    }
  } catch (err) {
    showToast(`분석 오류: ${err.message}`);
  } finally {
    ui.isAnalyzing = false;
    render();
    if (ui.autoPingPong && ui.lastRecording?.audioUrl) {
      runPingPongForCurrentTarget();
    }
  }
}

function setupEvents() {
  document.querySelector('.bottom-nav').addEventListener('click', (e) => {
    const tabBtn = e.target.closest('.nav-tab');
    if (!tabBtn) return;
    stopAllPlayback();
    ui.pingPongPhase = 'idle';
    if (ui.isRecording) recorder.cleanup();
    ui.isRecording = false;
    ui.activeTab = tabBtn.dataset.tab;
    if (ui.activeTab === 'coach' && ui.coachCategory === 'chunk') {
      if (!ui.chunkDeckIds.length) syncChunkDeck({ shuffle: ui.chunkShuffled });
      speakMandarin(getCurrentChunk().trad, { rate: 0.85 });
    }
    render();
    document.getElementById('mainContent').scrollTop = 0;
  });

  document.getElementById('btnOpenSettings').addEventListener('click', () => {
    openSettingsModal();
  });

  document.getElementById('btnOpenInstallGuide')?.addEventListener('click', () => {
    openInstallGuideModal();
  });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    renderInstallBannerIfNeeded();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    hideInstallBanner(false);
    syncInstallHeaderButton();
    document.getElementById('installGuideModal')?.classList.add('hidden');
    showToast('🎉 주음·한자 마스터 앱이 설치되었습니다!');
  });

  document.body.addEventListener('click', async (e) => {
    const closeBtn = e.target.closest('[data-close]');
    if (closeBtn) {
      document.getElementById(closeBtn.dataset.close)?.classList.add('hidden');
      return;
    }
    if (e.target.classList.contains('modal-backdrop')) {
      e.target.classList.add('hidden');
    }
  });

  document.getElementById('addHanziForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const trad = String(fd.get('trad') || '').trim();
    const simp = String(fd.get('simp') || '').trim() || trad;
    const zhuyin = String(fd.get('zhuyin') || '').trim();
    const meaning = String(fd.get('meaning') || '').trim();
    const korHunEum = String(fd.get('korHunEum') || '').trim() || trad;
    const strokes = Number(fd.get('strokes') || 8);
    const word = String(fd.get('word') || '').trim() || trad;
    const wordMeaning = String(fd.get('wordMeaning') || '').trim() || meaning;

    if (!trad || !zhuyin || !meaning) return;

    const nextId = getAllHanzi().reduce((max, item) => Math.max(max, item.id), 2500) + 1;
    appState.customHanzi.push({
      id: nextId,
      trad,
      simp,
      zhuyin,
      pinyin: '',
      korHunEum,
      meaning,
      strokes,
      word,
      wordZhuyin: zhuyin,
      wordMeaning,
      level: 6,
      isCustom: true
    });
    invalidateHanziCache();
    persistState();
    e.target.reset();
    document.getElementById('addHanziModal').classList.add('hidden');
    showToast(`➕ '${trad}' (${zhuyin}) 한자가 추가되었습니다!`);
    render();
  });

  document.body.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;

    switch (action) {
      case 'set-goal': {
        const pickedGoal = Number(btn.dataset.goal);
        const alreadySelected = appState.targetGoal === pickedGoal;
        appState.targetGoal = pickedGoal;
        ui.hanziLevelFilter = 'goal';
        ui.hanziGridPage = 0;
        ui.hanziDeckIds = [];
        persistState();

        if (alreadySelected) {
          ui.activeTab = 'hanzi';
          ui.hanziMode = 'grid';
          showToast(`📖 목표 ${pickedGoal}자(#1~#${pickedGoal}) 바둑판으로 이동합니다.`);
        } else {
          showToast(`🎯 목표 ${pickedGoal}자(#1~#${pickedGoal})가 설정되었습니다! 한 번 더 누르면 바로 학습합니다.`);
        }
        render();
        break;
      }
      case 'open-goal-hanzi': {
        ui.hanziLevelFilter = 'goal';
        ui.hanziGridPage = 0;
        ui.hanziMode = 'grid';
        ui.activeTab = 'hanzi';
        render();
        break;
      }
      case 'goto-tab': {
        ui.activeTab = btn.dataset.tab;
        render();
        break;
      }
      case 'quick-hanzi-shuffle': {
        ui.hanziLevelFilter = 'goal';
        ui.activeTab = 'hanzi';
        syncHanziDeck({ shuffle: true });
        ui.hanziMode = 'trace';
        showToast(`🔀 목표 ${appState.targetGoal}자를 무작위로 섞었습니다! 순서대로 써보세요.`);
        render();
        break;
      }
      case 'open-add-hanzi': {
        document.getElementById('addHanziModal').classList.remove('hidden');
        break;
      }

      // === 주음부호 바둑판 & 50:50 따라쓰기 액션 ===
      case 'zhuyin-mode': {
        ui.zhuyinMode = btn.dataset.mode;
        if (ui.zhuyinMode === 'quiz' && !ui.zhuyinQuiz) {
          ui.zhuyinQuiz = generateZhuyinQuizQuestion();
        }
        render();
        break;
      }
      case 'zhuyin-group': {
        ui.zhuyinGroup = btn.dataset.group;
        render();
        break;
      }
      case 'select-zhuyin-tile': {
        const sym = btn.dataset.symbol;
        syncZhuyinDeck({ shuffle: false, focusSymbol: sym });
        ui.zhuyinMode = 'trace';
        speakMandarin(sym, { rate: 0.85, isIsolatedSymbol: true });
        render();
        break;
      }
      case 'start-zhuyin-seq': {
        syncZhuyinDeck({ shuffle: false });
        ui.zhuyinBlindTest = false;
        ui.zhuyinMode = 'trace';
        render();
        break;
      }
      case 'start-zhuyin-shuffle': {
        syncZhuyinDeck({ shuffle: true });
        ui.zhuyinMode = 'trace';
        showToast('🔀 주음부호 순서를 무작위로 섞었습니다!');
        render();
        break;
      }
      case 'zhuyin-back-grid': {
        ui.zhuyinMode = 'chart';
        render();
        break;
      }
      case 'zhuyin-toggle-shuffle': {
        const currentSym = ui.zhuyinDeck[ui.zhuyinDeckPos];
        syncZhuyinDeck({ shuffle: !ui.zhuyinShuffled, focusSymbol: ui.zhuyinShuffled ? currentSym : null });
        showToast(ui.zhuyinShuffled ? '🔀 무작위 셔플 모드로 전환!' : '🔢 원래 순서 모드로 전환!');
        render();
        break;
      }
      case 'zhuyin-reshuffle': {
        syncZhuyinDeck({ shuffle: true });
        showToast('🔄 주음부호를 새로 섞었습니다!');
        render();
        break;
      }
      case 'zhuyin-toggle-blind': {
        ui.zhuyinBlindTest = !ui.zhuyinBlindTest;
        ui.zhuyinRevealed = false;
        showToast(ui.zhuyinBlindTest ? '📝 백지 테스트 모드: 소리만 듣고 써보세요!' : '👁️ 따라쓰기 모드: 연한 모양을 따라 쓰세요');
        render();
        break;
      }
      case 'zhuyin-prev': {
        ui.zhuyinDeckPos = (ui.zhuyinDeckPos - 1 + ui.zhuyinDeck.length) % ui.zhuyinDeck.length;
        ui.zhuyinRevealed = false;
        render();
        speakMandarin(ui.zhuyinDeck[ui.zhuyinDeckPos], { rate: 0.85, isIsolatedSymbol: true });
        break;
      }
      case 'zhuyin-next': {
        ui.zhuyinDeckPos = (ui.zhuyinDeckPos + 1) % ui.zhuyinDeck.length;
        ui.zhuyinRevealed = false;
        render();
        speakMandarin(ui.zhuyinDeck[ui.zhuyinDeckPos], { rate: 0.85, isIsolatedSymbol: true });
        break;
      }
      case 'zhuyin-master-next': {
        const sym = btn.dataset.symbol;
        if (!appState.masteredZhuyin.includes(sym)) {
          appState.masteredZhuyin.push(sym);
        }
        markStudiedToday(`zy:${sym}`);
        persistState();
        showToast(`✅ '${sym}' 암기 완료! (${appState.masteredZhuyin.length}/37)`);
        ui.zhuyinDeckPos = (ui.zhuyinDeckPos + 1) % ui.zhuyinDeck.length;
        ui.zhuyinRevealed = false;
        render();
        speakMandarin(ui.zhuyinDeck[ui.zhuyinDeckPos], { rate: 0.85, isIsolatedSymbol: true });
        break;
      }

      // === 공통 발음·상세 모달 ===
      case 'open-symbol': {
        if (btn.dataset.symbol) openSymbolDetailModal(btn.dataset.symbol);
        break;
      }
      case 'speak-symbol': {
        speakMandarin(btn.dataset.symbol, { rate: 0.85, isIsolatedSymbol: true });
        break;
      }
      case 'speak-symbol-slow': {
        speakMandarin(btn.dataset.symbol, { rate: 0.5, isIsolatedSymbol: true });
        break;
      }
      case 'speak-hanzi': {
        speakMandarin(btn.dataset.text, { rate: 0.85 });
        break;
      }
      case 'speak-hanzi-slow': {
        speakMandarin(btn.dataset.text, { rate: 0.52 });
        break;
      }
      case 'toggle-master-zhuyin': {
        const sym = btn.dataset.symbol;
        const idx = appState.masteredZhuyin.indexOf(sym);
        if (idx >= 0) appState.masteredZhuyin.splice(idx, 1);
        else appState.masteredZhuyin.push(sym);
        persistState();
        openSymbolDetailModal(sym);
        render();
        break;
      }
      case 'answer-zhuyin-quiz': {
        if (!ui.zhuyinQuiz || ui.zhuyinQuiz.answered) return;
        const chosen = btn.dataset.symbol;
        ui.zhuyinQuiz.answered = chosen;
        speakMandarin(ui.zhuyinQuiz.target.symbol, { rate: 0.85, isIsolatedSymbol: true });
        if (chosen === ui.zhuyinQuiz.target.symbol) {
          if (!appState.masteredZhuyin.includes(chosen)) appState.masteredZhuyin.push(chosen);
          markStudiedToday(`zy:${chosen}`);
          persistState();
        }
        render();
        break;
      }
      case 'next-zhuyin-quiz': {
        ui.zhuyinQuiz = generateZhuyinQuizQuestion();
        render();
        break;
      }
      case 'coach-this-symbol': {
        const sym = btn.dataset.symbol;
        const idx = ZHUYIN_SYMBOLS.findIndex((s) => s.symbol === sym);
        document.getElementById('symbolModal').classList.add('hidden');
        ui.coachCategory = 'zhuyin';
        ui.coachIndex = idx >= 0 ? idx : 0;
        ui.lastDiagnosis = null;
        ui.activeTab = 'coach';
        render();
        break;
      }

      // === 대만 초등 교과서(康軒·南一·翰林) 과별 연습 액션 ===
      case 'speak-elem-word': {
        const w = btn.dataset.word;
        const zy = btn.dataset.zy || '';
        const mean = btn.dataset.mean || '';
        const grade = btn.dataset.grade || '';
        if (w) {
          speakMandarin(w, { rate: 0.84 });
          showToast(`${w} (${zy})${mean ? ` — ${mean}` : ''}${grade ? ` [초등 ${grade}학년]` : ''}`);
        }
        break;
      }
      case 'open-char-words-modal': {
        openCharWordsModal(btn.dataset.char, 'all');
        break;
      }
      case 'char-words-tab': {
        openCharWordsModal(btn.dataset.char, btn.dataset.tab || 'all');
        break;
      }
      case 'open-word-context': {
        const w = btn.dataset.word;
        const zy = btn.dataset.zy || '';
        if (w) {
          ui.textbookPlaySession++;
          speakMandarin(w, { rate: 0.84 });
          openWordContextModal(w, zy);
        }
        break;
      }
      case 'dict-word-filter': {
        ui.dictWordFilter = btn.dataset.filter || 'all';
        const box = document.getElementById('dictResultsContainer');
        if (box) box.innerHTML = renderDictResultsHtml(ui.dictQuery);
        break;
      }
      // === 📝 과목별 프린트물 스캔(로컬 IndexedDB) & 오답노트 액션 ===
      case 'ws-subtab': {
        ui.wsActiveId = null;
        ui.wsSubTab = btn.dataset.tab || 'scan';
        render();
        break;
      }
      case 'ws-draft-subject': {
        ui.wsDraftSubject = btn.dataset.subject || '國語';
        render();
        break;
      }
      case 'ws-model-mode': {
        ui.wsModelMode = btn.dataset.mode === 'deep' ? 'deep' : 'fast';
        render();
        break;
      }
      case 'ws-clear-draft': {
        ui.wsDraftImage = '';
        ui.wsDraftTitle = '';
        render();
        break;
      }
      case 'ws-rotate-draft': {
        if (!ui.wsDraftImage) break;
        const titleEl = document.getElementById('wsDraftTitle');
        if (titleEl) ui.wsDraftTitle = titleEl.value;
        processImageToDataUrl(ui.wsDraftImage, { rotateDeg: 90 }).then((rotated) => {
          ui.wsDraftImage = rotated;
          render();
        });
        break;
      }
      case 'ws-save-local-key': {
        const inp = document.getElementById('wsLocalGeminiKeyInput');
        const val = String(inp?.value || '').trim();
        if (!val) {
          showToast('🔑 Gemini API 키를 입력해 주세요.');
          break;
        }
        setLocalGeminiKey(val);
        showToast('✅ Gemini API 키가 이 기기에 저장되었습니다! 이제 AI 해석·채점을 누르세요.');
        render();
        break;
      }
      case 'ws-save-local-only': {
        if (!ui.wsDraftImage) break;
        const titleVal = String(document.getElementById('wsDraftTitle')?.value || '').trim();
        const saved = await saveWorksheet({
          subject: ui.wsDraftSubject || '國語',
          title: titleVal || `${ui.wsDraftSubject || '國語'} 프린트 (${new Date().toLocaleDateString('ko-KR')})`,
          imageDataUrl: ui.wsDraftImage,
          items: []
        });
        ui.worksheets = await listWorksheets();
        ui.wsDraftImage = '';
        ui.wsDraftTitle = '';
        ui.wsActiveId = saved.id;
        showToast('💾 사진이 내 기기(로컬 IndexedDB)에만 안전하게 저장되었습니다.');
        render();
        break;
      }
      case 'ws-analyze-and-save': {
        if (!ui.wsDraftImage || ui.wsAnalyzing) break;
        const titleVal = String(document.getElementById('wsDraftTitle')?.value || '').trim();
        ui.wsDraftTitle = titleVal;
        ui.wsAnalyzing = true;
        render();
        try {
          const result = await analyzeWorksheetImage(ui.wsDraftImage, {
            hintSubject: ui.wsDraftSubject,
            hasServerKey: hasActiveAiKey(),
            mode: ui.wsModelMode || 'fast'
          });
          const croppedItems = await cropWorksheetRegions(ui.wsDraftImage, result.items || []);
          const saved = await saveWorksheet({
            subject: result.subject || (ui.wsDraftSubject !== 'auto' ? ui.wsDraftSubject : '國語'),
            title: titleVal || result.title || `${result.subject || '國語'} 프린트`,
            score: result.score || '',
            summaryKo: result.summaryKo || '',
            imageDataUrl: ui.wsDraftImage,
            items: croppedItems
          });
          ui.worksheets = await listWorksheets();
          ui.wsDraftImage = '';
          ui.wsDraftTitle = '';
          ui.wsActiveId = saved.id;
          const wrongCnt = (saved.items || []).filter((it) => it.status === 'wrong').length;
          showToast(`✨ 분석 완료! ${saved.items.length}문항 정리 (오답 ${wrongCnt}개 자동 수집)`);
        } catch (err) {
          if (err.message === 'NO_API_KEY') {
            showToast('🔑 아래 칸에 Gemini API 키를 입력하거나 "사진만 저장"을 사용해 주세요.');
          } else {
            showToast(`⚠️ 분석 오류: ${err.message}`);
          }
        } finally {
          ui.wsAnalyzing = false;
          render();
        }
        break;
      }
      case 'ws-reanalyze': {
        const targetId = btn.dataset.id;
        const target = (ui.worksheets || []).find((w) => w.id === targetId);
        if (!target || !target.imageDataUrl || ui.wsAnalyzing) break;
        ui.wsAnalyzing = true;
        render();
        try {
          const result = await analyzeWorksheetImage(target.imageDataUrl, {
            hintSubject: target.subject,
            hasServerKey: hasActiveAiKey(),
            mode: ui.wsModelMode || 'fast'
          });
          const croppedItems = await cropWorksheetRegions(target.imageDataUrl, result.items || target.items);
          await saveWorksheet({
            ...target,
            subject: result.subject || target.subject,
            title: result.title || target.title,
            score: result.score || target.score,
            summaryKo: result.summaryKo || target.summaryKo,
            items: croppedItems
          });
          ui.worksheets = await listWorksheets();
          showToast('✨ AI 재분석이 완료되었습니다!');
        } catch (err) {
          showToast(err.message === 'NO_API_KEY' ? '🔑 Gemini API 키를 먼저 설정해 주세요.' : `⚠️ ${err.message}`);
        } finally {
          ui.wsAnalyzing = false;
          render();
        }
        break;
      }
      case 'ws-open-detail': {
        ui.wsActiveId = btn.dataset.id || null;
        render();
        document.getElementById('mainContent').scrollTop = 0;
        break;
      }
      case 'ws-close-detail': {
        ui.wsActiveId = null;
        render();
        break;
      }
      case 'ws-delete': {
        const delId = btn.dataset.id;
        if (!delId || !confirm('이 프린트물 사진과 오답 기록을 이 기기에서 삭제할까요?')) break;
        await deleteWorksheet(delId);
        ui.worksheets = await listWorksheets();
        ui.wsActiveId = null;
        showToast('🗑️ 프린트물을 삭제했습니다.');
        render();
        break;
      }
      case 'ws-filter-subject': {
        ui.wsSubjectFilter = btn.dataset.subject || 'all';
        render();
        break;
      }
      case 'ws-toggle-unreviewed': {
        ui.wsMistakeOnlyUnreviewed = ui.wsMistakeOnlyUnreviewed === false;
        render();
        break;
      }
      case 'ws-cycle-status': {
        const wsId = btn.dataset.ws;
        const idx = Number(btn.dataset.idx);
        const ws = (ui.worksheets || []).find((w) => w.id === wsId);
        const cur = ws?.items?.[idx]?.status || 'correct';
        const order = ['correct', 'wrong', 'unanswered'];
        const next = order[(order.indexOf(cur) + 1) % order.length];
        await updateWorksheetItem(wsId, idx, { status: next });
        ui.worksheets = await listWorksheets();
        render();
        break;
      }
      case 'ws-toggle-mastered': {
        const wsId = btn.dataset.ws;
        const idx = Number(btn.dataset.idx);
        const ws = (ui.worksheets || []).find((w) => w.id === wsId);
        const cur = Boolean(ws?.items?.[idx]?.mastered);
        await updateWorksheetItem(wsId, idx, { mastered: !cur });
        ui.worksheets = await listWorksheets();
        showToast(!cur ? '✅ 오답 복습 완료로 체크했습니다!' : '복습 체크를 해제했습니다.');
        render();
        break;
      }
      case 'ws-add-manual-item': {
        const wsId = btn.dataset.id;
        const zh = String(document.getElementById('wsManualZh')?.value || '').trim();
        const ko = String(document.getElementById('wsManualKo')?.value || '').trim();
        const mine = String(document.getElementById('wsManualMine')?.value || '').trim();
        const right = String(document.getElementById('wsManualRight')?.value || '').trim();
        if (!zh && !ko) {
          showToast('번체 문장이나 메모를 입력해 주세요.');
          break;
        }
        await appendWorksheetItem(wsId, {
          no: '직접 메모',
          zh,
          ko,
          vocab: [],
          studentAnswer: mine,
          correctAnswer: right,
          status: 'wrong',
          explanation: '',
          mastered: false
        });
        ui.worksheets = await listWorksheets();
        showToast('❌ 오답노트에 추가되었습니다!');
        render();
        break;
      }
      case 'ws-speak': {
        const txt = btn.dataset.text;
        if (txt) speakMandarin(txt, { rate: 0.84 });
        break;
      }
      case 'ws-speak-slow': {
        const txt = btn.dataset.text;
        if (txt) speakMandarin(txt, { rate: 0.62 });
        break;
      }
      case 'ws-zoom-photo':
      case 'ws-zoom-crop': {
        let focusSrc = '';
        let groupSrc = '';
        let fullSrc = '';
        let initialMode = 'full';
        let modalTitle = '프린트물 확대 보기';
        if (action === 'ws-zoom-crop') {
          const ws = (ui.worksheets || []).find((w) => w.id === btn.dataset.ws);
          const it = ws?.items?.[Number(btn.dataset.idx)];
          focusSrc = it?.focusCropDataUrl || it?.cropDataUrl || ws?.imageDataUrl || '';
          groupSrc = it?.cropDataUrl || ws?.imageDataUrl || '';
          fullSrc = ws?.imageDataUrl || '';
          initialMode = btn.dataset.view === 'focus' && it?.hasSubFocus ? 'focus' : 'group';
          modalTitle = `${ws?.title || '프린트'} · ${it?.no || ''}`;
        } else {
          const target = (ui.worksheets || []).find((w) => w.id === btn.dataset.id);
          fullSrc = target?.imageDataUrl || '';
          groupSrc = fullSrc;
          focusSrc = fullSrc;
          initialMode = 'full';
          modalTitle = target?.title || '프린트물 확대 보기';
        }
        const imgSrc = initialMode === 'focus' ? focusSrc : initialMode === 'group' ? groupSrc : fullSrc;
        const modal = document.getElementById('etymologyModal');
        const body = document.getElementById('etymologyModalBody');
        if (imgSrc && modal && body) {
          ui.wsZoomSources = { focus: focusSrc, group: groupSrc, full: fullSrc };
          const defaultZoom = initialMode === 'focus' ? 140 : window.innerWidth < 700 ? 180 : 120;
          const showModeTabs = action === 'ws-zoom-crop' && focusSrc !== fullSrc;
          body.innerHTML = `
            <div class="sheet-header" style="margin-bottom:8px;">
              <h3 style="font-size:15px;">🔍 ${escapeHtml(modalTitle)}</h3>
              <button class="close-btn" data-close="etymologyModal" type="button">✕</button>
            </div>
            ${
              showModeTabs
                ? `<div class="ws-zoom-controls" style="margin-bottom:6px;">
                     <button type="button" class="pill-btn ${initialMode === 'focus' ? 'active' : ''}" data-action="ws-zoom-src" data-mode="focus">🔎 이 소문제만</button>
                     <button type="button" class="pill-btn ${initialMode === 'group' ? 'active' : ''}" data-action="ws-zoom-src" data-mode="group">📄 큰 문제 전체</button>
                     <button type="button" class="pill-btn ${initialMode === 'full' ? 'active' : ''}" data-action="ws-zoom-src" data-mode="full">📃 프린트 원본</button>
                   </div>`
                : ''
            }
            <div class="ws-zoom-controls">
              <button type="button" class="pill-btn ${defaultZoom === 100 ? 'active' : ''}" data-action="ws-zoom-scale" data-scale="100">1x</button>
              <button type="button" class="pill-btn ${defaultZoom === 140 ? 'active' : ''}" data-action="ws-zoom-scale" data-scale="140">1.4x</button>
              <button type="button" class="pill-btn ${defaultZoom === 180 ? 'active' : ''}" data-action="ws-zoom-scale" data-scale="180">1.8x</button>
              <button type="button" class="pill-btn" data-action="ws-zoom-scale" data-scale="260">2.6x</button>
              <button type="button" class="pill-btn" data-action="ws-zoom-scale" data-scale="350">3.5x</button>
            </div>
            <div class="ws-zoom-viewport">
              <img id="wsZoomTargetImg" src="${imgSrc}" alt="" style="width:${defaultZoom}%; max-width:none; border-radius:10px; display:block;" />
            </div>
            <div style="font-size:11.5px; color:var(--text-sub); text-align:center; margin-top:6px;">
              👆 손가락으로 좌우·상하 드래그해서 자세히 보세요
            </div>
          `;
          modal.classList.remove('hidden');
        }
        break;
      }
      case 'ws-zoom-src': {
        const mode = btn.dataset.mode || 'group';
        const src = ui.wsZoomSources?.[mode];
        const img = document.getElementById('wsZoomTargetImg');
        if (img && src) {
          img.src = src;
          btn.parentElement?.querySelectorAll('.pill-btn').forEach((b) => b.classList.toggle('active', b === btn));
        }
        break;
      }
      case 'ws-zoom-scale': {
        const scale = Number(btn.dataset.scale || 100);
        const img = document.getElementById('wsZoomTargetImg');
        if (img) img.style.width = `${scale}%`;
        btn.parentElement?.querySelectorAll('.pill-btn').forEach((b) => b.classList.toggle('active', b === btn));
        break;
      }

      case 'open-textbook': {
        ui.activeTab = 'hanzi';
        ui.hanziMode = 'textbook';
        render();
        break;
      }
      case 'tb-pub': {
        ui.textbookPlaySession++;
        stopAllPlayback();
        ui.textbookCustomMode = false;
        ui.textbookPub = btn.dataset.pub || 'k';
        ui.textbookLessonIdx = null;
        render();
        break;
      }
      case 'tb-open-custom': {
        ui.textbookPlaySession++;
        stopAllPlayback();
        ui.textbookCustomMode = true;
        ui.textbookLessonIdx = null;
        render();
        break;
      }
      case 'tb-toggle-zhuyin': {
        ui.textbookShowZhuyin = !ui.textbookShowZhuyin;
        render();
        break;
      }
      case 'tb-inspect-char': {
        const ch = btn.dataset.char;
        if (!ch) break;
        ui.textbookPlaySession++;
        speakMandarin(ch, { rate: 0.85 });
        const entry = getHanziByTradChar(ch);
        if (entry) {
          showToast(`${entry.trad} (${entry.zhuyin}) — ${entry.korHunEum} · ${entry.meaning}`);
        } else {
          showToast(`${ch} 발음 재생`);
        }
        break;
      }
      case 'tb-speak-line': {
        ui.textbookPlaySession++;
        const text = btn.dataset.text;
        if (text) speakMandarin(text, { rate: 0.85 });
        break;
      }
      case 'tb-speak-line-slow': {
        ui.textbookPlaySession++;
        const text = btn.dataset.text;
        if (text) speakMandarin(text, { rate: 0.62 });
        break;
      }
      case 'tb-play-passage': {
        const gradeLessons = getTextbookGradeLessons(ui.textbookPub, ui.textbookGrade);
        const lesson = ui.textbookLessonIdx !== null ? gradeLessons[ui.textbookLessonIdx] : null;
        if (!lesson) break;
        const passage = getOrBuildLessonPassage(ui.textbookPub, ui.textbookGrade, ui.textbookLessonIdx, lesson);
        stopAllPlayback();
        const mySess = ++ui.textbookPlaySession;
        showToast(`▶️ 단원 본문 ${passage.lines.length}문장을 연속 낭독합니다`);
        (async () => {
          for (const line of passage.lines) {
            if (mySess !== ui.textbookPlaySession) return;
            await speakMandarinAsync(line.zh, { rate: 0.84 });
            if (mySess !== ui.textbookPlaySession) return;
            await new Promise((r) => setTimeout(r, 480));
          }
        })();
        break;
      }
      case 'tb-save-custom': {
        const titleEl = document.getElementById('customPassageTitle');
        const textEl = document.getElementById('customPassageText');
        const rawText = String(textEl?.value || '').trim();
        if (!rawText) {
          showToast('📝 번체 중국어 본문을 먼저 입력해 주세요.');
          break;
        }
        const title = String(titleEl?.value || '').trim() || `내 본문 ${new Date().toLocaleDateString('ko-KR')}`;
        const list = loadCustomPassages();
        const newItem = { id: `cp_${Date.now()}`, title, text: rawText };
        list.unshift(newItem);
        saveCustomPassages(list.slice(0, 30));
        ui.textbookCustomActiveId = newItem.id;
        showToast('✨ 자동 주음부호가 적용되어 저장되었습니다!');
        render();
        break;
      }
      case 'tb-select-custom': {
        ui.textbookPlaySession++;
        stopAllPlayback();
        ui.textbookCustomActiveId = btn.dataset.id || null;
        render();
        break;
      }
      case 'tb-delete-custom': {
        const delId = btn.dataset.id;
        const list = loadCustomPassages().filter((p) => p.id !== delId);
        saveCustomPassages(list);
        ui.textbookCustomActiveId = list[0]?.id || null;
        showToast('🗑️ 저장된 본문을 삭제했습니다.');
        render();
        break;
      }
      case 'tb-play-custom-all': {
        const saved = loadCustomPassages();
        const active = saved.find((p) => p.id === ui.textbookCustomActiveId) || saved[0];
        if (!active) break;
        const sentences = splitChineseSentences(active.text);
        stopAllPlayback();
        const mySess = ++ui.textbookPlaySession;
        showToast(`▶️ 내 본문 ${sentences.length}문장을 연속 낭독합니다`);
        (async () => {
          for (const line of sentences) {
            if (mySess !== ui.textbookPlaySession) return;
            await speakMandarinAsync(line, { rate: 0.84 });
            if (mySess !== ui.textbookPlaySession) return;
            await new Promise((r) => setTimeout(r, 480));
          }
        })();
        break;
      }
      case 'tb-grade': {
        ui.textbookPlaySession++;
        stopAllPlayback();
        ui.textbookGrade = Number(btn.dataset.grade) || 1;
        ui.textbookLessonIdx = null;
        render();
        break;
      }
      case 'tb-open-lesson': {
        ui.textbookPlaySession++;
        stopAllPlayback();
        ui.textbookLessonIdx = Number(btn.dataset.idx);
        ui.textbookLessonTab = 'passage';
        render();
        document.getElementById('mainContent').scrollTop = 0;
        break;
      }
      case 'tb-lesson-tab': {
        ui.textbookPlaySession++;
        stopAllPlayback();
        ui.textbookLessonTab = btn.dataset.tab || 'passage';
        render();
        break;
      }
      case 'tb-back-list': {
        ui.textbookPlaySession++;
        stopAllPlayback();
        ui.textbookLessonIdx = null;
        render();
        break;
      }
      case 'tb-speak-word': {
        ui.textbookPlaySession++;
        const word = btn.dataset.word;
        if (word) speakMandarin(word, { rate: 0.84 });
        break;
      }
      case 'tb-play-all-words': {
        const gradeLessons = getTextbookGradeLessons(ui.textbookPub, ui.textbookGrade);
        const lesson = ui.textbookLessonIdx !== null ? gradeLessons[ui.textbookLessonIdx] : null;
        if (!lesson) break;
        stopAllPlayback();
        const mySess = ++ui.textbookPlaySession;
        showToast(`🔊 이 과의 어휘 ${lesson.c.length}개를 차례로 읽어드립니다`);
        (async () => {
          for (const [ch, _zy, word] of lesson.c) {
            if (mySess !== ui.textbookPlaySession) return;
            await speakMandarinAsync(word || ch, { rate: 0.84 });
            if (mySess !== ui.textbookPlaySession) return;
            await new Promise((r) => setTimeout(r, 420));
          }
        })();
        break;
      }
      case 'tb-trace-lesson':
      case 'tb-shuffle-lesson':
      case 'tb-trace-char': {
        ui.textbookPlaySession++;
        const gradeLessons = getTextbookGradeLessons(ui.textbookPub, ui.textbookGrade);
        const lesson = ui.textbookLessonIdx !== null ? gradeLessons[ui.textbookLessonIdx] : null;
        if (!lesson) break;
        const ids = lesson.c
          .map(([ch]) => getHanziByTradChar(ch)?.id)
          .filter((id) => typeof id === 'number');
        if (!ids.length) break;

        const isShuffle = action === 'tb-shuffle-lesson';
        const deck = isShuffle ? [...ids].sort(() => Math.random() - 0.5) : ids;
        const focusId = action === 'tb-trace-char' ? Number(btn.dataset.id) : deck[0];
        const pos = Math.max(0, deck.indexOf(focusId));

        const pubShort = (TEXTBOOK_PUBLISHERS.find((p) => p.id === ui.textbookPub) || TEXTBOOK_PUBLISHERS[0]).short;
        ui.traceReturnContext = {
          tab: 'hanzi',
          mode: 'textbook',
          label: `← ${pubShort} ${ui.textbookGrade}학년 ${ui.textbookLessonIdx + 1}과`
        };
        ui.hanziDeckIds = deck;
        ui.hanziDeckPos = pos;
        ui.hanziShuffled = isShuffle;
        ui.hanziBlindTest = isShuffle;
        ui.hanziRevealed = false;
        ui.hanziMode = 'trace';
        const firstH = getHanziById(deck[pos]);
        if (firstH) speakMandarin(firstH.trad, { rate: 0.85 });
        render();
        break;
      }

      // === 기초 한자 바둑판 -> 상·하 50:50 따라쓰기 & 셔플 액션 ===
      case 'hanzi-mode': {
        ui.hanziMode = btn.dataset.mode;
        if (ui.hanziMode === 'spellquiz') {
          ui.spellQuiz = buildSpellQuiz(getFilteredHanziList());
        }
        render();
        break;
      }
      case 'hanzi-lv': {
        ui.hanziLevelFilter = btn.dataset.lv;
        ui.hanziGridPage = 0;
        ui.hanziDeckIds = [];
        ui.spellQuiz = null;
        render();
        break;
      }
      case 'hanzi-init': {
        ui.hanziInitialFilter = btn.dataset.init;
        ui.hanziGridPage = 0;
        ui.hanziDeckIds = [];
        ui.spellQuiz = null;
        render();
        break;
      }
      case 'hanzi-grid-page': {
        ui.hanziGridPage = Number(btn.dataset.page);
        render();
        document.getElementById('mainContent').scrollTop = 0;
        break;
      }
      case 'select-hanzi-tile': {
        const id = Number(btn.dataset.id);
        ui.traceReturnContext = null;
        syncHanziDeck({ shuffle: false, focusId: id });
        ui.hanziMode = 'trace';
        const target = getHanziById(id);
        if (target) speakMandarin(target.trad, { rate: 0.85 });
        render();
        break;
      }
      case 'start-hanzi-seq': {
        syncHanziDeck({ shuffle: false });
        ui.hanziBlindTest = false;
        ui.hanziMode = 'trace';
        render();
        break;
      }
      case 'start-hanzi-shuffle': {
        syncHanziDeck({ shuffle: true });
        ui.hanziMode = 'trace';
        showToast(`🔀 ${ui.hanziDeckIds.length}자를 무작위로 섞었습니다! 테스트해보세요.`);
        render();
        break;
      }
      case 'hanzi-back-grid': {
        stopAllPlayback();
        const ret = ui.traceReturnContext;
        ui.traceReturnContext = null;
        if (ret && ret.tab === 'dict') {
          ui.activeTab = 'dict';
          render();
          break;
        }
        if (ret && ret.mode === 'textbook') {
          ui.activeTab = 'hanzi';
          ui.hanziMode = 'textbook';
          render();
          break;
        }
        const curId = ui.hanziDeckIds[ui.hanziDeckPos];
        const list = getFilteredHanziList();
        const posInList = list.findIndex((h) => h.id === curId);
        if (posInList >= 0) {
          ui.hanziGridPage = Math.floor(posInList / HANZI_PAGE_SIZE);
        }
        ui.hanziMode = 'grid';
        render();
        break;
      }
      case 'hanzi-toggle-shuffle': {
        const curId = ui.hanziDeckIds[ui.hanziDeckPos];
        syncHanziDeck({ shuffle: !ui.hanziShuffled, focusId: ui.hanziShuffled ? curId : null });
        showToast(ui.hanziShuffled ? '🔀 무작위 셔플 모드 ON!' : '🔢 번호 순서대로 외우기 모드 ON!');
        render();
        break;
      }
      case 'hanzi-reshuffle': {
        syncHanziDeck({ shuffle: true });
        ui.writeStreak = 0;
        showToast('🔄 한자 순서를 새로 무작위 셔플했습니다!');
        render();
        break;
      }
      case 'hanzi-toggle-audiofirst': {
        if (ui.hanziAudioFirstStage === null) {
          ui.hanziAudioFirstStage = 0;
          ui.hanziRevealed = false;
          const cur = getHanziById(ui.hanziDeckIds[ui.hanziDeckPos]);
          if (cur) speakMandarin(cur.trad, { rate: 0.85 });
          showToast('🎧 소리선행 ON: 소리를 먼저 듣고 → 주음 → 한자 순으로 떠올려보세요!');
        } else {
          ui.hanziAudioFirstStage = null;
          showToast('👁️ 기본 보기 모드로 전환했습니다.');
        }
        render();
        break;
      }
      case 'hanzi-advance-audiofirst': {
        if (ui.hanziAudioFirstStage !== null && ui.hanziAudioFirstStage < 2) {
          ui.hanziAudioFirstStage++;
          render();
        }
        break;
      }
      case 'hanzi-toggle-blind': {
        ui.hanziBlindTest = !ui.hanziBlindTest;
        ui.hanziRevealed = false;
        showToast(
          ui.hanziBlindTest
            ? '📝 백지 테스트 ON: 주음과 뜻만 보고 한자를 직접 써보세요!'
            : '👁️ 밑그림 ON: 약한 모양을 보며 획 순서대로 따라 쓰세요'
        );
        render();
        break;
      }
      case 'hanzi-prev': {
        ui.hanziDeckPos = (ui.hanziDeckPos - 1 + ui.hanziDeckIds.length) % ui.hanziDeckIds.length;
        ui.hanziRevealed = false;
        if (ui.hanziAudioFirstStage !== null) ui.hanziAudioFirstStage = 0;
        render();
        const cur = getHanziById(ui.hanziDeckIds[ui.hanziDeckPos]);
        if (cur && (!ui.hanziBlindTest || ui.hanziAudioFirstStage !== null)) {
          speakMandarin(cur.trad, { rate: 0.85 });
        }
        break;
      }
      case 'hanzi-next': {
        ui.hanziDeckPos = (ui.hanziDeckPos + 1) % ui.hanziDeckIds.length;
        ui.hanziRevealed = false;
        if (ui.hanziAudioFirstStage !== null) ui.hanziAudioFirstStage = 0;
        render();
        const cur = getHanziById(ui.hanziDeckIds[ui.hanziDeckPos]);
        if (cur && (!ui.hanziBlindTest || ui.hanziAudioFirstStage !== null)) {
          speakMandarin(cur.trad, { rate: 0.85 });
        }
        break;
      }
      case 'hanzi-master-next': {
        const id = Number(btn.dataset.id);
        const wasKnown = appState.hanziStatus[id] === 'known';
        appState.hanziStatus[id] = 'known';
        markStudiedToday(`hz:${id}`);
        persistState();
        const knownNow = getKnownHanziCount();
        if (!wasKnown) {
          showToast(`🎯 암기 완료! 누적 ${knownNow}자 / 목표 ${appState.targetGoal}자`);
        }
        ui.hanziDeckPos = (ui.hanziDeckPos + 1) % ui.hanziDeckIds.length;
        ui.hanziRevealed = false;
        if (ui.hanziAudioFirstStage !== null) ui.hanziAudioFirstStage = 0;
        render();
        const cur = getHanziById(ui.hanziDeckIds[ui.hanziDeckPos]);
        if (cur && (!ui.hanziBlindTest || ui.hanziAudioFirstStage !== null)) {
          speakMandarin(cur.trad, { rate: 0.85 });
        }
        break;
      }

      // === 쓰기 패드 & 상형·레고 마인드맵 도구 버튼 ===
      case 'open-etymology-modal': {
        openEtymologyModal(Number(btn.dataset.id));
        break;
      }
      case 'etym-jump-hanzi': {
        const targetId = Number(btn.dataset.id);
        document.getElementById('etymologyModal').classList.add('hidden');
        ui.hanziLevelFilter = 'all';
        ui.hanziInitialFilter = 'all';
        syncHanziDeck({ shuffle: false, focusId: targetId });
        ui.hanziMode = 'trace';
        ui.activeTab = 'hanzi';
        const targetItem = getHanziById(targetId);
        if (targetItem) speakMandarin(targetItem.trad, { rate: 0.85 });
        render();
        break;
      }
      case 'toggle-picto-overlay': {
        ui.showPictogramOverlay = !ui.showPictogramOverlay;
        if (activeTracePad) {
          activeTracePad.setOptions({ showPictogram: ui.showPictogramOverlay });
        }
        showToast(ui.showPictogramOverlay ? '🎨 상형그림 배경 겹쳐보기 ON!' : '상형그림 배경 숨김');
        render();
        break;
      }
      case 'open-pictogram-course': {
        ui.hanziLevelFilter = 'pictogram';
        ui.hanziInitialFilter = 'all';
        ui.hanziGridPage = 0;
        syncHanziDeck({ shuffle: false });
        ui.hanziMode = 'trace';
        ui.activeTab = 'hanzi';
        const firstItem = getHanziById(ui.hanziDeckIds[0]);
        if (firstItem) speakMandarin(firstItem.trad, { rate: 0.85 });
        showToast('🎨 뿌리 상형문자 그림 겹쳐쓰기 코스를 시작합니다!');
        render();
        break;
      }
      case 'preview-stroke-step': {
        const stepIdx = Number(btn.dataset.idx);
        if (activeTracePad) activeTracePad.previewStrokeAt(stepIdx);
        break;
      }
      case 'trace-demo': {
        if (activeTracePad) activeTracePad.playStrokeOrderDemo();
        break;
      }
      case 'trace-hint': {
        if (activeTracePad) activeTracePad.pulseCurrentStrokeHint();
        break;
      }
      case 'trace-clear': {
        if (activeTracePad) activeTracePad.reset();
        break;
      }

      // === 주음 조합 키보드 퀴즈 ===
      case 'spell-key': {
        if (!ui.spellQuiz || ui.spellQuiz.solved) return;
        if (ui.spellQuiz.currentInput.length < 4) {
          ui.spellQuiz.currentInput.push(btn.dataset.key);
          ui.spellQuiz.wrongAttempt = false;
          render();
        }
        break;
      }
      case 'spell-backspace': {
        if (!ui.spellQuiz || ui.spellQuiz.solved) return;
        ui.spellQuiz.currentInput.pop();
        ui.spellQuiz.wrongAttempt = false;
        render();
        break;
      }
      case 'check-spell-quiz': {
        if (!ui.spellQuiz) return;
        const given = ui.spellQuiz.currentInput.join('');
        const expected = ui.spellQuiz.expectedSeq.join('');
        if (given === expected) {
          ui.spellQuiz.solved = true;
          appState.hanziStatus[ui.spellQuiz.target.id] = 'known';
          markStudiedToday(`hz:${ui.spellQuiz.target.id}`);
          persistState();
          speakMandarin(ui.spellQuiz.target.trad, { rate: 0.85 });
          showToast(`🎉 정답! '${ui.spellQuiz.target.trad}' 암기 한자 수에 반영되었습니다.`);
        } else {
          ui.spellQuiz.wrongAttempt = true;
        }
        render();
        break;
      }
      case 'next-spell-quiz': {
        ui.spellQuiz = buildSpellQuiz(getFilteredHanziList());
        render();
        break;
      }

      // === 🔍 옥편·검색 탭 액션 (방안 A + 방안 B) ===
      case 'dict-mode': {
        ui.dictMode = btn.dataset.mode;
        render();
        break;
      }
      case 'dict-toggle-keypad': {
        ui.showZhuyinKeypad = !ui.showZhuyinKeypad;
        render();
        break;
      }
      case 'dict-key': {
        const k = btn.dataset.key;
        if (k === '˙') {
          ui.dictQuery = '˙' + ui.dictQuery.replace(/˙/g, '');
        } else {
          ui.dictQuery += k;
        }
        const inp = document.getElementById('dictSearchInput');
        if (inp) inp.value = ui.dictQuery;
        const box = document.getElementById('dictResultsContainer');
        if (box) box.innerHTML = renderDictResultsHtml(ui.dictQuery);
        break;
      }
      case 'dict-backspace': {
        const arr = Array.from(ui.dictQuery);
        arr.pop();
        ui.dictQuery = arr.join('');
        const inp = document.getElementById('dictSearchInput');
        if (inp) inp.value = ui.dictQuery;
        const box = document.getElementById('dictResultsContainer');
        if (box) box.innerHTML = renderDictResultsHtml(ui.dictQuery);
        break;
      }
      case 'dict-clear-query': {
        ui.dictQuery = '';
        const inp = document.getElementById('dictSearchInput');
        if (inp) {
          inp.value = '';
          inp.focus();
        }
        const box = document.getElementById('dictResultsContainer');
        if (box) box.innerHTML = renderDictResultsHtml('');
        break;
      }
      case 'dict-quick-sample': {
        ui.dictQuery = btn.dataset.q;
        render();
        break;
      }
      case 'hw-scope': {
        ui.hwScope = btn.dataset.scope;
        refreshHwRecognition();
        render();
        break;
      }
      case 'hw-undo': {
        ui.hwStrokes.pop();
        refreshHwRecognition();
        render();
        break;
      }
      case 'hw-clear': {
        ui.hwStrokes = [];
        ui.hwCandidates = [];
        ui.hwPickedChar = '';
        render();
        break;
      }
      case 'pick-hw-cand': {
        ui.hwPickedChar = btn.dataset.char;
        const symCheck = getSymbolInfo(ui.hwPickedChar);
        if (symCheck) {
          speakMandarin(ui.hwPickedChar, { rate: 0.85, isIsolatedSymbol: true });
        } else {
          speakMandarin(ui.hwPickedChar, { rate: 0.85 });
        }
        const box = document.getElementById('dictResultsContainer');
        if (box) box.innerHTML = renderDictResultsHtml(ui.hwPickedChar);
        document.querySelectorAll('.hw-cand-btn').forEach((b) => {
          b.classList.toggle('picked', b.dataset.char === ui.hwPickedChar);
        });
        break;
      }
      case 'dict-jump-trace': {
        const id = Number(btn.dataset.id);
        ui.hanziLevelFilter = 'all';
        ui.hanziInitialFilter = 'all';
        syncHanziDeck({ shuffle: false, focusId: id });
        ui.hanziMode = 'trace';
        ui.activeTab = 'hanzi';
        const target = getHanziById(id);
        if (target) speakMandarin(target.trad, { rate: 0.85 });
        render();
        break;
      }

      // === 🎧 실전 문장(청크) 섀도잉 & 발음 코치 ===
      case 'open-chunk-coach': {
        ui.coachCategory = 'chunk';
        ui.activeTab = 'coach';
        if (!ui.chunkDeckIds.length) syncChunkDeck({ shuffle: false });
        ui.chunkStage = ui.chunkAudioFirst ? 0 : 2;
        const cur = getCurrentChunk();
        speakMandarin(cur.trad, { rate: 0.85 });
        render();
        break;
      }
      case 'chunk-cat': {
        stopAllPlayback();
        ui.pingPongPhase = 'idle';
        ui.chunkCatFilter = btn.dataset.cat;
        syncChunkDeck({ shuffle: ui.chunkShuffled });
        const cur = getCurrentChunk();
        speakMandarin(cur.trad, { rate: 0.85 });
        render();
        break;
      }
      case 'chunk-toggle-goal': {
        stopAllPlayback();
        ui.pingPongPhase = 'idle';
        ui.chunkGoalOnly = !ui.chunkGoalOnly;
        syncChunkDeck({ shuffle: ui.chunkShuffled });
        showToast(
          ui.chunkGoalOnly
            ? `🔓 내 목표(${appState.targetGoal}자) 범위의 실전 문장만 모았습니다!`
            : '🌏 전체 100개 대만 실전 문장을 표시합니다.'
        );
        render();
        break;
      }
      case 'chunk-toggle-audiofirst': {
        ui.chunkAudioFirst = !ui.chunkAudioFirst;
        ui.chunkStage = ui.chunkAudioFirst ? 0 : 2;
        showToast(
          ui.chunkAudioFirst
            ? '👂 3단계 소리선행 모드 ON (소리 → 주음 → 한자)'
            : '👁️ 한눈에 보기 모드 ON'
        );
        render();
        break;
      }
      case 'chunk-toggle-shuffle': {
        const cur = getCurrentChunk();
        syncChunkDeck({ shuffle: !ui.chunkShuffled, focusId: ui.chunkShuffled ? cur.id : null });
        showToast(ui.chunkShuffled ? '🔀 실전 문장 순서를 무작위로 섞었습니다!' : '🔢 기본 순서로 전환했습니다.');
        render();
        break;
      }
      case 'chunk-set-stage': {
        ui.chunkStage = Number(btn.dataset.stage || 0);
        if (ui.chunkStage === 0) {
          speakMandarin(getCurrentChunk().trad, { rate: 0.85 });
        }
        render();
        break;
      }
      case 'chunk-next-stage': {
        if (ui.chunkStage < 2) {
          ui.chunkStage++;
          if (ui.chunkStage === 1) {
            speakMandarin(getCurrentChunk().trad, { rate: 0.78 });
          }
          render();
        }
        break;
      }
      case 'chunk-prev': {
        stopAllPlayback();
        ui.pingPongPhase = 'idle';
        if (!ui.chunkDeckIds.length) syncChunkDeck({ shuffle: ui.chunkShuffled });
        ui.chunkDeckPos = (ui.chunkDeckPos - 1 + ui.chunkDeckIds.length) % ui.chunkDeckIds.length;
        ui.chunkStage = ui.chunkAudioFirst ? 0 : 2;
        ui.lastRecording = null;
        ui.lastDiagnosis = null;
        ui.livePitchPoints = [];
        const prevChunk = getCurrentChunk();
        speakMandarin(prevChunk.trad, { rate: 0.85 });
        render();
        break;
      }
      case 'chunk-next': {
        stopAllPlayback();
        ui.pingPongPhase = 'idle';
        if (!ui.chunkDeckIds.length) syncChunkDeck({ shuffle: ui.chunkShuffled });
        ui.chunkDeckPos = (ui.chunkDeckPos + 1) % ui.chunkDeckIds.length;
        ui.chunkStage = ui.chunkAudioFirst ? 0 : 2;
        ui.lastRecording = null;
        ui.lastDiagnosis = null;
        ui.livePitchPoints = [];
        const nextChunk = getCurrentChunk();
        speakMandarin(nextChunk.trad, { rate: 0.85 });
        render();
        break;
      }
      case 'chunk-master-next': {
        stopAllPlayback();
        ui.pingPongPhase = 'idle';
        const cid = Number(btn.dataset.id);
        if (!Array.isArray(appState.masteredChunks)) appState.masteredChunks = [];
        if (!appState.masteredChunks.includes(cid)) {
          appState.masteredChunks.push(cid);
        }
        markStudiedToday(`chunk:${cid}`);
        persistState();
        showToast(`🎉 문장 체화 완료! (${appState.masteredChunks.length}/${TAIWAN_CHUNKS.length}문장)`);
        if (!ui.chunkDeckIds.length) syncChunkDeck({ shuffle: ui.chunkShuffled });
        ui.chunkDeckPos = (ui.chunkDeckPos + 1) % ui.chunkDeckIds.length;
        ui.chunkStage = ui.chunkAudioFirst ? 0 : 2;
        ui.lastRecording = null;
        ui.lastDiagnosis = null;
        ui.livePitchPoints = [];
        const nextChunk = getCurrentChunk();
        speakMandarin(nextChunk.trad, { rate: 0.85 });
        render();
        break;
      }
      case 'chunk-token-tap': {
        const hid = Number(btn.dataset.hid || 0);
        const ch = btn.dataset.char || '';
        if (ch) speakMandarin(ch, { rate: 0.82 });
        if (hid > 0 && getHanziById(hid)) {
          openEtymologyModal(hid);
        } else if (ch) {
          ui.dictMode = 'type';
          ui.dictQuery = ch;
          ui.activeTab = 'dict';
          render();
        }
        break;
      }
      case 'toggle-auto-pingpong': {
        ui.autoPingPong = !ui.autoPingPong;
        showToast(
          ui.autoPingPong
            ? '⚡ 녹음 종료 즉시 [원어민 ➔ 내 목소리]가 자동으로 교차 재생됩니다!'
            : '수동 재생 모드로 변경했습니다.'
        );
        render();
        break;
      }
      case 'replay-pingpong': {
        runPingPongForCurrentTarget();
        break;
      }
      case 'coach-this-hanzi': {
        stopAllPlayback();
        const id = Number(btn.dataset.id);
        const all = getAllHanzi();
        const idx = all.findIndex((h) => h.id === id);
        ui.coachCategory = 'hanzi';
        ui.coachIndex = idx >= 0 ? idx : 0;
        ui.lastRecording = null;
        ui.lastDiagnosis = null;
        ui.activeTab = 'coach';
        render();
        break;
      }
      case 'coach-cat': {
        stopAllPlayback();
        ui.pingPongPhase = 'idle';
        ui.coachCategory = btn.dataset.cat;
        ui.coachIndex = 0;
        ui.lastRecording = null;
        ui.lastDiagnosis = null;
        ui.livePitchPoints = [];
        if (ui.coachCategory === 'chunk') {
          if (!ui.chunkDeckIds.length) syncChunkDeck({ shuffle: ui.chunkShuffled });
          speakMandarin(getCurrentChunk().trad, { rate: 0.85 });
        }
        render();
        break;
      }
      case 'coach-prev': {
        stopAllPlayback();
        ui.pingPongPhase = 'idle';
        const t = getCurrentCoachTarget();
        ui.coachIndex = (ui.coachIndex - 1 + t.total) % t.total;
        ui.lastRecording = null;
        ui.lastDiagnosis = null;
        ui.livePitchPoints = [];
        render();
        break;
      }
      case 'coach-next': {
        stopAllPlayback();
        ui.pingPongPhase = 'idle';
        const t = getCurrentCoachTarget();
        ui.coachIndex = (ui.coachIndex + 1) % t.total;
        ui.lastRecording = null;
        ui.lastDiagnosis = null;
        ui.livePitchPoints = [];
        render();
        break;
      }
      case 'toggle-record': {
        handleToggleRecording();
        break;
      }
      case 'play-my-audio': {
        stopAllPlayback();
        ui.pingPongPhase = 'idle';
        if (ui.lastRecording?.audioUrl) {
          playAudioUrlAsync(ui.lastRecording.audioUrl);
        }
        break;
      }
      case 'run-demo-coach': {
        const target = getCurrentCoachTarget();
        ui.lastDiagnosis = buildSimulatedCoachFeedback({
          targetLabel: target.displayMain,
          targetZhuyin: target.zhuyin
        });
        render();
        break;
      }
      case 'export-backup': {
        const blob = new Blob([JSON.stringify(appState, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `zhuyin-hanzi-backup-${getTodayStr()}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('💾 학습 백업 파일이 다운로드되었습니다.');
        break;
      }
      case 'reset-progress': {
        if (confirm('암기한 주음부호 및 한자 기록을 모두 초기화할까요?')) {
          localStorage.removeItem(STORAGE_STATE_KEY);
          window.location.reload();
        }
        break;
      }
      case 'open-install-guide': {
        document.getElementById('settingsModal')?.classList.add('hidden');
        openInstallGuideModal(btn.dataset.os || null);
        break;
      }
      case 'switch-guide-os': {
        openInstallGuideModal(btn.dataset.os || 'ios');
        break;
      }
      case 'dismiss-install-banner': {
        hideInstallBanner(true);
        break;
      }
      case 'trigger-pwa-install': {
        triggerNativeInstallPrompt();
        break;
      }
      case 'open-android-chrome': {
        openExternalChromeOnAndroid();
        break;
      }
    }
  });
}

function syncAudioHeaderButtons() {
  const prefs = getAudioPrefs();
  const genderBtn = document.getElementById('btnToggleVoiceGender');
  const speedBtn = document.getElementById('btnToggleSpeechSpeed');
  if (genderBtn) {
    const isMale = prefs.gender === 'male';
    genderBtn.textContent = isMale ? '👨 남' : '👩 여';
    genderBtn.classList.toggle('male', isMale);
  }
  if (speedBtn) {
    const labelMap = { normal: '🔊 보통', slow: '🐢 느림', xslow: '🐌 초느림' };
    speedBtn.textContent = labelMap[prefs.speed] || '🔊 보통';
    speedBtn.classList.toggle('slow', prefs.speed !== 'normal');
  }
}

async function init() {
  registerChunkAudioMap(TAIWAN_CHUNKS);
  registerExtraAudioMap(TEXTBOOK_AUDIO_MAP);
  buildDictionaryIndex(getAllHanzi());
  preloadHandwritingModel();
  syncDeviceLayoutMode();
  let resizeTimer = null;
  const handleViewportChange = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => syncDeviceLayoutMode(), 80);
  };
  window.addEventListener('resize', handleViewportChange, { passive: true });
  window.addEventListener('orientationchange', handleViewportChange, { passive: true });

  document.getElementById('btnToggleVoiceGender')?.addEventListener('click', () => {
    const cur = getAudioPrefs();
    const next = setVoiceGender(cur.gender === 'male' ? 'female' : 'male');
    syncAudioHeaderButtons();
    speakMandarin('好', { rate: 0.85 });
    showToast(
      next.gender === 'male'
        ? '👨 대만 남자 원어민 AI 음성으로 전환되었습니다'
        : '👩 대만 여자 원어민 AI 음성으로 전환되었습니다'
    );
  });

  document.getElementById('btnToggleSpeechSpeed')?.addEventListener('click', () => {
    const next = cycleSpeechSpeed();
    syncAudioHeaderButtons();
    const msgMap = {
      normal: '🔊 기본 또렷한 속도로 재생합니다',
      slow: '🐢 천천히(0.82배) 속도로 재생합니다',
      xslow: '🐌 아주 천천히(0.68배) 속도로 재생합니다'
    };
    showToast(msgMap[next.speed] || msgMap.normal);
  });

  // 프린트물 카메라/사진첩 파일 선택 이벤트 (로컬 압축 후 미리보기)
  document.body.addEventListener('change', async (e) => {
    const inp = e.target;
    if (!inp || (inp.id !== 'wsCameraInput' && inp.id !== 'wsGalleryInput')) return;
    const file = inp.files && inp.files[0];
    if (!file) return;
    try {
      showToast('📷 사진을 불러오는 중...');
      const dataUrl = await processImageToDataUrl(file, { rotateDeg: 0, maxSide: 1600, quality: 0.82 });
      ui.wsDraftImage = dataUrl;
      render();
    } catch (err) {
      showToast(`⚠️ 사진 불러오기 실패: ${err.message}`);
    }
  });

  setupEvents();
  syncAudioHeaderButtons();
  syncInstallHeaderButton();
  ui.worksheets = await listWorksheets();
  render();
  setTimeout(() => renderInstallBannerIfNeeded(), 900);
  await checkServerGeminiStatus();
  try {
    const stRes = await fetch('/api/status', { cache: 'no-store' });
    if (stRes.ok) {
      const stData = await stRes.json();
      setServerTtsAvailable(Boolean(stData?.hasTtsApiKey));
    }
  } catch {}
  updateHeaderSummary();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  }
}

init();
