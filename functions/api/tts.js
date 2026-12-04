// Cloudflare Pages Function: POST /api/tts
// 프린트물이나 사용자 본문의 임의 대만 중국어 문장을 Google Cloud TTS(cmn-TW WaveNet 남·여)로 1회성 생성합니다.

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
  const apiKey = (context.env && context.env.GOOGLE_TTS_API_KEY ? String(context.env.GOOGLE_TTS_API_KEY) : '').trim();
  if (!apiKey) {
    return jsonResponse(503, {
      error: '서버에 GOOGLE_TTS_API_KEY가 설정되지 않았습니다.'
    });
  }

  let data;
  try {
    data = await context.request.json();
  } catch {
    return jsonResponse(400, { error: '잘못된 요청 형식입니다.' });
  }

  const text = String(data?.text || '').trim();
  if (!text || text.length > 300) {
    return jsonResponse(400, { error: '발음할 문장은 1~300자 이내여야 합니다.' });
  }

  const gender = data?.gender === 'male' ? 'male' : 'female';
  const voiceName = gender === 'male' ? 'cmn-TW-Wavenet-B' : 'cmn-TW-Wavenet-A';
  const rate = Math.max(0.55, Math.min(1.15, Number(data?.rate) || 0.84));

  const url = `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(apiKey)}`;

  try {
    const upstream = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        input: { text },
        voice: { languageCode: 'cmn-TW', name: voiceName },
        audioConfig: { audioEncoding: 'MP3', speakingRate: rate, pitch: 0.0 }
      })
    });

    if (!upstream.ok) {
      const errTxt = await upstream.text();
      return jsonResponse(upstream.status, { error: errTxt.slice(0, 300) });
    }

    const parsed = await upstream.json();
    const b64 = parsed?.audioContent || '';
    if (!b64) {
      return jsonResponse(502, { error: '빈 오디오 응답' });
    }

    const binStr = atob(b64);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      bytes[i] = binStr.charCodeAt(i);
    }

    return new Response(bytes, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'public, max-age=86400'
      }
    });
  } catch (err) {
    return jsonResponse(502, { error: `TTS API 오류: ${err.message || String(err)}` });
  }
}
