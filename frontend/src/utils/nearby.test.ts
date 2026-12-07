import type { ComparedDeal } from '../api/evaluation.ts';
import {
  dealCompare,
  dealMeta,
  dealPrice,
  dealTone,
  groupDeals,
  mapLimit,
  tagLabel,
} from './nearby.ts';

const deal = (patch: Partial<ComparedDeal>): ComparedDeal => ({
  address: '서울특별시 관악구 봉천동 1-1',
  buildingName: null,
  floor: 3,
  exclusiveArea: 23.14,
  contractType: 'NEW',
  deposit: 1000,
  monthlyRent: 55,
  convertedRent: 58.83,
  contractDate: '2026-08-14',
  ...patch,
});

describe('groupDeals', () => {
  it('같은 지번 거래를 묶고 최근 계약을 앞에 둔다', () => {
    const groups = groupDeals([
      deal({ contractDate: '2026-03-02' }),
      deal({ address: '서울특별시 관악구 봉천동 2-1' }),
      deal({ contractDate: '2026-10-01' }),
    ]);
    expect(groups.map((group) => group.address)).toEqual([
      '서울특별시 관악구 봉천동 1-1',
      '서울특별시 관악구 봉천동 2-1',
    ]);
    expect(groups[0].deals.map((item) => item.contractDate)).toEqual([
      '2026-10-01',
      '2026-03-02',
    ]);
  });
});

describe('가격표', () => {
  it('만원 단위로 내 집과 비교해 저렴, 비쌈, 비슷을 붙인다', () => {
    expect(dealTone(deal({ convertedRent: 58.8 }), 64.8)).toBe('CHEAPER');
    expect(dealTone(deal({ convertedRent: 68.7 }), 64.8)).toBe('PRICIER');
    expect(dealTone(deal({ convertedRent: 65.2 }), 64.8)).toBe('SIMILAR');
  });

  it('가장 최근 거래를 보여 주고, 묶인 거래 수를 더한다', () => {
    const [group] = groupDeals([
      deal({}),
      deal({ contractDate: '2026-01-01' }),
    ]);
    expect(tagLabel(group, 64.8)).toBe('저렴 59 +1');
    expect(tagLabel({ ...group, deals: [deal({})] }, 64.8)).toBe('저렴 59');
  });
});

describe('거래 상세', () => {
  it('금액, 계약 조건, 내 집과의 차이를 적는다', () => {
    expect(dealPrice(deal({}))).toBe('보증금 1,000 / 월세 55');
    expect(dealPrice(deal({ deposit: 20000, monthlyRent: 0 }))).toBe(
      '전세 20,000',
    );
    expect(dealMeta(deal({}))).toBe('2026.08 계약, 신규, 3층, 전용 23.1㎡');
    // 계약 구분과 층을 모르면 뺀다
    expect(dealMeta(deal({ contractType: 'UNKNOWN', floor: null }))).toBe(
      '2026.08 계약, 전용 23.1㎡',
    );
    expect(dealCompare(deal({}), 64.8)).toBe(
      '월세로 치면 58.8만원, 내 집보다 6만원 저렴',
    );
    expect(dealCompare(deal({ convertedRent: 70.1 }), 64.8)).toBe(
      '월세로 치면 70.1만원, 내 집보다 5만원 비쌈',
    );
    expect(dealCompare(deal({ convertedRent: 64.6 }), 64.8)).toBe(
      '월세로 치면 64.6만원, 내 집과 비슷',
    );
  });
});

describe('mapLimit', () => {
  it('정한 수만큼만 동시에 부르고, 결과 순서를 지킨다', async () => {
    let running = 0;
    let peak = 0;
    const result = await mapLimit([30, 10, 20, 5, 1], 2, async (ms) => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, ms));
      running -= 1;
      return ms * 2;
    });
    expect(result).toEqual([60, 20, 40, 10, 2]);
    expect(peak).toBe(2);
  });
});
