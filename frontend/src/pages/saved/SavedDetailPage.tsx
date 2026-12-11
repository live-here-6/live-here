import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import CountUpScore from '../../components/CountUpScore.tsx';
import { useEffect, useRef, useState } from 'react';
import {
  useLocation,
  useNavigate,
  useNavigationType,
  useParams,
  useSearchParams,
} from 'react-router';
import { ApiError } from '../../api/client.ts';
import { getCriteria, workplaceName } from '../../api/criteria.ts';
import { locateHouse } from '../../api/address.ts';
import {
  deleteSavedEvaluations,
  getSavedEvaluation,
  reevaluateSaved,
  scoredAmenities,
  type SavedEvaluation,
  type TotalEvaluation,
} from '../../api/evaluation.ts';
import { addressToCoord } from '../../api/kakaoMap.ts';
import { BUILDING_TYPE_LABEL } from '../../constants/building.ts';
import { type Weights } from '../../constants/score.ts';
import {
  AmenityRankChips,
  WeightSegments,
} from '../../components/CriteriaParts.tsx';
import { formatDeposit, toPyeong } from '../../utils/house.ts';
import { formatManwon } from '../../utils/money.ts';
import {
  amenityBasis,
  amenityTitle,
  commuteLine,
  commuteTarget,
  manwon,
  priceBasis,
  priceTitle,
  radiusTag,
  reasonLine,
  transferText,
  usedWeights,
  weightsText,
} from '../../utils/result.ts';
import {
  clearKeptRecheck,
  keepRecheck,
  peekKeptRecheck,
} from '../../utils/keptRecheck.ts';
import { savedDate, savedTitle } from '../../utils/saved.ts';
import { calculateScore } from '../../utils/score.ts';
import NearbyPrices from '../check/NearbyPrices.tsx';
import resultStyles from '../check/Result.module.css';
import {
  CHECK_PATH,
  draftToRequest,
  FROM_SAVED_STATE,
  sameCriteria,
  savedHouseDraft,
  type FromSavedPrefill,
} from '../check/checkState.ts';
import ResultNav from '../check/ResultNav.tsx';
import { Card, VerdictWord } from '../check/ResultReport.tsx';
import ResultSheets, { type SheetKind } from '../check/ResultSheets.tsx';
import ShareButton from '../check/ShareButton.tsx';
import type { ShareInput } from '../../utils/share.ts';
import styles from './Saved.module.css';
import {
  houseKey,
  houseNickname,
  SAVED_PATH,
  SAVED_QUERY_KEY,
  useSavedList,
} from './savedList.ts';
import { SavedNav } from './SavedRows.tsx';
import NicknameSheet from './NicknameSheet.tsx';
import {
  ClockIcon,
  InfoIcon,
  PencilIcon,
  TrashIcon,
} from '../../components/icons.tsx';
import ModalLayer from '../../components/ModalLayer.tsx';
import { showToast } from '../../hooks/useToast.ts';
import { closeLayer } from '../../hooks/useModal.ts';
import { useBack } from '../../hooks/useBack.ts';
import { leaveGuard, useBackGuard } from '../../hooks/useBackGuard.ts';

// C1 주변 가격은 결과 화면처럼 ?view=nearby로 연다. 다시 확인한 결과가 그대로 남는다
const NEARBY_PARAMS = { view: 'nearby' };

const isNotFound = (error: unknown) =>
  error instanceof ApiError && error.status === 404;

// 주소의 id 형식이 틀려도(/saved/abc → 400) 다시 해도 안 되니 찾을 수 없는 기록으로 안내한다
const isMissing = (error: unknown) =>
  isNotFound(error) || (error instanceof ApiError && error.status === 400);

