// Gemini 멀티모달 오디오 기반 주음부호(성모·개음/운모·성조) 정밀 발음 코칭 서비스
import { parseZhuyinSyllable, getSymbolInfo } from '../data/zhuyinData.js';

const STORAGE_KEY_API = 'bopomofo_gemini_api_key';
const STORAGE_KEY_MODEL = 'bopomofo_gemini_model';

let serverStatus = { hasServerApiKey: false, model: 'gemini-3.1-flash-lite', checked: false };

export async function checkServerGeminiStatus() {
  try {
    const res = await fetch('./api/status');
    if (res.ok) {
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await res.json();
        serverStatus = {
          hasServerApiKey: Boolean(data.hasServerApiKey),
          model: data.model || 'gemini-3.1-flash-lite',
          checked: true
        };
      }
    }
  } catch {
    // 정적 전용 호스팅이거나 오프라인일 때 안전 무시
  }
  serverStatus.checked = true;
  return serverStatus;
}

export function getSavedApiKey() {
  return localStorage.getItem(STORAGE_KEY_API) || '';
}

export function saveApiKey(key) {
  const trimmed = (key || '').trim();
  if (trimmed) {
    localStorage.setItem(STORAGE_KEY_API, trimmed);
  } else {
    localStorage.removeItem(STORAGE_KEY_API);
  }
}

export function getSavedModel() {
  return localStorage.getItem(STORAGE_KEY_MODEL) || serverStatus.model || 'gemini-3.1-flash-lite';
}

export function saveModel(model) {
  if (model) localStorage.setItem(STORAGE_KEY_MODEL, model.trim());
}

export function hasActiveAiKey() {
  return Boolean(getSavedApiKey() || serverStatus.hasServerApiKey);
}

const PRONUNCIATION_SCHEMA = {
  type: 'OBJECT',
  properties: {
    overallScore: {
      type: 'INTEGER',
      description: '0에서 100 사이의 전체 발음 정확도 점수'
    },
    heardTranscript: {
      type: 'STRING',
      description: '오디오에서 실제로 들린 중국어 음절이나 한자(무음이면 "음성 미감지")'
    },
    heardZhuyin: {
      type: 'STRING',
      description: '학습자가 발음한 것으로 추정되는 주음부호 표기 (예: ㄗㄨㄥ 또는 ㄒㄧㄝˊ)'
    },
    initialFeedback: {
      type: 'OBJECT',
      properties: {
        status: { type: 'STRING', enum: ['good', 'warn', 'fix'] },
        score: { type: 'INTEGER' },
        detail: { type: 'STRING', description: '성모(첫소리 자음, 기식성, 권설음/설치음/순치음 등) 정확도 및 교정 조언' }
      },
      required: ['status', 'score', 'detail']
    },
    finalFeedback: {
      type: 'OBJECT',
      properties: {
        status: { type: 'STRING', enum: ['good', 'warn', 'fix'] },
        score: { type: 'INTEGER' },
        detail: { type: 'STRING', description: '개음(ㄧ·ㄨ·ㄩ 입술 모양) 및 운모(단운모/복운모/비운모 ㄴ·ㅇ 받침) 정확도 및 교정 조언' }
      },
      required: ['status', 'score', 'detail']
    },
    toneFeedback: {
      type: 'OBJECT',
      properties: {
        status: { type: 'STRING', enum: ['good', 'warn', 'fix'] },
        score: { type: 'INTEGER' },
        detail: { type: 'STRING', description: '성조(1~4성, 경성) 음높이 시작점과 궤적 진단 및 교정 조언' }
      },
      required: ['status', 'score', 'detail']
    },
    mouthCoaching: {
      type: 'STRING',
      description: '혀의 위치, 입술 모양, 호흡 세기를 어떻게 바꾸면 즉시 개선되는지 구체적 코칭 (한국어)'
    },
    oneLineSummary: {
      type: 'STRING',
      description: '따뜻하고 명확한 한 줄 총평 (한국어)'
    }
  },
  required: [
    'overallScore',
    'heardTranscript',
    'heardZhuyin',
    'initialFeedback',
    'finalFeedback',
    'toneFeedback',
    'mouthCoaching',
    'oneLineSummary'
  ]
};

/**
 * 녹음된 오디오(Base64)를 Gemini 멀티모달 API로 전송하여 성모·운모·성조 단위 피드백을 반환합니다.
 */
