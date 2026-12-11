import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ErrorBoundary from './ErrorBoundary.tsx';

function Broken(): never {
  throw new Error('boom');
}

describe('ErrorBoundary', () => {
  afterEach(() => vi.restoreAllMocks());

  it('화면을 그리다 오류가 나면 흰 화면 대신 안내와 버튼을 보여 준다', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    );
    expect(screen.getByRole('heading')).toHaveTextContent(
      '문제가 생겨 화면을 보여 주지 못했어요',
    );
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeEnabled();
    expect(screen.getByRole('button', { name: '홈으로' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: '홈으로' }));
    expect(
      screen.getByRole('alertdialog', { name: '홈으로 이동할까요?' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '취소' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('오류가 없으면 화면을 그대로 그린다', () => {
    render(
      <ErrorBoundary>
        <p>정상</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText('정상')).toBeInTheDocument();
  });
});
