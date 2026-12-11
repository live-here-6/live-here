import { describe, expect, it } from 'vitest';
import type { SavedSummary } from '../../api/evaluation.ts';
import { clashPlaces, groupSaved, savedPlace } from './savedList.ts';

function saved(
  id: string,
  address: string,
  buildingName: string | null,
  nickname: string | null = null,
): SavedSummary {
  return {
    id,
    nickname,
    createdAt: '2026-12-10T10:00:00',
    house: {
      address,
      buildingName,
      bdMgtSn: `${address}-sn`,
      buildingType: 'OFFICETEL',
      deposit: 1000,
      monthlyRent: 70,
      exclusiveArea: 24,
    },
    criteria: {
      workplace: { address: '회사', latitude: 0, longitude: 0 },
      preset: 'BALANCED',
      weights: { PRICE: 30, COMMUTE: 35, AMENITY: 35 },
      amenities: [],
    },
  } as unknown as SavedSummary;
}

describe('savedPlace', () => {
  it('건물 이름이 있으면 건물 이름, 없으면 시와 구, 괄호를 뺀 도로명', () => {
    expect(
      savedPlace(
        saved(
          'a',
          '서울특별시 강남구 테헤란로 152 (역삼동)',
          '강남파이낸스센터',
        ).house,
      ),
    ).toBe('강남파이낸스센터');
    expect(
      savedPlace(
        saved('b', '서울특별시 강남구 테헤란로 221 (역삼동)', null).house,
      ),
    ).toBe('테헤란로 221');
  });
});

describe('clashPlaces', () => {
  it('이름이 같은 다른 집에만 건물 이름이나 주소를 붙인다', () => {
    const groups = groupSaved([
      saved('a', '서울특별시 강남구 테헤란로 152 (역삼동)', '강남파이낸스센터'),
      saved('b', '서울특별시 강남구 테헤란로 221 (역삼동)', null),
      saved('c', '서울특별시 관악구 봉천로 1 (봉천동)', null),
    ]);
    const places = clashPlaces(groups);
    expect([...places.values()].sort()).toEqual([
      '강남파이낸스센터',
      '테헤란로 221',
    ]);
    expect(places.size).toBe(2);
  });

  it('별명으로 이미 구별되면 붙이지 않는다', () => {
    const groups = groupSaved([
      saved(
        'a',
        '서울특별시 강남구 테헤란로 152 (역삼동)',
        '강남파이낸스센터',
        '회사 앞',
      ),
      saved('b', '서울특별시 강남구 테헤란로 221 (역삼동)', null),
    ]);
    expect(clashPlaces(groups).size).toBe(0);
  });
});