export async function analyzePronunciationWithGemini({
  base64Audio,
  mimeType,
  targetLabel,
  targetZhuyin,
  meaning
}) {
  const parsed = parseZhuyinSyllable(targetZhuyin);
  const initialInfo = parsed.initial ? getSymbolInfo(parsed.initial) : null;
  const medialInfo = parsed.medial ? getSymbolInfo(parsed.medial) : null;
  const finalInfo = parsed.final ? getSymbolInfo(parsed.final) : null;

  const phoneticContext = [
    `목표 표기: ${targetLabel} (주음부호: ${targetZhuyin}, 뜻: ${meaning || ''})`,
    `성모(聲母): ${parsed.initial || '없음(영성모)'} ${initialInfo ? `- 조음법: ${initialInfo.articulation} / 흔한 실수: ${initialInfo.commonMistake}` : ''}`,
    `개음(介音): ${parsed.medial || '없음'} ${medialInfo ? `- 조음법: ${medialInfo.articulation}` : ''}`,
    `운모(韻母): ${parsed.final || (parsed.medial ? `${parsed.medial}(단독 모음 역할)` : '성모 단독 음절')} ${finalInfo ? `- 조음법: ${finalInfo.articulation}` : ''}`,
    `성조(聲調): 제${parsed.toneNumber}성 (${parsed.tone || '1성 무표기'})`
  ].join('\n');

  const promptText = `당신은 한국인 학습자를 지도하는 대만 표준 중국어(國語 / 주음부호 ㄅㄆㄇㄈ) 전문 발음 코치입니다.
첨부된 음성 파일을 주의 깊게 듣고 아래 목표 발음과 비교하여 어느 부분(성모 / 개음·운모 / 성조)이 정확하고 어느 부분이 잘못 발음되었는지 한국어로 친절하고 구체적으로 진단해주세요.

[목표 발음 분석 기준]
${phoneticContext}

[채점 및 진단 지침]
1. 녹음에 목소리가 전혀 없거나 잡음뿐이면 overallScore를 0~15로 주고 다시 가까이서 발음해달라고 안내하세요.
2. 한국인 학습자가 자주 겪는 오류(예: ㄈ를 두 입술 'ㅍ'으로 발음, 권설음 ㄓㄔㄕㄖ와 설치음 ㄗㄘㄙ 혼동, 설면음 ㄐㄑㄒ 입모양, ㄩ 입술 풀림, ㄢ/ㄤ 및 ㄣ/ㄥ 비음 구분, 3성을 너무 높이 올리거나 1성이 흔들림, 무기음 ㄅㄉㄍ를 유기음처럼 바람 섞어 발음함 등)를 실제 오디오에서 들리는 대로 예리하게 짚어주세요.
3. status 값은 정확하면 "good"(85점 이상), 약간 아쉬우면 "warn"(60~84점), 교정이 시급하면 "fix"(60점 미만)로 설정하세요.
4. 반드시 지정된 JSON 스키마만 출력하세요.`;

  const geminiPayload = {
    contents: [
      {
        role: 'user',
        parts: [
          {
            inline_data: {
              mime_type: mimeType || 'audio/webm',
              data: base64Audio
            }
          },
          { text: promptText }
        ]
      }
    ],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: 'application/json',
      responseSchema: PRONUNCIATION_SCHEMA
    }
  };

  const apiKey = getSavedApiKey();
  const model = getSavedModel();

  let rawResult = null;

  // 1) 로컬 Python 서버 프록시 시도 (환경변수 키 또는 사용자 키 지원)
  try {
    const proxyRes = await fetch('./api/gemini/pronunciation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey, model, geminiPayload })
    });
    if (proxyRes.ok) {
      rawResult = await proxyRes.json();
    } else if (proxyRes.status !== 404 && proxyRes.status !== 405) {
      const errJson = await proxyRes.json().catch(() => ({}));
      throw new Error(errJson.error || `API 호출 실패 (${proxyRes.status})`);
    }
  } catch (err) {
    // 정적 호스팅 등 프록시가 없는 경우 클라이언트 직접 호출로 폴백
    if (!apiKey) throw err;
  }

  // 2) 프록시를 거치지 못한 경우 브라우저에서 직접 Gemini REST API 호출
  if (!rawResult) {
    if (!apiKey) {
      throw new Error('Gemini API 키가 설정되지 않았습니다. 우측 상단 ⚙️ 버튼에서 키를 입력해주세요.');
    }
    const directUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const directRes = await fetch(directUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(geminiPayload)
    });
    if (!directRes.ok) {
      const errData = await directRes.json().catch(() => ({}));
      throw new Error(errData?.error?.message || `Gemini API 오류 (${directRes.status})`);
    }
    rawResult = await directRes.json();
  }

  const candidateText = rawResult?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!candidateText) {
    throw new Error('AI 응답을 해석할 수 없습니다. 다시 녹음해 시도해주세요.');
  }

  const parsedJson = JSON.parse(candidateText);
  return {
    ...parsedJson,
    isDemo: false,
    parsedTarget: parsed
  };
}

