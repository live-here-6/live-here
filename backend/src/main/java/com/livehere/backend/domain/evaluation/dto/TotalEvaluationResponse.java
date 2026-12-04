package com.livehere.backend.domain.evaluation.dto;

import com.livehere.backend.domain.amenity.dto.AmenityResponse;
import com.livehere.backend.domain.commute.service.Commute;
import com.livehere.backend.domain.criteria.dto.CriteriaResponse.Weights;
import com.livehere.backend.domain.rent.service.PriceEvaluation;
import com.livehere.backend.global.common.enums.Verdict;
import java.math.BigDecimal;
import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "실시간 평가 응답. 카카오 응답과 평가 결과는 저장하지 않음")
public record TotalEvaluationResponse(
        @Schema(description = "유효 점수를 재가중한 총점. 유효 비중이 없으면 null", example = "70.80", nullable = true)
        BigDecimal totalScore,
        @Schema(description = "반올림한 표시 점수. 평가 불가 시 null", example = "71", nullable = true)
        Integer displayScore,
        @Schema(description = "displayScore 기준 GOOD(80 이상), MAYBE(60 이상), PASS. 평가 불가 시 null", nullable = true)
        Verdict verdict,
        @Schema(description = "가격 평가. 표본 부족이면 priceScore=null, 실제 0점은 유효한 점수")
        PriceEvaluation price,
        @Schema(description = "출퇴근 평가. 주소 또는 경로 없음, 조회 제한 429이면 점수 null")
        Commute commute,
        @Schema(description = "생활 평가. 조회 제한 429이면 점수 null. 시설이 없는 정상 결과는 0점")
        AmenityResponse amenity,
        @Schema(description = "사용자의 원래 비중. null 점수를 제외하고 남은 비중을 재계산하여 총점 산정")
        Weights weights) {
}
