package com.livehere.backend.domain.rent.batch;

import com.livehere.backend.global.common.SeoulDateTimeConverter;
import java.nio.file.Path;
import java.time.YearMonth;
import java.util.List;
import java.util.stream.Stream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * 실거래가 수동 적재. rent-load 프로필로 실행하면 적재 후 앱을 종료한다.
 * 첫 적재는 RENT_LOAD_MONTHS=13 (이번 달 + 12개월), 매달 다시 돌릴 땐 2 (늦게 신고된 거래 반영).
 */
@Component
@Profile("rent-load")
public class RentLoadRunner implements ApplicationRunner {

    private final RentLoader loader;
    private final ConfigurableApplicationContext context;
    private final String navidbDir;
    private final String navidbYm;
    private final int months;
    private final List<String> sggCodes;

    public RentLoadRunner(RentLoader loader, ConfigurableApplicationContext context,
            @Value("${app.rent.navidb-dir}") String navidbDir,
            @Value("${app.rent.navidb-ym}") String navidbYm,
            @Value("${app.rent.load.months}") int months,
            @Value("${app.rent.load.sgg-codes:}") List<String> sggCodes) {
        this.loader = loader;
        this.context = context;
        this.navidbDir = navidbDir;
        this.navidbYm = navidbYm;
        this.months = months;
        this.sggCodes = sggCodes;
    }

    @Override
    public void run(ApplicationArguments args) throws Exception {
        if (!navidbYm.matches("\\d{6}") || months < 1) {
            throw new IllegalStateException("NAVIDB_YM(yyyyMM)과 RENT_LOAD_MONTHS(1 이상)를 확인하세요");
        }
        NaviDb navi = NaviDb.load(Path.of(navidbDir));
        YearMonth now = YearMonth.now(SeoulDateTimeConverter.SEOUL_ZONE);
        List<YearMonth> yms = Stream.iterate(now, ym -> ym.minusMonths(1)).limit(months).toList();
        // 구를 지정하지 않으면 내비DB에 있는 서울 구 전체
        loader.loadAll(navi, navidbYm, sggCodes.isEmpty() ? List.copyOf(navi.sggCodes()) : sggCodes, yms);
        System.exit(SpringApplication.exit(context, () -> 0));
    }
}
