// 필터 버튼: 누른 분류의 카드만 보이고, 아래 건수도 보이는 카드 수로 바뀐다.
// 카드 숨기기는 HTML 기본 hidden 속성을 써서 CSS를 고치지 않아도 동작한다.

const buttons = document.querySelectorAll(".filters button");
const cards = document.querySelectorAll("#notice-list .card");
const count = document.querySelector("#count");

function applyFilter(cat) {
  let shown = 0;
  cards.forEach((card) => {
    const visible = cat === "전체" || card.dataset.cat === cat;
    card.hidden = !visible;
    if (visible) shown += 1;
  });

  // 지금 고른 버튼 표시 (화면 읽기 프로그램용 상태 + 글자 굵게)
  buttons.forEach((b) => {
    const on = b.dataset.cat === cat;
    b.setAttribute("aria-pressed", on);
    b.style.fontWeight = on ? "bold" : "";
  });

  count.textContent = cat === "전체" ? `공지 ${shown}건` : `${cat} 공지 ${shown}건`;
}

buttons.forEach((button) => {
  button.addEventListener("click", () => applyFilter(button.dataset.cat));
});

// 처음 열었을 때는 전체를 보여 주고, 건수도 실제 카드 수로 맞춘다
applyFilter("전체");
