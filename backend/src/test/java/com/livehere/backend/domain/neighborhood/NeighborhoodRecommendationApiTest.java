package com.livehere.backend.domain.neighborhood;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.livehere.backend.domain.address.client.KakaoGeoClient;
import com.livehere.backend.domain.amenity.dto.AmenityResponse;
import com.livehere.backend.domain.amenity.service.AmenityService;
import com.livehere.backend.domain.auth.jwt.JwtProvider;
import com.livehere.backend.domain.criteria.entity.UserCriteria;
import com.livehere.backend.domain.criteria.repository.UserCriteriaRepository;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.domain.user.repository.UserRepository;
import com.livehere.backend.global.common.enums.AmenityType;
import com.livehere.backend.global.common.enums.BuildingType;
import com.livehere.backend.global.common.enums.Preset;
import com.livehere.backend.global.common.enums.Provider;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

// 좌표, 동, 건물관리번호는 지어낸 값 (내비DB 데이터 아님). 역간 시간은 키가 없어 직선거리 추정값을 쓴다
@SpringBootTest(properties = {"spring.docker.compose.enabled=false", "app.seoul-metro.api-key="})
@AutoConfigureMockMvc
@Transactional
class NeighborhoodRecommendationApiTest {
    private static final String HOME_BD = "1162010100" + "0".repeat(15);
    private static final String WORK_BD = "1168010100" + "1".repeat(15);
    // 봉천동 근처 집, 보증금 0 월세 70 (빌라 24㎡)
    private static final String REQUEST = """
            {"lat":37.4790,"lng":126.9410,"bdMgtSn":"%s","buildingType":"VILLA","deposit":0,
             "monthlyRent":70,"exclusiveArea":24}
            """.formatted(HOME_BD);

    @Autowired private MockMvc mvc;
    @Autowired private JwtProvider jwt;
    @Autowired private UserRepository users;
    @Autowired private UserCriteriaRepository criteria;
    @Autowired private JdbcTemplate jdbc;
    @MockitoBean private AmenityService amenity;
    @MockitoBean private KakaoGeoClient kakaoGeo;
    private String token;
    private int nextMainNo = 1;

    @BeforeEach
    void setUp() {
        User user = users.save(User.builder().nickname("동네").provider(Provider.KAKAO)
                .providerUserId("neighborhood-test").build());
        token = "Bearer " + jwt.createAccessToken(user.getId());
        criteria.save(UserCriteria.builder().user(user).workplaceAddress("강남 회사")
                .workplaceBuildingManagementNo(WORK_BD).buildingType(BuildingType.VILLA)
                .preset(Preset.BALANCED).weightPrice((short) 40).weightCommute((short) 35).weightAmenity((short) 25)
                .amenities(List.of(AmenityType.MART)).build());
        // 집은 봉천역 근처, 회사는 강남역 근처
        center(HOME_BD, 37.4790, 126.9410);
        center(WORK_BD, 37.4985, 127.0280);
        when(amenity.evaluate(anyDouble(), anyDouble(), anyList())).thenReturn(new AmenityResponse(60, 1, 1, List.of()));
        when(kakaoGeo.addressToCoord(anyString())).thenReturn(Optional.of(new KakaoGeoClient.LatLng(37.49, 127.01)));
    }

    @Test
    void recommendsCheaperDongCloserToWorkWithoutCoordinates() throws Exception {
        // 지금 동(봉천동): 보통 가격 60 → 지금 70은 16.7% 비쌈
        deals("1162010100", "봉천동", 37.4800, 126.9420, 60);
        // 서초동 쪽(강남역에서 가까움, 집에서 약 2.6km): 보통 가격 55
        deals("1165010800", "서초동", 37.4880, 126.9680, 55);
        // 반경 밖(약 4.5km)
        deals("1168010100", "역삼동", 37.5000, 126.9850, 40);

        String body = mvc.perform(post("/api/neighborhood-recommendations").header("Authorization", token)
                        .contentType(MediaType.APPLICATION_JSON).content(REQUEST))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.comparedCount").value(1))
                .andExpect(jsonPath("$.current.priceScore").isNumber())
                .andExpect(jsonPath("$.current.commuteMinutes").isNumber())
                .andExpect(jsonPath("$.candidates[0].dongName").value("서초동"))
                .andExpect(jsonPath("$.candidates[0].sggName").value("서초구"))
                .andExpect(jsonPath("$.candidates[0].dealCount").value(5))
                .andExpect(jsonPath("$.candidates[0].priceScore").value(100))
                .andReturn().getResponse().getContentAsString();

        assertThat(body).doesNotContain("lat").doesNotContain("lng").doesNotContain("37.48");
    }

