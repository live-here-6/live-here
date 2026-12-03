package com.livehere.backend.domain.rent.batch;

import com.livehere.backend.domain.rent.batch.NaviDb.ParcelKey;
import com.livehere.backend.domain.rent.batch.NaviDb.RoadKey;
import com.livehere.backend.domain.rent.entity.RentSourceType;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** 국토부 응답 item → 저장할 값. 지번이 없거나 형식이 이상하면 좌표 없이 저장한다. */
final class RentItemParser {

    private static final Pattern JIBUN = Pattern.compile("(산\\s*)?(\\d+)(?:-(\\d+))?");

    record ParsedDeal(String umdName, String jibun, String buildingName, BigDecimal exclusiveArea,
            Integer floor, Integer buildYear, LocalDate dealDate, int deposit, int monthlyRent,
            String contractType, String contractTerm, RoadKey roadKey) {
    }

    private RentItemParser() {
    }

    static ParsedDeal parse(RentSourceType type, String sggCode, Map<String, String> item) {
        String nameTag = switch (type) {
            case APT -> "aptNm";
            case OFFICETEL -> "offiNm";
            case ROW_HOUSE -> "mhouseNm";
        };
        String roadCode = blankToNull(item.get("roadnmcd"));
        Integer roadMain = toInteger(item.get("roadnmbonbun"));
        RoadKey roadKey = roadCode == null || roadMain == null ? null
                : new RoadKey(sggCode + roadCode, roadMain, orZero(toInteger(item.get("roadnmbubun"))));
        return new ParsedDeal(
                item.getOrDefault("umdNm", "").trim(),
                blankToNull(item.get("jibun")),
                blankToNull(item.get(nameTag)),
                blankToNull(item.get("excluUseAr")) == null ? null : new BigDecimal(item.get("excluUseAr").trim()),
                toInteger(item.get("floor")),
                toInteger(item.get("buildYear")),
                LocalDate.of(toInteger(item.get("dealYear")), toInteger(item.get("dealMonth")),
                        toInteger(item.get("dealDay"))),
                orZero(toInteger(item.get("deposit"))),
                orZero(toInteger(item.get("monthlyRent"))),
                blankToNull(item.get("contractType")),
                blankToNull(item.get("contractTerm")),
                roadKey);
    }

    /** "123-4" → 본번 123, 부번 4 / "123" → 부번 0 / "산12-3" → 산. 그 외는 null. */
    static ParcelKey parcelKey(String bjdCode, String jibun) {
        if (bjdCode == null || jibun == null) {
            return null;
        }
        Matcher m = JIBUN.matcher(jibun.trim());
        if (!m.matches()) {
            return null;
        }
        return new ParcelKey(bjdCode, m.group(1) != null, Integer.parseInt(m.group(2)),
                m.group(3) == null ? 0 : Integer.parseInt(m.group(3)));
    }

    // 금액은 "1,000"처럼 콤마가 붙어 온다
    private static Integer toInteger(String value) {
        String v = blankToNull(value);
        return v == null ? null : Integer.valueOf(v.replace(",", ""));
    }

    private static int orZero(Integer value) {
        return value == null ? 0 : value;
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
