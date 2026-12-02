package com.livehere.backend.domain.auth.controller;

import com.livehere.backend.domain.auth.service.AuthService;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

@Component
public class RefreshTokenCookie {

    public static final String NAME = "refresh_token";
    // refresh, logout 요청에만 쿠키가 실리도록 경로를 좁힌다
    private static final String PATH = "/api/auth";

    private final boolean secure;

    public RefreshTokenCookie(@Value("${app.auth.cookie-secure}") boolean secure) {
        this.secure = secure;
    }

    public String create(String rawToken) {
        return build(rawToken, AuthService.REFRESH_TOKEN_TTL);
    }

    public String expire() {
        return build("", Duration.ZERO);
    }

    private String build(String value, Duration maxAge) {
        return ResponseCookie.from(NAME, value)
                .httpOnly(true)
                .secure(secure)
                .sameSite("Lax")
                .path(PATH)
                .maxAge(maxAge)
                .build()
                .toString();
    }
}
