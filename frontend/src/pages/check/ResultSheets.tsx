import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { workplaceName } from '../../api/criteria.ts';
import type { NeighborhoodCandidate } from '../../api/neighborhood.ts';
import { XIcon } from '../../components/icons.tsx';
import {
  AMENITY_LABEL,
  AMENITY_RANK_WEIGHTS,
} from '../../constants/amenity.ts';
import { BUILDING_TYPE_SHORT } from '../../constants/building.ts';
import {
  SCORE_CURVE,
  SCORE_ITEM_LABEL,
  SCORE_ITEM_SHORT,
  SCORE_ITEMS,
  type Preset,
  type ScoreCurve,
  type Weights,
} from '../../constants/score.ts';
import {
  VERDICT,
  VERDICT_LABEL,
  type Verdict,
} from '../../constants/verdict.ts';
import {
  areaRangeText,
  curvePosition,
  formatRadius,
  manwon,
  priceDiffReason,
  scoreTone,
  commuteDetail,
  walkText,
} from '../../utils/result.ts';
import { calculateScore } from '../../utils/score.ts';
import {
  activeItems,
  isValidWeights,
  presetWeights,
  setWeight,
  totalWeight,
  WEIGHT_STEP,
} from '../../utils/weights.ts';
import styles from './Result.module.css';
import type { ResultData } from './ResultReport.tsx';
import CountUpScore from '../../components/CountUpScore.tsx';
import { closeLayer, useModal } from '../../hooks/useModal.ts';
import ThumbSlider from '../../components/ThumbSlider.tsx';

// 안내 시트에 필요한 결과. 저장한 집 상세의 다시 확인한 결과도 같은 시트를 쓰도록 집 조건과 기준은 쓰는 값만 받는다
export type SheetData = Omit<ResultData, 'check' | 'criteria'> & {
  check: Pick<ResultData['check'], 'buildingType'>;
  criteria: Pick<ResultData['criteria'], 'workplace'>;
  // C4 대안 동네 리포트: 가격, 출퇴근은 동 기준 계산이라 전용 안내를 보여 준다
  alternative?: { candidate: NeighborhoodCandidate };
};

// verdict: B3I4 판정 안내, weights: B3W 중요도 바꿔 보기, 나머지: B3I1부터 B3I3 점수 안내
export type SheetKind = 'price' | 'commute' | 'amenity' | 'verdict' | 'weights';

interface Props {
  kind: SheetKind | null;
  data: SheetData;
  weights: Weights;
  onOpen: (kind: SheetKind) => void;
  onClose: () => void;
  onApplyWeights: (weights: Weights) => void;
}

export default function ResultSheets({
  kind,
  data,
  weights,
  onOpen,
  onClose,
  onApplyWeights,
}: Props) {
  switch (kind) {
    case 'price':
      return data.alternative ? (
        <DongPriceInfo
          data={data}
          candidate={data.alternative.candidate}
          onClose={onClose}
        />
      ) : (
        <PriceInfo data={data} onClose={onClose} />
      );
    case 'commute':
      return data.alternative ? (
        <DongCommuteInfo
          data={data}
          candidate={data.alternative.candidate}
          onClose={onClose}
        />
      ) : (
        <CommuteInfo data={data} onClose={onClose} />
      );
    case 'amenity':
      return <AmenityInfo data={data} onClose={onClose} />;
    case 'verdict':
      return (
        <VerdictInfo
          data={data}
          weights={weights}
          onClose={onClose}
          onChangeWeights={() => onOpen('weights')}
        />
      );
    case 'weights':
      return (
        <WeightsSheet
          data={data}
          weights={weights}
          onClose={onClose}
          onApply={onApplyWeights}
        />
      );
    default:
      return null;
  }
}

