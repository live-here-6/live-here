import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from '../../App.tsx';
import { MOCK_TERMS_AGREED_KEY } from '../../api/mock.ts';
import { createQueryClient } from '../../api/queryClient.ts';
import { CONTACT_FORM_URL } from './policyPaths.ts';
import {
  resetSessionForTest,
  setAccessToken,
  startMockSession,
} from '../../api/session.ts';

function renderAt(path: string) {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  resetSessionForTest();
  sessionStorage.clear();
});

describe('약관 동의', () => {
  it('첫 로그인이면 홈 대신 약관 동의를 받고, 둘 다 동의해야 홈으로 간다', async () => {
    startMockSession();
    renderAt('/auth/callback');

    const start = await screen.findByRole('button', {
      name: '동의하고 시작하기',
    });
    expect(start).toBeDisabled();

    fireEvent.click(screen.getByRole('checkbox', { name: /이용약관 동의/ }));
    expect(start).toBeDisabled();
    fireEvent.click(
      screen.getByRole('checkbox', { name: /개인정보 처리방침 동의/ }),
    );
    expect(
      screen.getByRole('checkbox', { name: '모두 동의해요' }),
    ).toBeChecked();
    expect(start).toBeEnabled();

    fireEvent.click(start);
    expect(
      await screen.findByRole('heading', { name: '여기살각' }),
    ).toBeInTheDocument();
    expect(sessionStorage.getItem(MOCK_TERMS_AGREED_KEY)).toBe('1');
  });

  it('모두 동의를 다시 누르면 전부 풀린다', async () => {
    setAccessToken('test-token');
    renderAt('/terms');
    const all = await screen.findByRole('checkbox', { name: '모두 동의해요' });
    fireEvent.click(all);
    expect(
      screen.getByRole('checkbox', { name: /이용약관 동의/ }),
    ).toBeChecked();
    fireEvent.click(all);
    expect(
      screen.getByRole('checkbox', { name: /이용약관 동의/ }),
    ).not.toBeChecked();
  });

  it('보기를 누르면 약관 문서를 연다', async () => {
    setAccessToken('test-token');
    renderAt('/terms');
    fireEvent.click(await screen.findByRole('link', { name: '이용약관 보기' }));
    expect(
      screen.getByText('1. 여기살각은 이런 서비스예요'),
    ).toBeInTheDocument();
  });
});

describe('마이페이지 안내', () => {
  it('정책 문서 세 개로 가고, 문의하기는 구글 폼을 새 창으로 연다', async () => {
    setAccessToken('test-token');
    renderAt('/mypage');
    expect(
      await screen.findByRole('link', { name: '개인정보 처리방침' }),
    ).toHaveAttribute('href', '/policies/privacy');
    expect(screen.getByRole('link', { name: '이용약관' })).toHaveAttribute(
      'href',
      '/policies/terms',
    );
    expect(screen.getByRole('link', { name: '데이터 출처' })).toHaveAttribute(
      'href',
      '/policies/data-sources',
    );
    const contact = screen.getByRole('link', { name: '문의하기' });
    expect(contact).toHaveAttribute('href', CONTACT_FORM_URL);
    expect(contact).toHaveAttribute('target', '_blank');
  });

  it('정책 문서는 로그인 전에도 볼 수 있다', () => {
    renderAt('/policies/data-sources');
    expect(screen.getByText('데이터 출처')).toBeInTheDocument();
    expect(screen.getByText('전월세전환율')).toBeInTheDocument();
  });
});
