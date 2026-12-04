import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ComparedDeal, PriceEvaluation } from '../../api/evaluation.ts';
import {
  addressToCoord,
  loadKakaoMaps,
  type KakaoCustomOverlay,
  type KakaoLatLng,
  type KakaoMap,
  type KakaoMaps,
} from '../../api/kakaoMap.ts';
import { BUILDING_TYPE_SHORT } from '../../constants/building.ts';
import {
  dealCompare,
  dealMeta,
  dealPrice,
  dealTone,
  groupDeals,
  mapLimit,
  tagLabel,
  type DealGroup,
} from '../../utils/nearby.ts';
import { areaRangeText, formatRadius } from '../../utils/result.ts';
import type { CheckRequest } from './checkState.ts';
import styles from './Nearby.module.css';
import ResultNav from './ResultNav.tsx';

// 반경 500m 원이 화면에 다 들어오는 지도 확대 수준. 1km면 한 단계 넓힌다
const MAP_LEVEL = { 500: 5, 1000: 6 } as Record<number, number>;
// 카카오 주소 검색을 동시에 몇 개까지 부를지
const GEOCODE_CONCURRENCY = 4;

type MapStatus = 'loading' | 'ready' | 'error';

interface Props {
  check: CheckRequest;
  price: PriceEvaluation;
  onBack: () => void;
}

