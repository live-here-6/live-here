import { afterEach, describe, expect, it } from 'vitest';
import { fitToVisibleArea } from './keyboardInset.ts';

// 아이폰 Safari처럼 화면 높이(innerHeight)는 그대로고 보이는 영역만 줄어드는 상황을 흉내 낸다
class FakeViewport extends EventTarget {
  height = window.innerHeight;
  offsetTop = 0;
  set(height: number, offsetTop = 0) {
    this.height = height;
    this.offsetTop = offsetTop;
    this.dispatchEvent(new Event('resize'));
  }
}

const original = window.visualViewport;
afterEach(() => {
  Object.defineProperty(window, 'visualViewport', {
    value: original,
    configurable: true,
  });
});

function setup() {
  const viewport = new FakeViewport();
  Object.defineProperty(window, 'visualViewport', {
    value: viewport,
    configurable: true,
  });
  const layer = document.createElement('div');
  return { viewport, layer };
}

describe('fitToVisibleArea', () => {
  it('키보드가 올라오면 층을 보이는 영역에 맞추고, 내려가면 되돌린다', () => {
    const { viewport, layer } = setup();
    const stop = fitToVisibleArea(layer);
    expect(layer.style.bottom).toBe('');

    viewport.set(window.innerHeight - 300, 40);
    expect(layer.style.top).toBe('40px');
    expect(layer.style.bottom).toBe('260px');

    viewport.set(window.innerHeight);
    expect(layer.style.top).toBe('');
    expect(layer.style.bottom).toBe('');
    stop();
  });

  it('주소창 정도의 작은 차이는 무시한다', () => {
    const { viewport, layer } = setup();
    const stop = fitToVisibleArea(layer);
    viewport.set(window.innerHeight - 56);
    expect(layer.style.bottom).toBe('');
    stop();
  });

  it('멈추면 층을 원래대로 돌리고 더 따라가지 않는다', () => {
    const { viewport, layer } = setup();
    const stop = fitToVisibleArea(layer);
    viewport.set(window.innerHeight - 300);
    stop();
    expect(layer.style.bottom).toBe('');
    viewport.set(window.innerHeight - 300);
    expect(layer.style.bottom).toBe('');
  });
});
