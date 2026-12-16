import { useQuery } from '@tanstack/react-query';
import {
  Fragment,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import type {
  AmenityItem,
  ComparedDeal,
  PriceEvaluation,
} from '../../api/evaluation.ts';
import {
  dealLocation,
  loadKakaoMaps,
  type KakaoCustomOverlay,
  type KakaoMap,
  type KakaoMaps,
} from '../../api/kakaoMap.ts';
import {
  CheckIcon,
  ChevronDownIcon,
  HomeIcon,
  MapPinIcon,
  XIcon,
} from '../../components/icons.tsx';
import { AMENITY_LABEL } from '../../constants/amenity.ts';
import { BUILDING_TYPE_SHORT } from '../../constants/building.ts';
import {
  dealCompare,
  dealMeta,
  dealPrice,
  dealTone,
  groupDeals,
  mapLimit,
  medianRent,
  rentTone,
  type DealGroup,
  type DealSort,
  sortDeals,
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
import { formatDeposit, formatNumber } from '../../utils/house.ts';
import {
  placeBadge,
  pillLeaderEnd,
  placePills,
  type BadgeRect,
} from '../../utils/mapBadgeLayout.ts';
import { clampMapCenter } from '../../utils/mapPanLimit.ts';
import {
  aloneLevel,
  CLUSTER_RADIUS,
  screenClusters,
  inViewport,
  splitLevel,
  type DealCluster,
} from '../../utils/nearbyClusters.ts';

// 반경 500m 원이 화면에 다 들어오는 지도 확대 수준. 1km면 한 단계 넓힌다
const MAP_LEVEL = { 500: 5, 1000: 6 } as Record<number, number>;
// 카카오 주소 검색을 동시에 몇 개까지 부를지
const GEOCODE_CONCURRENCY = 4;

type MapStatus = 'loading' | 'ready' | 'error';
type PlacedItem = AmenityItem & { lat: number; lng: number };
// 시설 하나의 지도 표시: 이름표(버튼), 실제 위치 점, 둘을 잇는 점선
interface PlaceMark {
  rank: number;
  label: HTMLButtonElement;
  dot: HTMLDivElement;
  leader: HTMLDivElement;
  line: SVGLineElement;
  overlays: KakaoCustomOverlay[];
}

interface Props {
  // 지도 가운데(내 집)와 집 종류. H3에서는 저장한 주소를 그때그때 좌표로 바꿔 넘긴다
  check: Pick<CheckRequest, 'lat' | 'lng' | 'buildingType'>;
  price: PriceEvaluation;
  // 내 1~3순위 시설 중 가장 가까운 곳. 좌표가 없으면 지도에 찍지 않는다
  places?: AmenityItem[];
  // "회사 강남역, 38분". 경로가 없으면 숨긴다
  commuteLine?: string | null;
  onBack: () => void;
  onHome?: () => void;
  // 거래 주소를 좌표(와 짧은 도로명)로 바꾼다. 샘플(/sample)은 카카오를 부르지 않고 예시 좌표를 준다
  geocode?: (
    address: string,
  ) => Promise<{ lat: number; lng: number; roadAddress?: string } | null>;
  // 요약 제목 앞말. 샘플은 실거래가 아니라 "예시 거래"
  dealLabel?: string;
  // 아래 요약(peek)에 둘 버튼. 샘플은 로그인으로 잇는다
  action?: ReactNode;
  neighborhoodName?: string;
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
  onHome,
  geocode = dealLocation,
  dealLabel = '주변 실거래',
  action,
  neighborhoodName,
}: Props) {
  const myRent = price.inputConvertedRent;
  const comparisonLabel = neighborhoodName ? '입력한 조건' : '내 집';
  // 전체 목록의 "신규 계약만". 켜면 지도와 목록 모두 신규 계약만 쓴다 (비교 칸은 전체 거래 그대로)
  const [newOnly, setNewOnly] = useState(false);
  // 필터 전 주소를 기준으로 좌표를 조회한다. 필터 변경 때 같은 주소를 다시 조회하지 않는다.
  const addresses = useMemo(
    () => [...new Set(price.deals.map((deal) => deal.address))],
    [price.deals],
  );
  const filteredDeals = useMemo(
    () =>
      newOnly
        ? price.deals.filter((deal) => deal.contractType === 'NEW')
        : price.deals,
    [price.deals, newOnly],
  );
  const groups = useMemo(() => groupDeals(filteredDeals), [filteredDeals]);
  const filterLabel = newOnly ? '신규만' : '';
  const [viewRevision, setViewRevision] = useState(0);
  const [listScope, setListScope] = useState<'all' | string[]>('all');
  const anchorCache = useRef(new Map<string, HTMLDivElement>());
  const [anchors, setAnchors] = useState(new Map<string, HTMLDivElement>());
  const [viewport, setViewport] = useState({ width: 390, height: 600 });

  const mapElement = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<{ maps: KakaoMaps; map: KakaoMap } | null>(
    null,
  );
  const [status, setStatus] = useState<MapStatus>('loading');
  const [retryKey, setRetryKey] = useState(0);
  // 아래 시트: 평소엔 얇은 요약(peek), 끌어올리거나 손잡이를 누르면 거래 목록
  const [listOpen, setListOpen] = useState(false);
  const [sort, setSort] = useState<DealSort>('PRICE');
  // 거래 목록에서 누른 주소. 지도가 그 위치로 가고 그 가격표를 강조한다
  const [focusedAddress, setFocusedAddress] = useState<string | null>(null);
  // 지도에서 누른 시설(순위). 아래 시트가 그 시설 정보로 바뀐다
  const [selectedRank, setSelectedRank] = useState<number | null>(null);
  // 지도 위 생활시설 표시 켜고 끄기. 끄면 이름표, 점, 점선이 숨고 가격표가 그 자리를 비켜 가지 않는다
  const [showPlaces, setShowPlaces] = useState(true);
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
      screenClusters(projected, clusterRadius(maxZoom ? 1 : 2)).filter(
        (cluster) =>
          inViewport(cluster.center, viewport.width, viewport.height, 96),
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
  const listedGroups = groups.filter(
    (group) => listScope === 'all' || listScope.includes(group.address),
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

        // 내 집: 진한 가격표 두 줄 "내 집 / 65만". 꼬리 끝이 내 집 위치다. 시설과 거래보다 늘 위에 둔다
        const base = document.createElement('div');
        base.className = styles.homePin;
        const homeLabel = document.createElement('span');
        homeLabel.className = styles.homeLabel;
        homeLabel.textContent = neighborhoodName ? '동네 기준 위치' : '내 집';
        const homeRent = document.createElement('span');
        homeRent.textContent = `${Math.round(myRent)}만`;
        // 사이 공백은 줄 바꿈 배치에선 안 보이고 읽을 때만 띄운다
        base.append(homeLabel, ' ', homeRent);
        base.setAttribute(
          'aria-label',
          `${neighborhoodName ? '동네 기준 위치, 입력한 조건' : '내 집'}, 환산월세 ${Math.round(myRent)}만원`,
        );
        const homeOverlay = new maps.CustomOverlay({
          position: center,
          content: base,
          // 가격표 34px + 꼬리 6px + 점: 꼬리 아래 점 한가운데가 내 집 위치에 온다
          yAnchor: 44 / 34,
          zIndex: 30,
        });
        homeOverlay.setMap(kakaoMap);
        cleanups.push(() => homeOverlay.setMap(null));

        // 지도 빈 곳을 탭해도 시트(목록, 시설 정보)는 그대로 둔다. 고른 주소의 위치 표시만 지운다.
        // 가격표와 시설 이름표는 clickable이라 여기로 오지 않는다
        const clearFocus = () => {
          setFocusedAddress(null);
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
        maps.event.addListener(kakaoMap, 'click', clearFocus);
        maps.event.addListener(kakaoMap, 'idle', refreshView);
        cleanups.push(() => {
          maps.event.removeListener(kakaoMap, 'center_changed', limitPan);
          maps.event.removeListener(kakaoMap, 'click', clearFocus);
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
        position: new map.maps.LatLng(cluster.center.lat, cluster.center.lng),
        content: anchor,
        // 가격표 24px + 꼬리 6px: 꼬리 끝이 거래 위치에 오게. 건수 원은 가운데가 묶음 한가운데에
        yAnchor: cluster.building ? 1.25 : 0.5,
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
  // 이름표가 비켜나면 실제 위치에 점을 찍고 점선으로 잇는다 (배치는 아래 단계에서)
  const placed = places.filter(
    (item): item is PlacedItem => item.lat !== null && item.lng !== null,
  );
  const placeMarks = useRef<PlaceMark[]>([]);
  const onPlaceClick = useEffectEvent((rank: number) => selectPlace(rank));
  useEffect(() => {
    if (!map) return;
    const marks = placed.map((item): PlaceMark => {
      const position = new map.maps.LatLng(item.lat, item.lng);
      const walk = walkText(item.nearestWalkMinutes ?? 0);
      const label = document.createElement('button');
      label.type = 'button';
      label.className = styles.place;
      label.setAttribute(
        'aria-label',
        `${item.rank}순위 ${item.placeName ?? AMENITY_LABEL[item.type]}, 걸어서 ${walk}`,
      );
      const rank = document.createElement('span');
      rank.className = styles.placeRank;
      rank.textContent = String(item.rank);
      label.append(rank, `${AMENITY_LABEL[item.type]} ${walk}`);
      label.addEventListener('click', () => onPlaceClick(item.rank));
      const dot = document.createElement('div');
      // 실제 위치 점은 늘 보인다. 제자리면 꼬리 바로 밑, 비켜나면 점선 끝에 남는다
      dot.className = styles.placeDot;
      const leader = document.createElement('div');
      leader.className = styles.placeLeader;
      leader.style.display = 'none';
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      const line = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'line',
      );
      svg.append(line);
      leader.append(svg);
      // 점선은 모든 표시 아래, 이름표는 거래 위, 점은 이름표 위, 내 집(30)이 맨 위
      const overlays = [
        { content: leader, zIndex: 1 },
        // 알약 28px + 꼬리 6px + 점: 점 한가운데가 시설 위치 (내 집과 같은 방식)
        {
          content: label,
          zIndex: 20 - item.rank,
          clickable: true,
          yAnchor: 38 / 28,
        },
        { content: dot, zIndex: 25 },
      ].map((options) => {
        const overlay = new map.maps.CustomOverlay({ position, ...options });
        overlay.setMap(map.map);
        return overlay;
      });
      return { rank: item.rank, label, dot, leader, line, overlays };
    });
    placeMarks.current = marks;
    return () => {
      for (const mark of marks)
        for (const overlay of mark.overlays) overlay.setMap(null);
      placeMarks.current = [];
    };
    // places는 받은 평가가 바뀔 때만 바뀐다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, places]);
  useEffect(() => {
    for (const mark of placeMarks.current) {
      const selected = mark.rank === selectedRank;
      mark.label.toggleAttribute('data-selected', selected);
      // 고른 이름표는 다른 이름표 위로 (점 25, 내 집 30보다는 아래)
      mark.overlays[1].setZIndex(selected ? 24 : 20 - mark.rank);
      mark.label.setAttribute('aria-pressed', String(selected));
    }
  }, [map, places, selectedRank]);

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
          cluster.center.lat,
          cluster.center.lng,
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

      // 내 집은 늘 제자리. 시설은 1순위부터 내 집과 앞 순위를 피해 자리를 잡는다
      const home = element.querySelector(`.${styles.homePin}`);
      const occupied: BadgeRect[] = home
        ? // 꼬리와 점(가격표 아래 14px)까지 비워 둔다
          [{ ...box(home.getBoundingClientRect()), height: 34 + 14 }]
        : [];
      // 시설을 끄면 시설 자리는 비워 두지 않는다
      for (const mark of placeMarks.current) {
        for (const element of [mark.label, mark.dot, mark.leader])
          element.toggleAttribute('data-off', !showPlaces);
      }
      const marks = showPlaces ? placeMarks.current : [];
      // 시설 실제 위치 점은 움직이지 않고 늘 이름표 위(zIndex 25)에 그린다
      const dots = marks.map((mark) => box(mark.dot.getBoundingClientRect()));
      // 꼬리와 점(알약 아래 14px)까지 한 덩어리로 자리를 잡는다
      const pills = marks.map((mark) => {
        mark.label.style.transform = '';
        if (!mark.label.isConnected) return null;
        const pill = box(mark.label.getBoundingClientRect());
        return pill.width && pill.height
          ? { ...pill, height: pill.height + 14 }
          : null;
      });
      // occupied에 시설 이름표와 점이 더해져 거래 가격표가 피한다
      placePills(pills, dots, occupied).forEach((layout, index) => {
        if (!layout) return;
        const mark = placeMarks.current[index];
        const moved = layout.x !== 0 || layout.y !== 0;
        mark.label.style.transform = moved
          ? `translate(${layout.x}px, ${layout.y}px)`
          : '';
        mark.label.toggleAttribute('data-moved', moved);
        mark.leader.style.display = moved ? '' : 'none';
        // 점선은 실제 위치 점에서 옮긴 알약 가장자리까지만 긋는다
        const end = pillLeaderEnd(layout, pills[index]?.width ?? 0);
        mark.line.setAttribute('x2', String(end.x));
        mark.line.setAttribute('y2', String(end.y));
      });
      for (const anchor of anchors.values()) anchor.style.transform = '';
      for (const anchor of anchors.values()) {
        if (!anchor.isConnected) continue;
        const original = box(anchor.getBoundingClientRect());
        if (!original.width || !original.height) continue;
        const layout = placeBadge(original, occupied);
        anchor.style.transform = `translate(${layout.x}px, ${layout.y}px)`;
        anchor.toggleAttribute('data-moved', layout.x !== 0 || layout.y !== 0);
        anchor.querySelector('[data-badge-leader]')?.remove();
        occupied.push(layout.rect);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [map, anchors, places, viewRevision, showPlaces]);

  // 건수 원(여러 건물)을 누르면 확대만 한다. 안의 주소가 다 보이게 맞추고,
  // 그래도 묶여 있으면 실제로 나뉘는 단계까지 더 확대한다. 목록과 시설 정보 시트는 그대로 둔다
  const zoomGroup = (cluster: DealCluster) => {
    if (!map) return;
    const level = map.map.getLevel();
    const bounds = new map.maps.LatLngBounds();
    for (const member of cluster.members)
      bounds.extend(new map.maps.LatLng(member.lat, member.lng));
    // 가격표(높이 24px, 건수 배지)가 가장자리에서 잘리지 않게 여백을 둔다
    map.map.setBounds(bounds, 56, 48, 40, 48);
    const split = splitLevel(cluster.members, level, clusterRadius);
    if (split < map.map.getLevel())
      map.map.setLevel(split, {
        anchor: new map.maps.LatLng(cluster.center.lat, cluster.center.lng),
      });
  };
  // 건물 가격표를 누르면 그 건물 거래 목록을 열고, 목록이 올라온 뒤에도 가격표가 보이게 옮긴다.
  // 아래 목록이 열리며 지도 높이가 줄어드는 모션(SheetMotion)이 끝난 뒤 옮긴다
  const fitTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(fitTimer.current), []);
  const openBuilding = (cluster: DealCluster) => {
    if (map) {
      const target = new map.maps.LatLng(
        cluster.center.lat,
        cluster.center.lng,
      );
      window.clearTimeout(fitTimer.current);
      fitTimer.current = window.setTimeout(
        () => map.map.panTo(target),
        listOpen ? 0 : SHEET_MOTION_MS + 40,
      );
    }
    setListScope(cluster.members.map((member) => member.group.address));
    setFocusedAddress(null);
    setSelectedRank(null);
    setListOpen(true);
  };
  // 시설을 누르면 시트가 그 시설 정보로 바뀐다 (목록이 열려 있었으면 요약 높이로 내려오며)
  function selectPlace(rank: number) {
    // 건물 가격표를 누른 뒤 예약된 지도 이동은 더 쓰지 않는다
    window.clearTimeout(fitTimer.current);
    setListOpen(false);
    setFocusedAddress(null);
    setSelectedRank(rank);
  }
  // 시트 모션이 끝난 뒤 고른 이름표가 지도 가장자리나 시트에 가리면 그만큼만 지도를 옮긴다.
  // 선택이 풀리거나 바뀌면 예약을 취소해 닫은 뒤에 지도가 움직이지 않는다
  useEffect(() => {
    if (!map || selectedRank === null) return;
    const timer = window.setTimeout(() => {
      const label = placeMarks.current.find(
        (mark) => mark.rank === selectedRank,
      )?.label;
      const element = mapElement.current;
      if (!label || !element) return;
      const area = element.getBoundingClientRect();
      const rect = label.getBoundingClientRect();
      const margin = 24;
      const dx =
        Math.min(0, rect.left - area.left - margin) ||
        Math.max(0, rect.right - area.right + margin);
      const dy =
        Math.min(0, rect.top - area.top - margin) ||
        Math.max(0, rect.bottom - area.bottom + margin);
      if (dx || dy) map.map.panBy(dx, dy);
    }, SHEET_MOTION_MS + 40);
    return () => window.clearTimeout(timer);
  }, [map, selectedRank]);
  const selectedPlace = placed.find((item) => item.rank === selectedRank);
  // 목록이나 시설 정보를 닫고 요약으로 (아래로 끌기, 목록 닫기)
  const closeDetail = () => {
    setListOpen(false);
    setFocusedAddress(null);
    setSelectedRank(null);
  };
  // 목록의 주소 카드를 누르면 그 주소가 다른 주소와 묶이지 않고 혼자 보이는 단계까지 확대하고
  // 그 자리로 옮긴다. 좌표는 지도 이동에만 쓰고 화면에 보이지 않는다
  const focusAddress = (address: string) => {
    const coord = coordsByAddress.get(address);
    if (!map || !coord) return;
    const self = projected.find((point) => point.group.address === address);
    const level = map.map.getLevel();
    const next = self
      ? aloneLevel(self, projected, level, clusterRadius)
      : level;
    // 확대 모션과 이동 모션을 같이 걸면 서로 엉켜 초점이 빗나간다. 확대는 바로 하고 이동만 부드럽게 한다
    if (next < level) map.map.setLevel(next);
    map.map.panTo(new map.maps.LatLng(coord.lat, coord.lng));
    setFocusedAddress(address);
  };
  // 처음 본 자리(내 집과 반경 원)로 돌아간다. 열린 목록은 그대로 둔다
  const goHome = () => {
    if (!map) return;
    map.map.setLevel(MAP_LEVEL[price.radiusMeters] ?? 6);
    map.map.panTo(new map.maps.LatLng(check.lat, check.lng));
  };
  // 가까운 순 정렬용. 좌표는 화면에 보이지 않는다
  const distanceOf = (address: string) => {
    const coord = coordsByAddress.get(address);
    if (!coord) return undefined;
    const dx = (coord.lng - check.lng) * Math.cos((check.lat * Math.PI) / 180);
    return Math.hypot(dx, coord.lat - check.lat);
  };
  const openList = () => {
    setListScope('all');
    setSelectedRank(null);
    setListOpen(true);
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
          onExit={onHome}
          title={
            neighborhoodName ? `${neighborhoodName} 주변 가격` : '주변 가격'
          }
          // 목록이나 시설 정보가 열려 있으면 ‹는 그것부터 닫는다
          onBack={
            listOpen
              ? closeDetail
              : selectedPlace
                ? () => setSelectedRank(null)
                : onBack
          }
          backLabel={
            listOpen
              ? '거래 목록 닫기'
              : selectedPlace
                ? '시설 정보 닫기'
                : '결과 화면으로 돌아가기'
          }
        />
      </div>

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

        {status === 'ready' && placed.length > 0 && (
          <button
            type="button"
            className={styles.layerToggle}
            aria-pressed={showPlaces}
            onClick={() => {
              // 시설을 끄면 열려 있던 시설 정보도 닫는다
              if (showPlaces) setSelectedRank(null);
              setShowPlaces(!showPlaces);
            }}
          >
            생활시설
          </button>
        )}
        {status === 'ready' && (
          <button type="button" className={styles.homeButton} onClick={goHome}>
            <HomeIcon width={14} height={14} aria-hidden="true" />
            {neighborhoodName ? '동네 기준 위치로' : '내 집으로'}
          </button>
        )}

        {clusters.map((cluster) => {
          const anchor = anchors.get(cluster.id);
          if (!anchor) return null;
          if (!cluster.building)
            return createPortal(
              <button
                type="button"
                className={styles.group}
                data-size={
                  cluster.count >= 50 ? 'l' : cluster.count >= 10 ? 'm' : 's'
                }
                aria-label={`여러 건물, 거래 ${cluster.count}건`}
                title="눌러서 확대"
                onClick={() => zoomGroup(cluster)}
              >
                {cluster.count}건
              </button>,
              anchor,
              cluster.id,
            );
          const deals = cluster.members.flatMap((member) => member.group.deals);
          const median = Math.round(medianRent(deals));
          const tone = rentTone(median, myRent);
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
          // 가격표를 눌러 연 목록이면 그 가격표에, 목록에서 하나를 고르면 그것에만 위치 표시
          const showSpot = focused || (inScope && focusedAddress === null);
          return createPortal(
            <button
              type="button"
              className={styles.cluster}
              data-tone={tone}
              data-contract={deals[0].contractType}
              aria-label={`${comparisonLabel}보다 ${tone === 'PRICIER' ? '비쌈' : '저렴'}, 환산월세 중간값 ${median}만원, ${shortAddress(cluster.anchor.group.address)} 거래 ${cluster.count}건`}
              title={`환산월세 중간값 ${median}만원, 거래 ${cluster.count}건 목록 보기`}
              aria-pressed={inScope}
              data-focus={focused || undefined}
              onClick={() => openBuilding(cluster)}
            >
              {median}만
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
          );
        })}
      </div>

      <SheetMotion
        mode={listOpen ? 'list' : selectedPlace ? 'place' : 'peek'}
        onDrag={(direction) =>
          direction === 'up' ? openList() : closeDetail()
        }
      >
        {listOpen ? (
          <TradeList
            comparisonLabel={comparisonLabel}
            key={`${newOnly}-${JSON.stringify(listScope)}`}
            groups={listedGroups}
            distanceOf={distanceOf}
            myRent={myRent}
            onClose={closeDetail}
            filterLabel={filterLabel}
            scoped={Array.isArray(listScope)}
            sort={sort}
            onSort={setSort}
            newOnly={newOnly}
            onNewOnly={setNewOnly}
            focusedAddress={focusedAddress}
            canFocus={(address) => Boolean(map && coordsByAddress.get(address))}
            onFocus={focusAddress}
            roadAddressOf={(address) =>
              coordsByAddress.get(address)?.roadAddress
            }
          />
        ) : selectedPlace ? (
          <PlaceInfo
            item={selectedPlace}
            meters={distanceMeters(check, selectedPlace)}
            onClose={() => {
              // X로 닫으면 키보드·화면 읽기 사용자가 방금 고른 알약으로 돌아가게
              placeMarks.current
                .find((mark) => mark.rank === selectedPlace.rank)
                ?.label.focus({ preventScroll: true });
              setSelectedRank(null);
            }}
          />
        ) : (
          <Peek
            neighborhoodName={neighborhoodName}
            check={check}
            commuteLine={commuteLine}
            dealLabel={dealLabel}
            action={action}
            price={{ ...price, deals: filteredDeals }}
            median={
              // 필터와 상관없이 비교에 쓴 전체 거래 기준 (결과 화면 가격 점수와 같은 기준)
              price.medianConvertedRent ?? medianRent(price.deals)
            }
            placedDeals={placedDeals}
            filterLabel={filterLabel}
            onReset={() => setNewOnly(false)}
            onOpenList={openList}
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
const clusterRadius = (level: number) =>
  level === 1 ? MAX_ZOOM_CLUSTER_PX : CLUSTER_RADIUS;
const SHEET_MOTION_MS = 280;

// 손잡이 영역을 이만큼 넘게 끌면 목록을 열고 닫는다. 덜 끌면 원래 높이로 돌아간다 (px)
const DRAG_SNAP = 48;

// data-sheet-drag 영역(손잡이와 제목)을 끌면 시트 높이가 손가락을 따라오고, 놓으면 peek이나 목록으로 맞춘다
function SheetMotion({
  mode,
  onDrag,
  children,
}: {
  mode: 'peek' | 'place' | 'list';
  onDrag: (direction: 'up' | 'down') => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const lastHeight = useRef<number | null>(null);
  // 끌고 난 뒤 따라오는 click은 탭이 아니다
  const dragged = useRef(false);
  // 시설 정보는 요약과 같은 높이로 열어 지도가 들썩이지 않게 한다
  const peekHeight = useRef<number | null>(null);
  useLayoutEffect(() => {
    const sheet = ref.current;
    if (!sheet) return;
    sheet.style.minHeight =
      mode === 'place' && peekHeight.current ? `${peekHeight.current}px` : '';
    const height = sheet.offsetHeight;
    if (mode === 'peek') peekHeight.current = height;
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

  const startDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const sheet = ref.current;
    dragged.current = false;
    if (!sheet || !(event.target as Element).closest('[data-sheet-drag]'))
      return;
    const startY = event.clientY;
    const startHeight = sheet.offsetHeight;
    const maxHeight = window.innerHeight * 0.75;
    let delta = 0;
    const move = (moveEvent: PointerEvent) => {
      delta = startY - moveEvent.clientY;
      if (Math.abs(delta) > 6) dragged.current = true;
      if (!dragged.current) return;
      sheet.style.height = `${Math.min(maxHeight, Math.max(80, startHeight + delta))}px`;
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (!dragged.current) return;
      const height = sheet.offsetHeight;
      sheet.style.height = '';
      lastHeight.current = height;
      if (delta > DRAG_SNAP && mode !== 'list') onDrag('up');
      else if (delta < -DRAG_SNAP && mode !== 'peek') onDrag('down');
      else if (typeof sheet.animate === 'function')
        sheet.animate(
          [{ height: `${height}px` }, { height: `${sheet.offsetHeight}px` }],
          { duration: SHEET_MOTION_MS, easing: SHEET_EASE },
        );
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };
  return (
    <div
      ref={ref}
      className={styles.sheet}
      onPointerDown={startDrag}
      onClickCapture={(event) => {
        if (!dragged.current) return;
        dragged.current = false;
        event.stopPropagation();
        event.preventDefault();
      }}
    >
      {children}
    </div>
  );
}

function infoTitle(total: number, dealLabel: string, filterLabel: string) {
  if (total > 0) return `${dealLabel} ${total}건`;
  return filterLabel ? '조건에 맞는 거래가 없어요' : `${dealLabel}가 없어요`;
}

// 아래 요약(peek): 손잡이, 제목, 내 집과 주변 비교, 범례 한 줄. placedDeals는 지도에 찍은 거래 수 (찾는 중이면 null).
// 손잡이를 누르거나 위로 끌면 거래 목록이 열린다
function Peek({
  neighborhoodName,
  check,
  commuteLine,
  price,
  median,
  placedDeals,
  onOpenList,
  filterLabel,
  onReset,
  dealLabel,
  action,
}: {
  dealLabel: string;
  neighborhoodName?: string;
  action?: ReactNode;
  check: Props['check'];
  commuteLine?: Props['commuteLine'];
  price: PriceEvaluation;
  median: number;
  placedDeals: number | null;
  onOpenList: () => void;
  filterLabel: string;
  onReset: () => void;
}) {
  const radius = formatRadius(price.radiusMeters);
  const total = price.deals.length;
  const missing = placedDeals === null ? 0 : Math.max(total - placedDeals, 0);
  const myRent = Math.round(price.inputConvertedRent);
  const cheaper = price.deals.filter(
    (deal) => rentTone(deal.convertedRent, myRent) === 'CHEAPER',
  ).length;
  const diff = myRent - Math.round(median);
  return (
    <section className={styles.info} aria-labelledby="nearby-title">
      <div
        className={styles.peekTop}
        data-sheet-drag
        onClick={total > 0 ? onOpenList : undefined}
      >
        {total > 0 && (
          <button
            type="button"
            className={styles.handleButton}
            aria-label="거래 목록 보기"
          >
            <span className={styles.handle} aria-hidden="true" />
          </button>
        )}
        {total > 0 && (
          <span className={styles.listHint} aria-hidden="true">
            위로 올려 목록 보기
          </span>
        )}
        <div className={styles.infoHeading}>
          <h1 id="nearby-title" className={styles.title}>
            {infoTitle(total, dealLabel, filterLabel)}
            {(missing > 0 || filterLabel) &&
              ` (${[missing > 0 && `지도에 ${placedDeals}건`, filterLabel].filter(Boolean).join(', ')})`}
          </h1>
          {commuteLine && <p className={styles.commute}>{commuteLine}</p>}
        </div>
      </div>
      {total > 0 && (
        <dl className={styles.compare}>
          <div>
            <dt>{neighborhoodName ? '입력한 조건' : '내 집'}</dt>
            <dd>{myRent}만</dd>
          </div>
          <div>
            <dt>주변 중간값</dt>
            <dd>{Math.round(median)}만</dd>
          </div>
          <div
            data-tone={
              diff === 0 ? undefined : diff < 0 ? 'CHEAPER' : 'PRICIER'
            }
          >
            <dt>
              {diff === 0
                ? '주변과'
                : neighborhoodName
                  ? '입력한 조건이'
                  : '내 집이'}
            </dt>
            <dd>
              {diff === 0
                ? '같아요'
                : `${Math.abs(diff)}만 ${diff < 0 ? '저렴' : '비쌈'}`}
            </dd>
          </div>
        </dl>
      )}
      {total > 0 && (
        <ul className={styles.legend} aria-label="지도 표시 안내">
          <li className={styles.legendItem}>
            <span className={styles.swatch} aria-hidden="true" />
            저렴 {cheaper}건
          </li>
          <li className={styles.legendItem}>
            <span
              className={styles.swatch}
              data-tone="PRICIER"
              aria-hidden="true"
            />
            비쌈 {total - cheaper}건
          </li>
          <li className={styles.legendItem}>
            <span className={styles.groupSwatch} aria-hidden="true" />
            여러 건물
          </li>
        </ul>
      )}
      <p className={styles.body}>
        {neighborhoodName ? (
          `입력한 금액을 ${neighborhoodName} 실거래가와 비교해요`
        ) : (
          <>
            {radiusWidened(price) &&
              `500m 안 거래가 적어 ${radius}까지 넓혔어요.\n`}
            반경 {radius}, {areaRangeText(price)}{' '}
            {BUILDING_TYPE_SHORT[check.buildingType]}, 최근 1년.
            {missing > 0 && ` 위치 미확인 ${missing}건.`}
            {total > 0 && ' 가격은 건물별 중간값.'}
          </>
        )}
      </p>
      {total === 0 && filterLabel && (
        <button type="button" className={styles.retry} onClick={onReset}>
          전체 거래 보기
        </button>
      )}
      {action}
    </section>
  );
}

// 지도에서 누른 시설 정보: 순위와 종류, 업소 이름, 업종, 주소와 거리, 카카오맵 링크.
// 모두 카카오 장소 검색 값이라 보여 주기만 한다
function PlaceInfo({
  item,
  meters,
  onClose,
}: {
  item: PlacedItem;
  meters: number;
  onClose: () => void;
}) {
  const walk = `걸어서 ${walkText(item.nearestWalkMinutes ?? 0)} (${formatNumber(meters)}m)`;
  return (
    <section className={styles.info} aria-labelledby="nearby-place-title">
      <div className={styles.peekTop} data-sheet-drag>
        <span
          className={`${styles.handle} ${styles.placeHandle}`}
          aria-hidden="true"
        />
      </div>
      <div className={styles.placeHead}>
        <div className={styles.placeTitle}>
          <p className={styles.placeKicker}>
            {item.rank}순위 {AMENITY_LABEL[item.type]}
          </p>
          <h1 id="nearby-place-title" className={styles.title}>
            {item.placeName ?? AMENITY_LABEL[item.type]}
          </h1>
        </div>
        <button
          type="button"
          className={styles.placeClose}
          onClick={onClose}
          aria-label="닫기"
        >
          <XIcon width={20} height={20} aria-hidden="true" />
        </button>
      </div>
      {item.categoryName && (
        <p className={styles.placeLine}>{item.categoryName}</p>
      )}
      <p className={styles.placeLine}>
        {item.address ? `${item.address}, ${walk}` : walk}
      </p>
      {item.placeUrl && (
        <a
          className={styles.placeLink}
          href={item.placeUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          카카오맵에서 자세히 보기 &gt;
        </a>
      )}
    </section>
  );
}

// 내 집에서 시설까지 직선 거리(m). 서버가 걸음 수를 셀 때 쓴 카카오 거리와 같은 직선 거리다
function distanceMeters(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
) {
  const rad = Math.PI / 180;
  const dLat = (to.lat - from.lat) * rad;
  const dLng = (to.lng - from.lng) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(from.lat * rad) * Math.cos(to.lat * rad) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * 6371000 * Math.asin(Math.sqrt(a)));
}

// DOMRect는 펼치면(...) 값이 빠져 배치 계산에 쓸 평범한 값으로 옮긴다
function box(rect: DOMRect): BadgeRect {
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  };
}

const SORT_OPTIONS = [
  ['PRICE', '낮은 가격순'],
  ['RECENT', '최신 계약순'],
  ['DISTANCE', '가까운 순'],
] as const;

// 정렬: 지금 기준을 글자 버튼으로 보여 주고, 누르면 버튼 아래 작은 메뉴에서 고른다
function SortMenu({
  value,
  onChange,
}: {
  value: DealSort;
  onChange: (sort: DealSort) => void;
}) {
  const [open, setOpen] = useState(false);
  const label = SORT_OPTIONS.find(([option]) => option === value)![1];
  return (
    <div
      className={styles.sortMenu}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setOpen(false);
      }}
    >
      <button
        type="button"
        className={styles.sortTrigger}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`정렬: ${label}`}
        onClick={() => setOpen(!open)}
      >
        {label}
        <ChevronDownIcon width={14} height={14} aria-hidden="true" />
      </button>
      {open && (
        <>
          {/* 메뉴 밖을 누르면 닫는다 */}
          <div
            className={styles.sortBackdrop}
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <ul className={styles.sortOptions} role="menu" aria-label="정렬">
            {SORT_OPTIONS.map(([option, text]) => (
              <li key={option} role="none">
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={option === value}
                  autoFocus={option === value}
                  onClick={() => {
                    onChange(option);
                    setOpen(false);
                  }}
                >
                  {text}
                  {option === value && (
                    <CheckIcon width={16} height={16} aria-hidden="true" />
                  )}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function TradeList({
  comparisonLabel,
  groups,
  myRent,
  onClose,
  filterLabel,
  scoped = false,
  sort,
  onSort,
  newOnly,
  onNewOnly,
  distanceOf,
  focusedAddress = null,
  canFocus = () => false,
  onFocus = () => {},
  roadAddressOf = () => undefined,
}: {
  groups: DealGroup[];
  comparisonLabel: string;
  myRent: number;
  onClose: () => void;
  filterLabel: string;
  scoped?: boolean;
  sort: DealSort;
  onSort: (sort: DealSort) => void;
  newOnly: boolean;
  onNewOnly: (newOnly: boolean) => void;
  distanceOf: (address: string) => number | undefined;
  focusedAddress?: string | null;
  canFocus?: (address: string) => boolean;
  onFocus?: (address: string) => void;
  // 카카오 주소 검색에서 받은 짧은 도로명. 화면에만 보여 준다
  roadAddressOf?: (address: string) => string | undefined;
}) {
  const [limit, setLimit] = useState(20);
  // 전체 목록에서 누른 거래 한 줄
  const [selected, setSelected] = useState<ComparedDeal | null>(null);
  // 전체 목록은 거래 한 줄씩 정렬한다. 가격표를 눌러 연 목록은 건물별로 묶어 둔다
  const rows = scoped
    ? []
    : sortDeals(
        groups.flatMap((group) => group.deals),
        sort,
        distanceOf,
      );
  const shown = scoped ? groups.length : rows.length;
  // 낮은 가격순이면 내 집 가격 자리에 구분선: 위는 나보다 싼 거래, 아래는 같거나 비싼 거래
  const mine = Math.round(myRent);
  const cheaperRows = rows.findIndex(
    (deal) => Math.round(deal.convertedRent) >= mine,
  );
  const divider =
    sort !== 'PRICE' ? -1 : cheaperRows === -1 ? rows.length : cheaperRows;
  const myLine = (
    <li
      role="separator"
      className={styles.myLine}
      aria-label={`${comparisonLabel} ${mine}만`}
    >
      <span>
        {comparisonLabel} {mine}만
      </span>
    </li>
  );
  const rents = groups.flatMap((group) =>
    group.deals.map((deal) => Math.round(deal.convertedRent)),
  );
  const minRent = Math.min(...rents);
  const maxRent = Math.max(...rents);
  return (
    <section className={styles.detail} aria-label="주변 거래 목록">
      <div className={styles.listTop} data-sheet-drag>
        <span className={styles.handle} aria-hidden="true" />
      </div>
      <div className={styles.deals}>
        <div className={styles.listHeading} data-sheet-drag>
          <h2 className={styles.title}>
            {scoped
              ? `선택한 거래 ${groups.reduce((sum, group) => sum + group.deals.length, 0)}건`
              : filterLabel
                ? `반경 내 거래 (${filterLabel})`
                : '반경 내 전체 거래'}
          </h2>
          <button
            type="button"
            className={styles.placeClose}
            onClick={onClose}
            aria-label="목록 닫기"
          >
            <XIcon width={20} height={20} aria-hidden="true" />
          </button>
        </div>
        {!scoped && (
          <div className={styles.sortBar}>
            <label className={styles.newOnly}>
              <input
                type="checkbox"
                checked={newOnly}
                onChange={(event) => onNewOnly(event.target.checked)}
              />
              신규 계약만
            </label>
            {rows.length > 1 && <SortMenu value={sort} onChange={onSort} />}
          </div>
        )}
        {scoped && groups.length > 0 && (
          <p className={styles.summary}>
            환산월세 {minRent === maxRent ? minRent : `${minRent}~${maxRent}`}
            만원
          </p>
        )}
        {groups.length === 0 && <p role="status">조건에 맞는 거래가 없어요</p>}
        {rows.length > 0 && (
          <ul className={styles.dealList}>
            {rows.slice(0, limit).map((deal, index) => {
              const focusable = canFocus(deal.address);
              const name =
                roadAddressOf(deal.address) ?? shortAddress(deal.address);
              const focus =
                selected === deal && focusedAddress === deal.address;
              return (
                <Fragment key={index}>
                  {index === divider && myLine}
                  <li
                    className={styles.deal}
                    data-row
                    data-focusable={focusable || undefined}
                    data-focus={focus || undefined}
                    // 줄 어디를 눌러도 지도가 그 건물로 간다. 키보드는 주소 버튼으로 누른다
                    onClick={
                      focusable
                        ? () => {
                            setSelected(deal);
                            onFocus(deal.address);
                          }
                        : undefined
                    }
                  >
                    <DealItem
                      comparisonLabel={comparisonLabel}
                      deal={deal}
                      myRent={myRent}
                      place={
                        focusable ? (
                          <button
                            type="button"
                            className={styles.cardFocus}
                            aria-pressed={focus}
                            aria-label={`${name}, ${dealPrice(deal)}, 지도에서 보기`}
                          >
                            {name}
                            <MapPinIcon
                              width={12}
                              height={12}
                              aria-hidden="true"
                            />
                          </button>
                        ) : (
                          <>
                            {name}
                            <span className={styles.noCoord}>
                              {' '}
                              (지도 위치 없음)
                            </span>
                          </>
                        )
                      }
                    />
                  </li>
                </Fragment>
              );
            })}
            {divider === rows.length && rows.length <= limit && myLine}
          </ul>
        )}
        {scoped &&
          groups.slice(0, limit).map((group) => {
            const focusable = canFocus(group.address);
            // 도로명이 있으면 도로명을 크게, 지번은 작게. 없으면 짧은 지번만
            const road = roadAddressOf(group.address);
            const jibun = shortAddress(group.address);
            const name = road ?? jibun;
            const sub = road && <span className={styles.jibun}>{jibun}</span>;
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
                      aria-label={`${name}, 거래 ${group.deals.length}건, 지도에서 보기`}
                    >
                      <span>
                        {name}, 거래 {group.deals.length}건{sub}
                      </span>
                      <MapPinIcon width={14} height={14} aria-hidden="true" />
                    </button>
                  ) : (
                    <>
                      {name}, 거래 {group.deals.length}건
                      <span className={styles.noCoord}> (지도 위치 없음)</span>
                      {sub}
                    </>
                  )}
                </h3>
                <ul className={styles.dealList}>
                  {group.deals.map((deal, index) => (
                    <li key={index} className={styles.deal}>
                      <DealItem
                        deal={deal}
                        myRent={myRent}
                        comparisonLabel={comparisonLabel}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        {shown > limit && (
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

function DealItem({
  comparisonLabel,
  deal,
  myRent,
  place,
}: {
  deal: ComparedDeal;
  comparisonLabel: string;
  myRent: number;
  // 전체 목록에서 거래 건물 주소 (메타 줄 앞에 붙인다)
  place?: ReactNode;
}) {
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
      <p className={styles.dealMeta}>
        {place && <>{place}, </>}
        {dealMeta(deal)}
      </p>
      <p className={styles.dealCompare} data-tone={dealTone(deal, myRent)}>
        {dealCompare(deal, myRent, comparisonLabel)}
      </p>
    </>
  );
}

// 서울특별시 관악구 봉천동 892-30 → 봉천동 892-30
function shortAddress(address: string): string {
  return address.split(' ').slice(-2).join(' ');
}
