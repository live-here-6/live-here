import { afterEach, describe, expect, it } from 'vitest';
import { clearReturnTo, peekReturnTo, rememberReturnTo } from './returnTo.ts';

afterEach(() => sessionStorage.clear());

describe('returnTo', () => {
  it('앱 안 주소는 적어 두고 꺼낼 수 있다', () => {
    rememberReturnTo('/saved/abc?view=nearby');
    expect(peekReturnTo()).toBe('/saved/abc?view=nearby');
    clearReturnTo();
    expect(peekReturnTo()).toBeNull();
  });

  it('다른 사이트 주소와 홈은 적지 않는다', () => {
    rememberReturnTo('//evil.example');
    expect(peekReturnTo()).toBeNull();
    rememberReturnTo('https://evil.example');
    expect(peekReturnTo()).toBeNull();
    rememberReturnTo('/');
    expect(peekReturnTo()).toBeNull();
  });
});
