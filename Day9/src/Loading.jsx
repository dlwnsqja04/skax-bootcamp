// 화면 중앙의 불러오기 진행률
// progress: { loaded, total } 바이트. 서버가 전체 크기를 알려 주지 않으면 total은 0이다
export default function Loading({ progress, failed }) {
  if (failed) {
    return (
      <div className="loading" role="alert">
        <p>3D 모델을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.</p>
        <button type="button" onClick={() => window.location.reload()}>
          다시 불러오기
        </button>
      </div>
    )
  }

  const { loaded, total } = progress
  const percent = loaded === 0 ? 0 : total ? Math.min(100, Math.floor((loaded / total) * 100)) : null

  return (
    <div
      className="loading"
      role="progressbar"
      aria-label="3D 모델 불러오는 중"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent ?? undefined}
    >
      <strong>{percent === null ? `${(loaded / 1e6).toFixed(1)}MB` : `${percent}%`}</strong>
      <div className="bar">
        <div style={{ transform: `scaleX(${(percent ?? 0) / 100})` }} />
      </div>
      <p>{percent === 100 ? '화면에 그리는 중입니다' : '3D 모델을 불러오는 중입니다'}</p>
    </div>
  )
}
