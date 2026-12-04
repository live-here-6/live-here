package com.livehere.backend.domain.address.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.livehere.backend.domain.address.client.JusoClient;
import com.livehere.backend.domain.address.client.JusoClient.Juso;
import com.livehere.backend.domain.address.client.KakaoGeoClient;
import com.livehere.backend.domain.address.client.KakaoGeoClient.Addresses;
import com.livehere.backend.global.exception.BusinessException;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class AddressCandidateServiceTest {

    private static final String JIBUN = "서울 관악구 봉천동 1522-22";
    private static final String ROAD = "서울특별시 관악구 장군봉3길 33";

    private final KakaoGeoClient kakao = mock(KakaoGeoClient.class);
    private final JusoClient juso = mock(JusoClient.class);
    private final AddressCandidateService service = new AddressCandidateService(kakao, juso);

    @Test
    void returnsAllBuildingsOnPinnedParcel() {
        when(kakao.coordToAddress(37.48, 126.94)).thenReturn(Optional.of(new Addresses(JIBUN, ROAD)));
        when(juso.search(JIBUN)).thenReturn(List.of(
                new Juso("남부순환로206길 26", "봉천동 1522-22", "", "1162010100115220022028572"),
                new Juso("장군봉3길 33", "봉천동 1522-22", "OO빌라", "1162010100115220022028589")));

        assertThat(service.findNear(37.48, 126.94)).containsExactly(
                new AddressCandidate("남부순환로206길 26", "봉천동 1522-22", null, "1162010100115220022028572"),
                new AddressCandidate("장군봉3길 33", "봉천동 1522-22", "OO빌라", "1162010100115220022028589"));
        verify(juso, never()).search(ROAD);
    }

    @Test
    void fallsBackToRoadAddress() {
        when(kakao.coordToAddress(37.48, 126.94)).thenReturn(Optional.of(new Addresses(JIBUN, ROAD)));
        when(juso.search(JIBUN)).thenReturn(List.of());
        when(juso.search(ROAD)).thenReturn(List.of(new Juso("장군봉3길 33", "봉천동 1522-22", "", "1")));

        assertThat(service.findNear(37.48, 126.94)).extracting(AddressCandidate::bdMgtSn).containsExactly("1");
    }

    @Test
    void emptyWhenKakaoHasNoAddress() {
        when(kakao.coordToAddress(37.0, 126.0)).thenReturn(Optional.empty());

        assertThat(service.findNear(37.0, 126.0)).isEmpty();
        verifyNoInteractions(juso);
    }

    @Test
    void rejectsOutOfRangeCoordinate() {
        assertThatThrownBy(() -> service.findNear(91, 127)).isInstanceOf(BusinessException.class);
        verifyNoInteractions(kakao);
    }
}
