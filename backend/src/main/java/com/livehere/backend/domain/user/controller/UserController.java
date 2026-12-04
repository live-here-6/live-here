package com.livehere.backend.domain.user.controller;

import com.livehere.backend.domain.auth.resolver.LoginUser;
import com.livehere.backend.domain.user.dto.MeResponse;
import com.livehere.backend.domain.user.service.UserService;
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
import org.springframework.web.bind.annotation.RestController;

@SecurityRequirement(name = "bearerAuth")
@ApiResponses({
    @ApiResponse(responseCode = "401", description = "UNAUTHORIZED / TOKEN_EXPIRED: access 토큰 확인 또는 갱신", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
    @ApiResponse(responseCode = "500", description = "INTERNAL_ERROR: 처리 실패. 외부 응답 원문은 반환하지 않음", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class)))
})
@RestController
@RequestMapping("/api/me")
@RequiredArgsConstructor
@Tag(name = "User", description = "내 정보")
public class UserController {

    private final UserService userService;

    @ApiResponse(responseCode = "200", content = @Content(mediaType = "application/json", schema = @Schema(implementation = MeResponse.class)))
    @GetMapping
    @Operation(summary = "내 정보", description = "로그인한 사용자의 정보와 기준 저장 여부를 돌려줍니다. 로그인하지 않았으면 401.")
    public MeResponse getMe(@Parameter(hidden = true) @LoginUser Long userId) {
        return userService.getMe(userId);
    }
}
