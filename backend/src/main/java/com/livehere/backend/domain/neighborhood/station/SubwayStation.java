package com.livehere.backend.domain.neighborhood.station;

/** 지하철역 (공공데이터 좌표). code는 서울교통공사 최단경로 API의 역코드와 같다 */
public record SubwayStation(String code, String name, String lineNames, double lat, double lng) {
}
