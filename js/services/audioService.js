// 원어민 발음 재생(Web Speech TTS), 원어민↔내 목소리 자동 교차 재생(Ping-Pong A/B),
// 및 무AI 실시간 성조 음높이(F0 Pitch Contour) 추출 서비스

const ZHUYIN_TTS_FALLBACK_CHAR = {
  'ㄅ': '玻',
  'ㄆ': '坡',
  'ㄇ': '摸',
  'ㄈ': '佛',
  'ㄉ': '得',
  'ㄊ': '特',
  'ㄋ': '訥',
  'ㄌ': '勒',
  'ㄍ': '哥',
  'ㄎ': '科',
  'ㄏ': '喝',
  'ㄐ': '基',
  'ㄑ': '欺',
  'ㄒ': '希',
  'ㄓ': '知',
  'ㄔ': '蚩',
  'ㄕ': '詩',
  'ㄖ': '日',
  'ㄗ': '資',
  'ㄘ': '雌',
  'ㄙ': '思',
  'ㄧ': '衣',
  'ㄨ': '屋',
  'ㄩ': '迂',
  'ㄚ': '啊',
  'ㄛ': '喔',
  'ㄜ': '痾',
  'ㄝ': '耶',
  'ㄞ': '哀',
  'ㄟ': '欸',
  'ㄠ': '熬',
  'ㄡ': '歐',
  'ㄢ': '安',
  'ㄣ': '恩',
  'ㄤ': '骯',
  'ㄥ': '鞥',
  'ㄦ': '兒'
};

let cachedVoice = null;
let activeUserAudio = null;
let activeNativeAudio = null;
let pingPongSessionId = 0;

const AUDIO_PREFS_KEY = 'bopomofo_hanzi_audio_prefs_v1';
const SPEED_RATE_MAP = {
  normal: 1.0,
  slow: 0.82,
  xslow: 0.68
};
const chunkAudioIdMap = new Map();
const extraAudioIdMap = new Map();
const missingAudioUrls = new Set();
const dynamicTtsBlobCache = new Map();
let serverTtsAvailable = false;

export function setServerTtsAvailable(flag) {
  serverTtsAvailable = Boolean(flag);
}

async function fetchDynamicServerTtsUrl(text) {
  if (!serverTtsAvailable) return null;
  const clean = String(text || '').trim();
  if (!clean || clean.length > 300) return null;
  const g = audioPrefs.gender === 'male' ? 'm' : 'f';
  const cacheKey = `${g}:${clean}`;
  if (dynamicTtsBlobCache.has(cacheKey)) {
    return dynamicTtsBlobCache.get(cacheKey);
  }
  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: clean,
        gender: audioPrefs.gender === 'male' ? 'male' : 'female',
        rate: 0.84
      })
    });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob || blob.size < 300) return null;
    const url = URL.createObjectURL(blob);
    dynamicTtsBlobCache.set(cacheKey, url);
    return url;
  } catch {
    return null;
  }
}

function loadAudioPrefs() {
  try {
    const raw = localStorage.getItem(AUDIO_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        gender: parsed.gender === 'male' ? 'male' : 'female',
        speed: SPEED_RATE_MAP[parsed.speed] ? parsed.speed : 'normal'
      };
    }
  } catch {}
  return { gender: 'female', speed: 'normal' };
}

let audioPrefs = loadAudioPrefs();

function saveAudioPrefs() {
  try {
    localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify(audioPrefs));
  } catch {}
}

export function getAudioPrefs() {
  return { ...audioPrefs };
}

export function setVoiceGender(gender) {
  audioPrefs.gender = gender === 'male' ? 'male' : 'female';
  saveAudioPrefs();
  return getAudioPrefs();
}

export function setSpeechSpeed(speed) {
  audioPrefs.speed = SPEED_RATE_MAP[speed] ? speed : 'normal';
  saveAudioPrefs();
  return getAudioPrefs();
}

export function cycleSpeechSpeed() {
  const order = ['normal', 'slow', 'xslow'];
  const next = order[(order.indexOf(audioPrefs.speed) + 1) % order.length];
  return setSpeechSpeed(next);
}

