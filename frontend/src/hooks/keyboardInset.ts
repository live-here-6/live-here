// 휴대폰 키보드가 올라오면 화면을 덮는 층(확인 창, 시트)을 키보드 위 보이는 영역에 맞춘다.
// 안드로이드는 index.html의 interactive-widget=resizes-content로 화면 높이 자체가 줄어 여기 값은 0이 된다.
// 아이폰 Safari는 화면 높이는 그대로 두고 보이는 영역(visualViewport)만 줄이므로,
// 그 차이만큼 층의 위(top)와 아래(bottom)를 잘라 창과 시트가 키보드에 가리지 않게 한다.
// 돌려주는 함수를 부르면 감시를 멈추고 층을 원래대로 돌린다
export function fitToVisibleArea(layer: HTMLElement): () => void {
  const viewport = window.visualViewport;
  if (!viewport) return () => {};

  const update = () => {
    const top = Math.max(0, viewport.offsetTop);
    const bottom = Math.max(
      0,
      window.innerHeight - viewport.height - viewport.offsetTop,
    );
    // 주소창이 줄고 느는 정도의 작은 차이는 무시한다 (키보드는 보통 200px 넘게 올라온다)
    const keyboard = bottom > 80;
    layer.style.top = keyboard ? `${Math.round(top)}px` : '';
    layer.style.bottom = keyboard ? `${Math.round(bottom)}px` : '';
  };

  update();
  viewport.addEventListener('resize', update);
  viewport.addEventListener('scroll', update);
  return () => {
    viewport.removeEventListener('resize', update);
    viewport.removeEventListener('scroll', update);
    layer.style.top = '';
    layer.style.bottom = '';
  };
}
