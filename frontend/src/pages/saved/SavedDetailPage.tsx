import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { ApiError } from '../../api/client.ts';
import { workplaceName } from '../../api/criteria.ts';
import {
  deleteSavedEvaluations,
  getSavedEvaluation,
  reevaluateSaved,
  scoredAmenities,
  type SavedEvaluation,
  type TotalEvaluation,
} from '../../api/evaluation.ts';
import { AMENITY_LABEL } from '../../constants/amenity.ts';
import { AREA_BAND_INFO } from '../../constants/area.ts';
import { BUILDING_TYPE_LABEL } from '../../constants/building.ts';
import { SCORE_ITEMS, SCORE_ITEM_SHORT } from '../../constants/score.ts';
import {
  amenityBasis,
  amenityTitle,
  manwon,
  priceBasis,
  priceTitle,
  reasonLine,
  scoreTone,
  transferText,
  usedWeights,
  weightsText,
} from '../../utils/result.ts';
import { savedDate, savedMoney, savedTitle } from '../../utils/saved.ts';
import resultStyles from '../check/Result.module.css';
import { Card, VerdictWord } from '../check/ResultReport.tsx';
import styles from './Saved.module.css';
import { SAVED_PATH, SAVED_QUERY_KEY } from './savedList.ts';
import { SavedNav } from './SavedRows.tsx';

const isNotFound = (error: unknown) =>
  error instanceof ApiError && error.status === 404;