export function registerChunkAudioMap(chunks = []) {
  chunkAudioIdMap.clear();
  for (const c of chunks) {
    if (c && c.trad && c.id) {
      chunkAudioIdMap.set(String(c.trad).trim(), String(c.id));
    }
  }
}

export function registerExtraAudioMap(mapObj = {}) {
  extraAudioIdMap.clear();
  for (const [text, aid] of Object.entries(mapObj || {})) {
    if (text && aid) {
      extraAudioIdMap.set(String(text).trim(), String(aid));
    }
  }
}

function resolveStaticAudioUrl(text) {
  const clean = String(text || '').trim();
  if (!clean) return null;
  const g = audioPrefs.gender === 'male' ? 'm' : 'f';

  // 1) 단일 글자(한자 2,592자 또는 주음부호 37자)
  const chars = Array.from(clean);
  if (chars.length === 1) {
    const cp = chars[0].codePointAt(0);
    const hex = cp.toString(16).padStart(4, '0');
    const qs = cp >= 0x3100 && cp <= 0x312f ? '?v=2' : '';
    const url = `./audio/${g}/u${hex}.mp3${qs}`;
    return missingAudioUrls.has(url) ? null : url;
  }

  // 2) 대만 교과서 1학년 본문 문장 & 핵심 어휘 AI MP3
  const extraId = extraAudioIdMap.get(clean);
  if (extraId) {
    const url = `./audio/${g}/${extraId}.mp3`;
    return missingAudioUrls.has(url) ? null : url;
  }

  // 3) 대만 실전 청크 100문장
  const chunkId = chunkAudioIdMap.get(clean);
  if (chunkId) {
    const url = `./audio/${g}/c_${chunkId}.mp3`;
    return missingAudioUrls.has(url) ? null : url;
  }

  return null;
}

function computeAudioPlaybackRate(requestedRate = 0.85) {
  const prefMult = SPEED_RATE_MAP[audioPrefs.speed] || 1.0;
  // '느리게' 버튼(rate <= 0.72) 클릭 시 추가로 더 천천히 재생
  const slowBtnMult = requestedRate <= 0.72 ? 0.78 : 1.0;
  return Math.max(0.55, Math.min(1.2, Number((prefMult * slowBtnMult).toFixed(2))));
}

function playStaticAudioClip(url, playbackRate = 1.0) {
  return new Promise((resolve) => {
    const audio = new Audio(url);
    audio.preload = 'auto';
    audio.playsInline = true;
    audio.preservesPitch = true;
    if ('webkitPreservesPitch' in audio) {
      audio.webkitPreservesPitch = true;
    }
    audio.playbackRate = playbackRate;
    activeNativeAudio = audio;

    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      if (activeNativeAudio === audio) activeNativeAudio = null;
      resolve(ok);
    };

    audio.onended = () => finish(true);
    audio.onerror = () => {
      finish(false);
    };
    setTimeout(() => finish(true), 12000);

    audio.play().catch(() => {
      finish(false);
    });
  });
}

const MALE_VOICE_HINT = /male|man|boy|eddy|reed|rocko|grandpa|yunjhe|yunxi|zhiwei|kangkang|daniel|男/i;
const FEMALE_VOICE_HINT = /female|woman|girl|meijia|shelley|sandy|flo|grandma|hsiaochen|hsiaoyu|tingting|女/i;

