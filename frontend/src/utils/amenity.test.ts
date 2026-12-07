import { toggleAmenity } from './amenity.ts';

describe('toggleAmenity', () => {
  it('누른 순서대로 순위가 붙는다', () => {
    let selected = toggleAmenity([], 'SUBWAY');
    selected = toggleAmenity(selected, 'MART');
    selected = toggleAmenity(selected, 'PARK');
    expect(selected).toEqual(['SUBWAY', 'MART', 'PARK']);
  });

  it('다시 누르면 빠지고 뒤 순위가 앞으로 당겨진다', () => {
    expect(toggleAmenity(['SUBWAY', 'MART', 'PARK'], 'SUBWAY')).toEqual([
      'MART',
      'PARK',
    ]);
  });

  it('이미 3개면 새 시설은 추가하지 않는다', () => {
    expect(toggleAmenity(['SUBWAY', 'MART', 'PARK'], 'GYM')).toEqual([
      'SUBWAY',
      'MART',
      'PARK',
    ]);
  });
});