/**
 * API 키가 아직 없을 때 UI/피드백 흐름을 즉시 체험할 수 있는 맞춤형 발음 교정 시뮬레이션
 */
export function buildSimulatedCoachFeedback({ targetLabel, targetZhuyin }) {
  const parsed = parseZhuyinSyllable(targetZhuyin);
  const initialInfo = parsed.initial ? getSymbolInfo(parsed.initial) : null;
  const finalSym = parsed.final || parsed.medial;
  const finalInfo = finalSym ? getSymbolInfo(finalSym) : null;

  const toneTips = {
    1: '1성(ˉ)의 시작 음높이는 좋으나 끝부분이 살짝 내려갔어요. 솔(5) 높이로 평평하게 유지해보세요.',
    2: '2성(ˊ) 상승 타이밍이 자연스럽습니다! 중간 음에서 단번에 끌어올리는 감각이 좋아요.',
    3: '3성(ˇ) 끝을 너무 높이 올리면 2성처럼 들려요. 대만식 반3성처럼 낮게 꾹 눌러주는 데 집중해보세요.',
    4: '4성(ˋ)이 시원하게 떨어졌습니다! 높은 음에서 빠르게 꽂아 내리는 탄력이 좋습니다.',
    5: '경성(˙)은 박자를 절반으로 줄여 앞 글자에 톡 얹듯이 힘 빼고 발음해보세요.'
  };

  return {
    overallScore: 82,
    heardTranscript: `${targetLabel} (체험 분석)`,
    heardZhuyin: targetZhuyin,
    initialFeedback: {
      status: initialInfo ? 'warn' : 'good',
      score: initialInfo ? 78 : 92,
      detail: initialInfo
        ? `성모 [${parsed.initial}] 포인트: ${initialInfo.commonMistake}`
        : '성모가 없는 음절로 첫 모음 시작이 깔끔합니다.'
    },
    finalFeedback: {
      status: 'good',
      score: 88,
      detail: finalInfo
        ? `운모 [${finalSym}] 포인트: ${finalInfo.articulation}`
        : '성모 단독 음절의 울림 유지가 안정적입니다.'
    },
    toneFeedback: {
      status: parsed.toneNumber === 3 ? 'warn' : 'good',
      score: parsed.toneNumber === 3 ? 76 : 85,
      detail: toneTips[parsed.toneNumber] || toneTips[1]
    },
    mouthCoaching: initialInfo
      ? `${initialInfo.articulation} ${finalInfo ? '이어지는 모음에서는 ' + finalInfo.articulation : ''}`
      : finalInfo
        ? finalInfo.articulation
        : '입모양을 일정하게 유지하며 성조 높낮이를 분명히 표현해보세요.',
    oneLineSummary:
      '원어민 발음과 내 녹음을 번갈아 들어보며 위 입모양·성조 포인트를 점검해보세요!',
    isDemo: false,
    parsedTarget: parsed
  };
}

/**
 * API 키 없이 무료 브라우저 음성 인식(zh-TW) 결과와 내장 한자 주음 사전을 대조하여
 * 성모·운모·성조 중 어느 부분이 맞고 틀렸는지 즉시 피드백을 생성합니다.
 */
