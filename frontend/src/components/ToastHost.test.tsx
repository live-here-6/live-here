import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hideToast, showToast, TOAST_MS } from '../hooks/useToast.ts';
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

  it('hideToast는 그 토스트만 퇴장 모션 뒤 바로 내리고, 다른 토스트는 그대로 둔다', () => {
    render(<ToastHost />);
    const first = showToast('최대 3개까지 고를 수 있어요.', 'alert');
    act(() => showToast('닉네임을 바꿨어요.'));
    act(() => hideToast(first));
    expect(screen.getByRole('status')).not.toHaveClass('toast-leaving');

    let id = 0;
    act(() => {
      id = showToast('최대 3개까지 고를 수 있어요.', 'alert');
    });
    act(() => hideToast(id));
    expect(screen.getByRole('status')).toHaveClass('toast-leaving');
    act(() => vi.advanceTimersByTime(200));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
