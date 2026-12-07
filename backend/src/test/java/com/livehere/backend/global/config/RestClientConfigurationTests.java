package com.livehere.backend.global.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.headerDoesNotExist;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.net.http.HttpClient;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.http.client.autoconfigure.HttpClientAutoConfiguration;
import org.springframework.boot.http.client.autoconfigure.imperative.ImperativeHttpClientAutoConfiguration;
import org.springframework.boot.http.converter.autoconfigure.HttpMessageConvertersAutoConfiguration;
import org.springframework.boot.jackson.autoconfigure.JacksonAutoConfiguration;
import org.springframework.boot.restclient.autoconfigure.RestClientAutoConfiguration;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

class RestClientConfigurationTests {

    private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
            .withInitializer(new ConfigDataApplicationContextInitializer())
            .withPropertyValues("spring.profiles.active=ci")
            .withConfiguration(AutoConfigurations.of(JacksonAutoConfiguration.class,
                    HttpMessageConvertersAutoConfiguration.class, HttpClientAutoConfiguration.class,
                    ImperativeHttpClientAutoConfiguration.class, RestClientAutoConfiguration.class));

    @Test
    void appliesDefaultTimeoutsToBuiltClient() {
        contextRunner.run(context -> assertTimeouts(context.getBean(RestClient.Builder.class).build(), 3, 5));
    }

    @Test
    void overridesTimeoutsThroughEnvironmentPlaceholders() {
        contextRunner.withPropertyValues("REST_CLIENT_CONNECT_TIMEOUT=7s", "REST_CLIENT_READ_TIMEOUT=9s")
                .run(context -> assertTimeouts(context.getBean(RestClient.Builder.class).build(), 7, 9));
    }

    @Test
    void sendsAndReadsJsonWithoutSharingBuilderSettings() {
        contextRunner.run(context -> {
            RestClient.Builder first = context.getBean(RestClient.Builder.class)
                    .baseUrl("https://first.example").defaultHeader("X-Private", "test-only");
            RestClient.Builder second = context.getBean(RestClient.Builder.class);
            assertThat(second).isNotSameAs(first);
            MockRestServiceServer server = MockRestServiceServer.bindTo(second).build();
            server.expect(requestTo("https://second.example/items"))
                    .andExpect(method(HttpMethod.POST))
                    .andExpect(headerDoesNotExist("X-Private"))
                    .andExpect(content().json("{\"name\":\"서울\"}"))
                    .andRespond(withSuccess("{\"name\":\"서울\"}", MediaType.APPLICATION_JSON));

            SampleDto result = second.baseUrl("https://second.example").build().post().uri("/items")
                    .contentType(MediaType.APPLICATION_JSON).body(new SampleDto("서울"))
                    .retrieve().body(SampleDto.class);

            assertThat(result).isEqualTo(new SampleDto("서울"));
            server.verify();
        });
    }

    @Test
    void propagatesRemoteErrorsWithoutFallbackValues() {
        contextRunner.run(context -> {
            RestClient.Builder builder = context.getBean(RestClient.Builder.class);
            MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
            RestClient client = builder.baseUrl("https://remote.example").build();
            for (HttpStatus status : new HttpStatus[]{HttpStatus.BAD_REQUEST, HttpStatus.SERVICE_UNAVAILABLE}) {
                server.expect(requestTo("https://remote.example/items")).andRespond(withStatus(status));
                assertThatThrownBy(() -> client.get().uri("/items").retrieve().body(SampleDto.class))
                        .isInstanceOfSatisfying(RestClientResponseException.class,
                                exception -> assertThat(exception.getStatusCode()).isEqualTo(status));
                server.verify();
                server.reset();
            }
        });
    }

    private void assertTimeouts(RestClient client, int connectSeconds, int readSeconds) {
        Object factory = ReflectionTestUtils.getField(client, "clientRequestFactory");
        assertThat(factory).isInstanceOf(JdkClientHttpRequestFactory.class);
        HttpClient httpClient = (HttpClient) ReflectionTestUtils.getField(factory, "httpClient");
        assertThat(httpClient.connectTimeout()).contains(Duration.ofSeconds(connectSeconds));
        assertThat(ReflectionTestUtils.getField(factory, "readTimeout")).isEqualTo(Duration.ofSeconds(readSeconds));
    }

    record SampleDto(String name) {
    }
}
