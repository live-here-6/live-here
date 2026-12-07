package com.livehere.backend.domain.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.livehere.backend.domain.auth.jwt.JwtProvider;
import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

class JwtProviderTest {

    private static final String SECRET = "test-secret-test-secret-test-secret-1234";
    private static final Instant NOW = Instant.parse("2026-12-02T00:00:00Z");

    private final JwtProvider provider = at(NOW);

    @Test
    void createdTokenReturnsUserId() {
        assertThat(provider.parseUserId(provider.createAccessToken(42L))).isEqualTo(42L);
    }

    @Test
    void tokenOlderThan30MinutesIsTokenExpired() {
        String token = at(NOW.minusSeconds(30 * 60)).createAccessToken(42L);

        assertThatThrownBy(() -> provider.parseUserId(token))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.TOKEN_EXPIRED);
    }

    @Test
    void tokenSignedWithOtherSecretIsUnauthorized() {
        String forged = new JwtProvider("other-secret-other-secret-other-secret-99", Clock.fixed(NOW, ZoneOffset.UTC))
                .createAccessToken(42L);

        assertThatThrownBy(() -> provider.parseUserId(forged))
                .extracting("errorCode").isEqualTo(ErrorCode.UNAUTHORIZED);
        assertThatThrownBy(() -> provider.parseUserId("not-a-jwt"))
                .extracting("errorCode").isEqualTo(ErrorCode.UNAUTHORIZED);
    }

    @Test
    void tokenWithoutExpIsUnauthorizedNotExpired() {
        String noExp = sign(JwtClaimsSet.builder().subject("42").issuedAt(NOW).build());

        assertThatThrownBy(() -> provider.parseUserId(noExp))
                .extracting("errorCode").isEqualTo(ErrorCode.UNAUTHORIZED);
    }

    @Test
    void tokenBeforeNbfIsUnauthorized() {
        String notYet = sign(JwtClaimsSet.builder().subject("42")
                .notBefore(NOW.plusSeconds(60)).expiresAt(NOW.plusSeconds(600)).build());

        assertThatThrownBy(() -> provider.parseUserId(notYet))
                .extracting("errorCode").isEqualTo(ErrorCode.UNAUTHORIZED);
    }

    @Test
    void shortSecretIsRejectedAtStartup() {
        assertThatThrownBy(() -> new JwtProvider("short", Clock.systemUTC()))
                .isInstanceOf(IllegalStateException.class);
    }

    private static String sign(JwtClaimsSet claims) {
        var key = new SecretKeySpec(SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
        return NimbusJwtEncoder.withSecretKey(key).algorithm(MacAlgorithm.HS256).build()
                .encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
    }

    private static JwtProvider at(Instant instant) {
        return new JwtProvider(SECRET, Clock.fixed(instant, ZoneOffset.UTC));
    }
}
