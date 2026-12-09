import { useQuery } from '@tanstack/react-query';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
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
  type KakaoMap,
  type KakaoMaps,
} from '../../api/kakaoMap.ts';
import {
  ListIcon,
  MapPinIcon,
  RotateCcwIcon,
  SlidersHorizontalIcon,
  XIcon,
} from '../../components/icons.tsx';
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
  type DealGroup,
} from '../../utils/nearby.ts';
import {
  areaRangeText,
  formatRadius,
  radiusWidened,
  walkText,
} from '../../utils/result.ts';
import type { CheckRequest } from './checkState.ts';
import styles from './Nearby.module.css';
import ResultNav from './ResultNav.tsx';
import { closeLayer, useModal } from '../../hooks/useModal.ts';
import { formatDeposit, formatNumber } from '../../utils/house.ts';
import { placeBadge } from '../../utils/mapBadgeLayout.ts';
import { clampMapCenter } from '../../utils/mapPanLimit.ts';
import {
  screenClusters,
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
  // 거래 주소를 좌표로 바꾼다. 샘플(/sample)은 카카오를 부르지 않고 예시 좌표를 준다
  geocode?: (address: string) => Promise<{ lat: number; lng: number } | null>;
  // 요약 제목 앞말. 샘플은 실거래가 아니라 "예시 거래"
  dealLabel?: string;
  // "거래 목록 보기" 아래에 둘 버튼. 샘플은 로그인으로 잇는다
  action?: ReactNode;
}

