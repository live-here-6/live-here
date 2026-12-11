package com.livehere.backend.domain.evaluation.controller;

import com.livehere.backend.global.quota.KakaoQuota;
import com.livehere.backend.global.quota.KakaoQuota.Kind;
import com.livehere.backend.domain.auth.resolver.LoginUser;
import com.livehere.backend.domain.evaluation.dto.TotalEvaluationResponse;
import com.livehere.backend.domain.evaluation.service.SavedEvaluationRecheckService;
import com.livehere.backend.global.exception.ErrorResponseDto;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "SavedEvaluation", description = "저장한 집 입력 관리")
public class SavedEvaluationRecheckController {
    private final SavedEvaluationRecheckService service;

    @KakaoQuota(Kind.CHECK)
    @PostMapping("/api/me/evaluations/{id}/reevaluate")
    @Operation(summary = "저장한 집 재평가", description = "본문 없이 UUID로 요청합니다. 저장 당시 회사·시설·비중과 집 조건으로 다시 계산하며 현재 내 기준은 사용하거나 변경하지 않습니다. 집 주소는 카카오로 좌표 변환하고 내비DB 좌표는 가격 비교 내부에서만 사용합니다. 입력·좌표·결과를 추가 저장하지 않습니다. 실패 시 GET 상세로 입력을 유지합니다. 422는 주소 재검색, 503은 잠시 뒤 사용자 재시도를 안내합니다.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", content = @Content(mediaType = "application/json", schema = @Schema(implementation = TotalEvaluationResponse.class))),
            @ApiResponse(responseCode = "400", description = "INVALID_INPUT: 잘못된 UUID", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
            @ApiResponse(responseCode = "401", description = "UNAUTHORIZED / TOKEN_EXPIRED", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
            @ApiResponse(responseCode = "404", description = "EVALUATION_NOT_FOUND: 타인 또는 없는 기록", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
            @ApiResponse(responseCode = "422", description = "REEVALUATION_ADDRESS_NOT_FOUND: 집 주소의 카카오 좌표 없음. 입력 보존 후 주소 재검색 안내, 같은 주소 반복 재시도 금지", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
            @ApiResponse(responseCode = "503", description = "REEVALUATION_UNAVAILABLE: 집 좌표 조회 429. 입력 보존 후 잠시 뒤 사용자 재시도", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
            @ApiResponse(responseCode = "429", description = "DAILY_CHECK_LIMIT_EXCEEDED: 하루 확인 횟수 초과, TOO_MANY_REQUESTS: 1분 요청 횟수 초과", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
            @ApiResponse(responseCode = "500", description = "INTERNAL_ERROR: 기타 외부 API/응답 오류. 입력 보존", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class)))
    })
    public ResponseEntity<TotalEvaluationResponse> reevaluate(
            @Parameter(hidden = true) @LoginUser Long userId,
            @Parameter(description = "본인 저장 기록의 UUID", required = true) @PathVariable UUID id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.reevaluate(userId, id));
    }
}