// 다시 확인하기 실패 안내. 입력은 그대로 보여 준다 (API 명세 #108)
function reevaluateError(error: unknown): {
  text: string;
  // 같은 주소로 다시 해도 안 되면 false (422)
  retry: boolean;
} {
  if (error instanceof ApiError && error.status === 422) {
    return {
      text: '저장한 주소로 집 위치를 찾지 못했어요.\n주소를 다시 검색해서 확인해 주세요.',
      retry: false,
    };
  }
  if (error instanceof ApiError && error.status === 503) {
    return {
      text: '집 위치 조회가 잠시 막혔어요.\n잠시 후 다시 시도해 주세요.',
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
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const toList = () => navigate(SAVED_PATH);

  const saved = useQuery({
    queryKey: [...SAVED_QUERY_KEY, id],
    queryFn: () => getSavedEvaluation(id),
    staleTime: 0,
  });
  const recheck = useMutation({ mutationFn: () => reevaluateSaved(id) });
  const remove = useMutation({
    mutationFn: () => deleteSavedEvaluations([id]),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SAVED_QUERY_KEY });
      toList();
    },
  });

  const nav = (
    <SavedNav
      title="저장한 집"
      backLabel="저장한 집 목록으로"
      onBack={toList}
      right={
        saved.data && (
          <button
            type="button"
            className={resultStyles.exit}
            onClick={() => setConfirming(true)}
          >
            삭제
          </button>
        )
      }
    />
  );

  // 지웠거나 내 기록이 아니면 404
  if (
    isNotFound(saved.error) ||
    isNotFound(recheck.error) ||
    isNotFound(remove.error)
  ) {
    return (
      <div className={resultStyles.screen}>
        <SavedNav
          title="저장한 집"
          backLabel="저장한 집 목록으로"
          onBack={toList}
        />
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
          <p className={styles.center} role="status">
            불러오는 중이에요
          </p>
        )}
      </div>
    );
  }

  const { house } = saved.data;
  const failure = recheck.isError ? reevaluateError(recheck.error) : null;

  return (
    <div className={resultStyles.screen}>
      {nav}
      <main className={resultStyles.body}>
        <p className={styles.dateBanner}>
          {savedDate(saved.data.createdAt)}에 저장한 조건이에요. 그 사이 시세가
          바뀌었을 수 있어요.
        </p>
        <section className={resultStyles.verdict} aria-label="저장한 집">
          <h1 className={resultStyles.place}>{savedTitle(house)}</h1>
          <p className={resultStyles.basis}>
            {house.buildingName ?? house.address} 기준
          </p>
        </section>

        {recheck.data ? (
          <Recheck saved={saved.data} result={recheck.data} />
        ) : (
          <Inputs saved={saved.data} />
        )}

        {failure && (
          <p className={styles.errorBox} role="alert">
            {failure.text}
          </p>
        )}
      </main>

      <footer className={resultStyles.footer}>
        {failure && !failure.retry ? (
          <button
            type="button"
            className={resultStyles.primary}
            onClick={() => navigate('/check')}
          >
            주소 다시 검색하기
          </button>
        ) : (
          !recheck.data && (
            <button
              type="button"
              className={resultStyles.primary}
              disabled={recheck.isPending}
              onClick={() => recheck.mutate()}
            >
              {recheck.isPending
                ? '다시 확인하는 중…'
                : failure
                  ? '다시 시도'
                  : '지금 시세로 다시 확인하기'}
            </button>
          )
        )}
      </footer>

      {confirming && (
        <div className={resultStyles.sheetLayer}>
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
            <div className={resultStyles.secondaryRow}>
              <button
                type="button"
                className={resultStyles.secondary}
                onClick={() => setConfirming(false)}
              >
                취소
              </button>
              <button
                type="button"
                className={styles.dark}
                disabled={remove.isPending}
                onClick={() => remove.mutate()}
              >
                지우기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// 저장한 입력과 저장 당시 기준. 외부 API 없이 보여 줄 수 있다
function Inputs({ saved }: { saved: SavedEvaluation }) {
  const { house, criteria } = saved;
  const area =
    house.exclusiveArea !== null
      ? `전용 ${house.exclusiveArea}㎡`
      : `${AREA_BAND_INFO[house.areaBand ?? 'MEDIUM'].title} (${AREA_BAND_INFO[house.areaBand ?? 'MEDIUM'].range})`;
  const weights = SCORE_ITEMS.filter((item) => criteria.weights[item] > 0)
    .map((item) => `${SCORE_ITEM_SHORT[item]} ${criteria.weights[item]}%`)
    .join(', ');
  const rows: [string, string][] = [
    ['집 종류', BUILDING_TYPE_LABEL[house.buildingType]],
    ['금액', savedMoney(house)],
    ['크기', area],
    ['회사', workplaceName(criteria.workplace)],
    ['중요도', weights],
    [
      '시설',
      criteria.amenities.length > 0
        ? criteria.amenities.map((type) => AMENITY_LABEL[type]).join(', ')
        : '고르지 않았어요',
    ],
  ];
  return (
    <section className={styles.inputs} aria-label="저장한 조건">
      <dl className={styles.inputList}>
        {rows.map(([label, value]) => (
          <div key={label} className={styles.inputRow}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className={styles.note}>
        점수는 저장하지 않아요. 저장할 때의 회사, 시설, 중요도로 지금 시세를
        다시 확인해요.
      </p>
    </section>
  );
}

// 다시 확인한 결과. 이 화면에서만 보여 주고 저장하지 않는다
function Recheck({
  saved,
  result,
}: {
  saved: SavedEvaluation;
  result: TotalEvaluation;
}) {
  const { price, commute } = result;
  const amenities = scoredAmenities(result.amenity);
  const scores = {
    price: price.priceScore,
    commute: commute.commuteScore,
    amenity: amenities?.amenityScore ?? null,
  };
  const { displayScore, verdict } = result;
  return (
    <>
      <section className={resultStyles.verdict} aria-label="판정">
        {displayScore !== null && verdict !== null && (
          <div className={resultStyles.scoreRow}>
            <VerdictWord verdict={verdict} />
            <strong
              className={resultStyles.totalScore}
              data-tone={scoreTone(displayScore)}
            >
              {displayScore}점
            </strong>
          </div>
        )}
        <p className={resultStyles.reason}>{reasonLine(scores)}</p>
        <span className={resultStyles.weightsText}>
          {weightsText(usedWeights(scores, result.weights))}
        </span>
      </section>
      <div className={resultStyles.cards}>
        {price.diffRate !== null && price.medianConvertedRent !== null ? (
          <Card
            tag="가격"
            title={priceTitle(price.diffRate)}
            lines={`월세로 치면 ${manwon(price.inputConvertedRent)}, 보통 가격 ${manwon(price.medianConvertedRent)}\n${priceBasis(price, saved.house.buildingType)}`}
            score={price.priceScore}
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
          />
        ) : (
          <Card
            tag="출퇴근"
            title={`${workplaceName(saved.criteria.workplace)}까지 ${commute.totalMinutes}분`}
            lines={`도보 ${commute.walkMinutes ?? 0}분, ${transferText(commute.transferCount ?? 0)}, 대중교통 기준`}
            score={commute.commuteScore}
          />
        )}
        {amenities ? (
          <Card
            tag="생활 시설"
            title={amenityTitle(amenities.items)}
            lines={amenityBasis(amenities.items)}
            score={amenities.amenityScore}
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
        실거래 국토교통부, 출퇴근과 시설 카카오맵 기준. 이 결과는 저장하지
        않아요.
      </p>
    </>
  );
}
