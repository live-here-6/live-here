import { useState } from 'react';
import CountUpScore from '../../components/CountUpScore.tsx';
import { workplaceName, type Criteria } from '../../api/criteria.ts';
import type {
  Amenities,
  Commute,
  PriceEvaluation,
} from '../../api/evaluation.ts';
import type { NeighborhoodCandidate } from '../../api/neighborhood.ts';
import { InfoIcon } from '../../components/icons.tsx';
import {
  SCORE_ITEM_LABEL,
  type ItemScores,
  type Weights,
} from '../../constants/score.ts';
import { VERDICT_LABEL, type Verdict } from '../../constants/verdict.ts';
import {
  amenityBasis,
  commuteTarget,
  amenityTitle,
  formatRadius,
  manwon,
  placeBasis,
  placeTitle,
  priceBasis,
  priceTitle,
  radiusTag,
  reasonLine,
  scoreTone,
  transferText,
  usedWeights,
  weightsText,
  withAnd,
} from '../../utils/result.ts';
import { calculateScore, type ScoreResult } from '../../utils/score.ts';
import type { ShareInput } from '../../utils/share.ts';
import type { CheckRequest } from './checkState.ts';
import ResultNav from './ResultNav.tsx';
import styles from './Result.module.css';
import ResultSheets, { type SheetKind } from './ResultSheets.tsx';
import SaveResult from './SaveResult.tsx';
import { useConfirmHome } from '../../hooks/useConfirmHome.tsx';

// 판정에 필요한 최소 거래 수 (API 명세: 500m → 1km, 5건 이상이어야 보통 가격)
const MIN_DEALS = 5;

export interface ResultData {
  check: CheckRequest;
  criteria: Criteria;
  price: PriceEvaluation;
  commute: Commute;
  // 시설을 고르지 않았거나(B3N) 찾지 못했으면 null
  amenities: Amenities | null;
  // 시설을 골랐는데 찾지 못함. 생활 시설을 빼고 계산한다
  amenityFailed: boolean;
  scores: ItemScores;
}

interface Props extends ResultData {
  // 서버가 나의 기준 비중으로 계산한 총점과 판정. 계산할 항목이 없으면 null
  serverResult: ScoreResult | null;
  // 결과 화면에서 중요도를 바꿨으면 true. 그때는 받은 항목 점수로 다시 계산한다
  customWeights: boolean;
  weights: Weights;
  onChangeWeights: (weights: Weights) => void;
  onBack: () => void;
  onExit: () => void;
  homeExitRequested?: boolean;
  onCancelHomeExit?: () => void;
  // 나가기가 홈으로 가는지 (아니면 저장한 집으로 돌아간다)
  exitHome?: boolean;
  // 주변 가격을 여는 동안 숨겨 둔다. 그동안 휴대폰 뒤로 가기는 주변 가격이 받는다
  hidden?: boolean;
  // C1 주변 가격 지도. C4 대안 동네 리포트에는 없다
  onOpenNearby?: () => void;
  // C3 더 나은 동네. 고민각, 패스각일 때만 주 버튼으로 보여 준다 (PRD FR-RC-01, 와이어프레임 B3)
  onOpenNeighborhoods?: () => void;
  // C4 대안 동네 리포트: 동 중심 기준이라 저장하지 않고 B1에서 실제 집 주소로 다시 확인하게 한다.
  // 가격 칸은 C3 카드(candidate)의 가격 비교를 그대로 보여 준다
  alternative?: {
    candidate: NeighborhoodCandidate;
    onFindHouse: () => void;
    onOpenMap: () => void;
  };
}

