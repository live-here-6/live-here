import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CountUpScore from './CountUpScore.tsx';

function mockMotion(reduce: boolean) {
  window.matchMedia = vi.fn().mockReturnValue({ matches: reduce });
}

afterEach(() => {
  // @ts-expect-error jsdom 기본 상태(matchMedia 없음)로 되돌린다
  delete window.matchMedia;
  vi.useRealTimers();
});

describe('CountUpScore', () => {
  it('모션을 줄이는 설정이면 바로 최종값을 보인다', () => {
    mockMotion(true);
    const { container } = render(<CountUpScore value={71} />);
    expect(container).toHaveTextContent(/^71$/);
  });

  it('0부터 세어 올라가고, 그동안 스크린리더엔 최종값만 읽힌다', () => {
    mockMotion(false);
    vi.useFakeTimers();
    const { container, rerender } = render(<CountUpScore value={71} />);
    expect(container.querySelector('[aria-hidden]')).toHaveTextContent('0');
    expect(container.querySelector('.sr-only')).toHaveTextContent('71');

    act(() => vi.advanceTimersByTime(700));
    expect(container).toHaveTextContent(/^71$/);

    // 중요도를 바꾸면 이전 값부터 새 값으로 움직인다
    rerender(<CountUpScore value={60} />);
    act(() => vi.advanceTimersByTime(100));
    const mid = Number(container.querySelector('[aria-hidden]')?.textContent);
    expect(mid).toBeGreaterThan(60);
    expect(mid).toBeLessThan(71);
    act(() => vi.advanceTimersByTime(700));
    expect(container).toHaveTextContent(/^60$/);
  });

  it('첫 프레임 시간이 시작 시각보다 일러도 음수로 튀지 않는다', () => {
    mockMotion(false);
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      frames.push(cb);
      return frames.length;
    });
    vi.spyOn(performance, 'now').mockReturnValue(1000);
    const { container } = render(<CountUpScore value={74} />);
    // rAF가 시작 시각(1000)보다 이른 시간을 넘긴다
    act(() => frames.shift()?.(990));
    const shown = Number(container.querySelector('[aria-hidden]')?.textContent);
    expect(shown).toBeGreaterThanOrEqual(0);
    expect(shown).toBeLessThanOrEqual(74);
    vi.restoreAllMocks();
  });
});
