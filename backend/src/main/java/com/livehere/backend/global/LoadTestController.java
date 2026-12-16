package com.livehere.backend.global;

import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** k6가 운영 프로필에 평가 요청을 보내지 않도록 실행 전에 확인한다. 기존 인증을 그대로 거친다. */
@Profile("load-test")
@RestController
public class LoadTestController {

    @GetMapping("/api/load-test")
    public String loadTest() {
        return "load-test";
    }
}
