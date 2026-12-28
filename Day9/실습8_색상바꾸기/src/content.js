// 화면에 나오는 문구, 색상, 구역별 카메라 구도, 핫스팟을 모아 둔 파일

// 차체의 남색 바탕을 이 색으로 바꾼다. original은 원래 색이다
export const COLORS = [
  { name: '블랙', hex: '#0c0d10' },
  { name: '화이트', hex: '#e4e6ea' },
  { name: '네이비', hex: '#08144c', original: true },
  { name: '레드', hex: '#b3121d' },
]

// 3D 배경 위에 나오는 글자 구역 5개. 스크롤 한 번에 하나씩 넘어간다
// title의 {color}는 지금 고른 색 이름으로 바뀐다
// shot: 그 구역에서의 카메라 구도
//   orbit: 자동차 둘레를 도는 각도(라디안). FRONT_SIDE가 정면, 0이 옆면
//   height: 내려다보는 각도(라디안), zoom: 클수록 가까이 다가간다
//   target: 바라볼 부위(화면 속 자동차 길이 2.4 기준, 가운데가 0), x: 화면에서의 가로 위치(-1 왼쪽 끝 ~ 1 오른쪽 끝)
//   seconds: 앞 구역과 이 구역 사이를 이동하는 시간(초)
//   swing, lift: 이동하는 동안 자동차가 기우는 각도와 떠오르는 높이
const FULL_TURN = Math.PI * 2
const FRONT_SIDE = Math.PI / 2
const FRONT = { height: 0.2, zoom: 0.36, target: [0, 0, 0], x: 0 }

export const SECTIONS = [
  {
    id: 'name', // 제품 이름
    title: '레이싱카',
    body: '서킷을 달리기 위해 만든 GT3 경주차입니다.\n흰 점에 마우스를 올리고, 드래그해서 돌려 보세요.',
    shot: { ...FRONT, orbit: FRONT_SIDE, seconds: 1, swing: 0, lift: 0 },
  },
  {
    id: 'feature-1', // 특징 1
    title: '노면을\n붙잡습니다',
    body: '넓은 슬릭 타이어와 낮은 차체로 빠른 코너에서도 안정적으로 달립니다.',
    shot: { orbit: 0.3, height: 0.16, zoom: 0.345, target: [0, 0, 0], x: 0.37, seconds: 1.5, swing: -0.05, lift: 0.04 },
  },
  {
    id: 'feature-2', // 특징 2
    title: '바람으로\n눌러 줍니다',
    body: '커다란 리어윙이 공기의 힘으로 뒷바퀴를 바닥에 붙여 줍니다.',
    shot: { orbit: -0.75, height: 0.3, zoom: 0.72, target: [-0.85, 0.12, 0], x: 0.4, seconds: 1.6, swing: 0.06, lift: 0.05 },
  },
  {
    id: 'color', // 색상
    title: '{color}\n레이싱카',
    body: '네 가지 색 중에서 고르세요.',
    colors: true, // 이 구역에 색상 버튼을 보여 준다
    // 앞, 옆, 지붕이 한눈에 들어오도록 물러나서 자동차 전체를 보여 준다
    shot: { orbit: FRONT_SIDE - 0.85 - FULL_TURN, height: 0.3, zoom: 0.36, target: [0, 0, 0], x: 0.3, seconds: 1.8, swing: -0.05, lift: 0.05 },
  },
  {
    id: 'buy', // 구매하기
    title: '구매하기',
    body: '고른 색 그대로 만나 보세요.\n수업용 페이지라 실제로 판매하지는 않습니다.',
    credit: true,
    // 첫 구도로 복귀
    shot: { ...FRONT, orbit: FRONT_SIDE - FULL_TURN, seconds: 1.5, swing: 0.05, lift: 0.04 },
  },
]

// 위치는 모델 원래 좌표(미터)로 적는다. x: 앞(+)뒤(-), y: 높이, z: 왼쪽(-)오른쪽(+)
// from에서 toward 방향으로 광선을 쏴서 차체 표면에 처음 닿은 곳에 핫스팟을 놓는다
// normal: 그 부위가 바라보는 방향. 차를 돌려 이쪽이 보이지 않게 되면 핫스팟을 숨긴다
export const HOTSPOTS = [
  {
    id: 'wheel',
    title: '바퀴',
    body: '홈이 없는 슬릭 타이어가 노면에 넓게 붙어 코너에서 버팁니다. 휠은 가운데 너트 하나로 고정해 피트에서 빠르게 교체합니다.',
    from: [1.39, 0.36, 3],
    toward: [0, 0, -1],
    normal: [0, 0, 1],
  },
  {
    id: 'wing',
    title: '리어윙',
    body: '빠르게 달릴수록 공기의 힘으로 차체 뒤쪽을 눌러 뒷바퀴가 미끄러지지 않게 합니다. 서킷에 맞춰 각도를 조절합니다.',
    from: [-2.08, 3, 0.35],
    toward: [0, -1, 0],
    normal: [0, 1, 0],
  },
  {
    id: 'hood',
    title: '본넷(엔진)',
    body: '본넷 아래에 자연흡기 V8 엔진이 들어 있습니다. 위쪽 통풍구로 뜨거운 공기를 빼내 엔진을 식힙니다.',
    from: [1.3, 3, 0.2],
    toward: [0, -1, 0],
    normal: [0, 1, 0],
  },
]

// 핫스팟이 차체에 가려졌는지 판정할 때 쓰는 단순한 상자(모델 원래 좌표, 미터): 차체와 지붕
export const BLOCKERS = [
  { min: [-2.1, 0.15, -0.8], max: [2.2, 0.75, 0.8] },
  { min: [-1.4, 0.75, -0.6], max: [0.4, 1.18, 0.6] },
]

// 모델 라이선스에 따라 만든 사람을 표시한다(비상업용)
export const CREDIT = {
  label: '3D 모델: Mercedes-AMG GT3 Red Bull Racing, VTX (CC BY-NC-SA 4.0)',
  href: 'https://sketchfab.com/3d-models/mercedes-amg-gt3-red-bull-racing-035f061cb6624effbc483d5f9b5ecaba',
}
