package com.livehere.backend.domain.score;

import com.livehere.backend.global.common.enums.Verdict;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Optional;

/**
 * 점수 계산 (노션 "점수 안내 바텀시트 문구" 12/1 꺾은선, API 명세 12/2 반올림 규칙).
 * 프론트 utils/score.ts와 같은 순서, 같은 반올림(0.5 올림)이어야 한다. 점수는 저장하지 않는다.
 * 항목 점수는 화면에 보이는 값(정수 분, 소수 한 자리 diffRate)으로 계산해 사용자가 표로 직접 확인할 수 있게 한다.
 */
public final class ScoreCalculator {

    public record TotalScore(BigDecimal totalScore, int displayScore, Verdict verdict) {
    }

    static final int GOOD_THRESHOLD = 80;
    static final int MAYBE_THRESHOLD = 60;

    // {x, 점수}. x가 범위 밖이면 양끝 점수
    private static final int[][] PRICE_POINTS = {{-10, 100}, {0, 80}, {10, 50}, {20, 20}, {30, 0}};
    private static final int[][] COMMUTE_POINTS = {{20, 100}, {30, 90}, {45, 70}, {60, 40}, {90, 0}};
    private static final int[][] FACILITY_POINTS = {{3, 100}, {10, 70}, {15, 40}, {25, 0}};
    // 고른 시설 수별 순위 비중(%)
    private static final int[][] RANK_WEIGHTS = {{100}, {60, 40}, {50, 30, 20}};

    private ScoreCalculator() {
    }

    /** @param diffRate 보통 가격보다 비싼 정도(%). 소수 한 자리로 반올림한 뒤 계산 */
    public static int priceScore(double diffRate) {
        return interpolate(PRICE_POINTS, BigDecimal.valueOf(diffRate).setScale(1, RoundingMode.HALF_UP));
    }

    public static int commuteScore(int totalMinutes) {
        return interpolate(COMMUTE_POINTS, BigDecimal.valueOf(totalMinutes));
    }

    /** 도보 시간(분) = 직선거리(m) × 1.3 ÷ 80, 정수 반올림 */
    public static int walkMinutes(double straightMeters) {
        return BigDecimal.valueOf(straightMeters).multiply(new BigDecimal("1.3"))
                .divide(BigDecimal.valueOf(80), 0, RoundingMode.HALF_UP).intValueExact();
    }

    /** @param walkMinutes 가장 가까운 시설까지 도보 분. 반경 안에 없으면 null → 0점 */
    public static int facilityScore(Integer walkMinutes) {
        return walkMinutes == null ? 0 : interpolate(FACILITY_POINTS, BigDecimal.valueOf(walkMinutes));
    }

    /** @param facilityScoresByRank 1순위부터 시설 점수 1~3개 */
    public static int amenityScore(List<Integer> facilityScoresByRank) {
        int size = facilityScoresByRank.size();
        if (size < 1 || size > RANK_WEIGHTS.length) {
            throw new IllegalArgumentException("시설은 1~3개여야 해요: " + size);
        }
        int[] weights = RANK_WEIGHTS[size - 1];
        long weightedSum = 0;
        for (int i = 0; i < size; i++) {
            weightedSum += (long) checkRange(facilityScoresByRank.get(i), "시설 점수") * weights[i];
        }
        return (int) divideHalfUp(weightedSum, 100);
    }

    /**
     * 합산 = Σ(점수 × 비중) ÷ 남은 비중의 합. 점수가 null(자료 부족, 시설 미선택)이거나 비중 0인 항목은 뺀다.
     * 정수끼리 먼저 더하고 마지막에 한 번만 나눈다. 판정할 항목이 없으면 empty
     */
    public static Optional<TotalScore> total(Integer price, Integer commute, Integer amenity,
            int priceWeight, int commuteWeight, int amenityWeight) {
        Integer[] scores = {price, commute, amenity};
        int[] weights = {priceWeight, commuteWeight, amenityWeight};
        long weightedSum = 0;
        long weightSum = 0;
        for (int i = 0; i < scores.length; i++) {
            checkRange(weights[i], "비중");
            if (scores[i] == null) {
                continue;
            }
            weightedSum += (long) checkRange(scores[i], "점수") * weights[i];
            weightSum += weights[i];
        }
        if (weightSum == 0) {
            return Optional.empty();
        }
        long totalCents = divideHalfUp(weightedSum * 100, weightSum);
        int displayScore = (int) divideHalfUp(totalCents, 100);
        return Optional.of(new TotalScore(BigDecimal.valueOf(totalCents, 2), displayScore, verdict(displayScore)));
    }

    public static Verdict verdict(int displayScore) {
        if (displayScore >= GOOD_THRESHOLD) {
            return Verdict.GOOD;
        }
        return displayScore >= MAYBE_THRESHOLD ? Verdict.MAYBE : Verdict.PASS;
    }

    // 기준점 사이는 직선으로 잇고 정수로 반올림
    private static int interpolate(int[][] points, BigDecimal x) {
        if (x.compareTo(BigDecimal.valueOf(points[0][0])) <= 0) {
            return points[0][1];
        }
        for (int i = 1; i < points.length; i++) {
            int x1 = points[i][0];
            if (x.compareTo(BigDecimal.valueOf(x1)) <= 0) {
                int x0 = points[i - 1][0];
                int y0 = points[i - 1][1];
                BigDecimal dx = BigDecimal.valueOf(x1 - x0);
                // y0를 먼저 더하고 나눠야 0 이상 값을 HALF_UP으로 반올림한다 (52.5 → 53)
                return BigDecimal.valueOf(y0).multiply(dx)
                        .add(x.subtract(BigDecimal.valueOf(x0)).multiply(BigDecimal.valueOf(points[i][1] - y0)))
                        .divide(dx, 0, RoundingMode.HALF_UP).intValueExact();
            }
        }
        return points[points.length - 1][1];
    }

    // 0 이상 정수 a / b를 0.5에서 올려 반올림 (프론트 divideRoundHalfUp과 같다)
    private static long divideHalfUp(long a, long b) {
        return (2 * a + b) / (2 * b);
    }

    private static int checkRange(int value, String name) {
        if (value < 0 || value > 100) {
            throw new IllegalArgumentException(name + "는 0~100이어야 해요: " + value);
        }
        return value;
    }
}
