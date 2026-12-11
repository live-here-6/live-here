package com.livehere.backend.domain.evaluation.controller;

import com.livehere.backend.global.quota.KakaoQuota;
import com.livehere.backend.global.quota.KakaoQuota.Kind;
import com.livehere.backend.domain.auth.resolver.LoginUser;
import com.livehere.backend.domain.evaluation.dto.TotalEvaluationRequest;
import com.livehere.backend.domain.evaluation.dto.TotalEvaluationRequestValidator;
import com.livehere.backend.domain.evaluation.dto.TotalEvaluationResponse;
import com.livehere.backend.domain.evaluation.service.TotalEvaluationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.ExternalDocumentation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import com.livehere.backend.global.exception.ErrorResponseDto;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.WebDataBinder;
import org.springframework.web.bind.annotation.InitBinder;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/evaluations")
@RequiredArgsConstructor
@Tag(name = "Evaluation", description = "실시간 총평가")
public class TotalEvaluationController {
    private final TotalEvaluationService service;
    private final TotalEvaluationRequestValidator validator;

    @InitBinder
    void initBinder(WebDataBinder binder) {
        binder.addValidators(validator);
    }

    @KakaoQuota(Kind.CHECK)
    @PostMapping
    @SecurityRequirement(name = "bearerAuth")
    @Operation(summary = "집 총평가", description = "저장된 내 기준으로 가격·출퇴근·생활 점수를 합산합니다. "
            + "null 항목은 제외하고 비중을 재계산하며 0점은 포함합니다. 유효 비중이 없으면 총점·판정은 null입니다. "
            + "카카오 좌표·응답과 평가 결과를 저장하지 않습니다.",
            externalDocs = @ExternalDocumentation(description = "총평가 기능 명세",
                    url = "https://app.notion.com/p/4e1827ee37088253b596019b23d11675"))
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "평가 완료. 일부 점수는 null일 수 있습니다.",
                    content = @Content(schema = @Schema(implementation = TotalEvaluationResponse.class))),
            @ApiResponse(responseCode = "400", description = "INVALID_INPUT: 입력값 오류",
                    content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
            @ApiResponse(responseCode = "401", description = "UNAUTHORIZED 또는 TOKEN_EXPIRED",
                    content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
            @ApiResponse(responseCode = "404", description = "CRITERIA_NOT_FOUND: 내 기준 미등록",
                    content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
            @ApiResponse(responseCode = "429", description = "DAILY_CHECK_LIMIT_EXCEEDED: 하루 확인 횟수 초과, TOO_MANY_REQUESTS: 1분 요청 횟수 초과", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
            @ApiResponse(responseCode = "500", description = "INTERNAL_ERROR: 외부 API 또는 서버 오류",
                    content = @Content(schema = @Schema(implementation = ErrorResponseDto.class)))
    })
    public ResponseEntity<TotalEvaluationResponse> evaluate(@Parameter(hidden = true) @LoginUser Long userId,
            @Valid @RequestBody TotalEvaluationRequest request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.evaluate(userId, request));
    }
}