// 바텀시트 틀: 어두운 배경, Esc, 휴대폰 뒤로 가기로 닫힌다
export function BottomSheet({
  title,
  head,
  handle = true,
  onClose,
  children,
}: {
  title: string;
  // 제목 오른쪽 (없으면 닫기 버튼)
  head?: ReactNode;
  handle?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const layer = useModal<HTMLDivElement>(onClose);
  const ref = useRef<HTMLDivElement>(null);
  // 배경, 닫기 버튼, Esc로 닫을 때는 시트가 내려가는 모션 뒤에 닫는다
  const closeWithMotion = () => closeLayer(layer.current, onClose);
  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) =>
      e.key === 'Escape' && closeLayer(layer.current, onClose);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, layer]);

  return (
    <div ref={layer} className={styles.sheetLayer} data-layer>
      <div
        className={styles.dim}
        onClick={closeWithMotion}
        aria-hidden="true"
      />
      <div
        ref={ref}
        className={styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        data-handle={handle || undefined}
      >
        {handle && <span className={styles.handle} aria-hidden="true" />}
        <div className={styles.sheetHead}>
          <h2 className={styles.sheetTitle}>{title}</h2>
          {head ?? (
            <button
              type="button"
              className={styles.close}
              onClick={closeWithMotion}
              aria-label="닫기"
            >
              <XIcon width={22} height={22} />
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

function ThisHouse({
  children,
  label = '이 집은',
}: {
  children: ReactNode;
  label?: string;
}) {
  return (
    <div className={styles.thisHouse}>
      <span className={styles.thisHouseLabel}>{label}</span>
      {children}
    </div>
  );
}

function Notes({ items }: { items: string[] }) {
  return (
    <section className={styles.sheetSection}>
      <h3 className={styles.sectionTitle}>참고</h3>
      <ul className={styles.notes}>
        {items.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
    </section>
  );
}

// 기준 그래프: 꺾은선 기준점을 같은 간격으로 놓고, 이 집 위치를 표시한다.
// 순위가 있는 표시(생활 시설)는 이름 대신 순위 번호 점으로 그리고, 같은 자리에 겹치면 위로 쌓는다
function Scale({
  curve,
  criteria,
  marks,
}: {
  curve: ScoreCurve;
  criteria: string[];
  marks: { label: string; x: number; rank?: number }[];
}) {
  const last = curve.length - 1;
  const at = (ratio: number) =>
    ({ '--at': `${ratio * 100}%` }) as CSSProperties;
  const placed = rankStack(
    marks.map((mark) => ({ ...mark, ratio: curvePosition(curve, mark.x) })),
  );
  const lift = Math.max(0, ...placed.map(({ level }) => level));
  return (
    <div className={styles.scale} style={{ '--lift': lift } as CSSProperties}>
      <div className={styles.scaleTrack}>
        {curve.map(([x, score], index) => (
          <span key={x} className={styles.scaleTick} style={at(index / last)}>
            <strong>{score}</strong>
            <span>{criteria[index]}</span>
          </span>
        ))}
        {placed.map(({ label, ratio, rank, level }) =>
          rank === undefined ? (
            <span key={label} className={styles.scaleMark} style={at(ratio)}>
              {label}
            </span>
          ) : (
            <span
              key={label}
              className={styles.scaleRank}
              style={{ ...at(ratio), '--level': level } as CSSProperties}
              role="img"
              aria-label={`${rank}순위 ${label}`}
            >
              {rank}
            </span>
          ),
        )}
      </div>
    </div>
  );
}

// 순위 번호 점끼리 이 거리(눈금 폭 대비)보다 가까우면 겹친 것으로 보고 한 칸 위로 올린다
const RANK_GAP = 0.08;

function rankStack<T extends { ratio: number; rank?: number }>(
  marks: T[],
): (T & { level: number })[] {
  const placed: (T & { level: number })[] = [];
  const byRank = [...marks].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
  for (const mark of byRank) {
    let level = 0;
    if (mark.rank !== undefined) {
      while (
        placed.some(
          (other) =>
            other.rank !== undefined &&
            other.level === level &&
            Math.abs(other.ratio - mark.ratio) < RANK_GAP,
        )
      )
        level++;
    }
    placed.push({ ...mark, level });
  }
  return placed;
}

const PRICE_CRITERIA = [
  '10% 이상 쌈',
  '비슷',
  '10% 비쌈',
  '20% 비쌈',
  '30% 이상\n비쌈',
];
const COMMUTE_CRITERIA = ['20분 이하', '30분', '45분', '60분', '90분 이상'];
const FACILITY_CRITERIA = [
  '3분 이하',
  '10분',
  '15분',
  '25분 이상\n(또는 없음)',
];

// B3I1 가격 점수 안내
function PriceInfo({
  data,
  onClose,
}: {
  data: SheetData;
  onClose: () => void;
}) {
  const { price, check } = data;
  const { diffRate, medianConvertedRent, priceScore } = price;
  if (diffRate === null || medianConvertedRent === null || priceScore === null)
    return null;
  return (
    <BottomSheet title="가격 점수는 이렇게 매겨요" onClose={onClose}>
      <p className={styles.lead}>
        비슷한 집들이 실제로 계약한 가격과 비교해요.{'\n'}보증금이 달라도
        공정하게 비교하려고,{'\n'}보증금을 월세로 바꿔 더한 값으로 봐요.
      </p>
      <ThisHouse>
        <p className={styles.thisHouseText}>
          월세로 치면 {manwon(price.inputConvertedRent)}이에요. 주변 보통 가격{' '}
          {manwon(medianConvertedRent)}보다{' '}
          <strong>
            {priceDiffReason(diffRate)} {priceScore}점
          </strong>
          이에요.
        </p>
      </ThisHouse>
      <section className={styles.sheetSection}>
        <h3 className={styles.sectionTitle}>기준</h3>
        <Scale
          curve={SCORE_CURVE.price}
          criteria={PRICE_CRITERIA}
          marks={[{ label: `이 집 ${priceScore}점`, x: diffRate }]}
        />
        <p className={styles.hint}>사이 값은 자연스럽게 이어서 계산해요.</p>
      </section>
      <Notes
        items={[
          `비교한 집: 반경 ${formatRadius(price.radiusMeters)}, 같은 ${BUILDING_TYPE_SHORT[check.buildingType]}, ${areaRangeText(price)}, 최근 1년 실거래 ${price.dealCount}건`,
          '"보통 가격"은 가격을 줄 세웠을 때 가운데 값이에요. 아주 비싼 집 몇 채에 끌려가지 않아요.',
          '관리비는 넣지 않았어요.',
        ]}
      />
    </BottomSheet>
  );
}

// B3I2 출퇴근 점수 안내
function CommuteInfo({
  data,
  onClose,
}: {
  data: SheetData;
  onClose: () => void;
}) {
  const { totalMinutes, walkMinutes, transferCount, commuteScore } =
    data.commute;
  const workplace = workplaceName(data.criteria.workplace);
  return (
    <BottomSheet title="출퇴근 점수는 이렇게 매겨요" onClose={onClose}>
      <p className={styles.lead}>대중교통으로 회사까지 가는 시간을 봐요.</p>
      <ThisHouse>
        <p className={styles.thisHouseText}>
          {totalMinutes === null || commuteScore === null ? (
            '회사까지 가는 경로를 찾지 못해 출퇴근은 빼고 계산했어요.'
          ) : (
            <>
              {workplace}까지{' '}
              <span className={styles.nowrap}>
                <strong>{totalMinutes}분</strong>이라{' '}
                <strong>{commuteScore}점</strong>이에요.
              </span>
              <br />
              {commuteDetail(walkMinutes ?? 0, transferCount ?? 0)
                .split(', ')
                .map((part, index, parts) => (
                  <span key={part} className={styles.nowrap}>
                    {part}
                    {index < parts.length - 1 && ', '}
                  </span>
                ))}
            </>
          )}
        </p>
      </ThisHouse>
      <section className={styles.sheetSection}>
        <h3 className={styles.sectionTitle}>기준</h3>
        <Scale
          curve={SCORE_CURVE.commute}
          criteria={COMMUTE_CRITERIA}
          marks={
            totalMinutes === null
              ? []
              : [{ label: `이 집 ${commuteScore}점`, x: totalMinutes }]
          }
        />
      </section>
      <Notes
        items={[
          '실제 출근 시간은 날씨나 배차에 따라 조금 달라질 수 있어요.',
          '회사 위치는 "내 정보"에서 바꿀 수 있어요.',
        ]}
      />
    </BottomSheet>
  );
}

// C4 가격 점수 안내: 그 동 거래의 보통 가격을 지금 생각하는 금액과 비교한다
function DongPriceInfo({
  data,
  candidate,
  onClose,
}: {
  data: SheetData;
  candidate: NeighborhoodCandidate;
  onClose: () => void;
}) {
  const { price, check } = data;
  const { priceDiffRate, priceScore, medianConvertedRent, dongName } =
    candidate;
  return (
    <BottomSheet title="가격 점수는 이렇게 매겨요" onClose={onClose}>
      <p className={styles.lead}>
        {
          '이 동네 거래의 보통 가격을\n지금 생각하는 금액과 비교해요.\n보증금은 월세로 바꿔 더해요.'
        }
      </p>
      <ThisHouse label="이 동네는">
        <p className={styles.thisHouseText}>
          {priceDiffRate === null || priceScore === null ? (
            '보통 가격을 비교하지 못해 가격은 빼고 계산했어요.'
          ) : (
            <>
              {`${dongName} 보통 가격 ${manwon(medianConvertedRent)}은`}
              <br />
              {`지금 금액 ${manwon(price.inputConvertedRent)}보다`}
              <br />
              <strong>
                {dongDiffText(priceDiffRate)} {priceScore}점
              </strong>
              이에요.
            </>
          )}
        </p>
      </ThisHouse>
      <section className={styles.sheetSection}>
        <h3 className={styles.sectionTitle}>기준</h3>
        <Scale
          curve={SCORE_CURVE.price}
          criteria={DONG_PRICE_CRITERIA}
          marks={
            priceDiffRate === null
              ? []
              : [{ label: `이 동네 ${priceScore}점`, x: priceDiffRate }]
          }
        />
        <p className={styles.hint}>사이 값은 자연스럽게 이어서 계산해요.</p>
      </section>
      <Notes
        items={[
          `${dongName} 안 같은 ${BUILDING_TYPE_SHORT[check.buildingType]}, ${areaRangeText(price)}\n최근 1년 실거래 ${candidate.dealCount}건과 비교했어요.`,
          '실제 집 주소로 확인하면\n그 집 주변 500m 거래와 다시 비교해요.',
          '관리비는 넣지 않았어요.',
        ]}
      />
    </BottomSheet>
  );
}

// 기준 눈금: 동 보통 가격이 지금 금액보다 얼마나 싼지, 비싼지
const DONG_PRICE_CRITERIA = [
  '10% 이상 쌈',
  '비슷',
  '10% 비쌈',
  '20% 비쌈',
  '30% 이상\n비쌈',
];

function dongDiffText(diffRate: number): string {
  const rate = Math.round(Math.abs(diffRate));
  if (rate === 0) return '비슷해서';
  return `${rate}% ${diffRate < 0 ? '저렴해서' : '비싸서'}`;
}

// C4 출퇴근 점수 안내: 동 중심은 실제 집이 아니라 경로를 찾지 않고 지하철 기준으로 어림한다
function DongCommuteInfo({
  data,
  candidate,
  onClose,
}: {
  data: SheetData;
  candidate: NeighborhoodCandidate;
  onClose: () => void;
}) {
  const { commuteMinutes, commuteScore } = candidate;
  const workplace = workplaceName(data.criteria.workplace);
  return (
    <BottomSheet title="출퇴근 점수는 이렇게 매겨요" onClose={onClose}>
      <p className={styles.lead}>
        {
          '동네 중심에서 회사까지\n지하철로 가는 시간을 어림해요.\n실제 집이 아니라 길찾기는 하지 않아요.'
        }
      </p>
      <ThisHouse label="이 동네는">
        <p className={styles.thisHouseText}>
          {commuteMinutes === null || commuteScore === null ? (
            '회사까지 가는 시간을 어림하지 못해 출퇴근은 빼고 계산했어요.'
          ) : (
            <>
              {workplace}까지 약 <strong>{commuteMinutes}분</strong>이라{' '}
              <strong>{commuteScore}점</strong>이에요.
            </>
          )}
        </p>
      </ThisHouse>
      <section className={styles.sheetSection}>
        <h3 className={styles.sectionTitle}>어림하는 방법</h3>
        <ol className={styles.estimateSteps}>
          <li>
            {
              '동네 중심에서 가까운 역까지\n1km 이하는 걷고, 넘으면 버스 등으로 가요.'
            }
          </li>
          <li>
            {
              '역에서 역까지\n서울교통공사 최단 경로 시간에\n역 안 이동과 기다리는 시간 4분을 더해요.'
            }
          </li>
          <li>{'회사 쪽 역에서 회사까지\n1번과 같은 방식으로 더해요.'}</li>
          <li>{'가까운 역 2곳씩 맞춰 보고\n가장 빠른 길을 써요.'}</li>
        </ol>
      </section>
      <section className={styles.sheetSection}>
        <h3 className={styles.sectionTitle}>기준</h3>
        <Scale
          curve={SCORE_CURVE.commute}
          criteria={COMMUTE_CRITERIA}
          marks={
            commuteMinutes === null
              ? []
              : [{ label: `이 동네 ${commuteScore}점`, x: commuteMinutes }]
          }
        />
      </section>
      <Notes
        items={[
          '걷는 거리는 직선거리의 1.2배로 잡아요.',
          '실제 집 주소로 확인하면\n카카오맵 대중교통 경로로 다시 계산해요.',
        ]}
      />
    </BottomSheet>
  );
}

const COUNT_WORD: Record<number, string> = { 1: '한', 2: '두', 3: '세' };

// B3I3 생활 시설 점수 안내
function AmenityInfo({
  data,
  onClose,
}: {
  data: SheetData;
  onClose: () => void;
}) {
  const { amenities } = data;
  if (!amenities) return null;
  const rankWeights = AMENITY_RANK_WEIGHTS[amenities.items.length] ?? [];
  const lastMinutes = SCORE_CURVE.facility.at(-1)![0];
  return (
    <BottomSheet title="생활 시설 점수는 이렇게 매겨요" onClose={onClose}>
      <p className={styles.lead}>
        내가 고른 시설마다 가장 가까운 곳까지 걸어서 몇 분인지 봐요. 1순위를
        가장 크게 반영해요.
      </p>
      <ThisHouse>
        <table className={styles.facilityTable}>
          <thead>
            <tr>
              <th>순위</th>
              <th>시설</th>
              <th>걸어서</th>
              <th>점수</th>
              <th>반영</th>
            </tr>
          </thead>
          <tbody>
            {amenities.items.map((item, index) => (
              <tr key={item.type}>
                <td>
                  <span className={styles.rank}>{item.rank}</span>
                </td>
                <td>{AMENITY_LABEL[item.type]}</td>
                <td>
                  {item.nearestWalkMinutes === null
                    ? '없음'
                    : walkText(item.nearestWalkMinutes)}
                </td>
                <td>
                  <strong data-tone={scoreTone(item.score)}>
                    {item.score}
                  </strong>
                </td>
                <td>{rankWeights[index]}%</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className={styles.thisHouseText}>
          {amenities.items.length > 1
            ? `${COUNT_WORD[amenities.items.length]} 점수를 반영 비율대로 합쳐서 `
            : '한 시설 점수를 그대로 써서 '}
          <strong>{amenities.amenityScore}점</strong>이에요.
        </p>
      </ThisHouse>
      <section className={styles.sheetSection}>
        <h3 className={styles.sectionTitle}>기준</h3>
        <Scale
          curve={SCORE_CURVE.facility}
          criteria={FACILITY_CRITERIA}
          marks={amenities.items.map((item) => ({
            label: AMENITY_LABEL[item.type],
            x: item.nearestWalkMinutes ?? lastMinutes,
            rank: item.rank,
          }))}
        />
        <p className={styles.hint}>
          10분 안에 있으면 &quot;충족&quot;으로 세요. 그래서 이 집은{' '}
          <strong>
            {amenities.satisfiedCount} / {amenities.totalCount} 충족
          </strong>
          이에요.
        </p>
      </section>
      <Notes
        items={[
          '걷는 시간은 직선거리로 어림한 값이라 실제와 조금 다를 수 있어요.',
          '시설 정보는 카카오맵 기준이에요. 문을 닫은 곳이 남아 있을 수 있어요.',
          '시설이 2개면 60%, 40%, 1개면 100%로 반영해요.',
        ]}
      />
    </BottomSheet>
  );
}

const VERDICT_RANGE: [Verdict, string][] = [
  [VERDICT.GOOD, '80점 이상'],
  [VERDICT.MAYBE, '60~79점'],
  [VERDICT.PASS, '60점 미만'],
];

// B3I4 판정 안내: 가격 56 × 40% + 출퇴근 79 × 35% + 생활 83 × 25% = 71점
function VerdictInfo({
  data,
  weights,
  onClose,
  onChangeWeights,
}: {
  data: SheetData;
  weights: Weights;
  onClose: () => void;
  onChangeWeights: () => void;
}) {
  const result = calculateScore(data.scores, weights);
  const terms = SCORE_ITEMS.flatMap((item) => {
    const score = data.scores[item];
    return score === null || weights[item] === 0
      ? []
      : [`${SCORE_ITEM_SHORT[item]} ${score} × ${weights[item]}%`];
  });
  const usedSum = SCORE_ITEMS.reduce(
    (sum, item) => (data.scores[item] === null ? sum : sum + weights[item]),
    0,
  );
  // ÷ 뒤 숫자만 다음 줄로 떨어지지 않게 묶는다
  const formula =
    usedSum === 100 ? (
      terms.join(' + ')
    ) : (
      <>
        ({terms.join(' + ')}){' '}
        <span className={styles.nowrap}>÷ {usedSum}%</span>
      </>
    );
  return (
    <BottomSheet title="판정은 이렇게 정해요" onClose={onClose}>
      <p className={styles.lead}>
        세 점수를 내가 정한 중요도대로 합쳐요. 중요도를 바꾸면 결과도 바로
        바뀌어요.
      </p>
      {result && (
        <ThisHouse>
          <p className={styles.thisHouseText}>
            {formula} <br />= <strong>{result.displayScore}점</strong>
          </p>
        </ThisHouse>
      )}
      <section className={styles.sheetSection}>
        <h3 className={styles.sectionTitle}>판정 기준</h3>
        <table className={styles.verdictTable}>
          <tbody>
            {VERDICT_RANGE.map(([verdict, range]) => {
              const here = result?.verdict === verdict;
              return (
                <tr key={verdict} data-here={here ? verdict : undefined}>
                  <td>{range}</td>
                  <td>
                    {here && <span className={styles.here}>이 집</span>}
                    <span
                      className={styles.verdictWord}
                      data-verdict={verdict}
                      data-size="small"
                    >
                      <span className={styles.verdictDot} aria-hidden="true" />
                      {VERDICT_LABEL[verdict]}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <button
        type="button"
        className={styles.primary}
        onClick={onChangeWeights}
      >
        중요도 바꿔 보기
      </button>
    </BottomSheet>
  );
}

const PRESET_TABS: { preset: Exclude<Preset, 'CUSTOM'>; label: string }[] = [
  { preset: 'BALANCED', label: '균형형' },
  { preset: 'VALUE', label: '가성비' },
  { preset: 'COMMUTE', label: '출퇴근' },
  { preset: 'LIFE', label: '생활형' },
];

// B3W 중요도 바꿔 보기: 항목 점수는 그대로 두고 비중만 바꾼다. 이 결과에만 적용 (FR-RE-07).
// H3 저장한 집 상세에서도 쓴다
export function WeightsSheet({
  data,
  weights,
  onClose,
  onApply,
}: {
  data: Pick<ResultData, 'amenities' | 'amenityFailed' | 'scores'>;
  weights: Weights;
  onClose: () => void;
  onApply: (weights: Weights) => void;
}) {
  const [draft, setDraft] = useState(weights);
  // 찾지 못한 시설도 비중은 그대로 둔다 (점수만 빠진다)
  const hasAmenities = data.amenities !== null || data.amenityFailed;
  const items = activeItems(hasAmenities);
  const tabs = hasAmenities
    ? PRESET_TABS
    : PRESET_TABS.filter(({ preset }) => preset !== 'LIFE');
  const live = calculateScore(data.scores, draft);
  const total = totalWeight(draft);
  const valid = isValidWeights(draft, hasAmenities);
  const sameAs = (preset: Exclude<Preset, 'CUSTOM'>) => {
    const target = presetWeights(preset, hasAmenities);
    return SCORE_ITEMS.every((item) => target[item] === draft[item]);
  };

  return (
    <BottomSheet
      title="중요도 바꿔 보기"
      handle={false}
      onClose={onClose}
      head={
        live && (
          <span className={styles.live} aria-live="polite">
            <span data-verdict={live.verdict} className={styles.liveVerdict}>
              {VERDICT_LABEL[live.verdict]}
            </span>
            <span data-tone={scoreTone(live.displayScore)}>
              <CountUpScore value={live.displayScore} fromZero={false} />점
            </span>
          </span>
        )
      }
    >
      <p className={styles.desc}>
        항목 점수는 그대로 두고 중요도만 바꿔요.{'\n'}이 결과에만 적용돼요.
        {'\n'}나의 기준은 마이페이지에서 바꿀 수 있어요.
      </p>
      <div className={styles.presets} role="tablist" aria-label="프리셋">
        {tabs.map(({ preset, label }) => (
          <button
            key={preset}
            type="button"
            role="tab"
            aria-selected={sameAs(preset)}
            className={styles.presetTab}
            onClick={() => setDraft(presetWeights(preset, hasAmenities))}
          >
            {label}
          </button>
        ))}
      </div>
      {items.map((item) => (
        <div key={item} className={styles.weightSlider}>
          <div className={styles.weightHead}>
            <label htmlFor={`result-weight-${item}`}>
              {SCORE_ITEM_LABEL[item]}
            </label>
            <span className={styles.weightValue}>{draft[item]}%</span>
          </div>
          <ThumbSlider
            id={`result-weight-${item}`}
            min={0}
            max={100}
            step={WEIGHT_STEP}
            value={draft[item]}
            inputClassName={styles.range}
            onChange={(value) => setDraft(setWeight(draft, item, value))}
          />
        </div>
      ))}
      {!valid && (
        <p className={styles.weightHint} role="alert">
          합계 {total}%, 100%로 맞춰 주세요
        </p>
      )}
      <button
        type="button"
        className={styles.primary}
        disabled={!valid}
        onClick={() => onApply(draft)}
      >
        이 중요도로 보기
      </button>
    </BottomSheet>
  );
}

// C3I 더 나은 동네 예상 점수 안내
export function EstimateInfo({
  dongName,
  currentScore,
  onClose,
}: {
  dongName: string;
  currentScore: number | null;
  onClose: () => void;
}) {
  return (
    <BottomSheet title="예상 점수는 이렇게 계산해요" onClose={onClose}>
      <p className={styles.lead}>
        {
          '실제 집이 아니라 동네 중심을 기준으로\n세 점수를 어림하고, 내가 정한 중요도대로 합쳐요.'
        }
      </p>
      {currentScore !== null && (
        <ThisHouse label="지금 집은">
          <p className={styles.thisHouseText}>
            {dongName} <strong>{currentScore}점</strong>이라
            <br />
            <strong>{currentScore + 10}점 이상</strong>인 동네만 보여줘요.
          </p>
        </ThisHouse>
      )}
      <section className={styles.sheetSection}>
        <h3 className={styles.sectionTitle}>어림하는 방법</h3>
        <ol className={styles.estimateSteps}>
          <li>
            {
              '가격\n그 동네 같은 유형, 비슷한 면적 거래의\n보통 가격을 지금 금액과 비교해요.'
            }
          </li>
          <li>
            {'출퇴근\n동네 중심에서 회사까지\n지하철로 가는 시간을 어림해요.'}
          </li>
          <li>
            {
              '생활 시설\n동네 중심에서 내가 고른 시설까지\n걷는 시간으로 매겨요.'
            }
          </li>
          <li>{'세 점수를 내가 정한 중요도대로 합쳐요.'}</li>
        </ol>
      </section>
      <Notes
        items={[
          '지금 집에서 3km 안,\n최근 1년 거래가 5건 이상인 동네만 비교해요.',
          '지금 집보다 10점 이상 높은 곳만\n최대 2곳 보여줘요.',
          '동네를 누르면 항목마다 자세한 계산을 볼 수 있어요.\n정확한 점수는 실제 집 주소로 확인해요.',
        ]}
      />
    </BottomSheet>
  );
}
