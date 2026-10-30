import { useEffect, useState } from 'react'
import {
  canPromptInstall,
  isAppleMobile,
  isStandalone,
  onInstallChange,
  promptInstall,
} from '../game/pwa'

// 화면 하단의 "홈 화면에 설치" 버튼
// 이미 앱으로 실행 중이거나, 설치할 수 없는 브라우저에서는 아예 보이지 않습니다.
function InstallButton() {
  const [canPrompt, setCanPrompt] = useState(() => canPromptInstall())
  const [showGuide, setShowGuide] = useState(false)

  useEffect(() => onInstallChange(() => setCanPrompt(canPromptInstall())), [])

  if (isStandalone()) return null
  const 애플 = isAppleMobile()
  if (!canPrompt && !애플) return null

  async function handleClick() {
    if (canPrompt) {
      await promptInstall()
    } else {
      setShowGuide(true)
    }
  }

  return (
    <>
      <button type="button" className="install-btn" onClick={handleClick}>
        📲 홈 화면에 앱으로 설치
      </button>

      {/* 아이폰·아이패드: 사파리 메뉴로만 설치할 수 있어 방법을 안내 */}
      {showGuide && (
        <div className="setup-backdrop" onClick={() => setShowGuide(false)}>
          <div className="setup-card install-card" onClick={(e) => e.stopPropagation()}>
            <h2>홈 화면에 설치하기</h2>
            <ol className="install-steps">
              <li>
                <strong>사파리</strong>로 이 페이지를 열어 주세요
              </li>
              <li>
                아래(아이패드는 위)의 <strong>공유 버튼</strong>{' '}
                <span className="install-share" aria-label="공유 아이콘">
                  ⬆
                </span>{' '}
                을 누르고
              </li>
              <li>
                <strong>&lsquo;홈 화면에 추가&rsquo;</strong>를 고르면 끝!
              </li>
            </ol>
            <p className="install-note">
              홈 화면의 토성 아이콘으로 열면 주소창 없이 게임 화면만 나와요.
            </p>
            <button type="button" className="btn-primary" onClick={() => setShowGuide(false)}>
              알겠어요
            </button>
          </div>
        </div>
      )}
    </>
  )
}

export default InstallButton
