package com.livehere.backend.domain.user.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.global.common.enums.Provider;
import com.livehere.backend.global.config.JpaAuditingConfig;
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

    UserRepositoryTest(UserRepository userRepository) {
        this.userRepository = userRepository;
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

    private User user(Provider provider, String providerUserId) {
        return User.builder()
                .nickname("살각러1234")
                .provider(provider)
                .providerUserId(providerUserId)
                .build();
    }
}