// C1 주변 가격: 가격 비교에 쓴 실거래를 지도에 가격표로 보여 준다. 가격표를 누르면 C2 거래 상세.
// 거래에는 좌표가 없어 지번 주소를 카카오로 그때그때 좌표로 바꾼다. 바꾼 좌표는 저장하지 않는다 (카카오 정책, 보안각서)
export default function NearbyPrices({ check, price, onBack }: Props) {
  const myRent = price.inputConvertedRent;
  const groups = useMemo(() => groupDeals(price.deals), [price.deals]);
  const addresses = groups.map((group) => group.address);
  // 가격표를 그려 둘 자리 (주소별). 좌표를 찾은 자리만 지도에 붙인다
  const anchors = useMemo(
    () =>
      new Map(
        groups.map((group) => [group.address, document.createElement('div')]),
      ),
    [groups],
  );

  const mapElement = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<{ maps: KakaoMaps; map: KakaoMap } | null>(
    null,
  );
  const [status, setStatus] = useState<MapStatus>('loading');
  const [retryKey, setRetryKey] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const overlays = useRef(new Map<string, KakaoCustomOverlay>());
  // 거래 상세를 열면 그 가격표를 지도 가운데에 둔다 (지도 높이가 바뀌어도)
  const focus = useRef<KakaoLatLng | null>(null);

  // 못 찾은 주소나 카카오 오류는 지도에만 빠지고 목록 수에는 남는다
  const coords = useQuery({
    queryKey: ['deal-coords', addresses],
    queryFn: () =>
      mapLimit(addresses, GEOCODE_CONCURRENCY, (address) =>
        addressToCoord(address).catch(() => null),
      ),
    enabled: status === 'ready',
    staleTime: Infinity,
  });

  // 지도, 반경 원, 내 집 표시
  useEffect(() => {
    let cancelled = false;
    const element = mapElement.current;
    const cleanups: (() => void)[] = [];

    loadKakaoMaps()
      .then((maps) => {
        if (cancelled || !element) return;
        const center = new maps.LatLng(check.lat, check.lng);
        const kakaoMap = new maps.Map(element, {
          center,
          level: MAP_LEVEL[price.radiusMeters] ?? 6,
        });
        new maps.Circle({
          center,
          radius: price.radiusMeters,
          strokeWeight: 1.5,
          strokeColor: '#00C89D',
          strokeOpacity: 1,
          strokeStyle: 'solid',
          fillColor: '#00C89D',
          fillOpacity: 0.1,
        }).setMap(kakaoMap);

        const base = document.createElement('div');
        base.className = styles.basePoint;
        base.setAttribute('aria-label', '내 집');
        new maps.CustomOverlay({
          position: center,
          content: base,
          zIndex: 1,
        }).setMap(kakaoMap);

        // 원 오른쪽 아래 테두리에 반경을 적는다
        const label = document.createElement('span');
        label.className = styles.radiusLabel;
        label.textContent = formatRadius(price.radiusMeters);
        const offset = (price.radiusMeters * Math.SQRT1_2) / 111_320;
        new maps.CustomOverlay({
          position: new maps.LatLng(
            check.lat - offset,
            check.lng + offset / Math.cos((check.lat * Math.PI) / 180),
          ),
          content: label,
          xAnchor: 0,
          yAnchor: 0,
        }).setMap(kakaoMap);

        // 거래 상세를 열고 닫으면 지도 높이가 바뀐다
        if (typeof ResizeObserver !== 'undefined') {
          const observer = new ResizeObserver(() => {
            kakaoMap.relayout();
            if (focus.current) kakaoMap.setCenter(focus.current);
          });
          observer.observe(element);
          cleanups.push(() => observer.disconnect());
        }

        setMap({ maps, map: kakaoMap });
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });

    return () => {
      cancelled = true;
      for (const cleanup of cleanups) cleanup();
      setMap(null);
      element?.replaceChildren();
    };
    // 지도는 처음과 "다시 시도"에만 만든다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryKey]);

  // 좌표를 찾은 주소마다 가격표 자리를 지도에 붙인다
  useEffect(() => {
    if (!map || !coords.data) return;
    const created = new Map<string, KakaoCustomOverlay>();
    coords.data.forEach((coord, index) => {
      const anchor = anchors.get(addresses[index]);
      if (!coord || !anchor) return;
      const overlay = new map.maps.CustomOverlay({
        position: new map.maps.LatLng(coord.lat, coord.lng),
        content: anchor,
        yAnchor: 1.2,
        zIndex: 2,
        clickable: true,
      });
      overlay.setMap(map.map);
      created.set(addresses[index], overlay);
    });
    overlays.current = created;
    return () => {
      for (const overlay of created.values()) overlay.setMap(null);
      overlays.current = new Map();
    };
    // addresses는 anchors와 함께 바뀐다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, coords.data, anchors]);

  // 고른 가격표가 다른 가격표에 가리지 않게 올린다
  useEffect(() => {
    for (const [address, overlay] of overlays.current) {
      overlay.setZIndex(address === selected ? 3 : 2);
    }
  }, [selected, map, coords.data, anchors]);

  const selectedGroup = groups.find((group) => group.address === selected);

  const select = (index: number) => {
    const coord = coords.data?.[index];
    if (map && coord) {
      focus.current = new map.maps.LatLng(coord.lat, coord.lng);
      map.map.panTo(focus.current);
    }
    setSelected(groups[index].address);
  };
  const closeDetail = () => {
    focus.current = null;
    setSelected(null);
  };
  const placedDeals = coords.data
    ? groups
        .filter((_, index) => coords.data[index] !== null)
        .reduce((sum, group) => sum + group.deals.length, 0)
    : null;

  return (
    <div className={styles.screen}>
      <ResultNav
        title={selectedGroup ? '거래 상세' : '주변 가격'}
        onBack={selectedGroup ? closeDetail : onBack}
        backLabel={selectedGroup ? '거래 상세 닫기' : '결과 화면으로 돌아가기'}
      />

      <div className={styles.mapArea}>
        <div ref={mapElement} className={styles.map} />

        {status === 'loading' && (
          <p className={styles.mapMessage}>지도를 불러오고 있어요</p>
        )}
        {status === 'error' && (
          <div className={styles.mapMessage} role="alert">
            <p>지도를 불러오지 못했어요.</p>
            <button
              type="button"
              className={styles.retry}
              onClick={() => {
                setStatus('loading');
                setRetryKey((key) => key + 1);
              }}
            >
              다시 시도
            </button>
          </div>
        )}
        {status === 'ready' && coords.isPending && groups.length > 0 && (
          <p className={styles.mapNotice} role="status">
            거래 위치를 찾고 있어요
          </p>
        )}

        {groups.map((group, index) => {
          const anchor = anchors.get(group.address);
          return (
            anchor &&
            createPortal(
              <PriceTag
                group={group}
                myRent={myRent}
                selected={group.address === selected}
                onSelect={() => select(index)}
              />,
              anchor,
              group.address,
            )
          );
        })}
      </div>

      {selectedGroup ? (
        <DealDetail
          group={selectedGroup}
          myRent={myRent}
          onClose={closeDetail}
        />
      ) : (
        <Info check={check} price={price} placedDeals={placedDeals} />
      )}
    </div>
  );
}

function PriceTag({
  group,
  myRent,
  selected,
  onSelect,
}: {
  group: DealGroup;
  myRent: number;
  selected: boolean;
  onSelect: () => void;
}) {
  const [latest] = group.deals;
  return (
    <button
      type="button"
      className={styles.tag}
      data-tone={dealTone(latest, myRent)}
      data-contract={latest.contractType}
      aria-pressed={selected}
      aria-label={`${tagLabel(group, myRent)}, ${shortAddress(group.address)} 거래 ${group.deals.length}건`}
      onClick={onSelect}
    >
      {tagLabel(group, myRent)}
    </button>
  );
}

// C1 아래 정보. placedDeals는 지도에 찍은 거래 수 (아직 찾는 중이면 null)
function Info({
  check,
  price,
  placedDeals,
}: {
  check: CheckRequest;
  price: PriceEvaluation;
  placedDeals: number | null;
}) {
  const radius = formatRadius(price.radiusMeters);
  const total = price.deals.length;
  const missing = placedDeals === null ? 0 : Math.max(total - placedDeals, 0);
  return (
    <section className={styles.info} aria-labelledby="nearby-title">
      {price.radiusMeters > 500 && (
        <div className={styles.banner}>
          <strong className={styles.bannerTitle}>
            비교 범위를 {radius}로 넓혔어요
          </strong>
          <p className={styles.bannerText}>
            반경 500m 안의 비슷한 거래가 적어 {radius}까지 넓혔어요.
          </p>
        </div>
      )}
      <h1 id="nearby-title" className={styles.title}>
        {total > 0 ? `비슷한 거래 ${total}건` : '비슷한 거래가 없어요'}
        {missing > 0 && ` (지도에 ${placedDeals}건)`}
      </h1>
      <p className={styles.body}>
        반경 {radius}, {areaRangeText(price)}{' '}
        {BUILDING_TYPE_SHORT[check.buildingType]}, 최근 1년.
        {total > 0 && ' 가격표를 누르면 계약 조건을 볼 수 있어요.'}
        {missing > 0 &&
          `\n주소로 위치를 찾지 못한 거래 ${missing}건은 지도에 나오지 않아요.`}
      </p>
      {total > 0 && (
        <ul className={styles.legend} aria-label="가격표 보는 법">
          <li className={styles.legendItem}>
            <span className={styles.swatch} data-contract="NEW" />
            신규 계약
          </li>
          <li className={styles.legendItem}>
            <span className={styles.swatch} data-contract="RENEWAL" />
            갱신 계약
          </li>
          <li className={styles.legendNote}>둘 다 가격 비교에 넣어요</li>
        </ul>
      )}
    </section>
  );
}

// C2 거래 상세. 같은 지번의 거래가 여러 건이면 최근 계약부터 모두 보여 준다
function DealDetail({
  group,
  myRent,
  onClose,
}: {
  group: DealGroup;
  myRent: number;
  onClose: () => void;
}) {
  const place = shortAddress(group.address);
  return (
    <section className={styles.detail} aria-label="거래 상세">
      <div className={styles.deals}>
        <p className={styles.dealTag}>
          {group.deals[0].buildingName
            ? `${place} ${group.deals[0].buildingName}`
            : place}
          {group.deals.length > 1 && `, 거래 ${group.deals.length}건`}
        </p>
        <ul className={styles.dealList}>
          {group.deals.map((deal, index) => (
            <li key={index} className={styles.deal}>
              <DealItem deal={deal} myRent={myRent} />
            </li>
          ))}
        </ul>
      </div>
      <div className={styles.detailFooter}>
        <button type="button" className={styles.close} onClick={onClose}>
          닫고 지도 보기
        </button>
      </div>
    </section>
  );
}

function DealItem({ deal, myRent }: { deal: ComparedDeal; myRent: number }) {
  return (
    <>
      <p className={styles.dealPrice}>{dealPrice(deal)}</p>
      <p className={styles.dealMeta}>{dealMeta(deal)}</p>
      <p className={styles.dealCompare} data-tone={dealTone(deal, myRent)}>
        {dealCompare(deal, myRent)}
      </p>
    </>
  );
}

// 서울특별시 관악구 봉천동 892-30 → 봉천동 892-30
function shortAddress(address: string): string {
  return address.split(' ').slice(-2).join(' ');
}