// 다시 확인하기 실패 안내. 입력은 그대로 보여 준다 (API 명세 #108)
function reevaluateError(error: unknown): {
  text: string;
  // 같은 주소로 다시 해도 안 되면 false (422)
  retry: boolean;
  // 오늘 확인 횟수를 다 써서 내일까지 다시 시도할 수 없음 (429)
  blocked?: boolean;
} {
  if (error instanceof ApiError && error.status === 422) {
    return {
      text: '저장한 주소로 집 위치를 찾지 못했어요.\n주소를 다시 검색해서 확인해 주세요.',
      retry: false,
    };
  }
  // 사람별 카카오 호출 한도. 하루 한도는 오늘 다시 해도 같다
  if (error instanceof ApiError && error.status === 429) {
    return error.code === 'DAILY_CHECK_LIMIT_EXCEEDED'
      ? {
          text: '오늘은 확인 횟수를 다 썼어요.\n내일 0시가 지나면 다시 확인할 수 있어요.',
          retry: true,
          blocked: true,
        }
      : {
          text: '짧은 시간에 확인을 많이 했어요.\n1분 뒤에 다시 시도해 주세요.',
          retry: true,
        };
  }
  if (error instanceof ApiError && error.status === 503) {
    return {
      text: '집 위치를 불러오지 못했어요.\n잠시 후 다시 시도해 주세요.',
      retry: true,
    };
  }
  return {
    text: '지금은 다시 확인하지 못했어요.\n잠시 후 다시 시도해 주세요.',
    retry: true,
  };
}

