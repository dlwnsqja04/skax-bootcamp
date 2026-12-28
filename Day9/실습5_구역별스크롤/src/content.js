// 화면에 나오는 문구, 색상, 섹션별 카메라 구도를 모아 둔 파일

// original: 모델의 원래 색을 그대로 쓴다
export const COLORS = [
  { name: '검은색', hex: '#1d1d1f', original: true },
  { name: '흰색', hex: '#e8e6e1' },
  { name: '빨간색', hex: '#c4312b' },
  { name: '파란색', hex: '#2f62c9' },
  { name: '초록색', hex: '#3d7a57' },
]

// 3D 배경 위에 나오는 글자 섹션 5개. 스크롤 한 번에 하나씩 넘어간다
// title의 {color}는 지금 고른 색 이름으로 바뀐다
// shot: 그 섹션에서의 카메라 구도
//   orbit: 제품 둘레를 도는 각도(라디안). 0이 정면, 1.57이 옆면, 6.28이 한 바퀴 돌아 다시 정면
//   height: 내려다보는 각도(라디안), zoom: 화면 높이에서 제품이 차지하는 비율(1보다 크면 클로즈업)
//   target: 바라볼 부위(제품 높이를 1로 본 좌표, 가운데가 0), x: 화면에서의 가로 위치(-1 왼쪽 끝 ~ 1 오른쪽 끝)
//   seconds: 앞 구역과 이 구역 사이를 이동하는 시간(초)
//   swing, lift: 앞 구역과 이 구역 사이를 이동하는 동안 제품이 기우는 각도와 떠오르는 높이
const FULL_TURN = Math.PI * 2
const FRONT = { height: 0.12, zoom: 0.62, target: [0, 0, 0], x: 0 }

export const SECTIONS = [
  {
    id: 'name', // 제품 이름
    title: '헤드폰',
    body: '듣는 시간도, 걸어 둔 모습도 좋은 헤드폰입니다.\n스크롤해서 살펴보고, 드래그해서 돌려 보세요.',
    shot: { ...FRONT, orbit: 0, seconds: 1, swing: 0, lift: 0 },
  },
  {
    id: 'feature-1', // 특징 1
    title: '귀 전체를\n감쌉니다',
    body: '두툼한 이어패드가 귀를 덮어 오래 들어도 편안합니다.',
    shot: { orbit: 1.35, height: 0.06, zoom: 0.95, target: [0, 0.04, 0], x: 0.42, seconds: 1.5, swing: -0.16, lift: 0.05 },
  },
  {
    id: 'feature-2', // 특징 2
    title: '전용 스탠드에\n걸어 둡니다',
    body: '쓰지 않을 때는 함께 있는 스탠드에 걸어 깔끔하게 보관합니다.',
    shot: { orbit: FULL_TURN - 0.6, height: 0.3, zoom: 1.75, target: [0, 0.27, 0], x: 0.45, seconds: 1.8, swing: 0.2, lift: 0.08 },
  },
  {
    id: 'color', // 색상
    title: '{color}\n헤드폰',
    body: '다섯 가지 색 중에서 고르세요. 아래 버튼을 누르면 바로 바뀝니다.',
    shot: { ...FRONT, orbit: FULL_TURN + 0.55, height: 0.2, zoom: 0.66, seconds: 1.5, swing: -0.12, lift: 0.04 },
  },
  {
    id: 'buy', // 구매하기
    title: '구매하기',
    body: '마음에 드는 색을 골라 책상 위에 놓아 보세요.\n수업용 페이지라 실제로 판매하지는 않습니다.',
    // 모델 라이선스(CC BY 4.0)에 따라 만든 사람을 표시한다
    credit: {
      label: '3D 모델: Headphone with stand, Halil Kantarci (CC BY 4.0)',
      href: 'https://sketchfab.com/3d-models/headphone-with-stand-4ffedc9bffad4a549f6e0a46b0f92b05',
    },
    // 첫 구도로 복귀
    shot: { ...FRONT, orbit: FULL_TURN * 2, seconds: 1.8, swing: 0.14, lift: 0.1 },
  },
]
