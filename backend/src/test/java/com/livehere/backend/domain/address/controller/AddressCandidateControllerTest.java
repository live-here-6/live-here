package com.livehere.backend.domain.address.controller;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.livehere.backend.domain.address.client.JusoClient;
import com.livehere.backend.domain.address.client.KakaoGeoClient;
import com.livehere.backend.domain.auth.jwt.JwtProvider;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.domain.user.repository.UserRepository;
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

@SpringBootTest(properties = "spring.docker.compose.enabled=false")
@AutoConfigureMockMvc
@Transactional
class AddressCandidateControllerTest {

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtProvider jwtProvider;
    @Autowired
    private UserRepository userRepository;
    // 실제 카카오, 행안부를 부르지 않는다
    @MockitoBean
    private KakaoGeoClient kakaoGeoClient;
    @MockitoBean
    private JusoClient jusoClient;

    @Test
    void returnsCandidatesWithoutCoordinates() throws Exception {
        when(kakaoGeoClient.coordToAddress(37.4812, 126.9416))
                .thenReturn(Optional.of(new KakaoGeoClient.Addresses("서울 관악구 봉천동 1522-22", null,
                        new KakaoGeoClient.Parcel("관악구", "봉천동", false, 1522, 22))));
        when(jusoClient.search("서울 관악구 봉천동 1522-22")).thenReturn(List.of(new JusoClient.Juso(
                "서울특별시 관악구 장군봉3길 33 (봉천동)", "서울특별시 관악구 봉천동 1522-22", "",
                "1162010100115220022028589", "관악구", "봉천동", "0", "1522", "22")));
        // 다시 확인할 수 있는 주소만 후보로 준다
        when(kakaoGeoClient.addressToCoord("서울특별시 관악구 장군봉3길 33 (봉천동)"))
                .thenReturn(Optional.of(new KakaoGeoClient.LatLng(37.4812, 126.9416)));

        mockMvc.perform(get("/api/address-candidates?lat=37.4812&lng=126.9416").header("Authorization", token()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].roadAddress").value("서울특별시 관악구 장군봉3길 33 (봉천동)"))
                .andExpect(jsonPath("$[0].jibunAddress").value("서울특별시 관악구 봉천동 1522-22"))
                .andExpect(jsonPath("$[0].buildingName").doesNotExist())
                .andExpect(jsonPath("$[0].bdMgtSn").value("1162010100115220022028589"))
                .andExpect(jsonPath("$[0].lat").doesNotExist());
    }

    @Test
    void rejectsMissingParam() throws Exception {
        mockMvc.perform(get("/api/address-candidates?lat=37.4812").header("Authorization", token()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_INPUT"));
    }

    @Test
    void requiresLogin() throws Exception {
        mockMvc.perform(get("/api/address-candidates?lat=37.4812&lng=126.9416")).andExpect(status().isUnauthorized());
    }

    private String token() {
        User user = userRepository.save(User.builder()
                .nickname("핀주소").provider(Provider.KAKAO).providerUserId("kakao-pin-address").build());
        return "Bearer " + jwtProvider.createAccessToken(user.getId());
    }
}
