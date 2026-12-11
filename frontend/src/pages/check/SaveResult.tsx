import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createPortal } from 'react-dom';
import {
  useEffect,
  useLayoutEffect,
  useState,
  type ReactNode,
} from 'react';
import DiscardDialog from '../../components/DiscardDialog.tsx';
import { Link, useLocation, useNavigate } from 'react-router';
import {
  candidateAddress,
  getAddressCandidates,
  type HouseAddress,
} from '../../api/address.ts';
import { ApiError, quotaLimit } from '../../api/client.ts';
import type { Criteria } from '../../api/criteria.ts';
import { saveEvaluation } from '../../api/evaluation.ts';
import {
  CheckIcon,
  CircleCheckIcon,
  InfoIcon,
} from '../../components/icons.tsx';
import type { Weights } from '../../constants/score.ts';
import { appliedPreset } from '../../utils/weights.ts';
import CleanupSheet from '../saved/CleanupSheet.tsx';
import { SAVED_PATH, SAVED_QUERY_KEY } from '../saved/savedList.ts';
import { CHECK_PATH, useCheck, type CheckRequest } from './checkState.ts';
import houseStyles from './House.module.css';
import styles from './Result.module.css';
import { BottomSheet } from './ResultSheets.tsx';
import ModalLayer from '../../components/ModalLayer.tsx';
import { closeLayer } from '../../hooks/useModal.ts';
import { toastMotion, useToast } from '../../hooks/useToast.ts';
import { leaveGuard, useBackGuard } from '../../hooks/useBackGuard.ts';

// S1 저장 완료 안내. 이미 저장한 집도 같은 자리에 알린다
const SAVED_TOAST = {
  saved: '저장했어요.\n저장한 집에서 다시 볼 수 있어요.',
  duplicate: '이미 저장한 집이에요.\n저장한 집에서 다시 볼 수 있어요.',
} as const;

type SaveError = 'duplicate' | 'full' | 'failed';

function saveError(error: unknown): SaveError {
  if (error instanceof ApiError && error.status === 409) {
    if (error.code === 'EVALUATION_ALREADY_EXISTS') return 'duplicate';
    if (error.code === 'EVALUATION_LIMIT_EXCEEDED') return 'full';
  }
  return 'failed';
}

interface Props {
  check: CheckRequest;
  criteria: Criteria;
  weights: Weights;
  customWeights: boolean;
  // 결과 저장 위에 놓을 보조 버튼
  children: ReactNode;
  // 주 버튼 자리에 놓을 버튼 (고민각, 패스각의 C3 더 나은 동네). 있으면 결과 저장은 보조 버튼 줄로 내려간다
  primary?: ReactNode;
  // "나가기"를 눌렀으면 true. 아직 저장하지 않았으면 D4로 한 번 묻는다
  exiting: boolean;
  // 휴대폰 뒤로 가기도 나가기처럼 D4로 묻는다 (저장하기 전, 화면이 보일 때만)
  onAskExit: () => void;
  hidden: boolean;
  onCancelExit: () => void;
  onExit: () => void;
  confirmSavedHome?: boolean;
}