// B3 확인 결과 (+ B3A 크기 구간, B3R 범위 넓힘, B3N 시설 미선택), 가격 자료가 부족하면 E2
export default function ResultReport(props: Props) {
  const { check, price, scores, weights, onBack, onExit } = props;
  const [sheet, setSheet] = useState<SheetKind | null>(null);
  const [exiting, setExiting] = useState(false);
  const homeConfirmation = useConfirmHome(onExit, props.exitHome === false);
  const result = props.customWeights
    ? calculateScore(scores, weights)
    : props.serverResult;
  const used = usedWeights(scores, weights);
  const saveProps = {
    check,
    criteria: props.criteria,
    weights,
    customWeights: props.customWeights,
    exiting: exiting || !!props.homeExitRequested,
    onAskExit: () => setExiting(true),
    onCancelExit: () => {
      setExiting(false);
      props.onCancelHomeExit?.();
    },
    onExit,
    hidden: props.hidden ?? false,
    // 지도의 홈 버튼은 저장한 집에서 시작했어도 홈으로 간다
    exitToSaved: props.exitHome === false && !props.homeExitRequested,
  };
  const { alternative } = props;
  // 동네 리포트는 저장할 집 결과가 없으므로 나가기만 확인한다.
  const askExit = alternative
    ? homeConfirmation.askHome
    : () => setExiting(true);
  const navTitle = alternative ? '대안 동네 리포트' : '확인 결과';
  const backLabel = alternative ? '더 나은 동네로 돌아가기' : undefined;
  // C4는 동 중심 기준이라 실제 집 결과가 아니어서 공유하지 않는다
  const share: ShareInput | undefined = alternative
    ? undefined
    : {
        // 화면 제목과 같은 이름. 행안부 건물명은 가게 이름(약국 등)일 때가 있어 쓰지 않는다
        name: placeTitle(check),
        result,
        deposit: check.deposit,
        monthlyRent: check.monthlyRent,
        workplace: workplaceName(props.criteria.workplace),
        price,
        commute: props.commute,
        amenities: props.amenities,
      };

  const sheets = (
    <>
      {homeConfirmation.dialog}
      <ResultSheets
        kind={sheet}
        data={props}
        weights={weights}
        onOpen={setSheet}
        onClose={() => setSheet(null)}
        onApplyWeights={(next) => {
          props.onChangeWeights(next);
          setSheet(null);
        }}
      />
    </>
  );

  // E2 자료 부족: 가격 점수는 빼고 남은 항목으로 판정한다 (12/1 결정)
  if (scores.price === null) {
    const usedNames = used.map(({ item }) => SCORE_ITEM_LABEL[item]);
    const lastName = usedNames.at(-1);
    const usedText =
      usedNames.length > 1
        ? `${usedNames.slice(0, -1).map(withAnd).join(' ')} ${lastName}`
        : lastName;
    return (
      <div className={styles.screen}>
        <ResultNav
          title="자료 부족"
          onBack={onBack}
          onExit={askExit}
          exitHome={props.exitHome}
          backLabel={backLabel}
          share={share}
        />
        <main className={styles.message}>
          <div className={styles.heading}>
            <h1 className={styles.title}>
              가격을 판단할 만큼의 자료가{'\n'}아직 충분하지 않아요
            </h1>
            <p className={styles.subtitle}>
              비슷한 조건의 거래가 적어 가격 점수를 빼고 평가했어요.
            </p>
          </div>
          <div className={styles.count}>
            <span className={styles.countLabel}>비교 가능한 거래</span>
            <strong className={styles.countValue}>{price.dealCount}건</strong>
            <span className={styles.countDetail}>
              반경 {formatRadius(price.radiusMeters)} {price.dealCount}건 (최소{' '}
              {MIN_DEALS}건 필요)
            </span>
          </div>
          <hr className={styles.divider} />
          {result ? (
            <div className={styles.shortageVerdict}>
              <div className={styles.scoreRow}>
                <VerdictWord verdict={result.verdict} />
                <strong
                  className={styles.shortageScore}
                  data-verdict={result.verdict}
                >
                  <CountUpScore value={result.displayScore} />점
                </strong>
              </div>
              <p className={styles.shortageText}>
                {usedText}만으로 계산했어요.
                {used.length > 1 &&
                  `\n중요도는 ${weightsText(used)}로 다시 맞췄어요.`}{' '}
                <button
                  type="button"
                  className={`${styles.infoButton} ${styles.inlineInfo}`}
                  aria-label="판정 안내"
                  onClick={() => setSheet('verdict')}
                >
                  <InfoIcon width={12} height={12} />
                </button>
              </p>
            </div>
          ) : (
            <p className={styles.shortageText}>
              판정할 수 있는 항목이 없어 점수를 내지 않았어요.
            </p>
          )}
        </main>
        <footer className={styles.footer}>
          {alternative ? (
            <FindHouseButton
              onClick={alternative.onFindHouse}
              onOpenMap={alternative.onOpenMap}
            />
          ) : (
            <SaveResult {...saveProps}>
              <button
                type="button"
                className={styles.secondary}
                onClick={onBack}
              >
                위치, 조건 수정
              </button>
            </SaveResult>
          )}
        </footer>
        {sheets}
      </div>
    );
  }

  return (
    <div className={styles.screen}>
      <ResultNav
        title={navTitle}
        onBack={onBack}
        onExit={askExit}
        exitHome={props.exitHome}
        backLabel={backLabel}
        share={share}
      />
      <main className={styles.body}>
        <section className={styles.verdict} aria-label="판정">
          <h1 className={styles.place}>{placeTitle(check)}</h1>
          {alternative ? (
            <p className={styles.basis}>
              {placeBasis(check)} 예상 점수예요.{'\n'}정확한 점수는 실제 집
              주소로 확인해요.
            </p>
          ) : (
            <p className={styles.basis}>{placeBasis(check)}</p>
          )}
          {result && (
            <div className={styles.scoreRow}>
              <VerdictWord verdict={result.verdict} />
              <strong
                className={styles.totalScore}
                data-verdict={result.verdict}
              >
                <CountUpScore value={result.displayScore} />점
              </strong>
            </div>
          )}
          <p className={styles.reason}>{reasonLine(scores)}</p>
          <div className={styles.weightsRow}>
            <span className={styles.weightsText}>
              {weightsLine(props, used)}
              <button
                type="button"
                className={styles.infoButton}
                aria-label="판정 안내"
                onClick={() => setSheet('verdict')}
              >
                <InfoIcon width={12} height={12} />
              </button>
            </span>
            <button
              type="button"
              className={styles.weightsLink}
              onClick={() => setSheet('weights')}
            >
              중요도 바꿔 보기 ›
            </button>
          </div>
        </section>

        <div className={styles.cards}>
          {alternative ? (
            <DongPriceCard
              candidate={alternative.candidate}
              inputConvertedRent={price.inputConvertedRent}
              onInfo={() => setSheet('price')}
            />
          ) : (
            <PriceCard {...props} onInfo={() => setSheet('price')} />
          )}
          {alternative ? (
            <DongCommuteCard {...props} onInfo={() => setSheet('commute')} />
          ) : (
            <CommuteCard {...props} onInfo={() => setSheet('commute')} />
          )}
          {props.amenities ? (
            <AmenityCard
              amenities={props.amenities}
              onInfo={() => setSheet('amenity')}
            />
          ) : props.amenityFailed ? (
            <Card
              tag="생활 시설"
              title="생활 시설 정보를 찾지 못했어요"
              lines="생활 시설은 빼고 계산했어요"
              score={null}
            />
          ) : (
            <p className={styles.noAmenity}>생활 시설은 고르지 않았어요.</p>
          )}
        </div>

        <p className={styles.source}>
          {alternative
            ? '실거래 국토교통부, 출퇴근 서울교통공사, 시설 카카오맵 기준.'
            : '실거래 국토교통부, 출퇴근과 시설 카카오맵 기준.'}
        </p>
      </main>

      <footer className={styles.footer}>
        {alternative ? (
          <FindHouseButton
            onClick={alternative.onFindHouse}
            onOpenMap={alternative.onOpenMap}
          />
        ) : (
          <SaveResult
            {...saveProps}
            primary={
              props.onOpenNeighborhoods &&
              result &&
              result.verdict !== 'GOOD' && (
                <button
                  type="button"
                  className={styles.primary}
                  onClick={props.onOpenNeighborhoods}
                >
                  더 나은 동네 보기
                </button>
              )
            }
          >
            <button
              type="button"
              className={styles.secondary}
              onClick={props.onOpenNearby}
            >
              주변 거래 지도 보기
            </button>
          </SaveResult>
        )}
      </footer>
      {sheets}
    </div>
  );
}

