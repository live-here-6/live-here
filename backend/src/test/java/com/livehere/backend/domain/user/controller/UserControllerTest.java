package com.livehere.backend.domain.user.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.livehere.backend.domain.auth.jwt.JwtProvider;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.domain.user.repository.UserRepository;
import com.livehere.backend.global.common.enums.Provider;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.TestConstructor;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest(properties = "spring.docker.compose.enabled=false")
@AutoConfigureMockMvc
@TestConstructor(autowireMode = TestConstructor.AutowireMode.ALL)
@Transactional
class UserControllerTest {

    private final MockMvc mockMvc;
    private final JwtProvider jwtProvider;
    private final UserRepository userRepository;

    UserControllerTest(MockMvc mockMvc, JwtProvider jwtProvider, UserRepository userRepository) {
        this.mockMvc = mockMvc;
        this.jwtProvider = jwtProvider;
        this.userRepository = userRepository;
    }

    @Test
    void returnsMyInfo() throws Exception {
        User user = userRepository.save(User.builder()
                .nickname("집구하는중").provider(Provider.KAKAO).providerUserId("kakao-me").build());

        mockMvc.perform(get("/api/me").header("Authorization", "Bearer " + jwtProvider.createAccessToken(user.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(user.getId()))
                .andExpect(jsonPath("$.nickname").value("집구하는중"))
                .andExpect(jsonPath("$.email").doesNotExist())
                .andExpect(jsonPath("$.provider").value("KAKAO"))
                .andExpect(jsonPath("$.hasCriteria").value(false));
    }

    @Test
    void noTokenIsUnauthorized() throws Exception {
        mockMvc.perform(get("/api/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    void deletedUserIsUnauthorized() throws Exception {
        mockMvc.perform(get("/api/me").header("Authorization", "Bearer " + jwtProvider.createAccessToken(999_999L)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }
}