// H3 저장한 집 상세, D3 기록 삭제 확인.
// 점수는 저장하지 않으므로 저장한 입력을 먼저 보여 주고, "다시 확인하기"로만 새 점수를 받는다
export default function SavedDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const routerLocation = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [editingNickname, setEditingNickname] = useState(false);
  // 더 나은 동네에서 뒤로 돌아오면 그때 다시 확인한 결과와 중요도를 그대로 펼쳐 둔다 (확인 횟수를 또 쓰지 않게)
  // 뒤로 가기(POP)로 돌아왔을 때만 쓴다. 다른 길(홈, 목록)로 새로 열면 예전 결과를 펼치지 않는다
  const navigationType = useNavigationType();
  const [restored, setRestored] = useState(() =>
    navigationType === 'POP' ? peekKeptRecheck(id) : null,
  );
  useEffect(() => clearKeptRecheck(), []);
  // 중요도는 이 화면에서 다시 계산만 한다. 저장하지 않는다 (B3W)
  const [weights, setWeights] = useState<Weights | null>(
    restored?.weights ?? null,
  );
  // ‹와 삭제 뒤에는 연 화면(목록이나 홈)으로 돌아간다. 지운 기록이 뒤로 가기에 남지 않는다
  const back = useBack(SAVED_PATH);
  // 주변 가격 주소로 바로 들어왔으면 상세로 바꾼다
  const closeNearby = useBack(routerLocation.pathname);
  const toList = () => navigate(SAVED_PATH, { replace: true });
  const savedShare = (
    data: SavedEvaluation,
    result: TotalEvaluation,
  ): ShareInput => {
    const { amenities, scored } = recheckScore(result, weights);
    return {
      // 저장한 집 목록과 같은 이름 (별명이 있으면 별명)
      name: nickname || savedTitle(data.house),
      result: scored,
      deposit: data.house.deposit,
      monthlyRent: data.house.monthlyRent,
      workplace: workplaceName(data.criteria.workplace),
      price: result.price,
      commute: result.commute,
      amenities,
    };
  };

  const saved = useQuery({
    queryKey: [...SAVED_QUERY_KEY, id],
    queryFn: () => getSavedEvaluation(id),
    staleTime: 0,
  });
  // 별명은 집 단위다. 같은 집을 기준만 바꿔 여러 번 저장했으면 그 기록들과 별명을 같이 쓴다
  const { items: savedItems } = useSavedList();
  const sameHouse = saved.data
    ? savedItems
        .filter((item) => houseKey(item.house) === houseKey(saved.data.house))
        .reverse()
    : [];
  const nickname = houseNickname(sameHouse) ?? saved.data?.nickname ?? null;
  const recheck = useMutation({
    // old: 기준이 달라 "예전 기준으로 보기"로 눌렀는지 (안내 문구만 다르다)
    mutationFn: (_old: boolean) => reevaluateSaved(id),
    onMutate: () => setRestored(null),
    // 오늘 분석한 집은 다시 확인해도 점수가 같을 수 있어, 실행됐다는 걸 토스트로 알린다 (테스터 피드백 12/10)
    onSuccess: (_, old) =>
      showToast(
        old ? '예전 기준으로 다시 확인했어요.' : '현재 시세로 다시 확인했어요.',
      ),
  });
  const rechecked = recheck.data ?? restored?.result;
  // 지금 나의 기준(마이페이지)으로 보기. 집은 그대로 두고 기존 집 확인하기 결과 화면을 바로 연다.
  // 결과 화면의 저장도 기존 그대로라, 저장하면 같은 집 묶음에 한 줄로 들어가고 겹치면 "이미 저장한 집"이다
  const criteria = useQuery({ queryKey: ['criteria'], queryFn: getCriteria });
  const openCurrent = useMutation({
    mutationFn: (house: SavedEvaluation['house']) => locateHouse(house),
    onSuccess: (location, house) => {
      if (!location) return;
      // 다시 확인한 결과가 열려 있으면 뒤로 가기 가드를 이 화면으로 바꿔 연다 (가드가 기록에 남지 않게)
      navigate(CHECK_PATH.INPUT, {
        ...leaveGuard(routerLocation),
        state: {
          fromSaved: true,
          prefill: savedHouseDraft(location, house),
          autoCheck: true,
        } satisfies FromSavedPrefill,
      });
    },
  });
  // C3 더 나은 동네. 기준이 같을 때 다시 확인한 결과가 고민각, 패스각이면 B3처럼 주 버튼으로 둔다 (PRD FR-RC-01, 12/11 Henessy).
  // 추천 화면은 집 확인하기 입력을 읽으므로 저장한 집으로 채워 연다. 바꾼 중요도도 같이 넘긴다.
  // 다시 확인한 결과를 같은 입력의 평가로 넣어 두어 추천 화면이 평가 API를 또 부르지 않는다
  const openNeighborhoods = useMutation({
    mutationFn: (house: SavedEvaluation['house']) => locateHouse(house),
    onSuccess: (location, house) => {
      if (!location || !rechecked) return;
      keepRecheck({ id, result: rechecked, weights });
      const draft = { ...savedHouseDraft(location, house), weights };
      const request = draftToRequest(draft);
      if (request) {
        queryClient.setQueryData(
          ['evaluation', request, criteria.data],
          rechecked,
        );
      }
      navigate(CHECK_PATH.NEIGHBORHOODS, {
        ...leaveGuard(routerLocation),
        state: { fromSaved: true, prefill: draft },
      });
    },
  });
  // 다시 확인한 점수 영역이 아래 "나의 기준" 자리에 조용히 바뀌므로, 그 자리로 올려 보여 준다
  const resultTop = useRef<HTMLHRElement>(null);
  useEffect(() => {
    if (rechecked) {
      resultTop.current?.scrollIntoView?.({
        behavior: 'smooth',
        block: 'start',
      });
    }
  }, [rechecked]);
  // 다시 확인한 결과는 이 화면 안에서 펼쳐 보는 것이라, 뒤로 가기(휴대폰, ‹)는 결과만 닫고 상세 맨 위로 돌아온다 (12/10 Henessy).
  // 주변 거래 지도를 연 동안은 지도가 뒤로 가기를 받는다 (결과 화면 SaveResult와 같다)
  const closeRecheck = () => {
    recheck.reset();
    setRestored(null);
    setWeights(null);
    window.scrollTo?.({ top: 0 });
  };
  const nearbyOpen = searchParams.get('view') === NEARBY_PARAMS.view;
  useBackGuard(!!rechecked && !nearbyOpen, closeRecheck);
  const remove = useMutation({
    mutationFn: () => deleteSavedEvaluations([id]),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SAVED_QUERY_KEY });
      showToast('기록을 지웠어요.');
      back();
    },
  });

  const nav = (
    <SavedNav
      title="저장한 집"
      backLabel="뒤로 가기"
      onBack={rechecked ? closeRecheck : back}
      right={
        saved.data && (
          <>
            {rechecked && (
              <ShareButton input={savedShare(saved.data, rechecked)} />
            )}
            <button
              type="button"
              className={resultStyles.exitIcon}
              onClick={() => setConfirming(true)}
              aria-label="삭제"
            >
              <TrashIcon width={22} height={22} />
            </button>
          </>
        )
      }
    />
  );

  // 지웠거나 내 기록이 아니면 404
  if (
    isMissing(saved.error) ||
    isNotFound(recheck.error) ||
    isNotFound(remove.error)
  ) {
    return (
      <div className={resultStyles.screen}>
        <SavedNav title="저장한 집" backLabel="뒤로 가기" onBack={back} />
        <div className={styles.center}>
          <p role="alert">이미 지웠거나 찾을 수 없는 기록이에요.</p>
          <button
            type="button"
            className={resultStyles.secondary}
            onClick={toList}
          >
            저장한 집 목록으로
          </button>
        </div>
      </div>
    );
  }

  if (!saved.data) {
    return (
      <div className={resultStyles.screen}>
        {nav}
        {saved.isError ? (
          <div className={styles.center}>
            <p role="alert">저장한 집을 불러오지 못했어요.</p>
            <button
              type="button"
              className={resultStyles.secondary}
              onClick={() => void saved.refetch()}
            >
              다시 시도
            </button>
          </div>
        ) : (
          <main
            className={`${resultStyles.body} ${styles.readable}`}
            aria-busy="true"
          >
            <p className="sr-only" role="status">
              불러오는 중이에요
            </p>
            <span className={`skeleton ${styles.skeletonTitle}`} />
            <span className={`skeleton ${styles.skeletonBanner}`} />
            <span className={`skeleton ${styles.skeletonTable}`} />
          </main>
        )}
      </div>
    );
  }

  const { house } = saved.data;
  const failure = recheck.isError ? reevaluateError(recheck.error) : null;
  // 저장할 때와 지금 나의 기준이 다를 때만 보여 준다. 같으면 다시 확인하기와 같은 결과다
  const showCurrent =
    !!criteria.data && !sameCriteria(saved.data.criteria, criteria.data);
  // 현재 기준으로 보기와 더 나은 동네 보기는 둘 다 저장한 주소로 위치를 찾는다
  const locating = [openCurrent, openNeighborhoods].find(
    (m) => m.isError || (m.isSuccess && !m.data),
  );
  const currentFailed = !!locating;
  // 기준이 같을 때만 (기준이 다르면 현재 기준 결과 화면에 이미 있다). 자료 부족(가격 없음)이면 B3처럼 두지 않는다
  const recheckVerdict =
    rechecked && rechecked.price.priceScore !== null
      ? recheckScore(rechecked, weights).scored?.verdict
      : undefined;
  const showNeighborhoods =
    !showCurrent && !!recheckVerdict && recheckVerdict !== 'GOOD';
  const nearby = searchParams.get('view') === NEARBY_PARAMS.view && !!rechecked;

  return (
    <>
      {/* .screen의 display가 hidden을 덮으므로 한 겹 감싼다 */}
      <div hidden={nearby}>
        <div className={resultStyles.screen}>
          {nav}
          <main className={`${resultStyles.body} ${styles.readable}`}>
            <section className={resultStyles.verdict} aria-label="저장한 집">
              <div className={styles.titleRow}>
                <h1 className={`${resultStyles.place} ${styles.detailTitle}`}>
                  {nickname || savedTitle(house)}
                </h1>
                <button
                  type="button"
                  className={styles.titleEdit}
                  aria-label={nickname ? '집 별명 수정' : '집 별명 추가'}
                  onClick={() => setEditingNickname(true)}
                >
                  <PencilIcon width={16} height={16} />
                </button>
              </div>
              <p className={`${resultStyles.basis} ${styles.detailBasis}`}>
                {house.buildingName ?? house.address} 기준
              </p>
              <HouseSummary house={house} createdAt={saved.data.createdAt} />
            </section>
            <hr ref={resultTop} className={styles.sectionGap} />

            {rechecked ? (
              <Recheck
                saved={saved.data}
                result={rechecked}
                weights={weights}
                onChangeWeights={setWeights}
              />
            ) : (
              <Inputs saved={saved.data} changed={showCurrent} />
            )}

            {failure && (
              <p className={styles.errorBox} role="alert">
                {failure.text}
              </p>
            )}
            {currentFailed && (
              <p className={styles.errorBox} role="alert">
                {locating?.isError
                  ? '집 위치를 확인하지 못했어요.\n잠시 후 다시 시도해 주세요.'
                  : '저장한 주소로 집 위치를 찾지 못했어요.\n주소를 다시 검색해서 확인해 주세요.'}
              </p>
            )}
          </main>

          <footer className={resultStyles.footer}>
            {!rechecked && !failure && (
              <p className={styles.footerNote}>
                {showCurrent
                  ? '점수는 저장하지 않아요.\n어느 기준이든 현재 시세로 확인해요.'
                  : '점수는 저장하지 않아요.\n이 기준으로 현재 시세를 다시 확인해요.'}
              </p>
            )}
            {failure?.blocked ? (
              // 하루 한도: 예전 기준, 현재 기준 모두 집 확인 횟수를 쓰므로 버튼 하나로 막는다
              <button type="button" className={resultStyles.primary} disabled>
                오늘은 더 확인할 수 없어요
              </button>
            ) : failure && !failure.retry ? (
              <button
                type="button"
                className={resultStyles.primary}
                onClick={() =>
                  navigate(CHECK_PATH.INPUT, { state: FROM_SAVED_STATE })
                }
              >
                주소 다시 검색하기
              </button>
            ) : showCurrent ? (
              // 기준이 다르면 두 기준을 같은 폭으로 나란히 둔다. 지금 기준을 민트로 (12/10 Henessy). 지금 기준이 아니라 현재 기준 (용어)
              <div className={styles.pairRow}>
                {rechecked ? (
                  <button
                    type="button"
                    className={resultStyles.secondary}
                    onClick={() => setSearchParams(NEARBY_PARAMS)}
                  >
                    주변 거래 지도
                  </button>
                ) : (
                  <button
                    type="button"
                    className={resultStyles.secondary}
                    disabled={recheck.isPending || openCurrent.isPending}
                    onClick={() => recheck.mutate(true)}
                  >
                    {recheck.isPending
                      ? '확인하는 중…'
                      : failure
                        ? '다시 시도'
                        : '예전 기준으로 보기'}
                  </button>
                )}
                <button
                  type="button"
                  className={resultStyles.primary}
                  disabled={openCurrent.isPending || recheck.isPending}
                  onClick={() => openCurrent.mutate(house)}
                >
                  {openCurrent.isPending ? '찾는 중…' : '현재 기준으로 보기'}
                </button>
              </div>
            ) : showNeighborhoods ? (
              // 고민각, 패스각: B3와 같이 더 나은 동네가 주 버튼, 주변 거래 지도는 옆 보조 버튼
              <div className={styles.pairRow}>
                <button
                  type="button"
                  className={resultStyles.secondary}
                  onClick={() => setSearchParams(NEARBY_PARAMS)}
                >
                  주변 거래 지도
                </button>
                <button
                  type="button"
                  className={resultStyles.primary}
                  disabled={openNeighborhoods.isPending}
                  onClick={() => openNeighborhoods.mutate(house)}
                >
                  {openNeighborhoods.isPending
                    ? '찾는 중…'
                    : '더 나은 동네 보기'}
                </button>
              </div>
            ) : rechecked ? (
              <button
                type="button"
                className={resultStyles.primary}
                onClick={() => setSearchParams(NEARBY_PARAMS)}
              >
                주변 거래 지도 보기
              </button>
            ) : (
              <button
                type="button"
                className={resultStyles.primary}
                disabled={recheck.isPending}
                onClick={() => recheck.mutate(false)}
              >
                {recheck.isPending
                  ? '다시 확인하는 중…'
                  : failure
                    ? '다시 시도'
                    : '현재 시세로 다시 확인하기'}
              </button>
            )}
          </footer>

          {editingNickname && (
            <NicknameSheet
              items={sameHouse.length > 0 ? sameHouse : [saved.data]}
              onClose={() => setEditingNickname(false)}
            />
          )}
          {confirming && (
            <ModalLayer
              className={resultStyles.sheetLayer}
              onClose={() => {
                if (!remove.isPending) setConfirming(false);
              }}
            >
              <div className={resultStyles.dim} aria-hidden="true" />
              <div
                className={resultStyles.dialog}
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="delete-title"
              >
                <h2 id="delete-title" className={resultStyles.sheetTitle}>
                  이 기록을 지울까요?
                </h2>
                <p className={resultStyles.lead}>
                  {savedTitle(house)} ({savedDate(saved.data.createdAt)} 저장)
                  기록을 지워요.{'\n'}지운 뒤에는 되돌릴 수 없어요.
                </p>
                {remove.isError && (
                  <p className={resultStyles.saveError} role="alert">
                    지우지 못했어요. 잠시 후 다시 시도해 주세요.
                  </p>
                )}
                <div
                  className={`${resultStyles.secondaryRow} ${resultStyles.evenRow}`}
                >
                  <button
                    type="button"
                    className={resultStyles.secondary}
                    disabled={remove.isPending}
                    onClick={(event) =>
                      closeLayer(event.currentTarget, () =>
                        setConfirming(false),
                      )
                    }
                    data-autofocus
                  >
                    취소
                  </button>
                  <button
                    type="button"
                    className={styles.dark}
                    disabled={remove.isPending}
                    onClick={() => remove.mutate()}
                  >
                    {remove.isPending ? '지우는 중…' : '지우기'}
                  </button>
                </div>
              </div>
            </ModalLayer>
          )}
        </div>
      </div>
      {nearby && (
        <SavedNearby
          address={house.address}
          buildingType={house.buildingType}
          result={rechecked!}
          onBack={closeNearby}
        />
      )}
    </>
  );
}

