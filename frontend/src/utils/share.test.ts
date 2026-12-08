import { afterEach, describe, expect, it, vi } from 'vitest';
import { shareOrCopy, shareText, type ShareInput } from './share.ts';

const input: ShareInput = {
  name: '관악 푸르지오',
  result: { displayScore: 60, verdict: 'MAYBE' },
  deposit: 1000,
  monthlyRent: 95,
  workplace: '서울시청',
  price: { priceScore: 72, diffRate: 6.2 },
  commute: { totalMinutes: 45, commuteScore: 65 },
  amenities: {
    amenityScore: 48,
    items: [
      {
        rank: 1,
        type: 'CONVENIENCE_STORE',
        nearestWalkMinutes: 3,
        status: 'SATISFIED',
        countWithin500m: 2,
        score: 100,
        placeName: null,
        lat: null,
        lng: null,
      },
    ],
  },
};

describe('shareText', () => {
  it('집 이름, 총점, 항목 점수, 샘플 링크를 담는다', () => {
    expect(shareText(input)).toBe(
      [
        '[여기살각] 관악 푸르지오 확인 결과',
        '총점 60점, 고민각',
        '',
        '가격 72점: 보증금 1,000만원 / 월세 95만원',
        '주변보다 6% 높아요',
        '출퇴근 65점: 서울시청까지 45분',
        '생활 시설 48점: 편의점이 가까워요',
        '',
        '나도 확인해 보기 👉 https://livehere.site/sample',
      ].join('\n'),
    );
  });

  it('가격을 빼면 금액 없이 점수와 비교만 보낸다', () => {
    const text = shareText(input, false);
    expect(text).toContain('가격 72점, 주변보다 6% 높아요');
    expect(text).not.toMatch(/보증금|월세|1,000/);
  });

  it('점수가 없는 항목은 뺀다', () => {
    const text = shareText({
      ...input,
      price: { priceScore: null, diffRate: null },
      amenities: null,
    });
    expect(text).not.toContain('가격');
    expect(text).not.toContain('생활 시설');
    expect(text).toContain('출퇴근 65점');
  });
});

describe('shareOrCopy', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('공유 창이 없으면 클립보드에 복사한다', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    expect(await shareOrCopy('글')).toBe('copied');
    expect(writeText).toHaveBeenCalledWith('글');
  });

  it('공유 창을 닫으면 복사하지 않는다', async () => {
    const writeText = vi.fn();
    vi.stubGlobal('navigator', {
      share: vi.fn().mockRejectedValue(new DOMException('', 'AbortError')),
      clipboard: { writeText },
    });
    expect(await shareOrCopy('글')).toBe('cancelled');
    expect(writeText).not.toHaveBeenCalled();
  });
});
