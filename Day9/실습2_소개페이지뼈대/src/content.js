// 화면에 나오는 문구, 색상, 섹션별 캐릭터 배치를 모아 둔 파일

export const COLORS = [
  { name: '주황색', hex: '#ce6246' },
  { name: '노란색', hex: '#f0b23a' },
  { name: '초록색', hex: '#4c9f6b' },
  { name: '파란색', hex: '#3f7fe0' },
  { name: '보라색', hex: '#8b6bd6' },
]

// 3D 배경 위로 스크롤되는 글자 섹션 5개
// title의 {color}는 지금 고른 색 이름으로 바뀐다
// stage: 그 섹션에서의 캐릭터 배치
//   turn: 스크롤로 더해지는 회전(바퀴, 정수로 두어야 face가 맞는다), tilt: 앞으로 기울기(라디안)
//   zoom: 배율, x: 가로 위치(-1 왼쪽 끝 ~ 1 오른쪽 끝)
//   face: 멈춰서 바라볼 방향(라디안, 0이 정면). 없으면 계속 회전한다
export const SECTIONS = [
  {
    id: 'name', // 제품 이름
    title: '클로드',
    body: '글도 코드도 함께 쓰는 AI 어시스턴트입니다.\n스크롤해서 만나 보고, 드래그해서 돌려 보세요.',
    side: 'center',
    stage: { turn: 0, tilt: 0.16, zoom: 0.95, x: 0 },
  },
  {
    id: 'feature-1', // 특징 1
    title: '긴 문서도\n읽고 정리합니다',
    body: '보고서나 논문을 올리면 핵심을 요약하고, 궁금한 부분에 답합니다.',
    side: 'left',
    stage: { turn: 1, tilt: 0.12, zoom: 1.35, x: 0.42, face: -0.5 },
  },
  {
    id: 'feature-2', // 특징 2
    title: '코드를\n함께 씁니다',
    body: '만들고 싶은 것을 말하면 코드를 작성하고, 오류의 원인도 찾아 줍니다.',
    side: 'right',
    stage: { turn: 2, tilt: 0.3, zoom: 1.75, x: -0.46, face: 0.6 },
  },
  {
    id: 'color', // 색상
    title: '{color}\n클로드',
    body: '다섯 가지 색 중에서 고르세요. 아래 버튼을 누르면 바로 바뀝니다.',
    side: 'left',
    stage: { turn: 3, tilt: 0.16, zoom: 1.3, x: 0.42 },
  },
  {
    id: 'buy', // 구매하기
    title: '구매하기',
    body: '무료로 시작하고, 더 많이 쓰고 싶을 때 유료 요금제로 바꾸세요.',
    side: 'right',
    link: { label: '클로드 시작하기', href: 'https://claude.ai' },
    note: '수업용으로 만든 비공식 소개 페이지입니다.',
    stage: { turn: 4, tilt: 0.1, zoom: 1.35, x: -0.42, face: 0.4 },
  },
]
