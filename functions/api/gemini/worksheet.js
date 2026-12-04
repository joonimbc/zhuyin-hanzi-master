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

  const allowedModels = new Set(['gemini-2.5-flash', 'gemini-2.5-pro']);
  const defaultModel = (context.env && context.env.GEMINI_MODEL) || 'gemini-2.5-flash';
  const model = allowedModels.has(data?.model) ? data.model : defaultModel;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const upstream = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(geminiPayload)
    });

    const respText = await upstream.text();
    return new Response(respText, {
      status: upstream.status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      }
    });
  } catch (err) {
    return jsonResponse(502, {
      error: `Gemini API 연결 오류: ${err.message || String(err)}`
    });
  }
}
