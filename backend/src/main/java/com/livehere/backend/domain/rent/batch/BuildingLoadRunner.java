package com.livehere.backend.domain.rent.batch;

import java.nio.file.Path;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/** 내비DB 건물 좌표 수동 적재. building-load 프로필로 실행하면 적재 후 앱을 종료한다. 내비DB를 새로 받을 때마다 돌린다. */
@Component
@Profile("building-load")
public class BuildingLoadRunner implements ApplicationRunner {

    private final BuildingCenterLoader loader;
    private final ConfigurableApplicationContext context;
    private final String navidbDir;
    private final String navidbYm;

    public BuildingLoadRunner(BuildingCenterLoader loader, ConfigurableApplicationContext context,
            @Value("${app.rent.navidb-dir}") String navidbDir,
            @Value("${app.rent.navidb-ym}") String navidbYm) {
        this.loader = loader;
        this.context = context;
        this.navidbDir = navidbDir;
        this.navidbYm = navidbYm;
    }

    @Override
    public void run(ApplicationArguments args) throws Exception {
        if (!navidbYm.matches("\\d{6}")) {
            throw new IllegalStateException("NAVIDB_YM(yyyyMM)을 확인하세요");
        }
        loader.load(NaviDb.load(Path.of(navidbDir)), navidbYm);
        System.exit(SpringApplication.exit(context, () -> 0));
    }
}