function selectMandarinVoice(gender = audioPrefs.gender) {
  if (!('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;

  const twVoices = voices.filter((v) => v.lang && v.lang.toLowerCase().includes('zh-tw'));
  const zhVoices = twVoices.length
    ? twVoices
    : voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith('zh'));

  if (!zhVoices.length) return null;

  const wantMale = gender === 'male';
  const picked =
    zhVoices.find((v) => (wantMale ? MALE_VOICE_HINT.test(v.name) : FEMALE_VOICE_HINT.test(v.name))) ||
    zhVoices.find((v) => v.localService) ||
    zhVoices[0];

  cachedVoice = picked || null;
  return cachedVoice;
}

if ('speechSynthesis' in window) {
  window.speechSynthesis.onvoiceschanged = () => {
    selectMandarinVoice(audioPrefs.gender);
  };
}

export function stopAllPlayback() {
  pingPongSessionId++;
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  if (activeNativeAudio) {
    try {
      activeNativeAudio.pause();
      activeNativeAudio.currentTime = 0;
    } catch {}
    activeNativeAudio = null;
  }
  if (activeUserAudio) {
    try {
      activeUserAudio.pause();
      activeUserAudio.currentTime = 0;
    } catch {}
    activeUserAudio = null;
  }
}

function speakWithWebSpeech(text, { rate = 0.85, isIsolatedSymbol = false } = {}) {
  if (!('speechSynthesis' in window)) {
    return { ok: false, reason: '이 브라우저는 음성 합성(TTS)을 지원하지 않습니다.' };
  }

  const voice = selectMandarinVoice(audioPrefs.gender);
  let utterText = text;
  if (isIsolatedSymbol && ZHUYIN_TTS_FALLBACK_CHAR[text]) {
    utterText = ZHUYIN_TTS_FALLBACK_CHAR[text];
  }

  const prefMult = SPEED_RATE_MAP[audioPrefs.speed] || 1.0;
  const effectiveRate = Math.max(0.45, Math.min(1.1, rate * prefMult));

  const utterance = new SpeechSynthesisUtterance(utterText);
  utterance.lang = voice ? voice.lang : 'zh-TW';
  if (voice) utterance.voice = voice;
  utterance.rate = effectiveRate;
  const hasNativeMale = voice && MALE_VOICE_HINT.test(voice.name);
  utterance.pitch = audioPrefs.gender === 'male' ? (hasNativeMale ? 1.0 : 0.78) : 1.0;

  window.speechSynthesis.speak(utterance);
  return { ok: true };
}

export function speakMandarin(text, { rate = 0.85, isIsolatedSymbol = false } = {}) {
  stopAllPlayback();

  const staticUrl = resolveStaticAudioUrl(text);
  if (staticUrl) {
    const playbackRate = computeAudioPlaybackRate(rate);
    playStaticAudioClip(staticUrl, playbackRate).then((played) => {
      if (!played) {
        speakWithWebSpeech(text, { rate, isIsolatedSymbol });
      }
    });
    return { ok: true, source: 'ai-mp3' };
  }

  if (serverTtsAvailable && !isIsolatedSymbol) {
    const mySess = pingPongSessionId;
    const playbackRate = computeAudioPlaybackRate(rate);
    fetchDynamicServerTtsUrl(text).then((blobUrl) => {
      if (mySess !== pingPongSessionId) return;
      if (blobUrl) {
        playStaticAudioClip(blobUrl, playbackRate).then((played) => {
          if (!played && mySess === pingPongSessionId) {
            speakWithWebSpeech(text, { rate, isIsolatedSymbol });
          }
        });
      } else {
        speakWithWebSpeech(text, { rate, isIsolatedSymbol });
      }
    });
    return { ok: true, source: 'server-tts' };
  }

  return speakWithWebSpeech(text, { rate, isIsolatedSymbol });
}

export async function speakMandarinAsync(text, { rate = 0.85, isIsolatedSymbol = false } = {}) {
  const staticUrl = resolveStaticAudioUrl(text);
  if (staticUrl) {
    const playbackRate = computeAudioPlaybackRate(rate);
    const played = await playStaticAudioClip(staticUrl, playbackRate);
    if (played) return { ok: true, source: 'ai-mp3' };
  }

  if (serverTtsAvailable && !isIsolatedSymbol) {
    const blobUrl = await fetchDynamicServerTtsUrl(text);
    if (blobUrl) {
      const playbackRate = computeAudioPlaybackRate(rate);
      const played = await playStaticAudioClip(blobUrl, playbackRate);
      if (played) return { ok: true, source: 'server-tts' };
    }
  }

  return new Promise((resolve) => {
    if (!('speechSynthesis' in window)) {
      resolve({ ok: false });
      return;
    }
    window.speechSynthesis.cancel();

    const voice = selectMandarinVoice(audioPrefs.gender);
    let utterText = text;
    if (isIsolatedSymbol && ZHUYIN_TTS_FALLBACK_CHAR[text]) {
      utterText = ZHUYIN_TTS_FALLBACK_CHAR[text];
    }

    let settled = false;
    const finish = (ok = true) => {
      if (settled) return;
      settled = true;
      resolve({ ok });
    };

    const prefMult = SPEED_RATE_MAP[audioPrefs.speed] || 1.0;
    const effectiveRate = Math.max(0.45, Math.min(1.1, rate * prefMult));

    const utterance = new SpeechSynthesisUtterance(utterText);
    utterance.lang = voice ? voice.lang : 'zh-TW';
    if (voice) utterance.voice = voice;
    utterance.rate = effectiveRate;
    const hasNativeMale = voice && MALE_VOICE_HINT.test(voice.name);
    utterance.pitch = audioPrefs.gender === 'male' ? (hasNativeMale ? 1.0 : 0.78) : 1.0;
    utterance.onend = () => finish(true);
    utterance.onerror = () => finish(false);

    const maxWaitMs = Math.max(1800, Math.round((utterText.length * 460) / Math.max(0.5, effectiveRate)) + 900);
    setTimeout(() => finish(true), maxWaitMs);

    window.speechSynthesis.speak(utterance);
  });
}

export function playAudioUrlAsync(audioUrl) {
  return new Promise((resolve) => {
    if (!audioUrl) {
      resolve(false);
      return;
    }
    if (activeUserAudio) {
      try {
        activeUserAudio.pause();
      } catch {}
    }
    const audio = new Audio(audioUrl);
    audio.playsInline = true;
    activeUserAudio = audio;

    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      if (activeUserAudio === audio) activeUserAudio = null;
      resolve(ok);
    };

    audio.onended = () => finish(true);
    audio.onerror = () => finish(false);
    setTimeout(() => finish(true), 9000);

    audio.play().catch(() => finish(false));
  });
}

