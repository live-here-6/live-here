package com.livehere.backend.domain.rent.controller;

import com.livehere.backend.domain.rent.service.PriceEvaluation;
import com.livehere.backend.domain.rent.service.PriceEvaluationRequest;
import com.livehere.backend.domain.rent.service.PriceEvaluationService;
import com.livehere.backend.global.common.enums.BuildingType;
import com.livehere.backend.global.exception.ErrorResponseDto;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import com.livehere.backend.domain.evaluation.dto.MoneyLimit;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.math.BigDecimal;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@SecurityRequirement(name = "bearerAuth")
@ApiResponses({
    @ApiResponse(responseCode = "400", description = "INVALID_INPUT: errors.field로 잘못된 입력 확인", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
    @ApiResponse(responseCode = "401", description = "UNAUTHORIZED / TOKEN_EXPIRED: access 토큰 확인 또는 갱신", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
    @ApiResponse(responseCode = "500", description = "INTERNAL_ERROR: 처리 실패. 외부 응답 원문은 반환하지 않음", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class)))
})
@RestController
@RequestMapping("/api/rent-comparisons")
@RequiredArgsConstructor
@Tag(name = "Rent", description = "가격 비교와 주변 시세 지도")
public class RentComparisonController {

    private final PriceEvaluationService priceEvaluationService;

    @ApiResponse(responseCode = "200", content = @Content(mediaType = "application/json", schema = @Schema(implementation = PriceEvaluation.class)))
    @GetMapping
    @Operation(summary = "가격 비교", description = "기준점 주변 실거래로 보통 가격과 가격 점수를 돌려줍니다. "
            + "deals는 주변 가격 지도에 쓰며 좌표 없이 지번 주소만 있습니다. exclusiveArea는 10~85입니다.")
    public PriceEvaluation compare(@RequestParam double lat, @RequestParam double lng,
            @RequestParam(required = false) String bdMgtSn, @RequestParam BuildingType buildingType,
            @RequestParam @Min(0) @Max(MoneyLimit.MAX_DEPOSIT) int deposit,
            @RequestParam @Min(0) @Max(MoneyLimit.MAX_MONTHLY_RENT) int monthlyRent,
            @RequestParam BigDecimal exclusiveArea) {
        // 좌표 범위, 면적 규칙은 서비스가 검사한다 (평가 API도 같은 서비스를 쓴다)
        return priceEvaluationService.evaluate(new PriceEvaluationRequest(lat, lng, bdMgtSn, buildingType,
                exclusiveArea, deposit, monthlyRent));
    }
}
