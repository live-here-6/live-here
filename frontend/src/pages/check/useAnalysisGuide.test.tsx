import { act, renderHook } from '@testing-library/react';
import { ANALYSIS_GUIDE_MS, useAnalysisGuide } from './useAnalysisGuide.ts';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));

it('빠른 응답도 안내를 2.5초 표시한다', () => {
  const { result, rerender } = renderHook(
    ({ ready }) => useAnalysisGuide('house', ready, false),
    { initialProps: { ready: false } },
  );
  advance(100);
  rerender({ ready: true });
  advance(ANALYSIS_GUIDE_MS - 101);
  expect(result.current).toBe(true);
  advance(1);
  expect(result.current).toBe(false);
});

it('느린 응답은 안내 시간이 끝난 뒤 추가로 기다리지 않는다', () => {
  const { result, rerender } = renderHook(
    ({ ready }) => useAnalysisGuide('house', ready, false),
    { initialProps: { ready: false } },
  );
  advance(5000);
  rerender({ ready: true });
  expect(result.current).toBe(false);
});

it('캐시된 결과로 돌아오면 안내를 반복하지 않는다', () => {
  const { result } = renderHook(() => useAnalysisGuide('cached', true, false));
  expect(result.current).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
});

it('오류는 즉시 보여 주고 재시도는 새 안내 시간을 적용한다', () => {
  const { result, rerender } = renderHook(
    ({ key, failed }) => useAnalysisGuide(key, false, failed),
    { initialProps: { key: 'first', failed: false } },
  );
  advance(100);
  rerender({ key: 'first', failed: true });
  expect(result.current).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
  rerender({ key: 'retry', failed: false });
  expect(result.current).toBe(true);
  advance(ANALYSIS_GUIDE_MS - 1);
  expect(result.current).toBe(true);
  advance(1);
  expect(result.current).toBe(false);
});

it('기준이 도착하면 전체 안내를 읽을 시간을 확보하고 떠나면 타이머를 지운다', () => {
  const { result, rerender, unmount } = renderHook(
    ({ key }) => useAnalysisGuide(key, false, false),
    { initialProps: { key: 'criteria-loading' } },
  );
  advance(2000);
  rerender({ key: 'criteria-ready' });
  advance(ANALYSIS_GUIDE_MS - 1);
  expect(result.current).toBe(true);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
