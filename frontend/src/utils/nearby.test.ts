import type { ComparedDeal } from '../api/evaluation.ts';
import {
  dealCompare,
  dealMeta,
  dealPrice,
  dealTone,
  groupDeals,
  mapLimit,
  medianRent,
  rentTone,
  filterDeals,
  sortDeals,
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

describe('거래 필터', () => {
  it('가격표는 환산월세 중간값이고, 색은 중간값을 내 집과 비교한다', () => {
    const deals = [
      deal({ convertedRent: 56 }),
      deal({ convertedRent: 90 }),
      deal({ convertedRent: 61 }),
    ];
    expect(medianRent(deals)).toBe(61);
    expect(medianRent(deals.slice(0, 2))).toBe(73);
    expect(rentTone(61, 60)).toBe('PRICIER');
    expect(rentTone(60.2, 60)).toBe('CHEAPER');
    expect(rentTone(56, 60)).toBe('CHEAPER');
  });
  it('가격 비교 필터는 계약 조건과 함께 적용하며 비슷은 표시 가격 기준이다', () => {
    const samples = [
      deal({ convertedRent: 50 }),
      deal({ convertedRent: 60.1 }),
      deal({ convertedRent: 70, contractType: 'RENEWAL' }),
    ];
    expect(
      filterDeals(
        samples,
        { contract: 'ALL', cheaper: false, priceTone: 'SIMILAR' },
        60,
      ),
    ).toEqual([samples[1]]);
    expect(
      filterDeals(
        samples,
        { contract: 'ALL', cheaper: false, priceTone: 'PRICIER' },
        60,
      ),
    ).toEqual([samples[2]]);
    expect(
      filterDeals(
        samples,
        { contract: 'NEW', cheaper: false, priceTone: 'PRICIER' },
        60,
      ),
    ).toEqual([]);
    expect(
      filterDeals(
        samples,
        { contract: 'ALL', cheaper: false, priceTone: 'CHEAPER' },
        60,
      ),
    ).toEqual([samples[0]]);
  });
  const deals = [
    deal({ contractType: 'NEW', convertedRent: 55 }),
    deal({ contractType: 'RENEWAL', convertedRent: 70 }),
    deal({ contractType: 'UNKNOWN', convertedRent: 55 }),
  ];
  it('전체에는 계약 구분 미확인도 포함하고, 신규와 갱신은 각각 골라낸다', () => {
    expect(
      filterDeals(deals, { contract: 'ALL', cheaper: false }, 60),
    ).toHaveLength(3);
    expect(filterDeals(deals, { contract: 'NEW', cheaper: false }, 60)).toEqual(
      [deals[0]],
    );
    expect(
      filterDeals(deals, { contract: 'RENEWAL', cheaper: false }, 60),
    ).toEqual([deals[1]]);
  });
  it('저렴 필터는 계약 구분과 AND 조건이며 가격표와 동일한 반올림 경계를 쓴다', () => {
    expect(
      filterDeals(deals, { contract: 'RENEWAL', cheaper: true }, 60),
    ).toEqual([]);
    expect(filterDeals(deals, { contract: 'ALL', cheaper: true }, 60)).toEqual([
      deals[0],
      deals[2],
    ]);
    expect(
      filterDeals(
        [deal({ convertedRent: 59.9 })],
        { contract: 'ALL', cheaper: true },
        60,
      ),
    ).toEqual([]);
  });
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

describe('sortDeals', () => {
  const deals = [
    deal({ address: 'A', convertedRent: 70, contractDate: '2026-09-01' }),
    deal({ address: 'A', convertedRent: 50, contractDate: '2026-01-01' }),
    deal({ address: 'B', convertedRent: 60, contractDate: '2026-10-01' }),
    deal({ address: 'C', convertedRent: 80, contractDate: '2026-05-01' }),
  ];
  const rents = (list: typeof deals) => list.map((item) => item.convertedRent);
  it('낮은 가격순은 환산월세가 낮은 거래부터', () => {
    expect(rents(sortDeals(deals, 'PRICE'))).toEqual([50, 60, 70, 80]);
  });
  it('최신 계약순은 계약일이 늦은 거래부터', () => {
    expect(rents(sortDeals(deals, 'RECENT'))).toEqual([60, 70, 80, 50]);
  });
  it('가까운 순은 같은 건물이면 최근 계약부터, 좌표 없는 주소는 맨 뒤', () => {
    const distance = { A: 300, C: 100 } as Record<string, number>;
    expect(
      rents(sortDeals(deals, 'DISTANCE', (address) => distance[address])),
    ).toEqual([80, 70, 50, 60]);
  });
});

describe('가격표', () => {
  it('만원 단위로 내 집과 비교해 저렴, 비쌈, 비슷을 붙인다', () => {
    expect(dealTone(deal({ convertedRent: 58.8 }), 64.8)).toBe('CHEAPER');
    expect(dealTone(deal({ convertedRent: 68.7 }), 64.8)).toBe('PRICIER');
    expect(dealTone(deal({ convertedRent: 65.2 }), 64.8)).toBe('SIMILAR');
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
      '환산 월세 58.8만원, 내 집보다 6만원 낮음',
    );
    expect(dealCompare(deal({ convertedRent: 70.1 }), 64.8)).toBe(
      '환산 월세 70.1만원, 내 집보다 5만원 높음',
    );
    expect(dealCompare(deal({ convertedRent: 64.6 }), 64.8)).toBe(
      '환산 월세 64.6만원, 내 집과 비슷',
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