// C4: 동 중심 좌표는 실제 집이 아니라 저장 대신 B1로 보낸다
function FindHouseButton({
  onClick,
  onOpenMap,
}: {
  onClick: () => void;
  onOpenMap: () => void;
}) {
  return (
    <div className={`${styles.secondaryRow} ${styles.neighborhoodActions}`}>
      <button type="button" className={styles.secondary} onClick={onOpenMap}>
        이 동네 실거래 지도 보기
      </button>
      <button type="button" className={styles.secondary} onClick={onClick}>
        이 동네에서 집 확인하기
      </button>
    </div>
  );
}

// 가격 40%, 출퇴근 35%, 생활 25%. 빠진 항목이 있으면 이유 다음 줄에 남은 비중으로 다시 나눈 값
function weightsLine(
  { amenities, amenityFailed, commute, alternative }: Props,
  used: ReturnType<typeof usedWeights>,
): string {
  const text = weightsText(used);
  if (amenityFailed) return `생활 시설 정보를 찾지 못해\n${text}로 계산했어요`;
  if (!amenities) return `생활 시설을 고르지 않아\n${text}로 계산했어요`;
  if (commute.commuteScore === null) {
    const reason = alternative
      ? '출퇴근 시간을 예상하지 못해'
      : '출퇴근 경로를 찾지 못해';
    return `${reason}\n${text}로 계산했어요`;
  }
  return text;
}

export function VerdictWord({ verdict }: { verdict: Verdict }) {
  return (
    <span className={styles.verdictWord} data-verdict={verdict}>
      <span
        key={verdict}
        className={styles.verdictDot}
        data-pop
        aria-hidden="true"
      />
      {VERDICT_LABEL[verdict]}
    </span>
  );
}

interface CardProps {
  tag: string;
  title: string;
  lines: string;
  score: number | null;
  // 없으면 안내 버튼을 숨긴다
  onInfo?: () => void;
  // 제목 옆 회색 태그 (B3R: 1km로 넓힘)
  badge?: string;
}

