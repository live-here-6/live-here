package com.livehere.backend.domain.auth.controller;

import com.livehere.backend.domain.auth.jwt.JwtProvider;
import com.livehere.backend.domain.auth.service.AuthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
@Tag(name = "Auth", description = "토큰 재발급, 로그아웃")
public class AuthController {

    private final AuthService authService;
    private final RefreshTokenCookie refreshTokenCookie;

    @PostMapping("/refresh")
    @Operation(summary = "토큰 재발급", description = "refresh 쿠키로 access 토큰을 받고 refresh 토큰을 회전합니다. 실패하면 401 UNAUTHORIZED.")
    public ResponseEntity<TokenResponse> refresh(
            @CookieValue(name = RefreshTokenCookie.NAME, required = false) String refreshToken) {
        AuthService.Tokens tokens = authService.refresh(refreshToken);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, refreshTokenCookie.create(tokens.refreshToken()))
                .body(new TokenResponse(tokens.accessToken(), JwtProvider.ACCESS_TOKEN_TTL.toSeconds()));
    }

    @PostMapping("/logout")
    @Operation(summary = "로그아웃", description = "refresh 토큰을 지우고 쿠키를 만료합니다.")
    public ResponseEntity<Void> logout(
            @CookieValue(name = RefreshTokenCookie.NAME, required = false) String refreshToken) {
        authService.logout(refreshToken);
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, refreshTokenCookie.expire())
                .build();
    }

    public record TokenResponse(String accessToken, long expiresIn) {
    }
}
