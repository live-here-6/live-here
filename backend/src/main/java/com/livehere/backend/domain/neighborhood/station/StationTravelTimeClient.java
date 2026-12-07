package com.livehere.backend.domain.neighborhood.station;

import java.util.OptionalInt;

/** 역코드 두 개 → 지하철 최소 소요시간(초). 경로가 없으면 empty */
public interface StationTravelTimeClient {

    OptionalInt seconds(String fromCode, String toCode);

    /** 결과를 DB에 캐시해도 되는지. 실제 API 결과만 캐시하고 키 없이 쓰는 추정값은 캐시하지 않는다 */
    boolean cacheable();
}
