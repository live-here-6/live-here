package com.livehere.backend.global.quota;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * 카카오 API를 부르는 요청에 붙인다. 로그인한 사람마다 호출 횟수를 세고 넘으면 429로 막는다.
 * 카카오 응답이나 결과는 저장하지 않고 사람별 횟수만 서버 메모리에 둔다
 */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface KakaoQuota {
    Kind value();

    enum Kind {
        /** 대중교통 길찾기(하루 1000번)를 부르는 집 확인. 하루 한도와 분당 한도를 같이 센다 */
        CHECK,
        /** 주소, 시설 검색처럼 한도가 넉넉한 카카오 호출. 분당 한도만 센다 */
        LOOKUP
    }
}
