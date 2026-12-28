// 화면에 나오는 문구, 색상, 섹션별 제품 배치를 모아 둔 파일

// original: 모델의 원래 색을 그대로 쓴다
export const COLORS = [
  { name: '검은색', hex: '#1d1d1f', original: true },
  { name: '흰색', hex: '#e8e6e1' },
  { name: '빨간색', hex: '#c4312b' },
  { name: '파란색', hex: '#2f62c9' },
  { name: '초록색', hex: '#3d7a57' },
]

// 3D 배경 위로 스크롤되는 글자 섹션 5개
// title의 {color}는 지금 고른 색 이름으로 바뀐다
// stage: 그 섹션에서의 제품 배치
//   turn: 스크롤로 더해지는 회전(바퀴, 정수로 두어야 face가 맞는다), tilt: 앞으로 기울기(라디안)
//   zoom: 배율, x: 가로 위치(-1 왼쪽 끝 ~ 1 오른쪽 끝)
//   face: 멈춰서 바라볼 방향(라디안, 0이 정면). 없으면 계속 회전한다
export const SECTIONS = [
  {
    id: 'name', // 제품 이름
    title: '헤드폰',
    body: '듣는 시간도, 걸어 둔 모습도 좋은 헤드폰입니다.\n스크롤해서 살펴보고, 드래그해서 돌려 보세요.',
    side: 'center',
    stage: { turn: 0, tilt: 0.12, zoom: 0.84, x: 0 },
  },
  {
    id: 'feature-1', // 특징 1
    title: '귀 전체를\n감쌉니다',
    body: '두툼한 이어패드가 귀를 덮어 오래 들어도 편안합니다.',
    side: 'left',
    stage: { turn: 1, tilt: 0.05, zoom: 1.5, x: 0.42, face: -0.6 },
  },
  {
    id: 'feature-2', // 특징 2
    title: '전용 스탠드에\n걸어 둡니다',
    body: '쓰지 않을 때는 함께 있는 스탠드에 걸어 깔끔하게 보관합니다.',
    side: 'right',
    stage: { turn: 2, tilt: 0.3, zoom: 1.9, x: -0.46, face: 0.7 },
  },
  {
    id: 'color', // 색상
    title: '{color}\n헤드폰',
    body: '다섯 가지 색 중에서 고르세요. 아래 버튼을 누르면 바로 바뀝니다.',
    side: 'left',
    stage: { turn: 3, tilt: 0.12, zoom: 1.4, x: 0.42 },
  },
  {
    id: 'buy', // 구매하기
    title: '구매하기',
    body: '마음에 드는 색을 골라 책상 위에 놓아 보세요.\n수업용 페이지라 실제로 판매하지는 않습니다.',
    side: 'right',
    // 모델 라이선스(CC BY 4.0)에 따라 만든 사람을 표시한다
    credit: {
      label: '3D 모델: Headphone with stand, Halil Kantarci (CC BY 4.0)',
      href: 'https://sketchfab.com/3d-models/headphone-with-stand-4ffedc9bffad4a549f6e0a46b0f92b05',
    },
    stage: { turn: 4, tilt: 0.1, zoom: 1.4, x: -0.42, face: 0.4 },
  },
]
