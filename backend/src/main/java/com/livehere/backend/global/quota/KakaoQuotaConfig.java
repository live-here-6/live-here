package com.livehere.backend.global.quota;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** 한도 서비스와 인터셉터를 여기서 만든다. 컨트롤러만 띄우는 @WebMvcTest에서도 같이 뜬다 */
@Configuration
public class KakaoQuotaConfig implements WebMvcConfigurer {
    private final KakaoQuotaService quotaService;

    public KakaoQuotaConfig(
            @Value("${app.quota.daily-check:30}") int dailyCheckLimit,
            @Value("${app.quota.check-per-minute:5}") int checkPerMinute,
            @Value("${app.quota.lookup-per-minute:30}") int lookupPerMinute) {
        this.quotaService = new KakaoQuotaService(dailyCheckLimit, checkPerMinute, lookupPerMinute);
    }

    @Bean
    KakaoQuotaService kakaoQuotaService() {
        return quotaService;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new KakaoQuotaInterceptor(quotaService)).addPathPatterns("/api/**");
    }
}
