// Cloudflare Pages Function: GET /api/status
// 서버 환경변수(GEMINI_API_KEY)가 설정되어 있는지만 안전하게 불리언으로 반환합니다 (키 값 노출 없음).

export async function onRequestGet(context) {
  const hasServerApiKey = Boolean(context.env && context.env.GEMINI_API_KEY);
  const hasTtsApiKey = Boolean(context.env && context.env.GOOGLE_TTS_API_KEY);
  const model = (context.env && context.env.GEMINI_MODEL) || 'gemini-3.1-flash-lite';

  return new Response(
    JSON.stringify({
      ok: true,
      hasServerApiKey,
      hasTtsApiKey,
      model
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      }
    }
  );
}
