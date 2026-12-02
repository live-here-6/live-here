package com.livehere.backend.domain.auth.jwt;

import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.stereotype.Component;

@Component
public class JwtProvider {

    public static final Duration ACCESS_TOKEN_TTL = Duration.ofMinutes(30);

    private final JwtEncoder encoder;
    private final JwtDecoder decoder;
    private final Clock clock;

    public JwtProvider(@Value("${app.auth.jwt-secret}") String secret, Clock clock) {
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 32) {
            throw new IllegalStateException("app.auth.jwt-secret은 32바이트 이상이어야 해요");
        }
        SecretKey key = new SecretKeySpec(bytes, "HmacSHA256");
        this.encoder = NimbusJwtEncoder.withSecretKey(key).algorithm(MacAlgorithm.HS256).build();
        NimbusJwtDecoder nimbusDecoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        // 기본 시간 검증기(exp, nbf)를 끄고 parseUserId에서 같은 검사를 직접 해 TOKEN_EXPIRED와 UNAUTHORIZED를 나눈다
        nimbusDecoder.setJwtValidator(jwt -> OAuth2TokenValidatorResult.success());
        this.decoder = nimbusDecoder;
        this.clock = clock;
    }

    public String createAccessToken(Long userId) {
        Instant now = clock.instant();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .subject(userId.toString())
                .issuedAt(now)
                .expiresAt(now.plus(ACCESS_TOKEN_TTL))
                .build();
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
    }

    /** 서명이 틀리거나 형식이 잘못되면(exp 없음, nbf 전 포함) UNAUTHORIZED, exp가 지났을 때만 TOKEN_EXPIRED. */
    public Long parseUserId(String token) {
        Jwt jwt;
        try {
            jwt = decoder.decode(token);
        } catch (JwtException e) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED);
        }
        Instant now = clock.instant();
        if (jwt.getExpiresAt() == null || (jwt.getNotBefore() != null && jwt.getNotBefore().isAfter(now))) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED);
        }
        if (!jwt.getExpiresAt().isAfter(now)) {
            throw new BusinessException(ErrorCode.TOKEN_EXPIRED);
        }
        try {
            return Long.valueOf(jwt.getSubject());
        } catch (NumberFormatException e) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED);
        }
    }
}
