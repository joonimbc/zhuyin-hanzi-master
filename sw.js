const CACHE_NAME = 'bopomofo-hanzi-v32';
const ASSETS = [
  '/',
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/apple-touch-icon.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/css/styles.css',
  '/vendor/hanzilookup.min.js',
  '/vendor/mmah.json',
  '/js/app.js',
  '/js/views/worksheetView.js',
  '/js/services/worksheetStore.js',
  '/js/services/worksheetAnalyzer.js',
  '/js/data/zhuyinData.js',
  '/js/data/zhuyinStrokeData.js',
  '/js/data/hanziData.js',
  '/js/data/elementaryWords.js',
  '/js/data/phraseBridgeData.js',
  '/js/data/textbookData.js',
  '/js/data/textbookPassages.js',
  '/js/data/chunkData.js',
  '/js/data/handwritingIndex.js',
  '/js/data/pictogramData.js',
  '/js/data/etymologyData.js',
  '/js/services/audioService.js',
  '/js/services/geminiCoach.js',
  '/js/services/strokeTracer.js',
  '/js/services/dictService.js',
  '/js/services/visualSceneEngine.js'
];

// Chromium/Android PWA는 navigation 요청에 redirected === true 인 Response를 반환하면
// ERR_FAILED ("사이트에 연결할 수 없음") 오류를 발생시키므로 항상 깨끗한 Response로 복제합니다.
async function cleanResponse(response) {
  if (!response || !response.redirected) {
    return response;
  }
  const body = await response.blob();
  return new Response(body, {
    status: response.status || 200,
    statusText: response.statusText,
    headers: response.headers
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        await Promise.all(
          ASSETS.map(async (url) => {
            const res = await fetch(url, { cache: 'reload' });
            if (res && res.ok) {
              await cache.put(url, await cleanResponse(res));
            }
          })
        );
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || event.request.url.includes('/api/')) {
    return;
  }

  // iOS/iPadOS Safari의 <audio> 태그는 HTTP Range(206 Partial Content) 요청을 사용하므로
  // /audio/ MP3 및 Range 요청은 Service Worker가 가로채지 않고 CDN에서 직접 스트리밍합니다.
  const reqPath = new URL(event.request.url).pathname;
  if (event.request.headers.has('range') || reqPath.startsWith('/audio/')) {
    return;
  }

  // 앱 아이콘 실행(페이지 네비게이션: / 또는 /index.html) 시
  // 네트워크 우선 + 오프라인 캐시 폴백 + redirected 플래그 완전 제거
  if (event.request.mode === 'navigate' && (reqPath === '/' || reqPath === '/index.html')) {
    event.respondWith(
      (async () => {
        try {
          const rootUrl = new URL('/', self.location.origin).href;
          const netRes = await fetch(rootUrl);
          if (netRes && netRes.ok) {
            const clean = await cleanResponse(netRes);
            const cache = await caches.open(CACHE_NAME);
            cache.put('/', clean.clone());
            return clean;
          }
        } catch {}
        const cachedRoot = (await caches.match('/')) || (await caches.match(event.request));
        return cachedRoot ? cleanResponse(cachedRoot) : fetch(event.request);
      })()
    );
    return;
  }

  // JS/CSS 코드 파일은 항상 네트워크 우선(오프라인 시 캐시 폴백)으로 받아
  // 새 index.html과 구버전 app.js가 섞여 버튼이 안 먹는 캐시 불일치를 원천 차단합니다.
  const isCodeAsset = reqPath.endsWith('.js') || reqPath.endsWith('.css');
  if (isCodeAsset) {
    event.respondWith(
      (async () => {
        try {
          const netRes = await fetch(event.request, { cache: 'no-cache' });
          if (netRes && netRes.status === 200) {
            const clean = await cleanResponse(netRes);
            const cache = await caches.open(CACHE_NAME);
            cache.put(event.request, clean.clone());
            return clean;
          }
        } catch {}
        const cached = await caches.match(event.request);
        return cached ? cleanResponse(cached) : fetch(event.request);
      })()
    );
    return;
  }

  // MP3 오디오 · 아이콘 · 손글씨 모델(mmah.json) 등 정적 리소스는 캐시 우선 초고속 응답
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then(async (response) => {
          if (response && response.status === 200) {
            const clean = await cleanResponse(response);
            const cache = await caches.open(CACHE_NAME);
            cache.put(event.request, clean.clone());
            return clean;
          }
          return response;
        })
        .catch(() => cached);
      return cached ? cleanResponse(cached) : networkFetch;
    })
  );
});