// 저장한 집의 C1. 거래 좌표처럼 집 주소도 카카오로 그때그때 좌표로 바꾼다. 바꾼 좌표는 저장하지 않는다 (카카오 정책)
function SavedNearby({
  address,
  buildingType,
  result,
  onBack,
}: {
  address: string;
  buildingType: SavedEvaluation['house']['buildingType'];
  result: TotalEvaluation;
  onBack: () => void;
}) {
  const coord = useQuery({
    queryKey: ['saved-house-coord', address],
    queryFn: () => addressToCoord(address),
    staleTime: Infinity,
  });
  if (coord.data) {
    return (
      <NearbyPrices
        check={{ ...coord.data, buildingType }}
        price={result.price}
        places={scoredAmenities(result.amenity)?.items}
        commuteLine={commuteLine(result.commute.totalMinutes)}
        onBack={onBack}
      />
    );
  }
  return (
    <div className={resultStyles.screen}>
      <ResultNav
        title="주변 가격"
        onBack={onBack}
        backLabel="저장한 집으로 돌아가기"
      />
      {coord.isPending ? (
        <p className={styles.center} role="status">
          지도를 불러오고 있어요
        </p>
      ) : (
        <div className={styles.center}>
          <p role="alert">집 위치를 찾지 못해 지도를 열지 못했어요.</p>
          {coord.isError && (
            <button
              type="button"
              className={resultStyles.secondary}
              onClick={() => void coord.refetch()}
            >
              다시 시도
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// 저장한 집 요약. 금액을 가장 크게, 집 종류와 크기는 칩으로 (토스형, 12/10 Henessy). 지금 기준이 아니라 현재 기준 (용어)
function HouseSummary({
  house,
  createdAt,
}: {
  house: SavedEvaluation['house'];
  createdAt: string;
}) {
  const pyeong = toPyeong(house.exclusiveArea).toLocaleString('ko-KR', {
    maximumFractionDigits: 1,
  });
  return (
    <>
      <p className={styles.money}>
        보증금 / 월세
        <strong>
          {formatDeposit(house.deposit)}
          {house.deposit >= 10_000 && house.deposit % 10_000 === 0 ? '' : '만'}
          {' / '}
          {formatManwon(house.monthlyRent)}만
        </strong>
      </p>
      <div className={styles.chips}>
        <span className={styles.chip}>
          {BUILDING_TYPE_LABEL[house.buildingType]}
        </span>
        <span className={styles.chip}>
          전용 {house.exclusiveArea}㎡ ({pyeong}평)
        </span>
      </div>
      <p className={styles.savedLine}>
        <ClockIcon width={14} height={14} aria-hidden="true" />
        {/* 저장 날짜와 안내를 두 줄로 나눈다. 좁은 화면에서 "있어요"만 떨어지지 않는다 */}
        <span>
          {savedDate(createdAt)} 저장.
          <span className={styles.keepLine}>
            그 사이 시세가 바뀌었을 수 있어요
          </span>
        </span>
      </p>
    </>
  );
}

// 저장 당시 나의 기준. 외부 API 없이 보여 줄 수 있다
function Inputs({
  saved,
  changed,
}: {
  saved: SavedEvaluation;
  // 마이페이지 나의 기준이 저장할 때와 다름
  changed: boolean;
}) {
  const { criteria } = saved;
  return (
    <section className={styles.inputs} aria-label="저장한 조건">
      <h2 className={styles.inputTitle}>나의 기준</h2>
      {changed && (
        <p className={styles.criteriaChanged}>
          저장한 뒤 나의 기준이 바뀌었어요.{'\n'}아래는 저장할 때 기준이에요.
        </p>
      )}
      <dl className={styles.inputList}>
        <div className={styles.inputRow}>
          <dt>회사</dt>
          <dd>{workplaceName(criteria.workplace)}</dd>
        </div>
        <div className={styles.inputRow}>
          <dt>중요도</dt>
          {/* 막대 칸마다 이름과 숫자를 붙인다 (12/10 Henessy 안 1) */}
          <dd className={styles.weightCell}>
            <WeightSegments weights={criteria.weights} />
          </dd>
        </div>
        <div className={styles.inputRow}>
          <dt>시설</dt>
          <dd>
            {criteria.amenities.length > 0 ? (
              <AmenityRankChips
                amenities={criteria.amenities}
                className={styles.amenityChips}
              />
            ) : (
              '고르지 않았어요'
            )}
          </dd>
        </div>
      </dl>
    </section>
  );
}

// 다시 확인한 항목 점수와 총점. 바꾼 중요도가 없으면 서버가 저장한 중요도로 계산한 총점을 쓴다
function recheckScore(result: TotalEvaluation, weights: Weights | null) {
  const amenities = scoredAmenities(result.amenity);
  const scores = {
    price: result.price.priceScore,
    commute: result.commute.commuteScore,
    amenity: amenities?.amenityScore ?? null,
  };
  const scored =
    weights !== null
      ? calculateScore(scores, weights)
      : result.displayScore !== null && result.verdict !== null
        ? { displayScore: result.displayScore, verdict: result.verdict }
        : null;
  return { amenities, scores, scored };
}

// 다시 확인한 결과. 이 화면에서만 보여 주고 저장하지 않는다
function Recheck({
  saved,
  result,
  weights,
  onChangeWeights,
}: {
  saved: SavedEvaluation;
  result: TotalEvaluation;
  // 바꾼 중요도. null이면 서버가 저장한 중요도로 계산한 총점을 쓴다
  weights: Weights | null;
  onChangeWeights: (weights: Weights) => void;
}) {
  // 확인 결과 화면과 같은 점수 안내(i)와 중요도 바꿔 보기 시트
  const [sheet, setSheet] = useState<SheetKind | null>(null);
  const { price, commute } = result;
  const { amenities, scores, scored } = recheckScore(result, weights);
  const shownWeights = weights ?? result.weights;
  return (
    <>
      <section className={resultStyles.verdict} aria-label="판정">
        {scored && (
          <div className={resultStyles.scoreRow}>
            <VerdictWord verdict={scored.verdict} />
            <strong
              className={resultStyles.totalScore}
              data-verdict={scored.verdict}
            >
              <CountUpScore value={scored.displayScore} />점
            </strong>
          </div>
        )}
        <p className={resultStyles.reason}>{reasonLine(scores)}</p>
        <div className={resultStyles.weightsRow}>
          <span className={resultStyles.weightsText}>
            {weightsText(usedWeights(scores, shownWeights))}
            <button
              type="button"
              className={resultStyles.infoButton}
              aria-label="판정 안내"
              onClick={() => setSheet('verdict')}
            >
              <InfoIcon width={12} height={12} />
            </button>
          </span>
          <button
            type="button"
            className={resultStyles.weightsLink}
            onClick={() => setSheet('weights')}
          >
            중요도 바꿔 보기 ›
          </button>
        </div>
      </section>
      <ResultSheets
        kind={sheet}
        data={{
          check: { buildingType: saved.house.buildingType },
          criteria: { workplace: saved.criteria.workplace },
          price,
          commute,
          amenities,
          amenityFailed: !amenities && saved.criteria.amenities.length > 0,
          scores,
        }}
        weights={shownWeights}
        onOpen={setSheet}
        onClose={() => setSheet(null)}
        onApplyWeights={(next) => {
          onChangeWeights(next);
          setSheet(null);
        }}
      />
      <div className={resultStyles.cards}>
        {price.diffRate !== null && price.medianConvertedRent !== null ? (
          <Card
            tag="가격"
            badge={radiusTag(price)}
            title={priceTitle(price.diffRate)}
            lines={`월세로 치면 ${manwon(price.inputConvertedRent)}, 보통 가격 ${manwon(price.medianConvertedRent)}\n${priceBasis(price, saved.house.buildingType)}`}
            score={price.priceScore}
            onInfo={() => setSheet('price')}
          />
        ) : (
          <Card
            tag="가격"
            title="가격을 판단할 자료가 부족해요"
            lines={`비슷한 거래가 ${price.dealCount}건이라 가격은 빼고 계산했어요`}
            score={null}
          />
        )}
        {commute.totalMinutes === null ? (
          <Card
            tag="출퇴근"
            title="출퇴근 경로를 찾지 못했어요"
            lines="출퇴근은 빼고 계산했어요"
            score={null}
            onInfo={() => setSheet('commute')}
          />
        ) : (
          <Card
            tag="출퇴근"
            title={`${commuteTarget(saved.criteria.workplace)}까지 ${commute.totalMinutes}분`}
            lines={`도보 ${commute.walkMinutes ?? 0}분, ${transferText(commute.transferCount ?? 0)}, 대중교통 기준`}
            score={commute.commuteScore}
            onInfo={() => setSheet('commute')}
          />
        )}
        {amenities ? (
          <Card
            tag="생활 시설"
            title={amenityTitle(amenities.items)}
            lines={amenityBasis(amenities.items)}
            score={amenities.amenityScore}
            onInfo={() => setSheet('amenity')}
          />
        ) : saved.criteria.amenities.length > 0 ? (
          <Card
            tag="생활 시설"
            title="생활 시설 정보를 찾지 못했어요"
            lines="생활 시설은 빼고 계산했어요"
            score={null}
          />
        ) : (
          <p className={resultStyles.noAmenity}>생활 시설은 고르지 않았어요.</p>
        )}
      </div>
      <p className={resultStyles.source}>
        실거래 국토교통부, 출퇴근과 시설 카카오맵 기준.
        <br />
        지금 시세로 다시 계산한 점수예요. 저장한 기록은 그대로예요.
      </p>
    </>
  );
}
