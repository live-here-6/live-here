package com.livehere.backend.domain.user.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.livehere.backend.domain.auth.entity.RefreshToken;
import com.livehere.backend.domain.auth.repository.RefreshTokenRepository;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.global.common.SeoulDateTimeConverter;
import com.livehere.backend.global.common.enums.Provider;
import com.livehere.backend.global.config.JpaAuditingConfig;
import jakarta.persistence.EntityManager;
import java.time.LocalDateTime;
import org.junit.jupiter.api.Test;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.context.TestConstructor;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(JpaAuditingConfig.class)
@TestConstructor(autowireMode = TestConstructor.AutowireMode.ALL)
class UserRepositoryTest {

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final EntityManager entityManager;

    UserRepositoryTest(UserRepository userRepository, RefreshTokenRepository refreshTokenRepository,
            EntityManager entityManager) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.entityManager = entityManager;
    }

    @Test
    void saveAndFindByProviderAndProviderUserId() {
        User saved = userRepository.saveAndFlush(user(Provider.KAKAO, "12345"));

        User found = userRepository.findByProviderAndProviderUserId(Provider.KAKAO, "12345").orElseThrow();

        assertThat(found.getId()).isEqualTo(saved.getId());
        assertThat(found.getCreatedAt()).isNotNull();
        assertThat(found.getLastLoginAt()).isNotNull();
        assertThat(userRepository.findByProviderAndProviderUserId(Provider.GOOGLE, "12345")).isEmpty();
    }

    @Test
    void sameProviderUserIdIsAllowedForDifferentProvider() {
        userRepository.saveAndFlush(user(Provider.KAKAO, "same-id"));
        userRepository.saveAndFlush(user(Provider.GOOGLE, "same-id"));

        assertThat(userRepository.count()).isEqualTo(2);
    }

    @Test
    void duplicateProviderAndProviderUserIdIsRejected() {
        userRepository.saveAndFlush(user(Provider.KAKAO, "dup"));

        assertThatThrownBy(() -> userRepository.saveAndFlush(user(Provider.KAKAO, "dup")))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void deleteByLastLoginAtBeforeRemovesOnlyInactiveUsersWithTheirTokens() {
        LocalDateTime now = LocalDateTime.now(SeoulDateTimeConverter.SEOUL_ZONE);
        LocalDateTime cutoff = now.minusYears(1);
        User inactive = user(Provider.KAKAO, "inactive");
        inactive.recordLogin(cutoff.minusDays(1));
        User active = user(Provider.KAKAO, "active");
        active.recordLogin(cutoff.plusDays(1));
        userRepository.saveAndFlush(inactive);
        userRepository.saveAndFlush(active);
        refreshTokenRepository.saveAndFlush(new RefreshToken(inactive, "inactive-token", now.plusDays(14)));
        entityManager.clear();

        int deleted = userRepository.deleteByLastLoginAtBefore(cutoff);

        assertThat(deleted).isEqualTo(1);
        assertThat(userRepository.findAll()).extracting(User::getProviderUserId).containsExactly("active");
        assertThat(refreshTokenRepository.findByTokenHash("inactive-token")).isEmpty();
    }

    @Test
    void findProviderUserIdsReturnsOnlyInactiveUsersOfThatProvider() {
        LocalDateTime cutoff = LocalDateTime.now(SeoulDateTimeConverter.SEOUL_ZONE).minusYears(1);
        User inactiveKakao = user(Provider.KAKAO, "old-kakao");
        inactiveKakao.recordLogin(cutoff.minusDays(1));
        User inactiveGoogle = user(Provider.GOOGLE, "old-google");
        inactiveGoogle.recordLogin(cutoff.minusDays(1));
        User activeKakao = user(Provider.KAKAO, "new-kakao");
        activeKakao.recordLogin(cutoff.plusDays(1));
        userRepository.saveAndFlush(inactiveKakao);
        userRepository.saveAndFlush(inactiveGoogle);
        userRepository.saveAndFlush(activeKakao);

        assertThat(userRepository.findProviderUserIds(Provider.KAKAO, cutoff)).containsExactly("old-kakao");
    }

    private User user(Provider provider, String providerUserId) {
        return User.builder()
                .nickname("살각러1234")
                .provider(provider)
                .providerUserId(providerUserId)
                .build();
    }
}