/**
 * 원어민 발음 ➔ 짧은 호흡(320ms) ➔ 내 녹음 목소리를 자동으로 연속 교차 재생합니다.
 */
export async function playPingPongComparison(
  nativeText,
  userAudioUrl,
  { rate = 0.85, isIsolatedSymbol = false, onPhaseChange = null } = {}
) {
  stopAllPlayback();
  const mySession = ++pingPongSessionId;

  if (onPhaseChange) onPhaseChange('native');
  await speakMandarinAsync(nativeText, { rate, isIsolatedSymbol });
  if (mySession !== pingPongSessionId) return;

  await new Promise((r) => setTimeout(r, 320));
  if (mySession !== pingPongSessionId) return;

  if (userAudioUrl) {
    if (onPhaseChange) onPhaseChange('user');
    await playAudioUrlAsync(userAudioUrl);
  }
  if (mySession !== pingPongSessionId) return;

  if (onPhaseChange) onPhaseChange('idle');
}

/**
 * 무AI 자기상관(Normalized Autocorrelation) 기반 인간 음성 기본 주파수(F0 Hz) 추출
 * 남성(85~180Hz) · 여성(165~340Hz) 성조 억양 영역(75Hz ~ 430Hz)을 정밀 추적합니다.
 */
function detectPitchHz(floatBuf, sampleRate) {
  const n = floatBuf.length;
  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    sumSq += floatBuf[i] * floatBuf[i];
  }
  const rms = Math.sqrt(sumSq / n);
  // 무음 및 숨소리 구간 제거
  if (rms < 0.013) return null;

  const minLag = Math.max(2, Math.floor(sampleRate / 430));
  const maxLag = Math.min(Math.floor(n / 2), Math.floor(sampleRate / 75));

  let bestLag = -1;
  let bestCorr = 0;

  // 앞쪽 1024 샘플 윈도우에서 정규화 상관계수 계산
  const win = Math.min(1024, n - maxLag - 1);
  if (win < 128) return null;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let cross = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < win; i += 2) {
      const a = floatBuf[i];
      const b = floatBuf[i + lag];
      cross += a * b;
      normA += a * a;
      normB += b * b;
    }
    const denom = Math.sqrt(normA * normB);
    if (denom > 1e-8) {
      const corr = cross / denom;
      if (corr > bestCorr) {
        bestCorr = corr;
        bestLag = lag;
      }
    }
  }

  // 유성음(모음·성조 구간) 신뢰도 임계치
  if (bestCorr < 0.72 || bestLag <= 0) return null;
  const hz = sampleRate / bestLag;
  if (hz < 75 || hz > 430) return null;
  return hz;
}

