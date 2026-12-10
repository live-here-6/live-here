package com.livehere.backend.domain.commute.controller;

import com.livehere.backend.global.quota.KakaoQuota;
import com.livehere.backend.global.quota.KakaoQuota.Kind;
import com.livehere.backend.domain.auth.resolver.LoginUser;
import com.livehere.backend.domain.commute.service.Commute;
import com.livehere.backend.domain.commute.service.CommuteService;
import com.livehere.backend.global.exception.ErrorResponseDto;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@SecurityRequirement(name = "bearerAuth")
@ApiResponses({
    @ApiResponse(responseCode = "400", description = "INVALID_INPUT: errors.field로 잘못된 입력 확인", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
    @ApiResponse(responseCode = "401", description = "UNAUTHORIZED / TOKEN_EXPIRED: access 토큰 확인 또는 갱신", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
    @ApiResponse(responseCode = "404", description = "CRITERIA_NOT_FOUND: 내 기준 등록 필요", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
    @ApiResponse(responseCode = "429", description = "DAILY_CHECK_LIMIT_EXCEEDED: 하루 확인 횟수 초과, TOO_MANY_REQUESTS: 1분 요청 횟수 초과", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
    @ApiResponse(responseCode = "500", description = "INTERNAL_ERROR: 처리 실패. 외부 응답 원문은 반환하지 않음", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class)))
})
@RestController
@RequestMapping("/api/commutes")
@RequiredArgsConstructor
@Tag(name = "Commute", description = "출퇴근 시간")
public class CommuteController {

    private final CommuteService commuteService;

    @ApiResponse(responseCode = "200", content = @Content(mediaType = "application/json", schema = @Schema(implementation = Commute.class)))
    @KakaoQuota(Kind.CHECK)
    @GetMapping
    @Operation(summary = "출퇴근 시간", description = "집(from)에서 나의 기준의 직장까지 가장 빠른 대중교통 경로의 시간(걷는 시간 포함)과 "
            + "출퇴근 점수를 돌려줍니다. 회사 주소 좌표/경로 없음 또는 카카오 429이면 모든 값이 null입니다. 기타 외부 오류는 500입니다. 나의 기준이 없으면 404 CRITERIA_NOT_FOUND.")
    public Commute commute(@Parameter(hidden = true) @LoginUser Long userId, @RequestParam double fromLat, @RequestParam double fromLng) {
        return commuteService.evaluateForUser(userId, fromLat, fromLng);
    }
}
