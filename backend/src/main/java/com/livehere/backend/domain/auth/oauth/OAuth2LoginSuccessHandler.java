package com.livehere.backend.domain.auth.oauth;

import com.livehere.backend.domain.auth.controller.RefreshTokenCookie;
import com.livehere.backend.domain.auth.service.AuthService;
import com.livehere.backend.global.common.enums.Provider;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import java.util.Locale;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.stereotype.Component;

@Component
public class OAuth2LoginSuccessHandler implements AuthenticationSuccessHandler {

    private final AuthService authService;
    private final RefreshTokenCookie refreshTokenCookie;
    private final String callbackUrl;

    public OAuth2LoginSuccessHandler(AuthService authService, RefreshTokenCookie refreshTokenCookie,
            @Value("${app.frontend-url}") String frontendUrl) {
        this.authService = authService;
        this.refreshTokenCookie = refreshTokenCookie;
        this.callbackUrl = frontendUrl + "/auth/callback";
    }

    @Override
    public void onAuthenticationSuccess(HttpServletRequest request, HttpServletResponse response,
            Authentication authentication) throws IOException {
        OAuth2AuthenticationToken token = (OAuth2AuthenticationToken) authentication;
        Provider provider = Provider.valueOf(token.getAuthorizedClientRegistrationId().toUpperCase(Locale.ROOT));
        OAuth2User user = token.getPrincipal();

        String refreshToken = authService.login(provider, user.getName(), nickname(provider, user), email(provider, user));

        // 로그인 시작 때 쓴 세션은 더 필요 없다 (이후 인증은 JWT만 사용)
        HttpSession session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }
        response.addHeader(HttpHeaders.SET_COOKIE, refreshTokenCookie.create(refreshToken));
        response.sendRedirect(callbackUrl);
    }

    private static String nickname(Provider provider, OAuth2User user) {
        if (provider == Provider.KAKAO) {
            Object properties = user.getAttribute("properties");
            return properties instanceof Map<?, ?> map && map.get("nickname") instanceof String s ? s : null;
        }
        return user.getAttribute("name");
    }

    private static String email(Provider provider, OAuth2User user) {
        if (provider == Provider.KAKAO) {
            Object account = user.getAttribute("kakao_account");
            return account instanceof Map<?, ?> map && map.get("email") instanceof String s ? s : null;
        }
        return user.getAttribute("email");
    }
}
