package com.livehere.backend.domain.neighborhood.dto;

import com.livehere.backend.domain.criteria.dto.CriteriaResponse.Weights;
import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.util.List;

@Schema(description = "동네 추천 (더 나은 동네). 예상 점수는 저장하지 않고 판정도 내지 않는다. 좌표는 응답에 없음")
public record NeighborhoodRecommendationResponse(
        @Schema(description = "지금 집. 총점은 결과 화면 점수(받았을 때), 항목 점수는 같은 공식 예상(출퇴근은 추정)")
        Current current,
        @Schema(description = "비교한 동네 수 (반경 안, 거래가 충분한 법정동. 지금 집의 동 제외)", example = "14")
        int comparedCount,
        @Schema(description = "지금보다 예상 점수가 10점 이상 높은 동네, 높은 순 최대 2곳 (PRD FR-RC-04). 없으면 빈 배열")
        List<Candidate> candidates,
        @Schema(description = "계산에 쓴 중요도. 결과 화면에서 바꾼 중요도를 받았으면 그 값, 아니면 나의 기준") Weights weights) {

    public record Current(
            @Schema(description = "표시할 총점. resultScore를 받으면 그 값, 아니면 예상 총점. 평가할 항목이 없으면 null", nullable = true)
            Integer estimatedScore,
            @Schema(nullable = true) Integer priceScore,
            @Schema(description = "추정 출퇴근 분. 회사 위치나 역을 못 찾으면 null", nullable = true) Integer commuteMinutes,
            @Schema(nullable = true) Integer commuteScore,
            @Schema(nullable = true) Integer amenityScore) {
    }

    public record Candidate(
            @Schema(description = "법정동 코드 10자리", example = "1162010100") String bjdCode,
            @Schema(description = "구", example = "관악구") String sggName,
            @Schema(description = "법정동", example = "봉천동") String dongName,
            @Schema(description = "지금 집에서 동 대표점까지 직선거리, 100m 단위", example = "1200") int distanceMeters,
            @Schema(description = "비교한 거래 수 (같은 집 종류, 면적 조건, 최근 1년)", example = "23") int dealCount,
            @Schema(description = "그 동 거래의 월세로 치면 중앙값, 만원", example = "58.5") double medianConvertedRent,
            @Schema(description = "지금 내는 월세로 치면 대비 그 동 보통 가격 차이 %. 음수면 더 저렴", example = "-8.0", nullable = true)
            BigDecimal priceDiffRate,
            @Schema(nullable = true) Integer priceScore,
            @Schema(description = "출퇴근 분. commuteSource가 TRANSIT이면 카카오 대중교통 경로(C4와 같음), SUBWAY_ESTIMATE면 지하철 기준 추정", nullable = true)
            Integer commuteMinutes,
            @Schema(nullable = true) Integer commuteScore,
            @Schema(description = "출퇴근 계산 기준. 경로 조회 한도, 실패 때만 SUBWAY_ESTIMATE") CommuteSource commuteSource,
            @Schema(description = "환승 횟수. TRANSIT일 때만", nullable = true) Integer transferCount,
            @Schema(description = "동 중심 근처 기준 생활 점수. 조회 제한이면 null", nullable = true) Integer amenityScore,
            @Schema(description = "예상 총점 (판정 없음)", example = "78") int estimatedScore,
            @Schema(description = "current.estimatedScore보다 높은 점수", example = "12") int scoreGain) {
    }

    public enum CommuteSource {
        TRANSIT, SUBWAY_ESTIMATE
    }
}