/**
 * 화자의 고유 음역대(남/여/저음/고음)에 상관없이 성조 5도법(Chao 1~5단계)으로 정규화합니다.
 * 반환값: [{ x: 0..1, y: 10..90 }] (SVG y축 기준: 위쪽 14가 고음 5도, 아래쪽 86이 저음 1도)
 */
export function normalizePitchTraceToSvg(rawFrames) {
  if (!rawFrames || !rawFrames.length) return [];

  // 앞뒤 무음 트리밍 (실제 발화 시작~끝 구간만 화면 폭에 꽉 차게 매핑)
  let firstVoiced = rawFrames.findIndex((f) => f.hz !== null);
  let lastVoiced = -1;
  for (let i = rawFrames.length - 1; i >= 0; i--) {
    if (rawFrames[i].hz !== null) {
      lastVoiced = i;
      break;
    }
  }
  if (firstVoiced === -1 || lastVoiced < firstVoiced) return [];

  const trimmed = rawFrames.slice(
    Math.max(0, firstVoiced - 2),
    Math.min(rawFrames.length, lastVoiced + 3)
  );
  const voicedHz = trimmed.map((f) => f.hz).filter((v) => v !== null);
  if (voicedHz.length < 3) return [];

  const sorted = [...voicedHz].sort((a, b) => a - b);
  const medianHz = sorted[Math.floor(sorted.length / 2)] || 170;

  // 3-포인트 이동 중앙값/평균 스무딩으로 옥타브 점프 노이즈 억제
  const smoothedHz = trimmed.map((f, idx) => {
    if (f.hz === null) return null;
    const neighbors = [trimmed[idx - 1]?.hz, f.hz, trimmed[idx + 1]?.hz].filter((v) => v != null);
    neighbors.sort((a, b) => a - b);
    return neighbors[Math.floor(neighbors.length / 2)];
  });

  const total = Math.max(1, smoothedHz.length - 1);
  return smoothedHz.map((hz, i) => {
    const x = Number((i / total).toFixed(3));
    if (hz === null) return { x, y: null };
    // 반음(Semitone) 편차: -6 반음(저음 1도, y=84) ~ +6 반음(고음 5도, y=16)
    const semitones = 12 * Math.log2(hz / medianHz);
    const clamped = Math.max(-6.5, Math.min(6.5, semitones));
    const y = Math.round(50 - (clamped / 6.5) * 35);
    return { x, y };
  });
}

export class VoiceRecorder {
  constructor() {
    this.mediaRecorder = null;
    this.stream = null;
    this.audioContext = null;
    this.analyser = null;
    this.chunks = [];
    this.pitchFrames = [];
    this.rafId = null;
    this.lastPitchSampleAt = 0;
    this.isRecording = false;
  }

