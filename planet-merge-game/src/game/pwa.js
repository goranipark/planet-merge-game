// 홈 화면 설치(PWA) 도우미
//
// - 서비스 워커 등록: 배포본에서만 켭니다. (개발 중에 켜면 고친 코드가 바로 안 보여 헷갈립니다)
// - 설치 버튼: 크롬·엣지(안드로이드, 크롬북, 윈도우)는 브라우저가 "설치해도 된다"고 알려 줄 때만
//   버튼을 보여 주고, 아이폰·아이패드 사파리는 그런 신호가 없어서 설치 방법 안내를 보여 줍니다.

export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, {
        scope: import.meta.env.BASE_URL,
        // 서비스 워커 파일 자체는 브라우저 저장본을 쓰지 않고 항상 새로 확인
        updateViaCache: 'none',
      })
      .catch(() => {
        // 등록에 실패해도 게임은 평소처럼 돌아갑니다 (인터넷이 끊기면 안 열릴 뿐)
      })
  })
}

// 이미 홈 화면 앱으로 실행 중인지
export function isStandalone() {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator.standalone === true // 아이폰·아이패드 사파리
  )
}

// 아이폰·아이패드인지 (최근 아이패드는 자신을 Mac 이라고 소개하므로 터치 여부로 구분)
export function isAppleMobile() {
  const ua = window.navigator.userAgent
  return (
    /iPhone|iPad|iPod/.test(ua) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1)
  )
}

// 브라우저의 "설치 가능" 신호는 화면이 그려지기 전에 올 수도 있어서 미리 받아 둡니다
let deferredPrompt = null
const listeners = new Set()

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault() // 브라우저 기본 안내 대신 우리 버튼으로
    deferredPrompt = event
    listeners.forEach((fn) => fn())
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    listeners.forEach((fn) => fn())
  })
}

export function canPromptInstall() {
  return deferredPrompt !== null
}

export function onInstallChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

// 브라우저의 설치 창을 띄움. 설치했으면 true
export async function promptInstall() {
  if (!deferredPrompt) return false
  const event = deferredPrompt
  deferredPrompt = null
  event.prompt()
  const { outcome } = await event.userChoice
  listeners.forEach((fn) => fn())
  return outcome === 'accepted'
}
