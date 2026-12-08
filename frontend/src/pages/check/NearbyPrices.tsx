import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type {
  AmenityItem,
  ComparedDeal,
  PriceEvaluation,
} from '../../api/evaluation.ts';
import {
  addressToCoord,
  loadKakaoMaps,
  type KakaoCustomOverlay,
  type KakaoLatLng,
  type KakaoMap,
  type KakaoMaps,
} from '../../api/kakaoMap.ts';
import { AMENITY_LABEL } from '../../constants/amenity.ts';
import { BUILDING_TYPE_SHORT } from '../../constants/building.ts';
import {
  dealCompare,
  dealMeta,
  dealTone,
  DEFAULT_DEAL_FILTER,
  filterDeals,
  dealFilterLabel,
  type DealFilter,
  groupDeals,
  groupTone,
  mapLimit,
  tagLabel,
  type DealGroup,
} from '../../utils/nearby.ts';
import { areaRangeText, formatRadius, walkText } from '../../utils/result.ts';
import type { CheckRequest } from './checkState.ts';
import styles from './Nearby.module.css';
import ResultNav from './ResultNav.tsx';
import { useModal } from '../../hooks/useModal.ts';
import { formatNumber } from '../../utils/house.ts';
import { placeBadge } from '../../utils/mapBadgeLayout.ts';
import { clampMapCenter } from '../../utils/mapPanLimit.ts';
import {
  quadrantClusters,
  individualDeals,
  inViewport,
  type DealCluster,
} from '../../utils/nearbyClusters.ts';

// 반경 500m 원이 화면에 다 들어오는 지도 확대 수준. 1km면 한 단계 넓힌다
const MAP_LEVEL = { 500: 5, 1000: 6 } as Record<number, number>;
// 카카오 주소 검색을 동시에 몇 개까지 부를지
const GEOCODE_CONCURRENCY = 4;

type MapStatus = 'loading' | 'ready' | 'error';

interface Props {
  // 지도 가운데(내 집)와 집 종류. H3에서는 저장한 주소를 그때그때 좌표로 바꿔 넘긴다
  check: Pick<CheckRequest, 'lat' | 'lng' | 'buildingType'>;
  price: PriceEvaluation;
  // 내 1~3순위 시설 중 가장 가까운 곳. 좌표가 없으면 지도에 찍지 않는다
  places?: AmenityItem[];
  // "회사 강남역, 38분". 경로가 없으면 숨긴다
  commuteLine?: string | null;
  onBack: () => void;
}