  getSupportedMimeType() {
    if (typeof MediaRecorder === 'undefined') return '';
    const candidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/ogg;codecs=opus'
    ];
    for (const mime of candidates) {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    }
    return '';
  }

  async start(onLevelUpdate, onLivePitchUpdate = null) {
    stopAllPlayback();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('마이크 접근이 지원되지 않는 브라우저 환경입니다.');
    }

    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    });

    this.pitchFrames = [];
    this.lastPitchSampleAt = 0;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      this.audioContext = new AudioCtx();
      const source = this.audioContext.createMediaStreamSource(this.stream);
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 2048;
      source.connect(this.analyser);

      const freqBins = new Uint8Array(64);
      const timeDomainBuf = new Float32Array(this.analyser.fftSize);
      const sampleRate = this.audioContext.sampleRate || 44100;

      const tick = (now) => {
        if (!this.isRecording || !this.analyser) return;
        this.analyser.getByteFrequencyData(freqBins);
        if (onLevelUpdate) {
          const bars = Array.from(freqBins.slice(2, 18)).map((v) =>
            Math.max(8, Math.round((v / 255) * 100))
          );
          onLevelUpdate(bars);
        }

        // 약 35ms 간격(초당 ~28프레임)으로 실시간 음높이(F0) 샘플링
        if (now - this.lastPitchSampleAt >= 35) {
          this.lastPitchSampleAt = now;
          this.analyser.getFloatTimeDomainData(timeDomainBuf);
          const hz = detectPitchHz(timeDomainBuf, sampleRate);
          this.pitchFrames.push({ t: now, hz });
          if (onLivePitchUpdate && this.pitchFrames.length % 2 === 0) {
            onLivePitchUpdate(normalizePitchTraceToSvg(this.pitchFrames));
          }
        }

        this.rafId = requestAnimationFrame(tick);
      };
      this.isRecording = true;
      this.rafId = requestAnimationFrame(tick);
    } else {
      this.isRecording = true;
    }

    const mimeType = this.getSupportedMimeType();
    this.chunks = [];
    this.mediaRecorder = mimeType
      ? new MediaRecorder(this.stream, { mimeType })
      : new MediaRecorder(this.stream);

    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        this.chunks.push(e.data);
      }
    };

    this.mediaRecorder.start();
  }

  stop() {
    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder || this.mediaRecorder.state === 'inactive') {
        this.cleanup();
        reject(new Error('진행 중인 녹음이 없습니다.'));
        return;
      }

      const capturedPitchCurve = normalizePitchTraceToSvg(this.pitchFrames);

      this.mediaRecorder.onstop = async () => {
        try {
          const rawMime = this.mediaRecorder.mimeType || 'audio/webm';
          const cleanMime = rawMime.split(';')[0] || 'audio/webm';
          const blob = new Blob(this.chunks, { type: cleanMime });
          const audioUrl = URL.createObjectURL(blob);
          const base64 = await blobToBase64(blob);
          this.cleanup();
          resolve({
            blob,
            audioUrl,
            base64,
            mimeType: cleanMime,
            pitchCurve: capturedPitchCurve
          });
        } catch (err) {
          this.cleanup();
          reject(err);
        }
      };

      this.isRecording = false;
      this.mediaRecorder.stop();
    });
  }

  cleanup() {
    this.isRecording = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.audioContext) {
      this.audioContext.close().catch(() => {});
      this.audioContext = null;
      this.analyser = null;
    }
  }
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * 무료 브라우저 내장 음성 인식기 (Chrome/Safari/Edge Web Speech API - zh-TW)
 * API 키 없이도 발음한 한자/문장을 인식하여 목표 문장·주음과 대조할 수 있게 지원합니다.
 */
export class FreeMandarinSpeechListener {
  constructor() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.supported = Boolean(SpeechRec);
    this.rec = this.supported ? new SpeechRec() : null;
    this.transcript = '';
  }

  start() {
    this.transcript = '';
    if (!this.rec) return;
    try {
      this.rec.lang = 'zh-TW';
      this.rec.interimResults = true;
      this.rec.maxAlternatives = 3;
      this.rec.onresult = (event) => {
        for (let i = 0; i < event.results.length; i++) {
          const text = event.results[i][0]?.transcript?.trim();
          if (text) this.transcript = text;
        }
      };
      this.rec.onerror = () => {};
      this.rec.start();
    } catch {
      // 이미 실행 중이거나 미지원 환경일 때 안전 무시
    }
  }

  stop() {
    return new Promise((resolve) => {
      if (!this.rec) {
        resolve('');
        return;
      }
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve(this.transcript || '');
      };
      this.rec.onend = done;
      try {
        this.rec.stop();
      } catch {
        done();
      }
      setTimeout(done, 450);
    });
  }
}
