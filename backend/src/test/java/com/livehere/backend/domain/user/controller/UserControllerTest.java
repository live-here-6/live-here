package com.livehere.backend.domain.user.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.hamcrest.Matchers.allOf;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.livehere.backend.domain.auth.jwt.JwtProvider;
import com.livehere.backend.domain.auth.oauth.KakaoUnlinkClient;
import com.livehere.backend.domain.criteria.entity.UserCriteria;
import com.livehere.backend.domain.criteria.repository.UserCriteriaRepository;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.domain.user.repository.UserRepository;
import com.livehere.backend.global.common.enums.AmenityType;
import com.livehere.backend.global.common.enums.BuildingType;
import com.livehere.backend.global.common.enums.Preset;
import com.livehere.backend.global.common.enums.Provider;
import jakarta.persistence.EntityManager;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.TestConstructor;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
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
    private final UserCriteriaRepository userCriteriaRepository;
    private final JdbcTemplate jdbcTemplate;
    private final EntityManager entityManager;

    @MockitoBean
    private KakaoUnlinkClient kakaoUnlinkClient;

    UserControllerTest(MockMvc mockMvc, JwtProvider jwtProvider, UserRepository userRepository,
            UserCriteriaRepository userCriteriaRepository, JdbcTemplate jdbcTemplate, EntityManager entityManager) {
        this.mockMvc = mockMvc;
        this.jwtProvider = jwtProvider;
        this.userRepository = userRepository;
        this.userCriteriaRepository = userCriteriaRepository;
        this.jdbcTemplate = jdbcTemplate;
        this.entityManager = entityManager;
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
                .andExpect(jsonPath("$.hasCriteria").value(false))
                .andExpect(jsonPath("$.termsAgreed").value(false));
    }

    @Test
    void agreeTermsKeepsFirstAgreedAt() throws Exception {
        User user = userRepository.save(User.builder()
                .nickname("동의").provider(Provider.KAKAO).providerUserId("kakao-terms").build());
        String token = "Bearer " + jwtProvider.createAccessToken(user.getId());

        mockMvc.perform(post("/api/me/terms-agreement").header("Authorization", token))
                .andExpect(status().isNoContent());
        entityManager.flush();
        Object first = jdbcTemplate.queryForObject(
                "SELECT terms_agreed_at FROM users WHERE id = ?", Object.class, user.getId());
        assertThat(first).isNotNull();

        mockMvc.perform(post("/api/me/terms-agreement").header("Authorization", token))
                .andExpect(status().isNoContent());
        entityManager.flush();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT terms_agreed_at FROM users WHERE id = ?", Object.class, user.getId())).isEqualTo(first);

        mockMvc.perform(get("/api/me").header("Authorization", token))
                .andExpect(jsonPath("$.termsAgreed").value(true));
    }

    @Test
    void changeNicknameStripsAndSaves() throws Exception {
        User user = userRepository.save(User.builder()
                .nickname("카카오닉네임").provider(Provider.KAKAO).providerUserId("kakao-nickname").build());
        String token = "Bearer " + jwtProvider.createAccessToken(user.getId());

        mockMvc.perform(patch("/api/me/nickname").header("Authorization", token)
                        .contentType("application/json").content("{\"nickname\":\"  새 이름  \"}"))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/me").header("Authorization", token))
                .andExpect(jsonPath("$.nickname").value("새 이름"));
    }

    @Test
    void changeNicknameRejectsWrongLength() throws Exception {
        User user = userRepository.save(User.builder()
                .nickname("그대로").provider(Provider.KAKAO).providerUserId("kakao-nickname-bad").build());
        String token = "Bearer " + jwtProvider.createAccessToken(user.getId());

        for (String body : new String[] {"{\"nickname\":\" 가 \"}", "{\"nickname\":\"열세글자가넘는닉네임이에요\"}", "{}"}) {
            mockMvc.perform(patch("/api/me/nickname").header("Authorization", token)
                            .contentType("application/json").content(body))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_INPUT"));
        }
        mockMvc.perform(get("/api/me").header("Authorization", token))
                .andExpect(jsonPath("$.nickname").value("그대로"));
    }

    @Test
    void agreeTermsWithoutTokenIsUnauthorized() throws Exception {
        mockMvc.perform(post("/api/me/terms-agreement"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void hasCriteriaIsTrueAfterSavingCriteria() throws Exception {
        User user = userRepository.save(User.builder()
                .nickname("기준있음").provider(Provider.KAKAO).providerUserId("kakao-criteria").build());
        userCriteriaRepository.save(UserCriteria.builder().user(user).workplaceAddress("테스트 도로 1")
                .workplaceBuildingManagementNo("1".repeat(25))
                .buildingType(BuildingType.VILLA).preset(Preset.CUSTOM)
                .weightPrice((short) 40).weightCommute((short) 35).weightAmenity((short) 25)
                .amenities(List.of(AmenityType.MART)).build());

        mockMvc.perform(get("/api/me").header("Authorization", "Bearer " + jwtProvider.createAccessToken(user.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hasCriteria").value(true));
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

    @Test
    void withdrawDeletesUserAndCriteriaAndExpiresCookie() throws Exception {
        User user = userRepository.save(User.builder()
                .nickname("탈퇴").provider(Provider.KAKAO).providerUserId("kakao-withdraw").build());
        userCriteriaRepository.save(UserCriteria.builder().user(user).workplaceAddress("테스트 도로 1")
                .workplaceBuildingManagementNo("1".repeat(25))
                .buildingType(BuildingType.VILLA).preset(Preset.CUSTOM)
                .weightPrice((short) 40).weightCommute((short) 35).weightAmenity((short) 25)
                .amenities(List.of(AmenityType.MART)).build());
        String token = "Bearer " + jwtProvider.createAccessToken(user.getId());
        // 실제 요청처럼 빈 영속성 컨텍스트에서 지운다
        entityManager.flush();
        entityManager.clear();

        mockMvc.perform(delete("/api/me").header("Authorization", token))
                .andExpect(status().isNoContent())
                .andExpect(header().string("Set-Cookie",
                        allOf(containsString("refresh_token="),
                                containsString("Max-Age=0"))));
        entityManager.flush();

        assertThat(jdbcTemplate.queryForObject("SELECT count(*) FROM users WHERE id = ?", Long.class, user.getId()))
                .isZero();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT count(*) FROM user_criteria WHERE user_id = ?", Long.class, user.getId())).isZero();
        // 남은 access 토큰으로 다시 불러도 오류 없이 204, 내 정보는 401
        mockMvc.perform(delete("/api/me").header("Authorization", token)).andExpect(status().isNoContent());
        mockMvc.perform(get("/api/me").header("Authorization", token)).andExpect(status().isUnauthorized());
    }

    @Test
    void withdrawUnlinksKakaoUser() throws Exception {
        User user = userRepository.save(User.builder()
                .nickname("카카오탈퇴").provider(Provider.KAKAO).providerUserId("kakao-unlink").build());

        mockMvc.perform(delete("/api/me").header("Authorization", "Bearer " + jwtProvider.createAccessToken(user.getId())))
                .andExpect(status().isNoContent());

        verify(kakaoUnlinkClient).unlink("kakao-unlink");
    }

    @Test
    void withdrawDoesNotCallKakaoForGoogleUser() throws Exception {
        User user = userRepository.save(User.builder()
                .nickname("구글탈퇴").provider(Provider.GOOGLE).providerUserId("google-unlink").build());

        mockMvc.perform(delete("/api/me").header("Authorization", "Bearer " + jwtProvider.createAccessToken(user.getId())))
                .andExpect(status().isNoContent());

        assertThat(userRepository.findById(user.getId())).isEmpty();
        verify(kakaoUnlinkClient, never()).unlink(any());
    }

    @Test
    void withdrawWithoutTokenIsUnauthorized() throws Exception {
        mockMvc.perform(delete("/api/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }
}
