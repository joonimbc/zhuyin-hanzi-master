// Cloudflare Pages Function: POST /api/gemini/worksheet
// 대만 초등 프린트물 사진을 1회성으로 Gemini Vision에 전달해 해석·채점·오답 JSON만 반환합니다.
// 서버에는 사진이나 학생 데이터를 일절 저장하지 않습니다 (Stateless).

const MAX_BODY_CHARS = 6_500_000;

function jsonResponse(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

export async function onRequestPost(context) {
  const apiKey = (context.env && context.env.GEMINI_API_KEY ? String(context.env.GEMINI_API_KEY) : '').trim();
  if (!apiKey) {
    return jsonResponse(503, {
      error: '서버에 GEMINI_API_KEY가 아직 설정되지 않았습니다. 앱 설정(⚙️)에 Gemini API 키를 입력하거나 Cloudflare 환경변수를 등록해 주세요.'
    });
  }

  const rawText = await context.request.text();
  if (!rawText || rawText.length > MAX_BODY_CHARS) {
    return jsonResponse(413, {
      error: '이미지 용량이 너무 큽니다. 앱이 자동 압축한 이미지로 다시 시도해 주세요.'
    });
  }

  let data;
  try {
    data = JSON.parse(rawText);
  } catch {
    return jsonResponse(400, { error: '잘못된 요청 형식입니다.' });
  }

  const geminiPayload = data?.geminiPayload;
  if (!geminiPayload || typeof geminiPayload !== 'object') {
    return jsonResponse(400, { error: 'geminiPayload가 누락되었습니다.' });
  }

  const allowedModels = new Set([
    'gemini-4-hydrogen',
    'gemini-4-neon',
    'gemini-4-carbon',
    'gemini-4-argon',
    'gemini-3.8-flash',
    'gemini-3.5-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-flash-latest'
  ]);
  const defaultModel = (context.env && context.env.GEMINI_MODEL) || 'gemini-3.1-flash-lite';
  const primaryModel = allowedModels.has(data?.model) ? data.model : defaultModel;
  const fallbackChain = [
    primaryModel,
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash-lite',
    'gemini-4-hydrogen'
  ].filter((m, idx, arr) => arr.indexOf(m) === idx);

  let lastStatus = 502;
  let lastRespText = JSON.stringify({ error: 'Gemini API 응답을 받지 못했습니다.' });

  for (const model of fallbackChain) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const payload =
      model === 'gemini-4-hydrogen'
        ? {
            ...geminiPayload,
            generationConfig: {
              ...(geminiPayload.generationConfig || {}),
              thinkingConfig: { thinkingLevel: 'LOW' }
            }
          }
        : geminiPayload;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), model === 'gemini-4-hydrogen' ? 25000 : 20000);
    try {
      const upstream = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: ctrl.signal
      });
      clearTimeout(timer);

      const respText = await upstream.text();
      lastStatus = upstream.status;
      lastRespText = respText;

      // 성공이거나, 모델 부재(404)/일시적 과부하(503/429) 외의 명확한 오류면 즉시 반환
      if (upstream.ok || ![404, 429, 503].includes(upstream.status)) {
        return new Response(respText, {
          status: upstream.status,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store'
          }
        });
      }
    } catch (err) {
      clearTimeout(timer);
      lastStatus = 504;
      lastRespText = JSON.stringify({
        error: `Gemini API 시간 초과/연결 오류: ${err.message || String(err)}`
      });
    }
  }

  return new Response(lastRespText, {
    status: lastStatus,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}
