// Cloudflare Pages Function: POST /api/gemini/pronunciation
// Cloudflare 대시보드에 암호화 저장된 GEMINI_API_KEY를 사용해
// API 키를 브라우저에 절대 노출하지 않고 안전하게 발음 오디오를 분석합니다.

const MAX_BODY_CHARS = 4_500_000; // ~3.3MB 오디오 제한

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
      error: '서버에 GEMINI_API_KEY 환경변수가 아직 설정되지 않았습니다.'
    });
  }

  const rawText = await context.request.text();
  if (!rawText || rawText.length > MAX_BODY_CHARS) {
    return jsonResponse(413, {
      error: '녹음 파일 크기가 너무 큽니다. 10초 이내로 짧게 발음해 주세요.'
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
  const defaultModel = (context.env && context.env.GEMINI_MODEL) || 'gemini-4-hydrogen';
  const primaryModel = allowedModels.has(data?.model) ? data.model : defaultModel;
  const fallbackChain = [
    primaryModel,
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash-lite'
  ].filter((m, idx, arr) => arr.indexOf(m) === idx);

  let lastStatus = 502;
  let lastRespText = JSON.stringify({ error: 'Gemini API 응답을 받지 못했습니다.' });

  for (const model of fallbackChain) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    try {
      const upstream = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(geminiPayload)
      });

      const respText = await upstream.text();
      lastStatus = upstream.status;
      lastRespText = respText;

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
      lastStatus = 502;
      lastRespText = JSON.stringify({
        error: `Gemini API 연결 오류: ${err.message || String(err)}`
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