// C1 주변 가격: 가격 비교에 쓴 실거래를 지도에 가격표로 보여 준다. 가격표를 누르면 C2 거래 상세.
// 거래에는 좌표가 없어 지번 주소를 카카오로 그때그때 좌표로 바꾼다. 바꾼 좌표는 저장하지 않는다 (카카오 정책, 보안각서)
// 시설 위치와 이름은 총평가 응답(카카오 장소 검색)을 그대로 보여 주기만 한다. 저장하지 않는다
export default function NearbyPrices({
  check,
  price,
  places = [],
  commuteLine,
  onBack,
}: Props) {
  const myRent = price.inputConvertedRent;
  const [filter, setFilter] = useState<DealFilter>(DEFAULT_DEAL_FILTER);
  const [filterOpen, setFilterOpen] = useState(false);
  // 필터 전 주소를 기준으로 좌표를 조회한다. 필터 변경 때 같은 주소를 다시 조회하지 않는다.
  const addresses = useMemo(
    () => [...new Set(price.deals.map((deal) => deal.address))],
    [price.deals],
  );
  const filteredDeals = useMemo(
    () => filterDeals(price.deals, filter, myRent),
    [price.deals, filter, myRent],
  );
  const groups = useMemo(() => groupDeals(filteredDeals), [filteredDeals]);
  const filterLabel = dealFilterLabel(filter);
  const [viewRevision, setViewRevision] = useState(0);
  const [selectedDealGroup, setSelectedDealGroup] = useState<DealGroup | null>(
    null,
  );
  const [listScope, setListScope] = useState<'all' | 'visible' | string[]>(
    'all',
  );
  const anchorCache = useRef(new Map<string, HTMLDivElement>());
  const [anchors, setAnchors] = useState(new Map<string, HTMLDivElement>());
  const [viewport, setViewport] = useState({ width: 390, height: 600 });

  const mapElement = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<{ maps: KakaoMaps; map: KakaoMap } | null>(
    null,
  );
  const [status, setStatus] = useState<MapStatus>('loading');
  const [retryKey, setRetryKey] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const overlays = useRef(new Map<string, KakaoCustomOverlay>());
  // 거래 상세를 열면 그 가격표를 지도 가운데에 둔다 (지도 높이가 바뀌어도)
  const focus = useRef<KakaoLatLng | null>(null);

  // 못 찾은 주소(null)나 카카오 오류(undefined)는 지도에만 빠지고 목록 수에는 남는다.
  // 오류가 섞인 결과는 캐시로 계속 쓰지 않고, 다시 열거나 "다시 시도"하면 새로 찾는다
  const coords = useQuery({
    queryKey: ['deal-coords', addresses],
    queryFn: () =>
      mapLimit(addresses, GEOCODE_CONCURRENCY, (address) =>
        addressToCoord(address).catch(() => undefined),
      ),
    enabled: status === 'ready',
    staleTime: (query) =>
      query.state.data?.includes(undefined) ? 0 : Infinity,
  });
  const coordsFailed = coords.data?.includes(undefined) ?? false;
  const coordsByAddress = useMemo(
    () =>
      new Map(
        addresses.map((address, index) => [address, coords.data?.[index]]),
      ),
    [addresses, coords.data],
  );
  const projected = useMemo(() => {
    if (!map) return [];
    const projection = map.map.getProjection();
    return groups.flatMap((group) => {
      const coord = coordsByAddress.get(group.address);
      if (!coord) return [];
      const pixel = projection.containerPointFromCoords(
        new map.maps.LatLng(coord.lat, coord.lng),
      );
      return [{ group, ...coord, x: pixel.x, y: pixel.y }];
    });
    // idle/리사이즈 때 SDK의 최신 화면 좌표로 다시 계산한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, groups, coordsByAddress, viewRevision]);
  // 클릭과 수동 확대 모두 최초 반경 화면보다 확대하면 주소별 가격표를 표시한다.
  const detailZoom = map
    ? map.map.getLevel() < (MAP_LEVEL[price.radiusMeters] ?? 6)
    : false;
  const maxZoom = map?.map.getLevel() === 1;
  const clusters = useMemo<DealCluster[]>(() => {
    const points = projected;
    return (
      maxZoom
        ? individualDeals(points)
        : detailZoom
          ? points.map((point) => ({
              id: JSON.stringify(['address', point.group.address]),
              members: [point],
              count: point.group.deals.length,
              anchor: point,
            }))
          : quadrantClusters(points, { lat: check.lat, lng: check.lng })
    ).filter((cluster) =>
      inViewport(cluster.anchor, viewport.width, viewport.height, 140),
    );
  }, [
    projected,
    viewport.width,
    viewport.height,
    detailZoom,
    maxZoom,
    check.lat,
    check.lng,
  ]);
  useEffect(() => {
    const cache = anchorCache.current;
    const visible = new Set(clusters.map((cluster) => cluster.id));
    for (const id of cache.keys()) if (!visible.has(id)) cache.delete(id);
    for (const cluster of clusters)
      if (!cache.has(cluster.id))
        cache.set(cluster.id, document.createElement('div'));
    setAnchors(new Map(cache));
  }, [clusters]);
  const visibleAddresses = new Set(
    projected
      .filter((p) => inViewport(p, viewport.width, viewport.height))
      .map((p) => p.group.address),
  );
  const listedGroups = groups.filter(
    (group) =>
      listScope === 'all' ||
      (listScope === 'visible'
        ? visibleAddresses.has(group.address)
        : listScope.includes(group.address)),
  );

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
        kakaoMap.setMaxLevel(MAP_LEVEL[price.radiusMeters] ?? 6);
        const circle = new maps.Circle({
          center,
          radius: price.radiusMeters,
          strokeWeight: 1.5,
          strokeColor: '#00C89D',
          strokeOpacity: 1,
          strokeStyle: 'solid',
          fillColor: '#00C89D',
          fillOpacity: 0.1,
        });
        circle.setMap(kakaoMap);
        cleanups.push(() => circle.setMap(null));

        const base = document.createElement('div');
        base.className = styles.basePoint;
        base.setAttribute('aria-label', '내 집');
        const homeOverlay = new maps.CustomOverlay({
          position: center,
          content: base,
          zIndex: 30,
        });
        homeOverlay.setMap(kakaoMap);
        cleanups.push(() => homeOverlay.setMap(null));

        // 거래 상세는 가격표 바깥(지도 빈 곳)을 누르면 닫는다. 가격표는 clickable이라 여기로 오지 않는다
        const closeOnMap = () => {
          focus.current = null;
          setSelected(null);
          setSelectedDealGroup(null);
          setListScope('all');
          setListOpen(false);
        };
        const refreshView = () => {
          setViewport({
            width: element.clientWidth || 390,
            height: element.clientHeight || 600,
          });
          setViewRevision((revision) => revision + 1);
        };
        refreshView();
        let correctingCenter = false;
        const limitPan = () => {
          if (correctingCenter) return;
          const current = kakaoMap.getCenter();
          const limited = clampMapCenter(
            { lat: current.getLat(), lng: current.getLng() },
            { lat: check.lat, lng: check.lng },
            price.radiusMeters,
          );
          if (
            Math.abs(limited.lat - current.getLat()) < 1e-8 &&
            Math.abs(limited.lng - current.getLng()) < 1e-8
          )
            return;
          correctingCenter = true;
          try {
            kakaoMap.setCenter(new maps.LatLng(limited.lat, limited.lng));
          } finally {
            correctingCenter = false;
          }
        };
        maps.event.addListener(kakaoMap, 'center_changed', limitPan);
        maps.event.addListener(kakaoMap, 'click', closeOnMap);
        maps.event.addListener(kakaoMap, 'idle', refreshView);
        cleanups.push(() => {
          maps.event.removeListener(kakaoMap, 'center_changed', limitPan);
          maps.event.removeListener(kakaoMap, 'click', closeOnMap);
          maps.event.removeListener(kakaoMap, 'idle', refreshView);
        });

        // 거래 상세를 열고 닫으면 지도 높이가 바뀐다
        if (typeof ResizeObserver !== 'undefined') {
          const observer = new ResizeObserver(() => {
            kakaoMap.relayout();
            if (focus.current) {
              const current = kakaoMap.getCenter();
              if (
                current.getLat() !== focus.current.getLat() ||
                current.getLng() !== focus.current.getLng()
              )
                kakaoMap.setCenter(focus.current);
            }
            refreshView();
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

  // 표시할 묶음만 DOM을 만들고, 변하지 않은 오버레이는 재사용한다.
  useEffect(() => {
    if (!map) return;
    const current = overlays.current;
    const ids = new Set(clusters.map((cluster) => cluster.id));
    for (const [id, overlay] of current)
      if (!ids.has(id)) {
        overlay.setMap(null);
        current.delete(id);
      }
    clusters.forEach((cluster) => {
      if (current.has(cluster.id)) return;
      const anchor = anchors.get(cluster.id);
      // 포털 컨테이너가 준비된 다음 지도에 붙인다. 빈 오버레이를 등록하면 배지가 사라진다.
      if (!anchor) return;
      const overlay = new map.maps.CustomOverlay({
        position: new map.maps.LatLng(cluster.anchor.lat, cluster.anchor.lng),
        content: anchor,
        yAnchor: 1.2,
        zIndex: 2,
        clickable: true,
      });
      overlay.setMap(map.map);
      current.set(cluster.id, overlay);
    });
  }, [map, clusters, anchors]);
  useEffect(() => {
    const current = overlays.current;
    return () => {
      for (const overlay of current.values()) overlay.setMap(null);
      current.clear();
    };
  }, [map]);

  // 시설은 거래 배지보다 위에, 같은 자리에서는 사용자의 우선순위대로 표시한다.
  const placed = places.filter(
    (item): item is AmenityItem & { lat: number; lng: number } =>
      item.lat !== null && item.lng !== null,
  );
  useEffect(() => {
    if (!map) return;
    const created = placed.map((item) => {
      const label = `${AMENITY_LABEL[item.type]} ${walkText(item.nearestWalkMinutes ?? 0)}`;
      const content = document.createElement('div');
      content.className = styles.place;
      content.setAttribute(
        'aria-label',
        `${item.rank}순위 ${item.placeName ?? AMENITY_LABEL[item.type]}, 걸어서 ${walkText(item.nearestWalkMinutes ?? 0)}`,
      );
      const rank = document.createElement('span');
      rank.className = styles.placeRank;
      rank.textContent = String(item.rank);
      content.append(rank, label);
      const overlay = new map.maps.CustomOverlay({
        position: new map.maps.LatLng(item.lat, item.lng),
        content,
        zIndex: 20 - item.rank,
      });
      overlay.setMap(map.map);
      return overlay;
    });
    return () => {
      for (const overlay of created) overlay.setMap(null);
    };
    // places는 받은 평가가 바뀔 때만 바뀐다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, places]);

  // 옮겨 배치된 가격표 위에서 확대해도 실제 거래 위치를 놓치지 않는다.
  useEffect(() => {
    if (!map) return;
    const cleanups: Array<() => void> = [];
    for (const cluster of clusters) {
      const anchor = anchors.get(cluster.id);
      if (!anchor) continue;
      const wheel = (event: WheelEvent) => {
        event.preventDefault();
        event.stopPropagation();
        const target = new map.maps.LatLng(
          cluster.anchor.lat,
          cluster.anchor.lng,
        );
        map.map.panTo(target);
        map.map.setLevel(
          Math.min(
            MAP_LEVEL[price.radiusMeters] ?? 6,
            Math.max(1, map.map.getLevel() + (event.deltaY > 0 ? 1 : -1)),
          ),
          { anchor: target },
        );
      };
      anchor.addEventListener('wheel', wheel, { passive: false });
      cleanups.push(() => anchor.removeEventListener('wheel', wheel));
    }
    return () => cleanups.forEach((cleanup) => cleanup());
  }, [map, anchors, clusters, price.radiusMeters]);

  // 시설과 중심점을 먼저 보호하고 거래 배지를 가까운 빈 공간으로 옮긴다.
  useEffect(() => {
    if (!map) return;
    const frame = requestAnimationFrame(() => {
      const element = mapElement.current;
      if (!element) return;

      const occupied = Array.from(
        element.querySelectorAll(`.${styles.place}, .${styles.basePoint}`),
        (node) => node.getBoundingClientRect(),
      );
      for (const anchor of anchors.values()) anchor.style.transform = '';
      for (const anchor of anchors.values()) {
        if (!anchor.isConnected) continue;
        const original = anchor.getBoundingClientRect();
        if (!original.width || !original.height) continue;
        const layout = placeBadge(
          {
            left: original.left,
            top: original.top,
            width: original.width,
            height: original.height,
          },
          occupied,
        );
        anchor.style.transform = `translate(${layout.x}px, ${layout.y}px)`;
        anchor.querySelector('[data-badge-leader]')?.remove();
        occupied.push({
          ...original,
          left: layout.rect.left,
          top: layout.rect.top,
          right: layout.rect.left + original.width,
          bottom: layout.rect.top + original.height,
          width: original.width,
          height: original.height,
          x: layout.rect.left,
          y: layout.rect.top,
          toJSON: () => ({}),
        });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [map, anchors, places, viewRevision]);

  // 고른 가격표가 다른 가격표에 가리지 않게 올린다
  useEffect(() => {
    for (const cluster of clusters) {
      overlays.current
        .get(cluster.id)
        ?.setZIndex(
          cluster.members.some((member) => member.group.address === selected)
            ? 3
            : 2,
        );
    }
  }, [selected, map, clusters, anchors]);

  const selectedGroup = groups.find((group) => group.address === selected);

  const openCluster = (cluster: DealCluster) => {
    setSelectedDealGroup(maxZoom ? cluster.anchor.group : null);
    focus.current = null;
    setSelected(null);
    const sameLocation = cluster.members.every(
      (member) =>
        Math.abs(member.lat - cluster.anchor.lat) < 0.000001 &&
        Math.abs(member.lng - cluster.anchor.lng) < 0.000001,
    );
    if (
      map &&
      (!detailZoom || (cluster.members.length > 1 && !sameLocation)) &&
      map.map.getLevel() > 1
    ) {
      setListOpen(false);
      const bounds = new map.maps.LatLngBounds();
      for (const member of cluster.members)
        bounds.extend(new map.maps.LatLng(member.lat, member.lng));
      // 실제 거래 위치를 모두 담는 범위로 이동한다. SDK가 이동 거리와 확대 수준에 맞춰 애니메이션한다.
      if (sameLocation) {
        const target = new map.maps.LatLng(
          cluster.anchor.lat,
          cluster.anchor.lng,
        );
        map.map.panTo(target);
        map.map.setLevel(3, { animate: { duration: 300 }, anchor: target });
      } else {
        map.map.panTo(bounds, 64);
      }
      setViewRevision((revision) => revision + 1);
      return;
    }
    setListScope(cluster.members.map((member) => member.group.address));
    setListOpen(true);
  };
  const closeDetail = () => {
    setSelectedDealGroup(null);
    focus.current = null;
    setSelected(null);
    setListOpen(false);
  };
  const placedDeals = coords.data
    ? groups
        .filter((group) => coordsByAddress.get(group.address))
        .reduce((sum, group) => sum + group.deals.length, 0)
    : null;

  return (
    <div className={styles.screen}>
      <div className={styles.navWrap}>
        <ResultNav
          title={selectedGroup ? '거래 상세' : '주변 가격'}
          onBack={selectedGroup || listOpen ? closeDetail : onBack}
          backLabel={
            selectedGroup
              ? '거래 상세 닫기'
              : listOpen
                ? '거래 목록 닫기'
                : '결과 화면으로 돌아가기'
          }
        />
        <button
          type="button"
          className={styles.filterTrigger}
          aria-haspopup="dialog"
          aria-expanded={filterOpen}
          aria-controls="nearby-filter"
          onClick={() => setFilterOpen(true)}
        >
          {filterLabel ? `필터 · ${filterLabel}` : '필터'} ▾
        </button>
      </div>
      {filterOpen && (
        <FilterPanel
          value={filter}
          onClose={() => setFilterOpen(false)}
          onApply={(next) => {
            setFilter(next);
            setSelectedDealGroup(null);
            setListScope('all');
            setFilterOpen(false);
            setSelected(null);
            focus.current = null;
          }}
        />
      )}

      <div className={styles.mapArea}>
        <div ref={mapElement} className={styles.map} />
        {status === 'ready' && commuteLine && (
          <p className={styles.commute}>{commuteLine}</p>
        )}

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
        {status === 'ready' && coordsFailed && !coords.isFetching && (
          <p className={styles.mapNotice} role="alert">
            일부 거래 위치를 불러오지 못했어요 ·{' '}
            <button
              type="button"
              className={styles.noticeRetry}
              onClick={() => void coords.refetch()}
            >
              다시 시도
            </button>
          </p>
        )}

        {clusters.map((cluster) => {
          const group = cluster.anchor.group;
          const anchor = anchors.get(cluster.id);
          return (
            anchor &&
            createPortal(
              !detailZoom || (!maxZoom && cluster.members.length > 1) ? (
                <button
                  type="button"
                  className={styles.cluster}
                  aria-label={`거래 ${cluster.count}건`}
                  aria-pressed={
                    listOpen &&
                    Array.isArray(listScope) &&
                    cluster.members.every((member) =>
                      listScope.includes(member.group.address),
                    )
                  }
                  onClick={() => openCluster(cluster)}
                >
                  {cluster.count}건
                </button>
              ) : (
                <PriceTag
                  group={group}
                  myRent={myRent}
                  selected={group.address === selected}
                  onSelect={() => openCluster(cluster)}
                />
              ),
              anchor,
              cluster.id,
            )
          );
        })}
      </div>

      {selectedGroup ? (
        <DealDetail group={selectedGroup} myRent={myRent} />
      ) : listOpen ? (
        <TradeList
          key={`${filter.contract}-${filter.cheaper}-${JSON.stringify(listScope)}`}
          groups={selectedDealGroup ? [selectedDealGroup] : listedGroups}
          myRent={myRent}
          onClose={closeDetail}
          filterLabel={filterLabel}
          scoped={Array.isArray(listScope)}
        />
      ) : (
        <Info
          check={check}
          price={{ ...price, deals: filteredDeals }}
          placedDeals={placedDeals}
          filterLabel={filterLabel}
          onReset={() => setFilter(DEFAULT_DEAL_FILTER)}
          onOpenList={() => {
            setSelectedDealGroup(null);
            setListScope('all');
            setListOpen(true);
          }}
        />
      )}
    </div>
  );
}

function FilterPanel({
  value,
  onClose,
  onApply,
}: {
  value: DealFilter;
  onClose: () => void;
  onApply: (value: DealFilter) => void;
}) {
  const [draft, setDraft] = useState(value);
  const layer = useModal<HTMLDivElement>(onClose);
  return (
    <div
      ref={layer}
      className={styles.filterLayer}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div
        className={styles.filterBackdrop}
        onClick={onClose}
        aria-hidden="true"
      />
      <section
        id="nearby-filter"
        className={styles.filterPanel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="nearby-filter-title"
      >
        <div className={styles.filterHeading}>
          <h2 id="nearby-filter-title">거래 필터</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="필터 닫기"
            data-autofocus
          >
            ×
          </button>
        </div>
        <fieldset className={styles.contractOptions}>
          <legend>계약 종류</legend>
          <div>
            {(['ALL', 'NEW', 'RENEWAL'] as const).map((contract) => (
              <label key={contract}>
                <input
                  type="radio"
                  name="nearby-contract"
                  value={contract}
                  checked={draft.contract === contract}
                  onChange={() => setDraft((prev) => ({ ...prev, contract }))}
                />
                <span>
                  {contract === 'ALL'
                    ? '전체'
                    : contract === 'NEW'
                      ? '신규 계약'
                      : '갱신 계약'}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset
          className={`${styles.contractOptions} ${styles.priceOptions}`}
        >
          <legend>내 집과 가격 비교</legend>
          <div>
            {(['ALL', 'CHEAPER', 'PRICIER'] as const).map((priceTone) => (
              <label key={priceTone}>
                <input
                  type="radio"
                  name="nearby-price"
                  value={priceTone}
                  checked={
                    (draft.priceTone ?? (draft.cheaper ? 'CHEAPER' : 'ALL')) ===
                    priceTone
                  }
                  onChange={() =>
                    setDraft((prev) => ({
                      ...prev,
                      cheaper: false,
                      priceTone,
                    }))
                  }
                />
                <span>
                  {
                    {
                      ALL: '전체',
                      CHEAPER: '저렴',
                      PRICIER: '비쌈',
                    }[priceTone]
                  }
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className={styles.filterActions}>
          <button type="button" onClick={() => setDraft(DEFAULT_DEAL_FILTER)}>
            초기화
          </button>
          <button type="button" onClick={() => onApply(draft)}>
            적용
          </button>
        </div>
      </section>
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
      data-tone={groupTone(group, myRent)}
      data-contract={latest.contractType}
      aria-pressed={selected}
      aria-label={`${tagLabel(group, myRent).replace('\n', ' ')}, ${shortAddress(group.address)} 거래 ${group.deals.length}건`}
      title="환산 월세(만원) · 같은 주소의 가격 범위와 총 거래 건수"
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
  onOpenList,
  filterLabel,
  onReset,
}: {
  check: Props['check'];
  price: PriceEvaluation;
  placedDeals: number | null;
  onOpenList: () => void;
  filterLabel: string;
  onReset: () => void;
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
        {total > 0
          ? `주변 실거래 ${total}건`
          : filterLabel
            ? '조건에 맞는 거래가 없어요'
            : '주변 실거래가 없어요'}
        {missing > 0 && ` (지도에 ${placedDeals}건)`}
        {filterLabel && ` · ${filterLabel}`}
      </h1>
      <p className={styles.body}>
        반경 {radius}, {areaRangeText(price)}{' '}
        {BUILDING_TYPE_SHORT[check.buildingType]}, 최근 1년.
        {missing > 0 && ` · 위치 미확인 ${missing}건`}
      </p>
      {total === 0 && filterLabel && (
        <button type="button" className={styles.retry} onClick={onReset}>
          필터 초기화
        </button>
      )}
      {total > 0 && (
        <ul className={styles.legend} aria-label="가격표 색상 안내">
          <li className={styles.legendItem}>
            <span className={styles.swatch} aria-hidden="true" />내 집보다 저렴
          </li>
          <li className={styles.legendItem}>
            <span
              className={styles.swatch}
              data-tone="PRICIER"
              aria-hidden="true"
            />
            내 집보다 비쌈
          </li>
          <li className={styles.legendItem}>
            <span
              className={styles.swatch}
              data-tone="MIXED"
              aria-hidden="true"
            />
            가격 혼합
          </li>
        </ul>
      )}
      {total > 0 && (
        <button type="button" className={styles.retry} onClick={onOpenList}>
          목록 보기
        </button>
      )}
    </section>
  );
}

function TradeList({
  groups,
  myRent,
  onClose,
  filterLabel,
  scoped = false,
}: {
  groups: DealGroup[];
  myRent: number;
  onClose: () => void;
  filterLabel: string;
  scoped?: boolean;
}) {
  const [limit, setLimit] = useState(20);
  return (
    <section className={styles.detail} aria-label="주변 거래 목록">
      <div className={styles.deals}>
        <div className={styles.listHeading}>
          <h2 className={styles.title}>
            {scoped
              ? `선택한 거래 ${groups.reduce((sum, group) => sum + group.deals.length, 0)}건`
              : filterLabel
                ? `반경 내 거래 · ${filterLabel}`
                : '반경 내 전체 거래'}
          </h2>
          <button
            type="button"
            className={styles.listClose}
            onClick={onClose}
            aria-label="목록 닫기"
          >
            닫기 ×
          </button>
        </div>
        {groups.length === 0 && <p role="status">조건에 맞는 거래가 없어요</p>}
        {groups.slice(0, limit).map((group) => (
          <div key={group.address} className={styles.addressCard}>
            <h3 className={styles.dealTag}>
              {group.address} · 거래 {group.deals.length}건
            </h3>
            <ul className={styles.dealList}>
              {group.deals.map((deal, index) => (
                <li key={index} className={styles.deal}>
                  <DealItem deal={deal} myRent={myRent} />
                </li>
              ))}
            </ul>
          </div>
        ))}
        {groups.length > limit && (
          <button
            type="button"
            className={styles.retry}
            onClick={() => setLimit(limit + 20)}
          >
            더 보기
          </button>
        )}
      </div>
    </section>
  );
}

// C2 거래 상세. 같은 지번의 거래가 여러 건이면 최근 계약부터 모두 보여 준다
function DealDetail({ group, myRent }: { group: DealGroup; myRent: number }) {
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
    </section>
  );
}

function DealItem({ deal, myRent }: { deal: ComparedDeal; myRent: number }) {
  return (
    <>
      <div className={styles.dealHeading}>
        <p className={styles.dealPrice}>
          {deal.monthlyRent !== 0 && `보증금 ${formatNumber(deal.deposit)} / `}
          <span className={styles.rentAmount}>
            {deal.monthlyRent === 0
              ? `전세 ${formatNumber(deal.deposit)}`
              : `월세 ${formatNumber(deal.monthlyRent)}`}
          </span>
        </p>
        <span className={styles.contractBadge}>
          {deal.contractType === 'NEW'
            ? '신규'
            : deal.contractType === 'RENEWAL'
              ? '갱신'
              : '계약 미확인'}
        </span>
      </div>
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
