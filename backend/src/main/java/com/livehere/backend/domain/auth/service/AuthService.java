package com.livehere.backend.domain.auth.service;

import com.livehere.backend.domain.auth.entity.RefreshToken;
import com.livehere.backend.domain.auth.jwt.JwtProvider;
import com.livehere.backend.domain.auth.repository.RefreshTokenRepository;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.domain.user.repository.UserRepository;
import com.livehere.backend.global.common.SeoulDateTimeConverter;
import com.livehere.backend.global.common.enums.Provider;
import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HexFormat;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AuthService {

    public static final Duration REFRESH_TOKEN_TTL = Duration.ofDays(14);
    private static final int NICKNAME_MAX_LENGTH = 30;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final JwtProvider jwtProvider;
    private final Clock clock;

    /** 소셜 로그인 성공 시 사용자를 찾거나 만들고 refresh 토큰 원문을 돌려준다. */
    @Transactional
    public String login(Provider provider, String providerUserId, String nickname, String email) {
        LocalDateTime now = now();
        User user = userRepository.findByProviderAndProviderUserId(provider, providerUserId)
                .map(found -> {
                    found.recordLogin(now);
                    return found;
                })
                .orElseGet(() -> userRepository.save(User.builder()
                        .nickname(nicknameOrDefault(nickname))
                        .email(email)
                        .provider(provider)
                        .providerUserId(providerUserId)
                        .build()));
        return issueRefreshToken(user);
    }

    /** refresh 토큰을 회전한다. 없거나, 이미 쓰였거나, 만료면 UNAUTHORIZED. */
    // 만료 토큰을 지운 것은 401을 돌려줘도 되돌리지 않는다
    @Transactional(noRollbackFor = BusinessException.class)
    public Tokens refresh(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED);
        }
        String tokenHash = hash(rawRefreshToken);
        RefreshToken saved = refreshTokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new BusinessException(ErrorCode.UNAUTHORIZED));
        if (refreshTokenRepository.deleteByTokenHash(tokenHash) == 0 || saved.isExpired(now())) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED);
        }
        User user = saved.getUser();
        return new Tokens(jwtProvider.createAccessToken(user.getId()), issueRefreshToken(user));
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        if (rawRefreshToken != null && !rawRefreshToken.isBlank()) {
            refreshTokenRepository.deleteByTokenHash(hash(rawRefreshToken));
        }
    }

    private String issueRefreshToken(User user) {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        refreshTokenRepository.save(new RefreshToken(user, hash(raw), now().plus(REFRESH_TOKEN_TTL)));
        return raw;
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock.withZone(SeoulDateTimeConverter.SEOUL_ZONE));
    }

    private static String nicknameOrDefault(String nickname) {
        if (nickname == null || nickname.isBlank()) {
            return "살각러" + (1000 + RANDOM.nextInt(9000));
        }
        String trimmed = nickname.strip();
        return trimmed.length() > NICKNAME_MAX_LENGTH ? trimmed.substring(0, NICKNAME_MAX_LENGTH) : trimmed;
    }

    static String hash(String raw) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    public record Tokens(String accessToken, String refreshToken) {
    }
}