// "결과 저장" (FR-HI-01). 주소로 고른 집은 바로 저장하고,
// 지도 핀으로 고른 집은 행안부 주소 후보를 골라야 저장한다 (핀 좌표는 저장하지 않는다)
export default function SaveResult({
  check,
  criteria,
  weights,
  customWeights,
  children,
  primary,
  exiting,
  onAskExit,
  hidden,
  onCancelExit,
  onExit,
  confirmSavedHome = false,
}: Props) {
  const { draft, update, leaveTo } = useCheck();
  const navigate = useNavigate();
  const routerLocation = useLocation();
  const location = draft.location;
  const [picking, setPicking] = useState(false);
  const [savingToExit, setSavingToExit] = useState(false);
  const {
    toast,
    leaving,
    show: showToast,
  } = useToast<keyof typeof SAVED_TOAST>();
  const queryClient = useQueryClient();
  // S2 저장 공간 꽉 참 → S2S 기록 정리
  const [full, setFull] = useState<'dialog' | 'cleanup' | null>(null);
  const save = useMutation({
    mutationFn: (house: HouseAddress) =>
      saveEvaluation({
        address: house.address,
        buildingName: house.buildingName,
        bdMgtSn: house.bdMgtSn,
        buildingType: check.buildingType,
        deposit: check.deposit,
        monthlyRent: check.monthlyRent,
        exclusiveArea: check.exclusiveArea,
        appliedWeights: weights,
        appliedPreset: appliedPreset(weights, customWeights, criteria),
      }),
    onSuccess: () => {
      showToast('saved');
      void queryClient.invalidateQueries({ queryKey: SAVED_QUERY_KEY });
    },
    onError: (error) => {
      const kind = saveError(error);
      if (kind === 'duplicate') showToast('duplicate');
      if (kind === 'full') setFull('dialog');
    },
    onSettled: () => setPicking(false),
  });

  // 저장한 뒤 중요도를 바꾸면 다른 기록이라 다시 저장할 수 있게 한다
  const { reset } = save;
  useEffect(() => {
    reset();
  }, [reset, weights.price, weights.commute, weights.amenity]);

  const error = save.isError ? saveError(save.error) : null;
  // 저장했거나 이미 있으면 다시 누를 필요가 없다
  const done = save.isSuccess || error === 'duplicate';

  // 저장하기 전에는 휴대폰 뒤로 가기를 D4로 받는다. 그 위에 열린 창이 있으면 창이 먼저 받는다
  useBackGuard(!done && !hidden, onAskExit);

  // 저장했거나 이미 있는 집이면 묻지 않고 나간다. "저장하고 나가기"도 저장이 끝나면 여기서 나간다.
  // 가드를 걷는 타이머보다 먼저 나가야 해서 layout effect로 부른다 (useBackGuard의 leaveGuard)
  useLayoutEffect(() => {
    if (exiting && done && (!confirmSavedHome || savingToExit)) onExit();
  }, [exiting, done, onExit, confirmSavedHome, savingToExit]);

  // 이미 있던 집은 새로 저장한 것처럼 보이지 않게 회색으로 따로 알린다
  const duplicate = error === 'duplicate';
  // 저장됨 체크는 글자(✓) 대신 아이콘으로 그려 글자 높이에 맞춘다
  const saveLabel = duplicate ? (
    '이미 저장한 집'
  ) : done ? (
    <span className={styles.savedLabel}>
      저장됨
      <CheckIcon
        width={16}
        height={16}
        strokeWidth={2.75}
        className={styles.savedCheck}
      />
    </span>
  ) : save.isPending ? (
    '저장하는 중…'
  ) : (
    '결과 저장'
  );

  const onSave = () => {
    if (!location) return;
    setSavingToExit(exiting);
    const { address, buildingName, bdMgtSn } = location;
    if (bdMgtSn === null) setPicking(true);
    else save.mutate({ address, buildingName, bdMgtSn });
  };

  // 결과 화면이 숨겨진 지도에서도 저장 상태는 공유하고 확인창만 지도 위에 띄운다.
  const renderDialogs = (dialogs: ReactNode) =>
    hidden ? createPortal(dialogs, document.body) : dialogs;

  return (
    <>
      {toast && (
        <div
          className={`${styles.toast} ${toastMotion(leaving)}`}
          role="status"
        >
          {toast === 'duplicate' ? (
            <InfoIcon width={16} height={16} className={styles.toastInfo} />
          ) : (
            <CircleCheckIcon width={16} height={16} />
          )}
          <p>{SAVED_TOAST[toast]}</p>
          {/* 결과 위에 쌓지 않는다. 저장한 집에서 뒤로 가면 홈(집 확인하기 전 화면)으로 간다 */}
          <Link
            to={SAVED_PATH}
            className={styles.toastLink}
            onClick={(event) => {
              event.preventDefault();
              leaveTo(SAVED_PATH);
            }}
          >
            보기
          </Link>
        </div>
      )}
      {error === 'failed' && (
        <p className={styles.saveError} role="alert">
          저장하지 못했어요. 잠시 후 다시 시도해 주세요.
        </p>
      )}
      {primary ? (
        <>
          <div className={styles.secondaryRow}>
            <button
              type="button"
              className={styles.secondary}
              disabled={!location || done || save.isPending}
              onClick={onSave}
            >
              {saveLabel}
            </button>
            {children}
          </div>
          {primary}
        </>
      ) : (
        <>
          {children}
          <button
            type="button"
            className={`${styles.primary} ${duplicate ? styles.alreadySaved : ''}`}
            disabled={!location || done || save.isPending}
            onClick={onSave}
          >
            {saveLabel}
          </button>
        </>
      )}
      {/* D4 저장 안 하고 나가기 확인. 주소 고르기나 S2가 열려 있으면 그쪽을 먼저 보여 준다 */}
      {renderDialogs(
        <>
          {exiting && done && confirmSavedHome && !savingToExit && (
            <DiscardDialog
              hasInput={false}
              onCancel={onCancelExit}
              onConfirm={onExit}
            />
          )}
          {exiting && !done && !picking && !save.isPending && full === null && (
            <ModalLayer className={styles.sheetLayer} onClose={onCancelExit}>
              <div
                className={styles.dim}
                onClick={(event) =>
                  closeLayer(event.currentTarget, onCancelExit)
                }
                aria-hidden="true"
              />
              <div
                className={styles.dialog}
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="exit-title"
              >
                <h2 id="exit-title" className={styles.sheetTitle}>
                  결과를 저장할까요?
                </h2>
                <p className={styles.lead}>
                  저장하지 않으면 결과가 사라져요.
                </p>
                {error === 'failed' && (
                  <p className={styles.saveError} role="alert">
                    저장하지 못했어요. 잠시 후 다시 시도해 주세요.
                  </p>
                )}
                <div className={styles.secondaryRow}>
                  <button
                    type="button"
                    className={styles.secondary}
                    onClick={onExit}
                  >
                    그냥 나가기
                  </button>
                  <button
                    type="button"
                    className={styles.primary}
                    disabled={!location}
                    onClick={onSave}
                    data-autofocus
                  >
                    저장하고 나가기
                  </button>
                </div>
              </div>
            </ModalLayer>
          )}
          {/* S2 저장 공간 꽉 참 */}
          {full === 'dialog' && (
            <ModalLayer
              className={styles.sheetLayer}
              onClose={() => setFull(null)}
            >
              <div className={styles.dim} aria-hidden="true" />
              <div
                className={styles.dialog}
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="save-full-title"
              >
                <h2 id="save-full-title" className={styles.sheetTitle}>
                  저장 공간이 다 찼어요
                </h2>
                <p className={styles.lead}>
                  기록은 100개까지 저장할 수 있어요.{'\n'}오래된 기록을 지우면
                  다시 저장할 수 있어요.{'\n'}보던 결과는 그대로 남아요.
                </p>
                <div className={styles.secondaryRow}>
                  <button
                    type="button"
                    className={styles.secondary}
                    onClick={(event) =>
                      closeLayer(event.currentTarget, () => setFull(null))
                    }
                    data-autofocus
                  >
                    닫기
                  </button>
                  <button
                    type="button"
                    className={styles.secondary}
                    onClick={() => setFull('cleanup')}
                  >
                    기록 정리하기
                  </button>
                </div>
              </div>
            </ModalLayer>
          )}
          {full === 'cleanup' && save.variables && (
            <CleanupSheet
              onClose={() => setFull(null)}
              onDeleted={() => {
                setFull(null);
                save.mutate(save.variables!);
              }}
            />
          )}
          {picking && location && (
            <AddressPicker
              lat={location.lat}
              lng={location.lng}
              saving={save.isPending}
              onPick={(house) => save.mutate(house)}
              onClose={() => setPicking(false)}
              onSearch={() => {
                update({ location: null });
                navigate(CHECK_PATH.INPUT, leaveGuard(routerLocation));
              }}
            />
          )}
        </>,
      )}
    </>
  );
}

