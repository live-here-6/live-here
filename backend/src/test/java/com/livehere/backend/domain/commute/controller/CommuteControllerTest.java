package com.livehere.backend.domain.commute.controller;

import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.livehere.backend.domain.auth.jwt.JwtProvider;
import com.livehere.backend.domain.address.client.KakaoGeoClient;
import com.livehere.backend.domain.commute.client.KakaoTransitClient;
import com.livehere.backend.domain.commute.client.KakaoTransitClient.Properties;
import com.livehere.backend.domain.commute.client.KakaoTransitClient.Route;
import com.livehere.backend.domain.criteria.entity.UserCriteria;
import com.livehere.backend.domain.criteria.repository.UserCriteriaRepository;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.domain.user.repository.UserRepository;
import com.livehere.backend.global.common.enums.AmenityType;
import com.livehere.backend.global.common.enums.BuildingType;
import com.livehere.backend.global.common.enums.Preset;
import com.livehere.backend.global.common.enums.Provider;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

// 좌표와 건물관리번호는 지어낸 값
@SpringBootTest(properties = "spring.docker.compose.enabled=false")
@AutoConfigureMockMvc
@Transactional
class CommuteControllerTest {

    private static final String WORKPLACE = "9".repeat(25);
    private static final String QUERY = "/api/commutes?fromLat=37.5512&fromLng=127.1658";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtProvider jwtProvider;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private UserCriteriaRepository userCriteriaRepository;
    // 실제 카카오를 부르지 않는다
    @MockitoBean
    private KakaoTransitClient kakaoTransitClient;
    @MockitoBean
    private KakaoGeoClient kakaoGeoClient;

    @Test
    void usesWorkplaceAddressFromCriteria() throws Exception {
        User user = user("kakao-commute");
        saveCriteria(user);
        when(kakaoGeoClient.addressToCoord("테스트 도로 1"))
                .thenReturn(Optional.of(new KakaoGeoClient.LatLng(37.5665, 126.978)));
        // 1920초 = 32분, 걷기 없음
        when(kakaoTransitClient.fastest(37.5512, 127.1658, 37.5665, 126.978))
                .thenReturn(Optional.of(new Route(new Properties(1920, 0, 0), List.of())));

        mockMvc.perform(get(QUERY).header("Authorization", token(user)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalMinutes").value(32))
                .andExpect(jsonPath("$.walkMinutes").value(0))
                .andExpect(jsonPath("$.transferCount").value(0))
                .andExpect(jsonPath("$.commuteScore").value(87));
    }

    @Test
    void workplaceNotFoundAnywhereGivesNulls() throws Exception {
        User user = user("kakao-commute-null");
        saveCriteria(user);
        when(kakaoGeoClient.addressToCoord("테스트 도로 1")).thenReturn(Optional.empty());

        mockMvc.perform(get(QUERY).header("Authorization", token(user)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalMinutes").isEmpty())
                .andExpect(jsonPath("$.commuteScore").isEmpty());
    }

    @Test
    void noCriteriaIsNotFound() throws Exception {
        mockMvc.perform(get(QUERY).header("Authorization", token(user("kakao-commute-none"))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CRITERIA_NOT_FOUND"));
    }

    @Test
    void rejectsMissingParam() throws Exception {
        mockMvc.perform(get("/api/commutes?fromLat=37.5").header("Authorization", token(user("kakao-commute-400"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_INPUT"));
    }

    // 1분에 5번까지. 여섯 번째는 카카오를 부르지 않고 429
    @Test
    void sixthCheckInOneMinuteIsTooManyRequests() throws Exception {
        User user = user("kakao-commute-quota");
        saveCriteria(user);
        when(kakaoGeoClient.addressToCoord("테스트 도로 1")).thenReturn(Optional.empty());
        for (int i = 0; i < 5; i++) {
            mockMvc.perform(get(QUERY).header("Authorization", token(user))).andExpect(status().isOk());
        }

        mockMvc.perform(get(QUERY).header("Authorization", token(user)))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("TOO_MANY_REQUESTS"));
        verify(kakaoGeoClient, times(5)).addressToCoord("테스트 도로 1");
    }

    // 기준이 없어 카카오 전에 끝난 요청(404)은 횟수에 넣지 않는다
    @Test
    void clientErrorsDoNotUseQuota() throws Exception {
        User user = user("kakao-commute-refund");
        for (int i = 0; i < 6; i++) {
            mockMvc.perform(get(QUERY).header("Authorization", token(user))).andExpect(status().isNotFound());
        }
    }

    @Test
    void requiresLogin() throws Exception {
        mockMvc.perform(get(QUERY)).andExpect(status().isUnauthorized());
    }

    private User user(String providerUserId) {
        return userRepository.save(User.builder()
                .nickname("출퇴근").provider(Provider.KAKAO).providerUserId(providerUserId).build());
    }

    private void saveCriteria(User user) {
        userCriteriaRepository.save(UserCriteria.builder().user(user).workplaceAddress("테스트 도로 1")
                .workplaceBuildingManagementNo(WORKPLACE)
                .buildingType(BuildingType.VILLA).preset(Preset.CUSTOM)
                .weightPrice((short) 40).weightCommute((short) 35).weightAmenity((short) 25)
                .amenities(List.of(AmenityType.MART)).build());
    }

    private String token(User user) {
        return "Bearer " + jwtProvider.createAccessToken(user.getId());
    }
}
