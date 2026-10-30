// 서비스 워커 — 홈 화면에 설치한 앱이 인터넷이 끊겨도 열리도록 파일을 보관해 둡니다.
//
// 가장 중요한 원칙: 선생님이 고친 내용은 학생 화면에 "바로" 반영되어야 합니다.
//   → 화면(HTML)은 항상 인터넷에서 최신본을 먼저 가져오고, 인터넷이 없을 때만 보관본을 씁니다.
//   → 그래서 배포하면 지금처럼 새로고침 한 번으로 바뀐 게임이 나옵니다.
//
// 보관하는 것
//   - 화면(index.html)          : 인터넷 먼저, 안 되면 보관본 (3초 넘게 응답이 없어도 보관본)
//   - 게임 코드(/assets/...)     : 파일 이름에 고유 번호가 붙어 내용이 절대 안 바뀌므로 보관본 먼저
//   - 아이콘·설정 파일           : 보관본을 바로 쓰고, 뒤에서 최신본으로 갈아 둠
//   - 글꼴(Google Fonts)         : 한 번 받으면 보관본 사용 (인터넷 없이도 같은 글씨체)
// 보관하지 않는 것
//   - 순위표(Firebase) 등 그 외 모든 요청 — 항상 실시간이어야 하므로 손대지 않습니다.
//
// 이 파일을 크게 고쳤다면 아래 VERSION 숫자를 올려 주세요. 예전 보관함을 지우고 새로 시작합니다.
const VERSION = 'v1'
const PAGES = `pmg-pages-${VERSION}`
const ASSETS = `pmg-assets-${VERSION}`
const STATIC = `pmg-static-${VERSION}`
const FONTS = `pmg-fonts-${VERSION}`
const KEEP = [PAGES, ASSETS, STATIC, FONTS]

// 게임 코드 보관 개수 상한 — 배포할 때마다 새 파일이 생기므로 오래된 것은 지웁니다
const MAX_ASSETS = 40
// 화면을 가져올 때 이 시간(ms)이 넘으면 보관본으로 대신 엽니다 (교실 와이파이가 느릴 때)
const NETWORK_TIMEOUT_MS = 3000

// 이 서비스 워커가 맡은 주소의 시작 부분 (예: https://goranipark.github.io/planet-merge-game/)
const SCOPE = self.registration.scope

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC)
      // 처음 설치할 때 기본 파일을 미리 받아 둡니다 (하나 실패해도 설치는 계속)
      await Promise.allSettled(
        ['manifest.webmanifest', 'favicon.svg', 'icon-192.png', 'apple-touch-icon.png'].map(
          (path) => cache.add(new URL(path, SCOPE))
        )
      )
      const page = await caches.open(PAGES)
      await page.add(new URL('./', SCOPE)).catch(() => {})
    })()
  )
  // 새 버전이 오면 기다리지 않고 바로 교체
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // VERSION 이 바뀌었으면 예전 보관함 삭제
      const names = await caches.keys()
      await Promise.all(
        names.filter((n) => n.startsWith('pmg-') && !KEEP.includes(n)).map((n) => caches.delete(n))
      )
      await self.clients.claim()
    })()
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return // 점수 올리기 등은 손대지 않음

  const url = new URL(request.url)

  // 화면 열기 (주소창 이동, 새로고침, 홈 화면 아이콘으로 실행)
  if (request.mode === 'navigate' && request.url.startsWith(SCOPE)) {
    event.respondWith(networkFirstPage(request))
    return
  }

  if (request.url.startsWith(SCOPE)) {
    if (url.pathname.includes('/assets/')) {
      event.respondWith(cacheFirst(request, ASSETS, MAX_ASSETS))
    } else {
      event.respondWith(staleWhileRevalidate(request, STATIC))
    }
    return
  }

  if (url.hostname === 'fonts.googleapis.com') {
    event.respondWith(staleWhileRevalidate(request, FONTS))
    return
  }
  if (url.hostname === 'fonts.gstatic.com') {
    event.respondWith(cacheFirst(request, FONTS))
    return
  }

  // 그 외(Firebase 순위표 등)는 브라우저가 평소대로 처리
})

// 화면: 인터넷 먼저 → 실패하거나 너무 느리면 보관본
async function networkFirstPage(request) {
  const cache = await caches.open(PAGES)
  try {
    const response = await withTimeout(fetch(request), NETWORK_TIMEOUT_MS)
    if (response.ok) {
      // ?room=...&mode=... 처럼 주소 뒤가 달라도 화면은 하나이므로 한 칸에만 보관
      cache.put(new URL('./', SCOPE), response.clone())
    }
    return response
  } catch {
    const cached = await cache.match(new URL('./', SCOPE))
    if (cached) return cached
    return new Response(
      '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">' +
        '<body style="background:#0b0e1a;color:#f5f5f5;font-family:sans-serif;text-align:center;padding:40px">' +
        '<h2>인터넷 연결이 필요해요</h2><p>처음 한 번은 인터넷에 연결된 상태로 열어 주세요.</p>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    )
  }
}

// 내용이 절대 안 바뀌는 파일: 보관본 먼저 → 없으면 받아서 보관
async function cacheFirst(request, cacheName, maxEntries) {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request)
  if (cached) return cached
  const response = await fetch(request)
  if (response.ok || response.type === 'opaque') {
    await cache.put(request, response.clone())
    if (maxEntries) trim(cache, maxEntries)
  }
  return response
}

// 보관본을 바로 주고, 뒤에서 최신본으로 갈아 둠
async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request)
  const refresh = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone())
      return response
    })
    .catch(() => cached)
  return cached || refresh
}

// 오래된 것부터 지워 개수 유지
async function trim(cache, maxEntries) {
  const keys = await cache.keys()
  for (let i = 0; i < keys.length - maxEntries; i++) await cache.delete(keys[i])
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      }
    )
  })
}
