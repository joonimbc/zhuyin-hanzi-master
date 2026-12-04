// 대만 초등(國語·數學·生活 등) 프린트물 사진 1회성 AI 해석·채점·오답 추출 클라이언트
// 사진은 서버에 저장하지 않으며, 서버 프록시(/api/gemini/worksheet) 또는 브라우저 로컬 API 키를 모두 지원합니다.

const LOCAL_GEMINI_KEY_STORAGE = 'bopomofo_local_gemini_key_v1';

export function getLocalGeminiKey() {
  try {
    return (localStorage.getItem(LOCAL_GEMINI_KEY_STORAGE) || '').trim();
  } catch {
    return '';
  }
}

export function setLocalGeminiKey(key) {
  try {
    const clean = String(key || '').trim();
    if (clean) localStorage.setItem(LOCAL_GEMINI_KEY_STORAGE, clean);
    else localStorage.removeItem(LOCAL_GEMINI_KEY_STORAGE);
  } catch {}
}

function buildWorksheetPrompt(hintSubject = '') {
  return `당신은 대만 초등학교(華僑中正國小 / 南一·康軒·翰林 교과서) 1~6학년 학습지(國語·數學·生活·自然·社會) 전문 한국어 튜터입니다.
첨부된 프린트물(학습지/시험지) 사진을 꼼꼼히 읽고, 아래 규칙에 따라 반드시 순수 JSON 객체만 반환하세요. (마크다운 코드블록 금지)

[핵심 분석 규칙]
1. 사진이 90도/180도 돌아가 있더라도 방향을 스스로 파악해 정확히 읽으세요.
2. 대만식 학습지 유형(生字測驗/練習의 한자·주음·총획수·부수·어휘, 寫國字或注音, 改錯字, 選擇題, ○/✕, 선 긋기, 照樣寫, 造句, 數學 도형/응용문제, 生活 도서관·교과서 문제)을 모두 정확히 이해하고 각 문제를 빠짐없이 추출하세요.
3. **채점 및 오답 자동 추출 규칙 (매우 중요)**:
   - 선생님의 빨간펜 채점 표시(빨간 ✕, 빨간 동그라미로 틀린 글자·부수·숫자 표시, 빨간 수정 글자, 감점 표시, 또는 訂正 칸에 다시 쓴 항목)가 하나라도 있으면 **반드시 \`status: "wrong"\`**으로 판정하세요.
   - 빨간펜이 없는 미채점 학습지라면 학생이 연필로 적은 답안을 직접 채점해서 맞으면 \`"correct"\`, 틀렸으면 **반드시 \`"wrong"\`**, 비어 있으면 \`"unanswered"\`로 판정하세요.
   - \`status: "wrong"\`으로 판정된 문항은 앱의 **오답노트에 자동 등록**되므로 틀린 문항을 절대 누락하지 마세요.
4. 모든 문제 문장은 한국인 초등학생과 학부모가 이해하기 쉽게 **자연스러운 한국어**로 번역하세요.
5. 각 문제에 나오는 어려운 대만 번체 핵심 어휘(예: 書櫃=책장, 蠟筆=크레파스, 封面=표지, 塗鴉=낙서, 連起來=선으로 잇다)는 \`vocab\` 배열에 대만 표준 주음부호와 자연스러운 한국어 뜻으로 정리하세요.
6. **과목 자동 판별**: 프린트물 제목과 문제 내용을 보고 \`subject\`를 반드시 \`"國語"\` | \`"數學"\` | \`"生活"\` | \`"自然社會"\` | \`"其他"\` 중 가장 정확한 1개로 분류하세요. (예: 生字·注音·造詞·國語→\`"國語"\`, 形狀·圖形·計算·數學→\`"數學"\`, 圖書館·課本封面·生活→\`"生活"\`). 사용자 힌트: "${hintSubject && hintSubject !== 'auto' ? hintSubject : '자동 감지'}"
7. **문항 위치 캡처용 좌표 (\`groupBbox\` + \`bbox\`)**:
   - \`groupBbox\`: 큰 문제 전체 영역(예: \`四、在圖書館...\`, \`五、看圖回答問題\`의 큰 지시문 + 공통 그림/표 + 하위 소문제 전체)의 0~1000 정규화 좌표 \`[ymin, xmin, ymax, xmax]\`. 단독 문제라면 \`bbox\`와 동일하게 작성.
   - \`bbox\`: 그 안에서 현재 항목(특정 소문제 ①, (2), 8번 등 + 아이 연필 답안 + 빨간펜 표시)만 정확히 감싸는 0~1000 정규화 좌표 \`[ymin, xmin, ymax, xmax]\`.

[반환 JSON 스키마]
{
  "subject": "國語" | "數學" | "生活" | "自然社會" | "其他",
  "title": "단원/회차 제목 (예: 國語 第四課 生字測驗 또는 生活 主題四 練習題)",
  "score": "빨간펜 점수가 보이면 '81점', 없으면 ''",
  "summaryKo": "이 프린트물 전체 내용 1~2줄 자연스러운 한국어 요약",
  "items": [
    {
      "no": "문제 번호 또는 생자 번호 (예: 一-1, 四-①, #8 要)",
      "groupBbox": [100, 30, 480, 500],
      "bbox": [210, 40, 330, 260],
      "zh": "문제 원문 또는 생자/어휘 (정확한 대만 번체)",
      "ko": "자연스러운 한국어 해석",
      "vocab": [
        { "word": "번체 어휘", "zhuyin": "대만 주음", "ko": "한국어 뜻" }
      ],
      "studentAnswer": "학생이 연필로 쓴 답 (없으면 '')",
      "correctAnswer": "정확한 정답 (대만 번체/주음/숫자 등)",
      "status": "correct" | "wrong" | "unanswered",
      "explanation": "왜 틀렸는지 또는 꼭 기억할 포인트를 초등 눈높이로 친절하게 한국어 설명",
      "mastered": false
    }
  ]
}`;
}

