// 원어민 발음 재생(Web Speech TTS) 및 실시간 마이크 녹음·파형 분석 서비스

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

function selectMandarinVoice() {
  if (!('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;

  // 대만 표준 중국어(zh-TW) 음성을 최우선 선택
  const twVoice =
    voices.find((v) => v.lang === 'zh-TW' && v.localService) ||
    voices.find((v) => v.lang === 'zh-TW') ||
    voices.find((v) => v.lang.toLowerCase().includes('zh-tw')) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('zh'));

  cachedVoice = twVoice || null;
  return cachedVoice;
}

if ('speechSynthesis' in window) {
  window.speechSynthesis.onvoiceschanged = () => {
    selectMandarinVoice();
  };
}

export function speakMandarin(text, { rate = 0.85, isIsolatedSymbol = false } = {}) {
  if (!('speechSynthesis' in window)) {
    return { ok: false, reason: '이 브라우저는 음성 합성(TTS)을 지원하지 않습니다.' };
  }

  window.speechSynthesis.cancel();

  const voice = cachedVoice || selectMandarinVoice();
  let utterText = text;
  if (isIsolatedSymbol && ZHUYIN_TTS_FALLBACK_CHAR[text]) {
    utterText = ZHUYIN_TTS_FALLBACK_CHAR[text];
  }

  const utterance = new SpeechSynthesisUtterance(utterText);
  utterance.lang = voice ? voice.lang : 'zh-TW';
  if (voice) utterance.voice = voice;
  utterance.rate = rate;
  utterance.pitch = 1.0;

  window.speechSynthesis.speak(utterance);
  return { ok: true };
}

export class VoiceRecorder {
  constructor() {
    this.mediaRecorder = null;
    this.stream = null;
    this.audioContext = null;
    this.analyser = null;
    this.chunks = [];
    this.rafId = null;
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

  async start(onLevelUpdate) {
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

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      this.audioContext = new AudioCtx();
      const source = this.audioContext.createMediaStreamSource(this.stream);
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 64;
      source.connect(this.analyser);

      const bufferLength = this.analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      const tick = () => {
        if (!this.isRecording || !this.analyser) return;
        this.analyser.getByteFrequencyData(dataArray);
        if (onLevelUpdate) {
          const bars = Array.from(dataArray.slice(0, 16)).map((v) => Math.max(8, Math.round((v / 255) * 100)));
          onLevelUpdate(bars);
        }
        this.rafId = requestAnimationFrame(tick);
      };
      this.isRecording = true;
      tick();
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
            mimeType: cleanMime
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
 * API 키 없이도 발음한 한자/음절을 인식하여 목표 주음과 대조할 수 있게 지원합니다.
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
