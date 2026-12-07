package com.livehere.backend.domain.amenity;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "spring.docker.compose.enabled=false")
@AutoConfigureMockMvc
class AmenitySecurityTest {
    @Autowired
    private MockMvc mvc;

    @Test
    void anonymousCannotQueryAmenities() throws Exception {
        mvc.perform(get("/api/amenities").param("lat", "37").param("lng", "127"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    @WithMockUser
    void authenticatedEmptySelectionDoesNotNeedProviderKey() throws Exception {
        mvc.perform(get("/api/amenities").param("lat", "37").param("lng", "127"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalCount").value(0));
    }
}
