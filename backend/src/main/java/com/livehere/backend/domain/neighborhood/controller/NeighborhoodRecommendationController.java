package com.livehere.backend.domain.neighborhood.controller;

import com.livehere.backend.global.quota.KakaoQuota;
import com.livehere.backend.global.quota.KakaoQuota.Kind;
import com.livehere.backend.domain.auth.resolver.LoginUser;
import com.livehere.backend.domain.criteria.dto.CriteriaResponse.Weights;
import com.livehere.backend.domain.evaluation.dto.TotalEvaluationRequest;
import com.livehere.backend.domain.evaluation.dto.TotalEvaluationRequestValidator;
import com.livehere.backend.domain.neighborhood.dto.NeighborhoodRecommendationResponse;
import com.livehere.backend.domain.neighborhood.service.NeighborhoodRecommendationService;
import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import com.livehere.backend.global.exception.ErrorResponseDto;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.WebDataBinder;
import org.springframework.web.bind.annotation.InitBinder;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/neighborhood-recommendations")
@RequiredArgsConstructor
@Tag(name = "Neighborhood", description = "더 나은 동네 추천")
public class NeighborhoodRecommendationController {
    private final NeighborhoodRecommendationService service;
    private final TotalEvaluationRequestValidator validator;

    @InitBinder
    void initBinder(WebDataBinder binder) {
        binder.addValidators(validator);
    }

    @KakaoQuota(Kind.LOOKUP)
    @PostMapping
    @SecurityRequirement(name = "bearerAuth")
    @Operation(summary = "더 나은 동네 추천", description = "총평가와 같은 입력으로, 지금 집 반경 3km 안 법정동을 내 기준으로 채점해 "
            + "지금보다 예상 점수가 10점 이상 높은 동네를 최대 2곳 돌려줍니다. 출퇴근은 지하철 공식 추정, 생활은 카카오 실시간 조회입니다. "
            + "결과와 카카오 응답은 저장하지 않고 좌표는 응답에 없습니다.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "추천 완료. 조건에 맞는 동네가 없으면 candidates가 빈 배열",
                    content = @Content(mediaType = "application/json", schema = @Schema(implementation = NeighborhoodRecommendationResponse.class))),
            @ApiResponse(responseCode = "400", description = "INVALID_INPUT: 입력값 오류",
                    content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
            @ApiResponse(responseCode = "401", description = "UNAUTHORIZED 또는 TOKEN_EXPIRED",
                    content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
            @ApiResponse(responseCode = "404", description = "CRITERIA_NOT_FOUND: 내 기준 미등록",
                    content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
            @ApiResponse(responseCode = "429", description = "TOO_MANY_REQUESTS: 1분 요청 횟수 초과", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
            @ApiResponse(responseCode = "500", description = "INTERNAL_ERROR: 외부 API 또는 서버 오류",
                    content = @Content(schema = @Schema(implementation = ErrorResponseDto.class)))
    })
    public ResponseEntity<NeighborhoodRecommendationResponse> recommend(
            @Parameter(hidden = true) @LoginUser Long userId, @Valid @RequestBody TotalEvaluationRequest request,
            @Parameter(description = "결과 화면(B3) 총점. 주면 지금 집 점수로 그대로 보여 주고, 후보는 이 점수와 같은 공식 예상 점수 "
                    + "둘 다보다 10점 이상 높아야 한다. 생략하면 같은 공식 예상 점수를 쓴다", example = "36")
            @RequestParam(required = false) @Min(0) @Max(100) Integer resultScore,
            @Parameter(description = "결과 화면에서 바꾼 중요도(가격). 세 중요도를 모두 주거나 모두 생략, 합 100. 생략하면 나의 기준", example = "60")
            @RequestParam(required = false) @Min(0) @Max(100) Short priceWeight,
            @Parameter(description = "결과 화면에서 바꾼 중요도(출퇴근)", example = "25")
            @RequestParam(required = false) @Min(0) @Max(100) Short commuteWeight,
            @Parameter(description = "결과 화면에서 바꾼 중요도(생활 시설)", example = "15")
            @RequestParam(required = false) @Min(0) @Max(100) Short amenityWeight) {
        Weights weights = null;
        if (priceWeight != null || commuteWeight != null || amenityWeight != null) {
            if (priceWeight == null || commuteWeight == null || amenityWeight == null
                    || priceWeight + commuteWeight + amenityWeight != 100) {
                throw new BusinessException(ErrorCode.INVALID_INPUT);
            }
            weights = new Weights(priceWeight, commuteWeight, amenityWeight);
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.recommend(userId, request, resultScore, weights));
    }
}
