import { act, renderHook } from '@testing-library/react';
import { NavigationType, type Location } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  baseKey,
  isGuard,
  onLocationChange,
  useBackGuard,
} from './useBackGuard.ts';

const at = (key: string): Location => ({
  key,
  pathname: '/check/result',
  search: '',
  hash: '',
  state: null,
});

describe('useBackGuard', () => {
  afterEach(() => vi.useRealTimers());

  it('가드를 쌓았는데 라우터가 아직 옛 위치면, 옛 위치로도 가드 위라고 답하고 한 번만 쌓는다', () => {
    vi.useFakeTimers();
    // 방문 기록만 바뀌고 라우터는 아직 새 위치를 안 그린 상태를 흉내 낸다
    const navigate = vi.fn();
    const result = at('r1');
    onLocationChange(navigate, result, result, NavigationType.Push);
    renderHook(() => useBackGuard(true, () => {}));
    act(() => vi.runAllTimers());

    expect(navigate).toHaveBeenCalledTimes(1);
    expect(isGuard(result)).toBe(true);
    expect(baseKey(result)).toBe('r1');

    // 같은 옛 위치로 다시 맞춰도 가드를 또 쌓지 않는다
    onLocationChange(navigate, result, result, NavigationType.Push);
    act(() => vi.runAllTimers());
    expect(navigate).toHaveBeenCalledTimes(1);
  });
});