// 가격 비교에 쓴 실거래를 지도에 표시하고, 선택한 거래는 하단 목록에서 확인한다.
// 거래에는 좌표가 없어 지번 주소를 카카오로 그때그때 좌표로 바꾼다. 바꾼 좌표는 저장하지 않는다 (카카오 정책, 보안각서)
// 시설 위치와 이름은 총평가 응답(카카오 장소 검색)을 그대로 보여 주기만 한다. 저장하지 않는다
export default function NearbyPrices({
  check,
  price,
  places = [],
  commuteLine,
  onBack,
  geocode = addressToCoord,
  dealLabel = '주변 실거래',
  action,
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
  const [listOpen, setListOpen] = useState(false);
  // 지도 빈 곳을 탭하면 아래 시트를 한 줄로 접어 지도를 넓게 본다
  const [collapsed, setCollapsed] = useState(false);
  // 거래 목록에서 누른 주소. 지도가 그 위치로 가고 그 가격표를 강조한다
  const [focusedAddress, setFocusedAddress] = useState<string | null>(null);
  const overlays = useRef(new Map<string, KakaoCustomOverlay>());
  // 거래 상세를 열면 그 가격표를 지도 가운데에 둔다 (지도 높이가 바뀌어도)

  // 못 찾은 주소(null)나 카카오 오류(undefined)는 지도에만 빠지고 목록 수에는 남는다.
  // 오류가 섞인 결과는 캐시로 계속 쓰지 않고, 다시 열거나 "다시 시도"하면 새로 찾는다
  const coords = useQuery({
    queryKey: ['deal-coords', addresses],
    queryFn: () =>
      mapLimit(addresses, GEOCODE_CONCURRENCY, (address) =>
        geocode(address).catch(() => undefined),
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
  // 확대할수록 화면상 주소 간격이 벌어져 묶음이 나뉜다. 같은 주소는 유지한다.
  // 가장 크게 확대(1단계)하면 더 풀 방법이 없으니, 위치가 다른 주소는 모두 따로 보여 준다.
  // 겹치는 가격표는 아래 배치 단계에서 빈 곳으로 비켜 놓는다.
  const maxZoom = !!map && map.map.getLevel() === 1;
  const clusters = useMemo<DealCluster[]>(
    () =>
      screenClusters(
        projected,
        maxZoom ? MAX_ZOOM_CLUSTER_PX : undefined,
      ).filter((cluster) =>
        inViewport(cluster.anchor, viewport.width, viewport.height, 96),
      ),
    [projected, maxZoom, viewport.width, viewport.height],
  );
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

        // 지도 빈 곳을 짧게 탭하면 시트를 한 줄로 접는다. 열린 거래 목록도 닫는다.
        // 드래그와 핀치는 카카오가 click을 보내지 않는다. 가격표는 clickable이라 여기로 오지 않는다
        const closeOnMap = () => {
          setListScope('all');
          setListOpen(false);
          setFocusedAddress(null);
          setCollapsed(true);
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
          // 시트가 접히고 펴지는 동안 매 프레임 크기가 바뀐다. 지도는 바로 맞추고,
          // 가격표 다시 계산은 크기가 멈춘 뒤 한 번만 한다
          let refreshTimer: number | undefined;
          const observer = new ResizeObserver(() => {
            kakaoMap.relayout();
            window.clearTimeout(refreshTimer);
            refreshTimer = window.setTimeout(refreshView, 120);
          });
          observer.observe(element);
          cleanups.push(() => {
            observer.disconnect();
            window.clearTimeout(refreshTimer);
          });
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
        // 가격표 24px + 꼬리 6px: 꼬리 끝이 거래 위치에 오게
        yAnchor: 1.25,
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
        anchor.toggleAttribute('data-moved', layout.x !== 0 || layout.y !== 0);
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

  // 묶음 가격표를 누르면 묶음 안 주소가 모두 화면에 들어오도록 확대하고 가운데로 옮긴다.
  // 아래 목록이 열리며 지도 높이가 줄어드는 모션(SheetMotion)이 끝난 뒤 맞춘다
  const fitTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(fitTimer.current), []);
  const openCluster = (cluster: DealCluster) => {
    const sameLocation = cluster.members.every(
      (member) =>
        Math.abs(member.lat - cluster.anchor.lat) < 0.000001 &&
        Math.abs(member.lng - cluster.anchor.lng) < 0.000001,
    );
    if (map && cluster.members.length > 1 && !sameLocation) {
      const bounds = new map.maps.LatLngBounds();
      for (const member of cluster.members)
        bounds.extend(new map.maps.LatLng(member.lat, member.lng));
      window.clearTimeout(fitTimer.current);
      fitTimer.current = window.setTimeout(
        // 가격표(높이 24px, 건수 배지)가 가장자리에서 잘리지 않게 여백을 둔다
        () => map.map.setBounds(bounds, 56, 48, 40, 48),
        listOpen ? 0 : SHEET_MOTION_MS + 40,
      );
    } else if (map) {
      map.map.panTo(
        new map.maps.LatLng(cluster.anchor.lat, cluster.anchor.lng),
      );
    }
    setListScope(cluster.members.map((member) => member.group.address));
    setListOpen(true);
    setCollapsed(false);
  };
  const closeDetail = () => {
    setListOpen(false);
    setFocusedAddress(null);
  };
  // 목록의 주소 카드를 누르면 지도를 그 주소로 옮긴다. 여러 주소가 한 가격표로 묶여 있으면
  // 한 단계 확대해서 따로 보이게 한다. 좌표는 지도 이동에만 쓰고 화면에 보이지 않는다
  const focusAddress = (address: string) => {
    const coord = coordsByAddress.get(address);
    if (!map || !coord) return;
    const target = new map.maps.LatLng(coord.lat, coord.lng);
    const cluster = clusters.find((item) =>
      item.members.some((member) => member.group.address === address),
    );
    // 확대 모션과 이동 모션을 같이 걸면 서로 엉켜 초점이 빗나간다. 확대는 바로 하고 이동만 부드럽게 한다
    if (cluster && cluster.members.length > 1 && map.map.getLevel() > 1)
      map.map.setLevel(map.map.getLevel() - 1);
    map.map.panTo(target);
    setFocusedAddress(address);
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
          title={'주변 가격'}
          onBack={listOpen ? closeDetail : onBack}
          backLabel={listOpen ? '거래 목록 닫기' : '결과 화면으로 돌아가기'}
        />
        <button
          type="button"
          className={styles.filterTrigger}
          aria-haspopup="dialog"
          aria-expanded={filterOpen}
          aria-controls="nearby-filter"
          aria-label={filterLabel ? `필터(${filterLabel})` : '필터'}
          data-active={filterLabel ? '' : undefined}
          onClick={() => setFilterOpen(true)}
        >
          <SlidersHorizontalIcon width={22} height={22} />
        </button>
      </div>
      {filterOpen && (
        <FilterPanel
          value={filter}
          deals={price.deals}
          myRent={myRent}
          onClose={() => setFilterOpen(false)}
          onApply={(next) => {
            setFilter(next);
            setListScope('all');
            setFilterOpen(false);
          }}
        />
      )}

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
        {status === 'ready' && coordsFailed && !coords.isFetching && (
          <p className={styles.mapNotice} role="alert">
            일부 거래 위치를 불러오지 못했어요{' '}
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
          const group = {
            address: cluster.anchor.group.address,
            deals: cluster.members.flatMap((member) => member.group.deals),
          };
          const tone = groupTone(group, myRent);
          const toneLabel =
            tone === 'MIXED'
              ? '가격 혼합'
              : tone === 'PRICIER'
                ? '내 집보다 비쌈'
                : '내 집보다 저렴';
          const averageRent = Math.round(
            group.deals.reduce((sum, deal) => sum + deal.convertedRent, 0) /
              cluster.count,
          );
          const focused =
            listOpen &&
            focusedAddress !== null &&
            cluster.members.some(
              (member) => member.group.address === focusedAddress,
            );
          const inScope =
            listOpen &&
            Array.isArray(listScope) &&
            cluster.members.every((member) =>
              listScope.includes(member.group.address),
            );
          // 묶음을 눌러 연 목록이면 목록 속 주소가 든 가격표 모두에, 목록에서 하나를 고르면 그것에만 위치 표시
          const showSpot =
            focused ||
            (listOpen &&
              focusedAddress === null &&
              Array.isArray(listScope) &&
              cluster.members.some((member) =>
                listScope.includes(member.group.address),
              ));
          const anchor = anchors.get(cluster.id);
          return (
            anchor &&
            createPortal(
              <button
                type="button"
                className={styles.cluster}
                data-tone={tone}
                data-contract={group.deals[0].contractType}
                aria-label={`${toneLabel}, 평균 환산월세 ${averageRent}만원, ${cluster.members.length === 1 ? shortAddress(group.address) + ' ' : ''}거래 ${cluster.count}건`}
                title={`평균 환산월세 ${averageRent}만원, 거래 ${cluster.count}건 목록 보기`}
                aria-pressed={inScope}
                data-focus={focused || undefined}
                onClick={() => openCluster(cluster)}
              >
                {averageRent}만
                {showSpot && (
                  <span className={styles.focusSpot} aria-hidden="true" />
                )}
                {cluster.count > 1 && (
                  <span className={styles.clusterCount} aria-hidden="true">
                    {cluster.count}
                  </span>
                )}
              </button>,
              anchor,
              cluster.id,
            )
          );
        })}
      </div>

      <SheetMotion mode={collapsed ? 'collapsed' : listOpen ? 'list' : 'info'}>
        {collapsed ? (
          <CollapsedSheet
            title={infoTitle(filteredDeals.length, dealLabel, filterLabel)}
            onExpand={() => setCollapsed(false)}
          />
        ) : listOpen ? (
          <TradeList
            key={`${filter.contract}-${filter.priceTone}-${JSON.stringify(listScope)}`}
            groups={listedGroups}
            myRent={myRent}
            onClose={closeDetail}
            filterLabel={filterLabel}
            scoped={Array.isArray(listScope)}
            focusedAddress={focusedAddress}
            canFocus={(address) => Boolean(map && coordsByAddress.get(address))}
            onFocus={focusAddress}
          />
        ) : (
          <Info
            check={check}
            commuteLine={commuteLine}
            dealLabel={dealLabel}
            action={action}
            price={{ ...price, deals: filteredDeals }}
            placedDeals={placedDeals}
            filterLabel={filterLabel}
            onReset={() => setFilter(DEFAULT_DEAL_FILTER)}
            onOpenList={() => {
              setListScope('all');
              setListOpen(true);
            }}
          />
        )}
      </SheetMotion>
    </div>
  );
}

// 하단 시트 모션. 처음엔 아래에서 올라오고, 접기, 펼치기, 목록 열기처럼 내용이 바뀌면
// 이전 높이에서 새 높이로 부드럽게 늘고 줄며 새 내용이 옅게 나타난다
const SHEET_EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
// 1단계에서는 화면에서 같은 점(1px 안)인 주소만 묶는다
const MAX_ZOOM_CLUSTER_PX = 1;
const SHEET_MOTION_MS = 280;

function SheetMotion({
  mode,
  children,
}: {
  mode: 'collapsed' | 'list' | 'info';
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const lastHeight = useRef<number | null>(null);
  useLayoutEffect(() => {
    const sheet = ref.current;
    if (!sheet) return;
    const height = sheet.offsetHeight;
    const from = lastHeight.current;
    lastHeight.current = height;
    const reduced =
      typeof window.matchMedia !== 'function' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || typeof sheet.animate !== 'function') return;
    if (from === null) {
      sheet.animate(
        [{ transform: 'translateY(100%)' }, { transform: 'none' }],
        { duration: 320, easing: SHEET_EASE },
      );
      return;
    }
    if (from !== height) {
      sheet.animate([{ height: `${from}px` }, { height: `${height}px` }], {
        duration: SHEET_MOTION_MS,
        easing: SHEET_EASE,
      });
    }
    sheet.firstElementChild?.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 200,
      delay: 60,
      easing: 'ease-out',
      fill: 'backwards',
    });
  }, [mode]);
  return (
    <div ref={ref} className={styles.sheet}>
      {children}
    </div>
  );
}

const CONTRACT_OPTIONS = [
  ['ALL', '전체'],
  ['NEW', '신규 계약'],
  ['RENEWAL', '갱신 계약'],
] as const;

const PRICE_OPTIONS = [
  ['ALL', '전체'],
  ['CHEAPER', '저렴한 거래'],
  ['PRICIER', '비싼 거래'],
] as const;

// 거래 필터: 아래에서 올라오는 시트. 고를 때마다 맞는 거래 수를 아래 버튼에 바로 보인다
function FilterPanel({
  value,
  deals,
  myRent,
  onClose,
  onApply,
}: {
  value: DealFilter;
  deals: ComparedDeal[];
  myRent: number;
  onClose: () => void;
  onApply: (value: DealFilter) => void;
}) {
  const [draft, setDraft] = useState(value);
  const layer = useModal<HTMLDivElement>(onClose);
  const close = () => closeLayer(layer.current, onClose);
  const priceTone = draft.priceTone ?? (draft.cheaper ? 'CHEAPER' : 'ALL');
  const count = filterDeals(deals, draft, myRent).length;
  const isDefault = draft.contract === 'ALL' && priceTone === 'ALL';
  return (
    <div
      ref={layer}
      className={styles.filterLayer}
      data-layer
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          close();
        }
      }}
    >
      <div
        className={styles.filterBackdrop}
        onClick={close}
        aria-hidden="true"
      />
      <section
        id="nearby-filter"
        className={styles.filterPanel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="nearby-filter-title"
      >
        <div className={styles.filterHandle} aria-hidden="true" />
        <div className={styles.filterHeading}>
          <h2 id="nearby-filter-title">필터</h2>
          <button
            type="button"
            onClick={close}
            aria-label="필터 닫기"
            data-autofocus
          >
            <XIcon width={22} height={22} />
          </button>
        </div>
        <fieldset className={styles.filterGroup}>
          <legend>계약 종류</legend>
          <div className={styles.chips}>
            {CONTRACT_OPTIONS.map(([contract, label]) => (
              <label key={contract} className={styles.chip}>
                <input
                  type="radio"
                  name="nearby-contract"
                  value={contract}
                  checked={draft.contract === contract}
                  onChange={() => setDraft((prev) => ({ ...prev, contract }))}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className={styles.filterGroup}>
          <legend>내 집과 비교한 가격</legend>
          <div className={styles.chips}>
            {PRICE_OPTIONS.map(([tone, label]) => (
              <label key={tone} className={styles.chip}>
                <input
                  type="radio"
                  name="nearby-price"
                  value={tone}
                  checked={priceTone === tone}
                  onChange={() =>
                    setDraft((prev) => ({
                      ...prev,
                      cheaper: false,
                      priceTone: tone,
                    }))
                  }
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className={styles.filterActions}>
          <button
            type="button"
            className={styles.filterReset}
            disabled={isDefault}
            onClick={() => setDraft(DEFAULT_DEAL_FILTER)}
          >
            <RotateCcwIcon width={16} height={16} aria-hidden="true" />
            초기화
          </button>
          <button
            type="button"
            className={styles.filterApply}
            disabled={count === 0}
            onClick={() => closeLayer(layer.current, () => onApply(draft))}
          >
            {count === 0 ? '조건에 맞는 거래가 없어요' : `거래 ${count}건 보기`}
          </button>
        </div>
      </section>
    </div>
  );
}

function infoTitle(total: number, dealLabel: string, filterLabel: string) {
  if (total > 0) return `${dealLabel} ${total}건`;
  return filterLabel ? '조건에 맞는 거래가 없어요' : `${dealLabel}가 없어요`;
}

// 위로 이만큼 쓸어 올리면 펼친다 (px)
const SWIPE_UP_DISTANCE = 24;

// 접힌 시트. 탭하거나 위로 쓸어 올리면 펼친다
function CollapsedSheet({
  title,
  onExpand,
}: {
  title: string;
  onExpand: () => void;
}) {
  const startY = useRef<number | null>(null);
  return (
    <section className={styles.collapsed} aria-label="주변 거래 요약">
      <button
        type="button"
        className={styles.collapsedBar}
        aria-expanded={false}
        aria-label={`${title}, 펼치기`}
        onClick={onExpand}
        onPointerDown={(event) => {
          startY.current = event.clientY;
        }}
        onPointerMove={(event) => {
          if (startY.current === null) return;
          if (startY.current - event.clientY >= SWIPE_UP_DISTANCE) {
            startY.current = null;
            onExpand();
          }
        }}
        onPointerUp={() => {
          startY.current = null;
        }}
        onPointerCancel={() => {
          startY.current = null;
        }}
      >
        <span className={styles.handle} aria-hidden="true" />
        {/* 위의 손잡이가 펼칠 수 있다는 표시라 따로 화살표를 두지 않는다 */}
        <span className={styles.collapsedTitle}>{title}</span>
      </button>
    </section>
  );
}

// C1 아래 정보. placedDeals는 지도에 찍은 거래 수 (아직 찾는 중이면 null)
function Info({
  check,
  commuteLine,
  price,
  placedDeals,
  onOpenList,
  filterLabel,
  onReset,
  dealLabel,
  action,
}: {
  dealLabel: string;
  action?: ReactNode;
  check: Props['check'];
  commuteLine?: Props['commuteLine'];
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
      <div className={styles.infoHeading}>
        <h1 id="nearby-title" className={styles.title}>
          {infoTitle(total, dealLabel, filterLabel)}
          {(missing > 0 || filterLabel) &&
            ` (${[missing > 0 && `지도에 ${placedDeals}건`, filterLabel].filter(Boolean).join(', ')})`}
        </h1>
        {commuteLine && <p className={styles.commute}>{commuteLine}</p>}
      </div>
      <p className={styles.body}>
        {radiusWidened(price) &&
          `500m 안 거래가 적어 ${radius}까지 넓혔어요.\n`}
        반경 {radius}, {areaRangeText(price)}{' '}
        {BUILDING_TYPE_SHORT[check.buildingType]}, 최근 1년.
        {missing > 0 && ` 위치 미확인 ${missing}건.`}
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
        <p className={styles.body}>
          가격은 평균 환산월세, 작은 숫자는 거래 건수
        </p>
      )}
      {total > 0 && (
        <button
          type="button"
          className={styles.listButton}
          onClick={onOpenList}
        >
          <ListIcon width={16} height={16} aria-hidden="true" />
          거래 목록 보기
        </button>
      )}
      {action}
    </section>
  );
}

function TradeList({
  groups,
  myRent,
  onClose,
  filterLabel,
  scoped = false,
  focusedAddress = null,
  canFocus = () => false,
  onFocus = () => {},
}: {
  groups: DealGroup[];
  myRent: number;
  onClose: () => void;
  filterLabel: string;
  scoped?: boolean;
  focusedAddress?: string | null;
  canFocus?: (address: string) => boolean;
  onFocus?: (address: string) => void;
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
                ? `반경 내 거래 (${filterLabel})`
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
        {scoped && groups.length > 0 && (
          <p className={styles.summary}>
            환산월세{' '}
            {Math.round(
              Math.min(
                ...groups.flatMap((group) =>
                  group.deals.map((deal) => deal.convertedRent),
                ),
              ),
            )}
            ~
            {Math.round(
              Math.max(
                ...groups.flatMap((group) =>
                  group.deals.map((deal) => deal.convertedRent),
                ),
              ),
            )}
            만원
          </p>
        )}
        {groups.length === 0 && <p role="status">조건에 맞는 거래가 없어요</p>}
        {groups.slice(0, limit).map((group) => {
          const focusable = canFocus(group.address);
          return (
            <div
              key={group.address}
              className={styles.addressCard}
              data-focusable={focusable || undefined}
              data-focus={focusedAddress === group.address || undefined}
              // 카드 어디를 눌러도 지도가 그 주소로 간다. 키보드는 제목 버튼으로 누른다
              onClick={focusable ? () => onFocus(group.address) : undefined}
            >
              <h3 className={styles.dealTag}>
                {focusable ? (
                  <button
                    type="button"
                    className={styles.cardFocus}
                    aria-pressed={focusedAddress === group.address}
                    aria-label={`${group.address}, 거래 ${group.deals.length}건, 지도에서 보기`}
                  >
                    <span>
                      {group.address}, 거래 {group.deals.length}건
                    </span>
                    <MapPinIcon width={14} height={14} aria-hidden="true" />
                  </button>
                ) : (
                  <>
                    {group.address}, 거래 {group.deals.length}건
                    <span className={styles.noCoord}> (지도 위치 없음)</span>
                  </>
                )}
              </h3>
              <ul className={styles.dealList}>
                {group.deals.map((deal, index) => (
                  <li key={index} className={styles.deal}>
                    <DealItem deal={deal} myRent={myRent} />
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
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

function DealItem({ deal, myRent }: { deal: ComparedDeal; myRent: number }) {
  return (
    <>
      <div className={styles.dealHeading}>
        <p className={styles.dealPrice}>
          {deal.monthlyRent !== 0 && `보증금 ${formatDeposit(deal.deposit)} / `}
          <span className={styles.rentAmount}>
            {deal.monthlyRent === 0
              ? `전세 ${formatDeposit(deal.deposit)}`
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
