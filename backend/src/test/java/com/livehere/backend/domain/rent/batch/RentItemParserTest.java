package com.livehere.backend.domain.rent.batch;

import static org.assertj.core.api.Assertions.assertThat;

import com.livehere.backend.domain.rent.batch.NaviDb.ParcelKey;
import com.livehere.backend.domain.rent.batch.NaviDb.RoadKey;
import com.livehere.backend.domain.rent.entity.RentSourceType;
import java.time.LocalDate;
import java.util.Map;
import org.junit.jupiter.api.Test;

class RentItemParserTest {

    @Test
    void parseJibun() {
        assertThat(RentItemParser.parcelKey("B", "859-17")).isEqualTo(new ParcelKey("B", false, 859, 17));
        assertThat(RentItemParser.parcelKey("B", "123")).isEqualTo(new ParcelKey("B", false, 123, 0));
        assertThat(RentItemParser.parcelKey("B", "산12-3")).isEqualTo(new ParcelKey("B", true, 12, 3));
        assertThat(RentItemParser.parcelKey("B", "12-*")).isNull();
        assertThat(RentItemParser.parcelKey("B", null)).isNull();
        assertThat(RentItemParser.parcelKey(null, "123")).isNull();
    }

    @Test
    void parseApartmentItem() {
        var deal = RentItemParser.parse(RentSourceType.APT, "11000", Map.ofEntries(
                Map.entry("umdNm", " 테스트동"), Map.entry("jibun", "10"), Map.entry("aptNm", "테스트아파트"),
                Map.entry("excluUseAr", "84.97"), Map.entry("floor", "-1"), Map.entry("buildYear", ""),
                Map.entry("dealYear", "2026"), Map.entry("dealMonth", "10"), Map.entry("dealDay", "5"),
                Map.entry("deposit", "12,000"), Map.entry("monthlyRent", "0"), Map.entry("contractType", " "),
                Map.entry("roadnmcd", "0000001"), Map.entry("roadnmbonbun", "00005"), Map.entry("roadnmbubun", "")));

        assertThat(deal.umdName()).isEqualTo("테스트동");
        assertThat(deal.buildingName()).isEqualTo("테스트아파트");
        assertThat(deal.exclusiveArea()).isEqualByComparingTo("84.97");
        assertThat(deal.floor()).isEqualTo(-1);
        assertThat(deal.buildYear()).isNull();
        assertThat(deal.dealDate()).isEqualTo(LocalDate.of(2026, 10, 5));
        assertThat(deal.deposit()).isEqualTo(12000);
        assertThat(deal.contractType()).isNull();
        assertThat(deal.roadKey()).isEqualTo(new RoadKey("110000000001", 5, 0));
    }

    @Test
    void rowHouseWithoutRoadFieldsHasNoRoadKey() {
        var deal = RentItemParser.parse(RentSourceType.ROW_HOUSE, "11000", Map.of(
                "umdNm", "테스트동", "mhouseNm", "테스트빌라", "dealYear", "2026", "dealMonth", "10",
                "dealDay", "5", "deposit", "500", "monthlyRent", "45"));

        assertThat(deal.buildingName()).isEqualTo("테스트빌라");
        assertThat(deal.monthlyRent()).isEqualTo(45);
        assertThat(deal.jibun()).isNull();
        assertThat(deal.roadKey()).isNull();
    }
}
