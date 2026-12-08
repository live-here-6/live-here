package com.livehere.backend.domain.address.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.livehere.backend.domain.address.client.JusoClient;
import com.livehere.backend.domain.address.client.JusoClient.Juso;
import com.livehere.backend.domain.address.client.KakaoGeoClient;
import com.livehere.backend.domain.address.client.KakaoGeoClient.Addresses;
import com.livehere.backend.domain.address.client.KakaoGeoClient.Parcel;
import com.livehere.backend.global.exception.BusinessException;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class AddressCandidateServiceTest {

    private static final String JIBUN = "서울 관악구 봉천동 1522-22";
    private static final String ROAD = "서울특별시 관악구 장군봉3길 33";
    private static final Addresses PIN = new Addresses(JIBUN, ROAD, new Parcel("관악구", "봉천동", false, 1522, 22));

    private final KakaoGeoClient kakao = mock(KakaoGeoClient.class);
    private final JusoClient juso = mock(JusoClient.class);
    private final AddressCandidateService service = new AddressCandidateService(kakao, juso);

    @BeforeEach
    void allAddressesLocatable() {
        when(kakao.addressToCoord(anyString())).thenReturn(Optional.of(new KakaoGeoClient.LatLng(37.48, 126.94)));
    }

    @Test
    void returnsAllBuildingsOnPinnedParcel() {
        when(kakao.coordToAddress(37.48, 126.94)).thenReturn(Optional.of(PIN));
        when(juso.search(JIBUN)).thenReturn(List.of(
                juso("남부순환로206길 26", "", "1162010100115220022028572", "관악구", "봉천동", "0", "1522", "22"),
                juso("장군봉3길 33", "OO빌라", "1162010100115220022028589", "관악구", "봉천동", "0", "1522", "22")));

        assertThat(service.findNear(37.48, 126.94)).containsExactly(
                new AddressCandidate("남부순환로206길 26", "jibun", null, "1162010100115220022028572"),
                new AddressCandidate("장군봉3길 33", "jibun", "OO빌라", "1162010100115220022028589"));
        verify(juso, never()).search(ROAD);
    }

    @Test
    void dropsCandidatesOnOtherParcels() {
        when(kakao.coordToAddress(37.48, 126.94)).thenReturn(Optional.of(PIN));
        when(juso.search(JIBUN)).thenReturn(List.of(
                juso("같은 필지", "", "same", "관악구", "봉천동", "0", "1522", "22"),
                juso("부번 다름", "", "sub", "관악구", "봉천동", "0", "1522", "220"),
                juso("본번 다름", "", "main", "관악구", "봉천동", "0", "1523", "22"),
                juso("산 지번", "", "mountain", "관악구", "봉천동", "1", "1522", "22"),
                juso("다른 동", "", "dong", "관악구", "신림동", "0", "1522", "22"),
                juso("다른 구", "", "sgg", "강남구", "봉천동", "0", "1522", "22")));

        assertThat(service.findNear(37.48, 126.94)).extracting(AddressCandidate::bdMgtSn).containsExactly("same");
    }

    @Test
    void dropsAddressesKakaoCannotLocateSoSavedHomeCanBeRechecked() {
        // 역 안 시설: 카카오가 지하 통로 도로명 주소를 못 찾아 저장하면 다시 확인이 항상 실패한다
        String passage = "서울특별시 마포구 망원역지하1층통로 23 (서교동)";
        when(kakao.coordToAddress(37.48, 126.94)).thenReturn(Optional.of(PIN));
        when(juso.search(JIBUN)).thenReturn(List.of(
                juso(passage, "안내센터", "passage1", "관악구", "봉천동", "0", "1522", "22"),
                juso(passage, "상가", "passage2", "관악구", "봉천동", "0", "1522", "22"),
                juso("장군봉3길 33", "OO빌라", "villa", "관악구", "봉천동", "0", "1522", "22")));
        when(kakao.addressToCoord(passage)).thenReturn(Optional.empty());

        assertThat(service.findNear(37.48, 126.94)).extracting(AddressCandidate::bdMgtSn).containsExactly("villa");
        verify(kakao, times(1)).addressToCoord(passage);
    }

    @Test
    void fallsBackToRoadAddressWhenJibunResultsAreAllUnlocatable() {
        // 지번으로 같은 필지를 찾았지만 모두 카카오가 못 찾는 주소면 도로명 검색 결과를 쓴다
        String passage = "서울특별시 마포구 망원역지하1층통로 23 (서교동)";
        when(kakao.coordToAddress(37.48, 126.94)).thenReturn(Optional.of(PIN));
        when(juso.search(JIBUN)).thenReturn(List.of(
                juso(passage, "안내센터", "passage", "관악구", "봉천동", "0", "1522", "22")));
        when(juso.search(ROAD)).thenReturn(List.of(
                juso("장군봉3길 33", "OO빌라", "villa", "관악구", "봉천동", "0", "1522", "22")));
        when(kakao.addressToCoord(passage)).thenReturn(Optional.empty());

        assertThat(service.findNear(37.48, 126.94)).extracting(AddressCandidate::bdMgtSn).containsExactly("villa");
    }

    @Test
    void fallsBackToRoadAddressWhenNoSameParcelByJibun() {
        when(kakao.coordToAddress(37.48, 126.94)).thenReturn(Optional.of(PIN));
        when(juso.search(JIBUN)).thenReturn(List.of(juso("본번 다름", "", "main", "관악구", "봉천동", "0", "1523", "22")));
        when(juso.search(ROAD)).thenReturn(List.of(juso("장군봉3길 33", "", "1", "관악구", "봉천동", "0", "1522", "22")));

        assertThat(service.findNear(37.48, 126.94)).extracting(AddressCandidate::bdMgtSn).containsExactly("1");
    }

    @Test
    void mountainParcelWithoutSubNumberMatches() {
        when(kakao.coordToAddress(37.48, 126.94)).thenReturn(Optional.of(
                new Addresses("서울 관악구 봉천동 산1", null, new Parcel("관악구", "봉천동", true, 1, 0))));
        when(juso.search("서울 관악구 봉천동 산1")).thenReturn(List.of(juso("산 1", "", "m", "관악구", "봉천동", "1", "1", "0")));

        assertThat(service.findNear(37.48, 126.94)).extracting(AddressCandidate::bdMgtSn).containsExactly("m");
    }

    @Test
    void searchesParcelsAroundWhenPinIsOnRoadParcel() {
        // 골목 필지(구의동 229-47처럼 도로명 주소 없음)에는 건물이 없어 둘레 필지의 건물을 준다
        Addresses alley = new Addresses("서울 관악구 봉천동 1522-1", null, new Parcel("관악구", "봉천동", false, 1522, 1));
        when(kakao.coordToAddress(anyDouble(), anyDouble())).thenReturn(Optional.of(PIN));
        when(kakao.coordToAddress(37.48, 126.94)).thenReturn(Optional.of(alley));
        when(juso.search(JIBUN)).thenReturn(List.of(
                juso("장군봉3길 33", "OO빌라", "villa", "관악구", "봉천동", "0", "1522", "22")));

        assertThat(service.findNear(37.48, 126.94)).extracting(AddressCandidate::bdMgtSn).containsExactly("villa");
        // 8방향이 모두 같은 필지라 행안부는 한 번만 부른다
        verify(juso, times(1)).search(JIBUN);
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

    private static Juso juso(String road, String bdNm, String bdMgtSn, String sgg, String emd, String mtYn,
            String main, String sub) {
        return new Juso(road, "jibun", bdNm, bdMgtSn, sgg, emd, mtYn, main, sub);
    }
}
