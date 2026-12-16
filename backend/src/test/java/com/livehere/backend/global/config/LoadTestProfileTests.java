package com.livehere.backend.global.config;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.livehere.backend.domain.auth.jwt.JwtProvider;
import com.livehere.backend.domain.criteria.entity.UserCriteria;
import com.livehere.backend.domain.criteria.repository.UserCriteriaRepository;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.domain.user.repository.UserRepository;
import com.livehere.backend.global.common.enums.AmenityType;
import com.livehere.backend.global.common.enums.BuildingType;
import com.livehere.backend.global.common.enums.Preset;
import com.livehere.backend.global.common.enums.Provider;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest(properties = "spring.docker.compose.enabled=false")
@AutoConfigureMockMvc
@ActiveProfiles("load-test")
@Transactional
class LoadTestProfileTests {
    @Autowired private MockMvc mvc;
    @Autowired private JwtProvider jwt;
    @Autowired private UserRepository users;
    @Autowired private UserCriteriaRepository criteria;

    @Test
    void markerRequiresLoginAndEvaluationUsesFixedKakaoResponses() throws Exception {
        var user = users.save(User.builder().nickname("평가").provider(Provider.KAKAO)
                .providerUserId("load-test").build());
        criteria.save(UserCriteria.builder().user(user).workplaceAddress("테스트 회사")
                .workplaceBuildingManagementNo("2".repeat(25)).buildingType(BuildingType.OFFICETEL)
                .preset(Preset.CUSTOM).weightPrice((short) 40).weightCommute((short) 35).weightAmenity((short) 25)
                .amenities(List.of(AmenityType.MART)).build());
        String token = "Bearer " + jwt.createAccessToken(user.getId());
        mvc.perform(get("/api/load-test")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/load-test").header("Authorization", token))
                .andExpect(status().isOk()).andExpect(content().string("load-test"));
        mvc.perform(post("/api/evaluations").header("Authorization", token)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"lat":37.5665,"lng":126.978,"buildingType":"OFFICETEL",
                                 "deposit":1000,"monthlyRent":52,"exclusiveArea":24}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.commute.totalMinutes").value(30))
                .andExpect(jsonPath("$.amenity.items[0].nearestWalkMinutes").value(7))
                .andExpect(jsonPath("$.displayScore").isNumber());
    }
}
