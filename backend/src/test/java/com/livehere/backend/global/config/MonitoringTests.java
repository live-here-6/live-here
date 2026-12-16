package com.livehere.backend.global.config;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.livehere.backend.domain.auth.jwt.JwtProvider;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = "spring.docker.compose.enabled=false")
@AutoConfigureMockMvc
@ActiveProfiles("prod")
class MonitoringTests {
    @Autowired private MockMvc mvc;
    @Autowired private JwtProvider jwt;

    @Test
    void productionDoesNotExposeLoadTestMarker() throws Exception {
        mvc.perform(get("/api/load-test").header("Authorization", "Bearer " + jwt.createAccessToken(1L)))
                .andExpect(status().isNotFound());
    }

    @Test
    void loginDoesNotGrantRemoteAccessToMetrics() throws Exception {
        String token = "Bearer " + jwt.createAccessToken(1L);
        for (String path : new String[]{"/actuator/health", "/actuator/prometheus"}) {
            mvc.perform(get(path).header("Authorization", token).with(request -> {
                request.setRemoteAddr("192.0.2.1");
                return request;
            })).andExpect(status().isForbidden());
        }
        mvc.perform(get("/actuator/env").header("Authorization", token)).andExpect(status().isForbidden());
    }
}
