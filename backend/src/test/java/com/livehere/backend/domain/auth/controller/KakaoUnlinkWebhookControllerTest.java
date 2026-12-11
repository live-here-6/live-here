package com.livehere.backend.domain.auth.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.domain.user.repository.UserRepository;
import com.livehere.backend.global.common.enums.Provider;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.TestConstructor;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest(properties = {"spring.docker.compose.enabled=false", "app.kakao.admin-key=test-admin-key"})
@AutoConfigureMockMvc
@TestConstructor(autowireMode = TestConstructor.AutowireMode.ALL)
@Transactional
class KakaoUnlinkWebhookControllerTest {

    private final MockMvc mockMvc;
    private final UserRepository userRepository;

    KakaoUnlinkWebhookControllerTest(MockMvc mockMvc, UserRepository userRepository) {
        this.mockMvc = mockMvc;
        this.userRepository = userRepository;
    }

    @Test
    void deletesKakaoUserWhenKakaoCalls() throws Exception {
        User kakao = userRepository.save(User.builder()
                .nickname("카카오").provider(Provider.KAKAO).providerUserId("777").build());
        User google = userRepository.save(User.builder()
                .nickname("구글").provider(Provider.GOOGLE).providerUserId("777").build());

        mockMvc.perform(post("/api/auth/kakao/unlink").header("Authorization", "KakaoAK test-admin-key")
                        .param("app_id", "1").param("user_id", "777").param("referrer_type", "UNLINK_FROM_APPS"))
                .andExpect(status().isOk());

        assertThat(userRepository.findById(kakao.getId())).isEmpty();
        assertThat(userRepository.findById(google.getId())).isPresent();
    }

    @Test
    void unknownUserStillReturnsOk() throws Exception {
        mockMvc.perform(get("/api/auth/kakao/unlink").header("Authorization", "KakaoAK test-admin-key")
                        .param("app_id", "1").param("user_id", "no-such-user").param("referrer_type", "ACCOUNT_DELETE"))
                .andExpect(status().isOk());
    }

    @Test
    void rejectsWrongOrMissingKey() throws Exception {
        User kakao = userRepository.save(User.builder()
                .nickname("카카오").provider(Provider.KAKAO).providerUserId("888").build());

        mockMvc.perform(post("/api/auth/kakao/unlink").header("Authorization", "KakaoAK wrong")
                        .param("user_id", "888"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/auth/kakao/unlink").param("user_id", "888"))
                .andExpect(status().isUnauthorized());

        assertThat(userRepository.findById(kakao.getId())).isPresent();
    }
}