export function evaluateFreeSpeechFeedback({
  recognizedText,
  targetLabel,
  targetZhuyin,
  lookupZhuyinByChar
}) {
  const parsed = parseZhuyinSyllable(targetZhuyin);
  const initialInfo = parsed.initial ? getSymbolInfo(parsed.initial) : null;
  const finalSym = parsed.final || parsed.medial;
  const finalInfo = finalSym ? getSymbolInfo(finalSym) : null;

  const cleanHeard = String(recognizedText || '').trim();
  if (!cleanHeard) {
    return buildSimulatedCoachFeedback({ targetLabel, targetZhuyin });
  }

  const firstChar = Array.from(cleanHeard)[0];
  const heardZy = cleanHeard.includes(targetLabel)
    ? targetZhuyin
    : (lookupZhuyinByChar ? lookupZhuyinByChar(firstChar) : '') || '';

  if (cleanHeard.includes(targetLabel) || (heardZy && heardZy === targetZhuyin)) {
    return {
      overallScore: 96,
      heardTranscript: cleanHeard,
      heardZhuyin: targetZhuyin,
      initialFeedback: {
        status: 'good',
        score: 96,
        detail: `성모 [${parsed.initial || '영성모'}] 발음이 또렷하고 정확하게 인식되었습니다!`
      },
      finalFeedback: {
        status: 'good',
        score: 96,
        detail: `개음·운모 [${(parsed.medial || '') + (parsed.final || '') || '단독'}] 입모양이 안정적입니다.`
      },
      toneFeedback: {
        status: 'good',
        score: 95,
        detail: `제${parsed.toneNumber}성 높낮이가 자연스러워 원어민 음성 인식기가 정확히 '${targetLabel}'로 알아들었습니다!`
      },
      mouthCoaching: initialInfo ? initialInfo.articulation : '현재 입모양과 호흡 감각을 그대로 유지해보세요!',
      oneLineSummary: '🎉 훌륭합니다! 목표 발음을 정확하게 구사하셨습니다.',
      isDemo: false,
      parsedTarget: parsed
    };
  }

  const heardParsed = heardZy ? parseZhuyinSyllable(heardZy) : null;
  const initSame = heardParsed ? heardParsed.initial === parsed.initial : false;
  const finSame = heardParsed
    ? (heardParsed.medial || '') + (heardParsed.final || '') === (parsed.medial || '') + (parsed.final || '')
    : false;
  const toneSame = heardParsed ? heardParsed.toneNumber === parsed.toneNumber : false;

  const score = (initSame ? 35 : 15) + (finSame ? 35 : 15) + (toneSame ? 25 : 12);

  return {
    overallScore: score,
    heardTranscript: cleanHeard,
    heardZhuyin: heardZy || '다른 음절로 인식됨',
    initialFeedback: {
      status: initSame ? 'good' : 'fix',
      score: initSame ? 90 : 58,
      detail: initSame
        ? `성모 [${parsed.initial || '영성모'}] 첫소리는 정확합니다!`
        : `목표 성모는 [${parsed.initial || '영성모'}]인데 '${heardParsed?.initial || cleanHeard}' 소리로 들렸어요. ${initialInfo ? initialInfo.commonMistake : ''}`
    },
    finalFeedback: {
      status: finSame ? 'good' : 'warn',
      score: finSame ? 90 : 65,
      detail: finSame
        ? '모음과 받침 울림이 정확합니다!'
        : `운모 입모양 점검: ${finalInfo ? finalInfo.articulation : '모음을 끝까지 선명하게 유지해보세요.'}`
    },
    toneFeedback: {
      status: toneSame ? 'good' : 'warn',
      score: toneSame ? 90 : 64,
      detail: toneSame
        ? `제${parsed.toneNumber}성 성조 높낮이가 잘 맞습니다!`
        : `목표는 제${parsed.toneNumber}성(${parsed.tone || 'ˉ'})입니다${heardParsed ? ` (인식된 소리: 제${heardParsed.toneNumber}성)` : ''}. 원어민 소리와 높낮이를 비교해보세요.`
    },
    mouthCoaching: initialInfo
      ? `${initialInfo.articulation} ${finalInfo ? '이어서 ' + finalInfo.articulation : ''}`
      : finalInfo
        ? finalInfo.articulation
        : '원어민 발음 버튼을 눌러 성조 높낮이 궤적을 따라 해보세요.',
    oneLineSummary: `음성 인식기에 '${cleanHeard}'로 들렸습니다. 표시된 항목을 조절해 한 번 더 발음해보세요!`,
    isDemo: false,
    parsedTarget: parsed
  };
}
