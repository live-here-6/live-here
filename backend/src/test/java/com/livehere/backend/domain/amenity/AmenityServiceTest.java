package com.livehere.backend.domain.amenity;

import com.livehere.backend.domain.amenity.client.KakaoAmenityClient;
import com.livehere.backend.domain.amenity.service.AmenityService;
import com.livehere.backend.global.common.enums.AmenityType;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class AmenityServiceTest {
    private final KakaoAmenityClient client = mock(KakaoAmenityClient.class);
    private final AmenityService service = new AmenityService(client);

    @ParameterizedTest
    @CsvSource({"615,10,SATISFIED", "677,11,A_BIT_FAR", "923,15,A_BIT_FAR", "985,16,FAR"})
    void statusBoundary(double meters, int minutes, String status) {
        when(client.find(37, 127, AmenityType.GYM)).thenReturn(java.util.Optional.of(new KakaoAmenityClient.Nearby(meters, 0, "체육관", 37.0, 127.0, null, null, null)));
        var result = service.evaluate(37, 127, List.of(AmenityType.GYM));
        assertThat(result.items().getFirst().nearestWalkMinutes()).isEqualTo(minutes);
        assertThat(result.items().getFirst().status().name()).isEqualTo(status);
    }

    @Test
    void rankOrderChangesWeightAndNeverSortsUserChoice() {
        when(client.find(37, 127, AmenityType.GYM)).thenReturn(java.util.Optional.of(new KakaoAmenityClient.Nearby(0.0, 1, "체육관", 37.0, 127.0, null, null, null)));
        when(client.find(37, 127, AmenityType.PARK)).thenReturn(java.util.Optional.of(new KakaoAmenityClient.Nearby(null, 0, null, null, null, null, null, null)));
        var first = service.evaluate(37, 127, List.of(AmenityType.GYM, AmenityType.PARK));
        var second = service.evaluate(37, 127, List.of(AmenityType.PARK, AmenityType.GYM));
        assertThat(first.amenityScore()).isEqualTo(60);
        assertThat(second.amenityScore()).isEqualTo(40);
        assertThat(first.satisfiedCount()).isEqualTo(1);
        assertThat(first.items().getFirst().rank()).isEqualTo(1);
        assertThat(first.items().getFirst().placeName()).isEqualTo("체육관");
        assertThat(first.items().get(1).lat()).isNull();
    }

    @Test
    void looksUpTypesConcurrentlyAndKeepsUserOrder() {
        // 세 종류가 동시에 들어와야 모두 풀린다. 순차 호출이면 첫 호출이 1초 기다린 뒤 false로 실패한다
        var allStarted = new CountDownLatch(3);
        when(client.find(eq(37.0), eq(127.0), any())).thenAnswer(invocation -> {
            allStarted.countDown();
            assertThat(allStarted.await(1, TimeUnit.SECONDS)).isTrue();
            AmenityType type = invocation.getArgument(2);
            return Optional.of(new KakaoAmenityClient.Nearby(100.0, 1, type.name(), 37.0, 127.0, null, null, null));
        });
        var result = service.evaluate(37, 127, List.of(AmenityType.PARK, AmenityType.GYM, AmenityType.MART));
        assertThat(result.items()).extracting(item -> item.placeName()).containsExactly("PARK", "GYM", "MART");
        assertThat(result.items()).extracting(item -> item.rank()).containsExactly(1, 2, 3);
    }

    @Test
    void anyQuotaExceededTypeDropsWholeAmenity() {
        when(client.find(37, 127, AmenityType.GYM)).thenReturn(Optional.of(new KakaoAmenityClient.Nearby(0.0, 1, "체육관", 37.0, 127.0, null, null, null)));
        when(client.find(37, 127, AmenityType.PARK)).thenReturn(Optional.empty());
        var result = service.evaluate(37, 127, List.of(AmenityType.GYM, AmenityType.PARK));
        assertThat(result.amenityScore()).isNull();
        assertThat(result.items()).isNull();
    }

    @Test
    void lookupErrorIsThrownUnwrapped() {
        when(client.find(37, 127, AmenityType.GYM)).thenThrow(new IllegalStateException("시설 검색 응답이 불완전합니다."));
        assertThatThrownBy(() -> service.evaluate(37, 127, List.of(AmenityType.GYM)))
                .isInstanceOf(IllegalStateException.class);
    }
}
