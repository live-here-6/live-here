import type { SavedHouse } from '../api/evaluation.ts';
import { savedAgo, savedDate, savedMoney, savedTitle } from './saved.ts';

const house: SavedHouse = {
  address: '서울특별시 관악구 봉천로 123 (봉천동)',
  buildingName: '관악 푸르지오',
  bdMgtSn: '1162010100117140000000001',
  buildingType: 'VILLA',
  deposit: 1000,
  monthlyRent: 55,
  exclusiveArea: 24,
};

test('제목은 동 이름, 집 종류, 면적', () => {
  expect(savedTitle(house)).toBe('봉천동 빌라 24㎡');
  expect(
    savedTitle({
      ...house,
      address: '서울특별시 관악구 봉천로 1',
    }),
  ).toBe('관악 푸르지오 빌라 24㎡');
});

test('금액과 날짜', () => {
  expect(savedMoney(house)).toBe('보증금 1,000 / 월세 55');
  expect(savedDate('2026-09-01T10:20:30')).toBe('2026.09.01');
});

test.each([
  [0, '0'],
  [9999, '9,999'],
  [10000, '1억'],
  [10001, '1억 1'],
  [15000, '1억 5,000'],
  [20000, '2억'],
])('보증금 %i만원은 지도와 같은 %s 표기를 쓴다', (deposit, expected) => {
  expect(savedMoney({ ...house, deposit })).toBe(
    `보증금 ${expected} / 월세 55`,
  );
});

test('얼마 전에 저장했는지', () => {
  const now = new Date(2026, 11, 4, 9);
  expect(savedAgo('2026-12-04T23:00:00', now)).toBe('오늘');
  expect(savedAgo('2026-12-01T10:00:00', now)).toBe('3일 전');
  expect(savedAgo('2026-11-20T10:00:00', now)).toBe('2주 전');
  expect(savedAgo('2026-09-01T10:00:00', now)).toBe('3달 전');
});
