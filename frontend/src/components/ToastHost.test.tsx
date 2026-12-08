import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { showToast, TOAST_MS } from '../hooks/useToast.ts';
import ToastHost from './ToastHost.tsx';

describe('공용 토스트', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('띄운 문구를 보여 주고, 사라지기 직전 퇴장 모션을 건 뒤 지운다', () => {
    render(<ToastHost />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    act(() => showToast('기록을 지웠어요.'));
    const toast = screen.getByRole('status');
    expect(toast).toHaveTextContent('기록을 지웠어요.');
    expect(toast).toHaveClass('toast-motion');
    expect(toast).not.toHaveClass('toast-leaving');

    act(() => vi.advanceTimersByTime(TOAST_MS - 100));
    expect(screen.getByRole('status')).toHaveClass('toast-leaving');

    act(() => vi.advanceTimersByTime(100));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('새 토스트가 오면 앞 토스트를 바꾸고 시간을 다시 잰다', () => {
    render(<ToastHost />);
    act(() => showToast('닉네임을 바꿨어요.'));
    act(() => vi.advanceTimersByTime(TOAST_MS - 500));
    act(() => showToast('별명을 저장했어요.'));
    act(() => vi.advanceTimersByTime(TOAST_MS - 500));
    expect(screen.getByRole('status')).toHaveTextContent('별명을 저장했어요.');
  });
});