export function Card({ tag, title, lines, score, onInfo, badge }: CardProps) {
  return (
    <article className={styles.card} aria-label={tag}>
      <div className={styles.cardTag}>
        {tag}
        {onInfo && (
          <button
            type="button"
            className={styles.infoButton}
            aria-label={`${tag} 점수 안내`}
            onClick={onInfo}
          >
            <InfoIcon width={14} height={14} />
          </button>
        )}
        {badge && <span className={styles.cardBadge}>{badge}</span>}
      </div>
      <h2 className={styles.cardTitle}>{title}</h2>
      <div className={styles.cardBottom}>
        <p className={styles.cardLines}>{lines}</p>
        {score !== null && (
          <span className={styles.cardScore} data-tone={scoreTone(score)}>
            <strong>
              <CountUpScore value={score} />
            </strong>
            점
          </span>
        )}
      </div>
    </article>
  );
}

function PriceCard({ price, check, onInfo }: Props & { onInfo: () => void }) {
  // E2가 아닐 때만 그리므로 보통 가격과 차이가 있다
  const { diffRate, medianConvertedRent, priceScore } = price;
  if (diffRate === null || medianConvertedRent === null) return null;
  return (
    <Card
      tag="가격"
      badge={radiusTag(price)}
      title={priceTitle(diffRate)}
      lines={`월세로 치면 ${manwon(price.inputConvertedRent)}, 보통 가격 ${manwon(medianConvertedRent)}\n${priceBasis(price, check.buildingType)}`}
      score={priceScore}
      onInfo={onInfo}
    />
  );
}

// C4 가격 칸: C3 카드와 같은 비교 (그 동 보통 가격 vs 지금 내는 금액)
function DongPriceCard({
  candidate,
  inputConvertedRent,
  onInfo,
}: {
  candidate: NeighborhoodCandidate;
  inputConvertedRent: number;
  onInfo: () => void;
}) {
  return (
    <Card
      tag="가격"
      title={dongPriceTitle(candidate.priceDiffRate)}
      lines={`보통 가격 ${manwon(candidate.medianConvertedRent)}, 지금 월세로 치면 ${manwon(inputConvertedRent)}\n최근 1년, ${candidate.dongName} 거래 ${candidate.dealCount}건 기준`}
      score={candidate.priceScore}
      onInfo={onInfo}
    />
  );
}

function dongPriceTitle(diffRate: number | null): string {
  if (diffRate === null) return '지금 금액과 비교하지 못했어요';
  const rate = Math.round(Math.abs(diffRate));
  if (rate === 0) return '보통 가격이 지금과 비슷해요';
  return `보통 가격이 지금보다 ${rate}% ${diffRate < 0 ? '저렴해요' : '비싸요'}`;
}

// C4 출퇴근 칸: C3 카드와 같은 지하철 기준 예상 시간. 동 중심은 실제 집이 아니라 경로를 조회하지 않는다
function DongCommuteCard({
  commute,
  criteria,
  onInfo,
}: Props & { onInfo: () => void }) {
  const { totalMinutes, commuteScore } = commute;
  if (totalMinutes === null) {
    return (
      <Card
        tag="출퇴근"
        title="출퇴근 시간을 예상하지 못했어요"
        lines="출퇴근은 빼고 계산했어요"
        score={null}
        onInfo={onInfo}
      />
    );
  }
  return (
    <Card
      tag="출퇴근"
      title={`${commuteTarget(criteria.workplace)}까지 약 ${totalMinutes}분`}
      lines="동 중심에서 지하철 기준 예상 시간"
      score={commuteScore}
      onInfo={onInfo}
    />
  );
}

function CommuteCard({
  commute,
  criteria,
  onInfo,
}: Props & { onInfo: () => void }) {
  const { totalMinutes, walkMinutes, transferCount, commuteScore } = commute;
  if (totalMinutes === null) {
    return (
      <Card
        tag="출퇴근"
        title="출퇴근 경로를 찾지 못했어요"
        lines="출퇴근은 빼고 계산했어요"
        score={null}
        onInfo={onInfo}
      />
    );
  }
  return (
    <Card
      tag="출퇴근"
      title={`${commuteTarget(criteria.workplace)}까지 ${totalMinutes}분`}
      lines={`도보 ${walkMinutes ?? 0}분, ${transferText(transferCount ?? 0)}, 대중교통 기준`}
      score={commuteScore}
      onInfo={onInfo}
    />
  );
}

function AmenityCard({
  amenities,
  onInfo,
}: {
  amenities: Amenities;
  onInfo: () => void;
}) {
  return (
    <Card
      tag="생활 시설"
      title={amenityTitle(amenities.items)}
      lines={amenityBasis(amenities.items)}
      score={amenities.amenityScore}
      onInfo={onInfo}
    />
  );
}
