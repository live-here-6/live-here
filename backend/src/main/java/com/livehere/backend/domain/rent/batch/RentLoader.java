package com.livehere.backend.domain.rent.batch;

import com.livehere.backend.domain.rent.batch.NaviDb.LatLng;
import com.livehere.backend.domain.rent.batch.NaviDb.ParcelKey;
import com.livehere.backend.domain.rent.batch.RentItemParser.ParsedDeal;
import com.livehere.backend.domain.rent.client.MolitRentClient;
import com.livehere.backend.domain.rent.entity.ParcelCoord;
import com.livehere.backend.domain.rent.entity.ParcelMatchStatus;
import com.livehere.backend.domain.rent.entity.RentLoadRun;
import com.livehere.backend.domain.rent.entity.RentLoadStatus;
import com.livehere.backend.domain.rent.entity.RentSourceType;
import com.livehere.backend.domain.rent.repository.ParcelCoordRepository;
import com.livehere.backend.domain.rent.repository.RentLoadRunRepository;
import java.sql.Date;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 적재 단위(종류, 구, 월)마다 국토부 거래를 받아 지번 좌표를 붙이고, 그 단위를 지우고 다시 넣는다.
 * 실패한 단위는 FAILED로 남기고 다음 단위를 계속한다. 로그에는 건수만 남기고 좌표는 남기지 않는다.
 */
@Slf4j
@Service
public class RentLoader {

    private static final DateTimeFormatter YM = DateTimeFormatter.ofPattern("yyyyMM");

    private record ParcelRef(Long id, boolean matched) {
    }

    private final MolitRentClient client;
    private final ParcelCoordRepository parcelCoordRepository;
    private final RentLoadRunRepository rentLoadRunRepository;
    private final JdbcTemplate jdbcTemplate;
    private final TransactionTemplate transactionTemplate;

    public RentLoader(MolitRentClient client, ParcelCoordRepository parcelCoordRepository,
            RentLoadRunRepository rentLoadRunRepository, JdbcTemplate jdbcTemplate,
            PlatformTransactionManager transactionManager) {
        this.client = client;
        this.parcelCoordRepository = parcelCoordRepository;
        this.rentLoadRunRepository = rentLoadRunRepository;
        this.jdbcTemplate = jdbcTemplate;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
    }

    public void loadAll(NaviDb navi, String navidbYm, List<String> sggCodes, List<YearMonth> months) {
        Map<ParcelKey, ParcelRef> parcels = new HashMap<>();
        for (ParcelCoord p : parcelCoordRepository.findAll()) {
            parcels.put(new ParcelKey(p.getBjdCode(), p.isMountain(), p.getMainNo(), p.getSubNo()),
                    new ParcelRef(p.getId(), p.getMatchStatus() == ParcelMatchStatus.MATCHED));
        }
        for (String sgg : sggCodes) {
            for (YearMonth ym : months) {
                for (RentSourceType type : RentSourceType.values()) {
                    loadUnit(navi, navidbYm, parcels, type, sgg, ym);
                }
            }
        }
    }

    RentLoadRun loadUnit(NaviDb navi, String navidbYm, Map<ParcelKey, ParcelRef> parcels,
            RentSourceType type, String sgg, YearMonth ym) {
        try {
            List<Map<String, String>> items = client.fetch(type, sgg, ym);
            List<Object[]> rows = new ArrayList<>(items.size());
            int matched = 0;
            for (Map<String, String> item : items) {
                ParsedDeal d = RentItemParser.parse(type, sgg, item);
                String bjdCode = d.umdName().isEmpty() ? null : navi.bjdCode(sgg, d.umdName()).orElse(null);
                ParcelKey key = RentItemParser.parcelKey(bjdCode, d.jibun());
                ParcelRef parcel = key == null ? null
                        : parcels.computeIfAbsent(key, k -> saveParcel(navi, navidbYm, k, d));
                if (parcel != null && parcel.matched()) {
                    matched++;
                }
                rows.add(new Object[] {type.name(), sgg, bjdCode, d.umdName(), d.jibun(),
                        parcel == null ? null : parcel.id(), d.buildingName(), d.exclusiveArea(), d.floor(),
                        d.buildYear(), Date.valueOf(d.dealDate()), d.deposit(), d.monthlyRent(),
                        d.contractType(), d.contractTerm()});
            }
            int matchedCount = matched;
            RentLoadRun run = transactionTemplate.execute(status -> {
                jdbcTemplate.update("""
                        DELETE FROM rent_deals
                        WHERE source_type = ? AND sgg_code = ? AND deal_date >= ? AND deal_date < ?
                        """, type.name(), sgg, Date.valueOf(ym.atDay(1)), Date.valueOf(ym.plusMonths(1).atDay(1)));
                jdbcTemplate.batchUpdate("""
                        INSERT INTO rent_deals (source_type, sgg_code, bjd_code, umd_name, jibun, parcel_coord_id,
                            building_name, exclusive_area, floor, build_year, deal_date, deposit, monthly_rent,
                            contract_type, contract_term, created_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                        """, rows);
                return saveRun(type, sgg, ym, RentLoadStatus.SUCCESS, rows.size(), matchedCount, null);
            });
            log.info("rent load {} {} {}: fetched={} matched={} ({}%)", type, sgg, ym.format(YM), rows.size(),
                    matchedCount, rows.isEmpty() ? 100 : matchedCount * 100 / rows.size());
            return run;
        } catch (RuntimeException e) {
            // 스택트레이스는 남기지 않는다: 원인 예외 메시지에 요청 URL(키)이 섞일 수 있다
            String message = e.getClass().getSimpleName() + ": " + e.getMessage();
            log.warn("rent load {} {} {} FAILED: {}", type, sgg, ym.format(YM), message);
            return transactionTemplate.execute(status -> saveRun(type, sgg, ym, RentLoadStatus.FAILED, 0, 0,
                    message.length() > 500 ? message.substring(0, 500) : message));
        }
    }

    // 지번 좌표가 없으면 도로명(아파트 응답에만 있음)으로 한 번 더 찾는다. 못 찾아도 NOT_FOUND로 저장해 다시 찾지 않는다
    private ParcelRef saveParcel(NaviDb navi, String navidbYm, ParcelKey key, ParsedDeal deal) {
        Optional<LatLng> coord = navi.parcelCoord(key)
                .or(() -> deal.roadKey() == null ? Optional.empty() : navi.roadCoord(deal.roadKey()));
        ParcelCoord saved = parcelCoordRepository.save(ParcelCoord.builder()
                .bjdCode(key.bjdCode()).mountain(key.mountain()).mainNo(key.mainNo()).subNo(key.subNo())
                .lat(coord.map(LatLng::lat).orElse(null)).lng(coord.map(LatLng::lng).orElse(null))
                .sourceYm(navidbYm).build());
        return new ParcelRef(saved.getId(), coord.isPresent());
    }

    private RentLoadRun saveRun(RentSourceType type, String sgg, YearMonth ym, RentLoadStatus status,
            int fetched, int matched, String error) {
        String dealYm = ym.format(YM);
        rentLoadRunRepository.deleteByUnit(type, sgg, dealYm);
        return rentLoadRunRepository.save(RentLoadRun.builder().sourceType(type).sggCode(sgg).dealYm(dealYm)
                .status(status).fetchedCount(fetched).matchedCount(matched).errorMessage(error).build());
    }
}