// 핀 근처 행안부 주소 중 이 집의 주소를 고른다
function AddressPicker({
  lat,
  lng,
  saving,
  onPick,
  onClose,
  onSearch,
}: {
  lat: number;
  lng: number;
  saving: boolean;
  onPick: (house: HouseAddress) => void;
  onClose: () => void;
  onSearch: () => void;
}) {
  const candidates = useQuery({
    queryKey: ['address-candidates', lat, lng],
    queryFn: () => getAddressCandidates(lat, lng),
  });

  return (
    <BottomSheet title="저장할 주소 고르기" onClose={onClose}>
      <p className={styles.lead}>
        지도에서 찍은 위치 근처의 주소예요.{'\n'}이 집의 주소를 골라 주세요.
        찍은 위치는 저장하지 않아요.
      </p>
      {candidates.isPending && (
        <p className={styles.hint}>주소를 찾고 있어요</p>
      )}
      {candidates.isError && (
        <>
          <p className={styles.saveError} role="alert">
            {quotaLimit(candidates.error)
              ? '짧은 시간에 확인을 많이 했어요.\n1분 뒤에 다시 시도해 주세요.'
              : '주소를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.'}
          </p>
          <button
            type="button"
            className={styles.primary}
            disabled={candidates.isFetching}
            onClick={() => void candidates.refetch()}
          >
            {candidates.isFetching ? '찾는 중…' : '다시 시도'}
          </button>
        </>
      )}
      {candidates.data?.length === 0 && (
        <>
          <p className={styles.lead} role="status">
            근처에서 저장할 수 있는 주소를 찾지 못했어요.{'\n'}주소로 검색해서
            다시 확인하면 저장할 수 있어요.
          </p>
          <button type="button" className={styles.primary} onClick={onSearch}>
            주소로 다시 검색하기
          </button>
        </>
      )}
      {!!candidates.data?.length && (
        <ul className={houseStyles.suggestions} aria-label="주소 후보">
          {candidates.data.map((candidate) => {
            const address = candidateAddress(candidate);
            return (
              <li key={candidate.bdMgtSn}>
                <button
                  type="button"
                  className={houseStyles.suggestion}
                  disabled={saving}
                  onClick={() =>
                    onPick({
                      address,
                      buildingName: candidate.buildingName,
                      bdMgtSn: candidate.bdMgtSn,
                    })
                  }
                >
                  <span className={houseStyles.suggestionName}>
                    {candidate.buildingName ?? address}
                  </span>
                  {candidate.buildingName && (
                    <span className={houseStyles.suggestionDetail}>
                      {address}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </BottomSheet>
  );
}
