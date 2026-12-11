package com.livehere.backend.domain.user.controller;

import com.livehere.backend.domain.auth.controller.RefreshTokenCookie;
import com.livehere.backend.domain.auth.resolver.LoginUser;
import com.livehere.backend.domain.user.dto.MeResponse;
import com.livehere.backend.domain.user.dto.NicknameRequest;
import com.livehere.backend.domain.user.service.UserService;
import com.livehere.backend.domain.user.service.WithdrawalService;
import com.livehere.backend.global.exception.ErrorResponseDto;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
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
    private final WithdrawalService withdrawalService;
    private final RefreshTokenCookie refreshTokenCookie;

    @ApiResponse(responseCode = "200", content = @Content(mediaType = "application/json", schema = @Schema(implementation = MeResponse.class)))
    @GetMapping
    @Operation(summary = "내 정보", description = "로그인한 사용자의 정보와 기준 저장 여부, 약관 동의 여부를 돌려줍니다. 로그인하지 않았으면 401.")
    public MeResponse getMe(@Parameter(hidden = true) @LoginUser Long userId) {
        return userService.getMe(userId);
    }

    @ApiResponse(responseCode = "204", description = "동의 완료")
    @PostMapping("/terms-agreement")
    @Operation(summary = "약관 동의", description = "이용약관과 개인정보 처리방침(둘 다 필수)에 동의한 시각을 기록합니다. "
            + "이미 동의했으면 처음 시각을 그대로 두고 204. 동의 여부는 GET /api/me의 termsAgreed.")
    public ResponseEntity<Void> agreeTerms(@Parameter(hidden = true) @LoginUser Long userId) {
        userService.agreeTerms(userId);
        return ResponseEntity.noContent().build();
    }

    @ApiResponse(responseCode = "400", description = "INVALID_INPUT: 앞뒤 공백을 지운 닉네임이 2~12자가 아님", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class)))
    @ApiResponse(responseCode = "204", description = "변경 완료")
    @PatchMapping("/nickname")
    @Operation(summary = "닉네임 변경", description = "앞뒤 공백을 지운 뒤 2~12자로 바꿉니다. 다른 사람과 같은 닉네임도 됩니다. "
            + "다시 로그인해도 소셜 닉네임으로 덮어쓰지 않습니다.")
    public ResponseEntity<Void> changeNickname(@Parameter(hidden = true) @LoginUser Long userId,
            @Valid @RequestBody NicknameRequest request) {
        userService.changeNickname(userId, request.nickname());
        return ResponseEntity.noContent().build();
    }

    @ApiResponse(responseCode = "204", description = "탈퇴 완료. refresh 쿠키도 만료")
    @DeleteMapping
    @Operation(summary = "회원 탈퇴", description = "로그인한 사용자와 나의 기준, 저장한 기록, refresh 토큰을 바로 지웁니다. "
            + "카카오 사용자는 카카오 연결도 끊습니다(실패해도 탈퇴는 완료). "
            + "되돌릴 수 없습니다. 이미 탈퇴했으면 아무것도 하지 않고 204.")
    public ResponseEntity<Void> withdraw(@Parameter(hidden = true) @LoginUser Long userId) {
        withdrawalService.withdraw(userId);
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, refreshTokenCookie.expire())
                .build();
    }
}
