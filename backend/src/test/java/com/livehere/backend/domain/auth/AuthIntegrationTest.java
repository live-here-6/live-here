package com.livehere.backend.domain.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.allOf;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.livehere.backend.domain.auth.controller.RefreshTokenCookie;
import com.livehere.backend.domain.auth.jwt.JwtProvider;
import com.livehere.backend.domain.auth.oauth.OAuth2LoginSuccessHandler;
import com.livehere.backend.domain.auth.repository.RefreshTokenRepository;
import com.livehere.backend.domain.auth.resolver.LoginUser;
import com.livehere.backend.domain.auth.service.AuthService;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.domain.user.repository.UserRepository;
import com.livehere.backend.global.common.enums.Provider;
import jakarta.persistence.EntityManager;
import jakarta.servlet.http.Cookie;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.user.DefaultOAuth2User;
import org.springframework.test.context.TestConstructor;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@SpringBootTest(properties = "spring.docker.compose.enabled=false")
@AutoConfigureMockMvc
@Import(AuthIntegrationTest.MeTestController.class)
@TestConstructor(autowireMode = TestConstructor.AutowireMode.ALL)
@Transactional
class AuthIntegrationTest {

    private final MockMvc mockMvc;
    private final AuthService authService;
    private final JwtProvider jwtProvider;
    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final OAuth2LoginSuccessHandler successHandler;
    private final JdbcTemplate jdbcTemplate;
    private final String jwtSecret;
    private final EntityManager entityManager;

    AuthIntegrationTest(MockMvc mockMvc, AuthService authService, JwtProvider jwtProvider,
            UserRepository userRepository, RefreshTokenRepository refreshTokenRepository,
            OAuth2LoginSuccessHandler successHandler, JdbcTemplate jdbcTemplate,
            @Value("${app.auth.jwt-secret}") String jwtSecret, EntityManager entityManager) {
        this.mockMvc = mockMvc;
        this.authService = authService;
        this.jwtProvider = jwtProvider;
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.successHandler = successHandler;
        this.jdbcTemplate = jdbcTemplate;
        this.jwtSecret = jwtSecret;
        this.entityManager = entityManager;
    }

    @Test
    void publicPathsNeedNoToken() throws Exception {
        mockMvc.perform(get("/api/health")).andExpect(status().isOk());
        mockMvc.perform(get("/oauth2/authorization/kakao"))
                .andExpect(status().is3xxRedirection())
                .andExpect(header().string("Location", startsWith("https://kauth.kakao.com/oauth/authorize")));
        mockMvc.perform(get("/oauth2/authorization/google"))
                .andExpect(status().is3xxRedirection())
                .andExpect(header().string("Location", startsWith("https://accounts.google.com/")));
    }

