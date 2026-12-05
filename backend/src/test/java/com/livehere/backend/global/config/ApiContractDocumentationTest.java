package com.livehere.backend.global.config;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "spring.docker.compose.enabled=false")
@AutoConfigureMockMvc
@ActiveProfiles("local")
class ApiContractDocumentationTest {
    @Autowired
    private MockMvc mvc;

    @Test
    void documentsImplementedEndpointsAndHidesServerUserId() throws Exception {
        var result = mvc.perform(get("/v3/api-docs")).andExpect(status().isOk())
                .andExpect(jsonPath("$.paths['/api/me'].get.security[0].bearerAuth").isArray())
                .andExpect(jsonPath("$.paths['/api/me'].get.responses['200']").exists())
                .andExpect(jsonPath("$.paths['/api/me/criteria'].put.responses['204']").exists())
                .andExpect(jsonPath("$.paths['/api/auth/logout'].post.responses['204']").exists())
                .andExpect(jsonPath("$.paths['/api/auth/refresh'].post.responses['401']").exists())
                .andExpect(jsonPath("$.paths['/api/auth/refresh'].post.security").doesNotExist())
                .andExpect(jsonPath("$.paths['/api/commutes'].get.responses['404']").exists())
                .andExpect(jsonPath("$.paths['/api/rent-comparisons'].get.responses['200'].content['application/json'].schema").exists())
                .andExpect(jsonPath("$.paths['/api/amenities'].get.parameters[*].name", hasItems("lat", "lng", "types")))
                .andExpect(jsonPath("$.paths['/api/address-candidates'].get.responses['200'].content['application/json'].schema.type").value("array"))
                .andExpect(jsonPath("$..parameters[*].name", not(hasItem("userId"))))
                .andExpect(jsonPath("$.components.schemas.CriteriaRequestWorkplace").exists())
                .andExpect(jsonPath("$.components.schemas.CriteriaResponseWorkplace").exists())
                .andExpect(jsonPath("$.components.schemas.ErrorResponseDto.properties.code").exists())
                .andExpect(jsonPath("$.paths['/api/workplace-candidates'].get.security[0].bearerAuth").isArray())
                .andExpect(jsonPath("$.paths['/api/workplace-candidates'].get.responses['200'].content['application/json'].schema.type").value("array"))
                .andExpect(jsonPath("$.paths['/api/neighborhood-recommendations'].post.security[0].bearerAuth").isArray())
                .andExpect(jsonPath("$.paths['/api/neighborhood-recommendations'].post.requestBody.content['application/json'].schema").exists())
                .andExpect(jsonPath("$.paths['/api/neighborhood-recommendations'].post.responses['200'].content['application/json'].schema").exists())
                .andExpect(jsonPath("$.paths['/api/neighborhood-recommendations'].post.responses['404']").exists())
                .andExpect(jsonPath("$.components.schemas.NeighborhoodRecommendationResponse.properties.candidates").exists())
                .andReturn();
        Files.writeString(Path.of("build", "openapi.json"), result.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }
}
