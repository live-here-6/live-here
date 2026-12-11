import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import InAppBrowserGate from './InAppBrowserGate.tsx';

const IOS_KAKAO =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 25.9.0';
const IOS_NAVER =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 NAVER(inapp; search; 2000; 12.10.0)';

const setUa = (ua: string) =>
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua);

describe('InAppBrowserGate', () => {
  let hrefSet: (v: string) => void;

  beforeEach(() => {
    sessionStorage.clear();
    hrefSet = vi.fn<(v: string) => void>();
    const loc = window.location;
    vi.spyOn(window, 'location', 'get').mockReturnValue({
      ...loc,
      pathname: '/',
      get href() {
        return 'https://livehere.site/';
      },
      set href(v: string) {
        hrefSet(v);
      },
    } as Location);
  });
  afterEach(() => vi.restoreAllMocks());

  it('기기 브라우저면 앱을 그대로 보여 준다', () => {
    setUa('Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile Safari/537.36');
    render(<InAppBrowserGate>앱</InAppBrowserGate>);
    expect(screen.getByText('앱')).toBeInTheDocument();
    expect(hrefSet).not.toHaveBeenCalled();
  });

  it('카카오톡이면 한 번 바깥 브라우저로 넘기고 안내를 보여 준다', () => {
    setUa(IOS_KAKAO);
    render(<InAppBrowserGate>앱</InAppBrowserGate>);
    expect(hrefSet).toHaveBeenCalledTimes(1);
    expect(vi.mocked(hrefSet).mock.calls[0][0]).toMatch(
      /^kakaotalk:\/\/web\/openExternal/,
    );
    expect(screen.queryByText('앱')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '여기서 계속 보기' }));
    expect(screen.getByText('앱')).toBeInTheDocument();
  });

  it('아이폰 네이버 앱은 넘기지 못하니 여는 법을 안내한다', () => {
    setUa(IOS_NAVER);
    render(<InAppBrowserGate>앱</InAppBrowserGate>);
    expect(hrefSet).not.toHaveBeenCalled();
    expect(
      screen.getByRole('button', { name: '주소 복사' }),
    ).toBeInTheDocument();
  });
});