    @Test
    void emptyListWhenNothingIsTenPointsBetter() throws Exception {
        deals("1162010100", "봉천동", 37.4800, 126.9420, 70);
        deals("1162010200", "신림동", 37.4840, 126.9300, 90);

        mvc.perform(post("/api/neighborhood-recommendations").header("Authorization", token)
                        .contentType(MediaType.APPLICATION_JSON).content(REQUEST))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.comparedCount").value(1))
                .andExpect(jsonPath("$.candidates").isEmpty());
    }

    @Test
    void invalidInputIs400BeforeKakao() throws Exception {
        mvc.perform(post("/api/neighborhood-recommendations").header("Authorization", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"lat\":37.5,\"lng\":127.0,\"buildingType\":\"VILLA\",\"deposit\":0,\"monthlyRent\":50}"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(amenity, kakaoGeo);
    }

    @Test
    void resultScoreOutOfRangeIs400() throws Exception {
        mvc.perform(post("/api/neighborhood-recommendations").param("resultScore", "101")
                        .header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content(REQUEST))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(amenity, kakaoGeo);
    }

    @Test
    void customWeightsMustBeAllThreeAndSumTo100() throws Exception {
        for (String[] params : List.of(new String[] {"60", "25", null}, new String[] {"60", "25", "10"})) {
            var call = post("/api/neighborhood-recommendations").param("priceWeight", params[0])
                    .param("commuteWeight", params[1]);
            if (params[2] != null) call = call.param("amenityWeight", params[2]);
            mvc.perform(call.header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content(REQUEST))
                    .andExpect(status().isBadRequest());
        }
        verifyNoInteractions(amenity, kakaoGeo);
    }

    @Test
    void customWeightsAreUsedAndReturned() throws Exception {
        deals("1162010100", "봉천동", 37.4800, 126.9420, 60);
        mvc.perform(post("/api/neighborhood-recommendations").param("priceWeight", "60").param("commuteWeight", "25")
                        .param("amenityWeight", "15")
                        .header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content(REQUEST))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.weights.price").value(60))
                .andExpect(jsonPath("$.weights.amenity").value(15));
    }

    @Test
    void loginRequired() throws Exception {
        mvc.perform(post("/api/neighborhood-recommendations").contentType(MediaType.APPLICATION_JSON).content(REQUEST))
                .andExpect(status().isUnauthorized());
    }

    private void center(String bdMgtSn, double lat, double lng) {
        jdbc.update("INSERT INTO building_centers (bd_mgt_sn, lat, lng, source_ym, created_at) "
                + "VALUES (?, ?, ?, '202610', CURRENT_TIMESTAMP)", bdMgtSn, lat, lng);
    }

    private void deals(String bjd, String dong, double lat, double lng, int monthlyRent) {
        long parcel = jdbc.queryForObject("""
                INSERT INTO parcel_coords (bjd_code, main_no, lat, lng, match_status, source, source_ym, created_at)
                VALUES (?, ?, ?, ?, 'MATCHED', 'JUSO_NAVI', '202610', CURRENT_TIMESTAMP) RETURNING id
                """, Long.class, bjd, nextMainNo++, lat, lng);
        for (int i = 0; i < 5; i++) {
            jdbc.update("""
                    INSERT INTO rent_deals (source_type, sgg_code, umd_name, jibun, parcel_coord_id, exclusive_area,
                        deal_date, deposit, monthly_rent, created_at)
                    VALUES ('ROW_HOUSE', ?, ?, '1-0', ?, ?, ?, 0, ?, CURRENT_TIMESTAMP)
                    """, bjd.substring(0, 5), dong, parcel, new BigDecimal("24.00"),
                    java.sql.Date.valueOf(LocalDate.now().minusMonths(1)), monthlyRent);
        }
    }
}
