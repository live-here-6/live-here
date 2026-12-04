package com.livehere.backend.domain.amenity;

import com.livehere.backend.domain.amenity.client.KakaoAmenityClient;
import com.livehere.backend.domain.amenity.service.AmenityService;
import com.livehere.backend.global.common.enums.AmenityType;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class AmenityServiceTest {
    private final KakaoAmenityClient client = mock(KakaoAmenityClient.class);
    private final AmenityService service = new AmenityService(client);

    @ParameterizedTest
    @CsvSource({"615,10,SATISFIED", "677,11,A_BIT_FAR", "923,15,A_BIT_FAR", "985,16,FAR"})
    void statusBoundary(double meters, int minutes, String status) {
        when(client.find(37, 127, AmenityType.GYM)).thenReturn(java.util.Optional.of(new KakaoAmenityClient.Nearby(meters, 0, "체육관", 37.0, 127.0)));
        var result = service.evaluate(37, 127, List.of(AmenityType.GYM));
        assertThat(result.items().getFirst().nearestWalkMinutes()).isEqualTo(minutes);
        assertThat(result.items().getFirst().status().name()).isEqualTo(status);
    }

    @Test
    void rankOrderChangesWeightAndNeverSortsUserChoice() {
        when(client.find(37, 127, AmenityType.GYM)).thenReturn(java.util.Optional.of(new KakaoAmenityClient.Nearby(0.0, 1, "체육관", 37.0, 127.0)));
        when(client.find(37, 127, AmenityType.PARK)).thenReturn(java.util.Optional.of(new KakaoAmenityClient.Nearby(null, 0, null, null, null)));
        var first = service.evaluate(37, 127, List.of(AmenityType.GYM, AmenityType.PARK));
        var second = service.evaluate(37, 127, List.of(AmenityType.PARK, AmenityType.GYM));
        assertThat(first.amenityScore()).isEqualTo(60);
        assertThat(second.amenityScore()).isEqualTo(40);
        assertThat(first.satisfiedCount()).isEqualTo(1);
        assertThat(first.items().getFirst().rank()).isEqualTo(1);
        assertThat(first.items().getFirst().placeName()).isEqualTo("체육관");
        assertThat(first.items().get(1).lat()).isNull();
    }
}
