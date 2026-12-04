package com.livehere.backend.domain.rent.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.livehere.backend.domain.auth.jwt.JwtProvider;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.domain.user.repository.UserRepository;
import com.livehere.backend.global.common.SeoulDateTimeConverter;
import com.livehere.backend.global.common.enums.Provider;
import java.sql.Date;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestConstructor;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

// 좌표는 지어낸 값 (내비DB 데이터 아님)
@SpringBootTest(properties = "spring.docker.compose.enabled=false")
@AutoConfigureMockMvc
@TestConstructor(autowireMode = TestConstructor.AutowireMode.ALL)
@Transactional
class RentComparisonControllerTest {

    private static final String QUERY = "/api/rent-comparisons?lat=37.0&lng=127.0&buildingType=OFFICETEL"
            + "&deposit=1200&monthlyRent=54";

    private final MockMvc mockMvc;
    private final JwtProvider jwtProvider;
    private final UserRepository userRepository;
    private final JdbcTemplate jdbcTemplate;
    private String token;

    RentComparisonControllerTest(MockMvc mockMvc, JwtProvider jwtProvider, UserRepository userRepository,
            JdbcTemplate jdbcTemplate) {
        this.mockMvc = mockMvc;
        this.jwtProvider = jwtProvider;
        this.userRepository = userRepository;
        this.jdbcTemplate = jdbcTemplate;
    }

    @BeforeEach
    void setUp() {
        User user = userRepository.save(User.builder()
                .nickname("시세비교").provider(Provider.KAKAO).providerUserId("kakao-rent").build());
        token = "Bearer " + jwtProvider.createAccessToken(user.getId());
        long parcel = jdbcTemplate.queryForObject("""
                INSERT INTO parcel_coords (bjd_code, main_no, lat, lng, match_status, source, source_ym, created_at)
                VALUES ('1162010100', 1, 37.0, 127.0, 'MATCHED', 'JUSO_NAVI', '202610', CURRENT_TIMESTAMP) RETURNING id
                """, Long.class);
        LocalDate dealDate = LocalDate.now(SeoulDateTimeConverter.SEOUL_ZONE).minusMonths(1);
        for (int rent : List.of(40, 50, 60, 70, 80)) {
            jdbcTemplate.update("""
                    INSERT INTO rent_deals (source_type, sgg_code, umd_name, jibun, parcel_coord_id, exclusive_area,
                        deal_date, deposit, monthly_rent, contract_type, created_at)
                    VALUES ('OFFICETEL', '11620', '봉천동', '1', ?, 24, ?, 1200, ?, '신규', CURRENT_TIMESTAMP)
                    """, parcel, Date.valueOf(dealDate), rent);
        }
    }

    @Test
    void returnsComparisonWithAddressOnlyDeals() throws Exception {
        mockMvc.perform(get(QUERY + "&exclusiveArea=24").header("Authorization", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dealCount").value(5))
                .andExpect(jsonPath("$.radiusMeters").value(500))
                .andExpect(jsonPath("$.diffRate").value(-9.1))
                .andExpect(jsonPath("$.priceScore").value(98))
                .andExpect(jsonPath("$.deals[0].address").value("서울특별시 관악구 봉천동 1"))
                .andExpect(jsonPath("$.deals[0].contractType").value("NEW"))
                // 보안각서: 거래 좌표를 내보내지 않는다
                .andExpect(jsonPath("$.deals[0].lat").doesNotExist())
                .andExpect(jsonPath("$.deals[0].lng").doesNotExist());
    }

    @Test
    void notEnoughDealsHasNullScore() throws Exception {
        mockMvc.perform(get(QUERY.replace("lat=37.0", "lat=37.1") + "&areaBand=MEDIUM").header("Authorization", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dealCount").value(0))
                .andExpect(jsonPath("$.radiusMeters").value(1000))
                .andExpect(jsonPath("$.priceScore").doesNotExist());
    }

    @Test
    void areaAndBandTogetherIsBadRequest() throws Exception {
        mockMvc.perform(get(QUERY + "&exclusiveArea=24&areaBand=MEDIUM").header("Authorization", token))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_INPUT"));
    }

    @Test
    void negativeDepositIsBadRequest() throws Exception {
        mockMvc.perform(get(QUERY.replace("deposit=1200", "deposit=-1") + "&exclusiveArea=24")
                        .header("Authorization", token))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors[0].field").value("deposit"));
    }

    @Test
    void noTokenIsUnauthorized() throws Exception {
        mockMvc.perform(get(QUERY + "&exclusiveArea=24"))
                .andExpect(status().isUnauthorized());
    }
}
