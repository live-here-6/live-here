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
        categoryName: null,
        address: null,
        placeUrl: null,
      },
    ],
  },
};

describe('shareText', () => {
  it('친구에게 쓰듯 집 이름, 총점, 항목 요약, 샘플 링크를 담는다', () => {
    expect(shareText(input)).toBe(
      [
        '관악 푸르지오 확인해 봤어요',
        '60점, 고민각이에요',
        '',
        '월세 95만원 (보증금 1,000만원)',
        '가격이 주변보다 6% 높아요',
        '서울시청까지 45분 걸려요',
        '편의점이 가까워요',
        '',
        'https://livehere.site/sample',
      ].join('\n'),
    );
  });

  it('항목별 점수, 콜론, 이모지, 머리말은 넣지 않는다', () => {
    const text = shareText(input);
    expect(text).not.toMatch(/72점|65점|48점|:\s|👉|\[여기살각\]/u);
  });

  it('금액을 빼면 보증금과 월세 없이 비교만 보낸다', () => {
    const text = shareText(input, false);
    expect(text).toContain('가격이 주변보다 6% 높아요');
    expect(text).not.toMatch(/보증금|월세|1,000/);
  });

  it('보증금이나 월세가 0이면 없음으로 적는다', () => {
    expect(shareText({ ...input, deposit: 0 })).toContain(
      '월세 95만원 (보증금 없음)',
    );
    expect(shareText({ ...input, monthlyRent: 0 })).toContain(
      '보증금 1,000만원 (월세 없음)',
    );
  });

  it('점수가 없는 항목은 뺀다', () => {
    const text = shareText({
      ...input,
      price: { priceScore: null, diffRate: null },
      amenities: null,
    });
    expect(text).not.toContain('가격이');
    expect(text).not.toContain('편의점');
    expect(text).toContain('서울시청까지 45분 걸려요');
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