function parseGeminiJsonResponse(rawJson) {
  const parts = rawJson?.candidates?.[0]?.content?.parts || [];
  const text = parts.map((p) => p.text || '').join('\n').trim();
  if (!text) {
    throw new Error('AI 응답이 비어 있습니다.');
  }
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) {
    throw new Error('AI 응답에서 JSON을 찾지 못했습니다.');
  }
  return JSON.parse(cleaned.slice(start, end + 1));
}

async function fetchWithTimeout(url, options, timeoutMs = 25000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function analyzeWorksheetImage(
  imageDataUrl,
  { hintSubject = '', hasServerKey = false, mode = 'fast' } = {}
) {
  const commaIdx = imageDataUrl.indexOf(',');
  const base64Data = commaIdx >= 0 ? imageDataUrl.slice(commaIdx + 1) : imageDataUrl;
  const mimeMatch = imageDataUrl.match(/^data:([^;]+);/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';

  const basePayload = {
    contents: [
      {
        role: 'user',
        parts: [
          { text: buildWorksheetPrompt(hintSubject) },
          { inlineData: { mimeType, data: base64Data } }
        ]
      }
    ],
    generationConfig: {
      temperature: 0.15,
      responseMimeType: 'application/json'
    }
  };

  const models =
    mode === 'deep'
      ? ['gemini-4-hydrogen', 'gemini-3.1-flash-lite', 'gemini-3.5-flash-lite']
      : ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen'];

  const localKey = getLocalGeminiKey();
  let resp = null;
  let data = {};
  let lastErr = null;

  if (hasServerKey) {
    resp = await fetchWithTimeout(
      '/api/gemini/worksheet',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: models[0], geminiPayload: basePayload })
      },
      45000
    );
    data = await resp.json().catch(() => ({}));
  } else if (localKey) {
    for (const model of models) {
      const payload =
        model === 'gemini-4-hydrogen'
          ? {
              ...basePayload,
              generationConfig: {
                ...basePayload.generationConfig,
                thinkingConfig: { thinkingLevel: 'LOW' }
              }
            }
          : basePayload;
      const directUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(localKey)}`;
      try {
        resp = await fetchWithTimeout(
          directUrl,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          },
          model === 'gemini-4-hydrogen' ? 28000 : 22000
        );
        data = await resp.json().catch(() => ({}));
        if (resp.ok || ![404, 429, 503].includes(resp.status)) break;
      } catch (err) {
        lastErr = err;
        resp = null;
      }
    }
  } else {
    throw new Error('NO_API_KEY');
  }

  if (!resp) {
    throw new Error(
      lastErr?.name === 'AbortError'
        ? 'AI 응답 시간이 초과되었습니다. 다시 시도해 주세요.'
        : lastErr?.message || 'AI 서버 연결에 실패했습니다.'
    );
  }
  if (!resp.ok) {
    const msg = data?.error?.message || data?.error || `API 오류 (HTTP ${resp.status})`;
    throw new Error(msg);
  }

  const parsed = parseGeminiJsonResponse(data);
  return {
    subject: parsed.subject || hintSubject || '國語',
    title: parsed.title || '프린트물 분석 결과',
    score: parsed.score || '',
    summaryKo: parsed.summaryKo || '',
    items: Array.isArray(parsed.items)
      ? parsed.items.map((it, idx) => ({
          no: String(it.no || `${idx + 1}번`),
          groupBbox:
            Array.isArray(it.groupBbox) && it.groupBbox.length === 4
              ? it.groupBbox.map((n) => Math.round(Number(n)))
              : null,
          bbox: Array.isArray(it.bbox) && it.bbox.length === 4 ? it.bbox.map((n) => Math.round(Number(n))) : null,
          zh: String(it.zh || ''),
          ko: String(it.ko || ''),
          vocab: Array.isArray(it.vocab) ? it.vocab : [],
          studentAnswer: String(it.studentAnswer || ''),
          correctAnswer: String(it.correctAnswer || ''),
          status: ['correct', 'wrong', 'unanswered'].includes(it.status) ? it.status : 'correct',
          explanation: String(it.explanation || ''),
          mastered: false
        }))
      : []
  };
}