    @Test
    void protectedPathWithoutOrWithBadTokenIsUnauthorized() throws Exception {
        mockMvc.perform(get("/test/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mockMvc.perform(get("/test/me").header("Authorization", "Bearer garbage"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    void expiredAccessTokenIsTokenExpired() throws Exception {
        String expired = new JwtProvider(jwtSecret, Clock.fixed(Instant.now().minusSeconds(3600), ZoneOffset.UTC))
                .createAccessToken(1L);

        mockMvc.perform(get("/test/me").header("Authorization", "Bearer " + expired))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("TOKEN_EXPIRED"))
                .andExpect(jsonPath("$.message").value("로그인이 만료됐어요. 다시 시도해 주세요."));
    }

    @Test
    void validAccessTokenInjectsLoginUserId() throws Exception {
        mockMvc.perform(get("/test/me").header("Authorization", "Bearer " + jwtProvider.createAccessToken(7L)))
                .andExpect(status().isOk())
                .andExpect(content().string("7"));
    }

    @Test
    void refreshRotatesTokenAndOldTokenStopsWorking() throws Exception {
        String oldToken = authService.login(Provider.KAKAO, "kakao-1", "집구하는중", null);

        String newCookie = mockMvc.perform(post("/api/auth/refresh").cookie(refreshCookie(oldToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isString())
                .andExpect(jsonPath("$.expiresIn").value(1800))
                .andExpect(header().string("Set-Cookie", allOf(
                        startsWith(RefreshTokenCookie.NAME + "="), containsString("HttpOnly"),
                        containsString("Path=/api/auth"), containsString("SameSite=Lax"))))
                .andReturn().getResponse().getHeader("Set-Cookie");

        mockMvc.perform(post("/api/auth/refresh").cookie(refreshCookie(oldToken)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        String newToken = newCookie.substring(RefreshTokenCookie.NAME.length() + 1, newCookie.indexOf(';'));
        mockMvc.perform(post("/api/auth/refresh").cookie(refreshCookie(newToken)))
                .andExpect(status().isOk());
    }

    @Test
    void expiredRefreshTokenIsUnauthorizedAndDeleted() throws Exception {
        String token = authService.login(Provider.KAKAO, "kakao-4", "만료", null);
        jdbcTemplate.update("UPDATE refresh_tokens SET expires_at = now() - interval '1 minute'");
        entityManager.clear(); // 테스트 트랜잭션에 남은 엔티티 대신 DB 값을 읽게 한다

        mockMvc.perform(post("/api/auth/refresh").cookie(refreshCookie(token)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        assertThat(jdbcTemplate.queryForObject("SELECT count(*) FROM refresh_tokens", Long.class)).isZero();
    }

    @Test
    void refreshWithoutCookieIsUnauthorized() throws Exception {
        mockMvc.perform(post("/api/auth/refresh"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    void logoutDeletesTokenAndExpiresCookie() throws Exception {
        String token = authService.login(Provider.GOOGLE, "google-1", "구글러", "a@example.com");

        mockMvc.perform(post("/api/auth/logout").cookie(refreshCookie(token)))
                .andExpect(status().isNoContent())
                .andExpect(header().string("Set-Cookie", containsString("Max-Age=0")));
        mockMvc.perform(post("/api/auth/refresh").cookie(refreshCookie(token)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void loginReusesUserAndFillsDefaultNickname() {
        authService.login(Provider.KAKAO, "kakao-2", null, null);
        authService.login(Provider.KAKAO, "kakao-2", "바뀐이름", null);

        User user = userRepository.findByProviderAndProviderUserId(Provider.KAKAO, "kakao-2").orElseThrow();
        assertThat(userRepository.count()).isEqualTo(1);
        assertThat(user.getNickname()).matches("살각러\\d{4}");
        assertThat(refreshTokenRepository.count()).isEqualTo(2);
    }

    @Test
    void deletingUserDeletesRefreshTokens() {
        authService.login(Provider.KAKAO, "kakao-3", "탈퇴할사람", null);
        Long userId = userRepository.findByProviderAndProviderUserId(Provider.KAKAO, "kakao-3").orElseThrow().getId();

        jdbcTemplate.update("DELETE FROM users WHERE id = ?", userId);

        assertThat(jdbcTemplate.queryForObject(
                "SELECT count(*) FROM refresh_tokens WHERE user_id = ?", Long.class, userId)).isZero();
    }

    @Test
    void kakaoLoginSuccessSetsCookieAndRedirectsToFrontend() throws Exception {
        var kakaoUser = new DefaultOAuth2User(List.of(), Map.of(
                "id", 12345L,
                "properties", Map.of("nickname", "카카오유저")), "id");
        var authentication = new OAuth2AuthenticationToken(kakaoUser, List.of(), "kakao");
        MockHttpServletResponse response = new MockHttpServletResponse();

        successHandler.onAuthenticationSuccess(new MockHttpServletRequest(), response, authentication);

        assertThat(response.getRedirectedUrl()).isEqualTo("http://localhost:5173/auth/callback");
        assertThat(response.getHeader("Set-Cookie")).startsWith(RefreshTokenCookie.NAME + "=");
        User user = userRepository.findByProviderAndProviderUserId(Provider.KAKAO, "12345").orElseThrow();
        assertThat(user.getNickname()).isEqualTo("카카오유저");
    }

    private static Cookie refreshCookie(String token) {
        return new Cookie(RefreshTokenCookie.NAME, token);
    }

    @RestController
    static class MeTestController {

        @GetMapping("/test/me")
        Long me(@LoginUser Long userId) {
            return userId;
        }
    }
}
