import { describe, expect, it } from 'vitest';
import { detectInApp, externalBrowserUrl } from './inAppBrowser.ts';

const IOS_KAKAO =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 25.9.0';
const ANDROID_KAKAO =
  'Mozilla/5.0 (Linux; Android 14; SM-S711N Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 KAKAOTALK/25.9.0 (INAPP)';
const IOS_NAVER =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 NAVER(inapp; search; 2000; 12.10.0)';
const ANDROID_INSTA =
  'Mozilla/5.0 (Linux; Android 14; SM-S711N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 Instagram 350.0';
const IOS_LINE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.0.0';
const IOS_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const IOS_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1';
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 14; SM-S711N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const SAMSUNG =
  'Mozilla/5.0 (Linux; Android 14; SM-S711N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0 Mobile Safari/537.36';
const IOS_UNKNOWN_WEBVIEW =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';

describe('detectInApp', () => {
  it('앱 안 브라우저를 가린다', () => {
    expect(detectInApp(IOS_KAKAO)).toBe('kakao');
    expect(detectInApp(ANDROID_KAKAO)).toBe('kakao');
    expect(detectInApp(IOS_NAVER)).toBe('naver');
    expect(detectInApp(ANDROID_INSTA)).toBe('instagram');
    expect(detectInApp(IOS_LINE)).toBe('line');
    expect(detectInApp(IOS_UNKNOWN_WEBVIEW)).toBe('webview');
  });

  it('기기 브라우저는 그대로 둔다', () => {
    for (const ua of [IOS_SAFARI, IOS_CHROME, ANDROID_CHROME, SAMSUNG]) {
      expect(detectInApp(ua)).toBeNull();
    }
  });
});

describe('externalBrowserUrl', () => {
  const href = 'https://livehere.site/sample?x=1#top';

  it('카카오톡은 카카오톡의 바깥 브라우저 열기 주소를 쓴다', () => {
    expect(externalBrowserUrl(href, IOS_KAKAO, 'kakao')).toBe(
      `kakaotalk://web/openExternal?url=${encodeURIComponent(href)}`,
    );
  });

  it('라인은 openExternalBrowser를 붙인다', () => {
    expect(externalBrowserUrl(href, IOS_LINE, 'line')).toBe(
      'https://livehere.site/sample?x=1&openExternalBrowser=1#top',
    );
  });

  it('안드로이드의 다른 앱은 크롬 인텐트로 연다', () => {
    expect(externalBrowserUrl(href, ANDROID_INSTA, 'instagram')).toBe(
      'intent://livehere.site/sample?x=1#Intent;scheme=https;package=com.android.chrome;' +
        `S.browser_fallback_url=${encodeURIComponent(href)};end`,
    );
  });

  it('아이폰의 다른 앱은 열 주소가 없다', () => {
    expect(externalBrowserUrl(href, IOS_NAVER, 'naver')).toBeNull();
  });
});
