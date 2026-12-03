package com.livehere.backend.domain.rent.batch;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import com.livehere.backend.domain.rent.batch.NaviDb.ParcelKey;
import com.livehere.backend.domain.rent.batch.NaviDb.RoadKey;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class NaviDbTest {

    @Test
    void utmkOriginIsProjectionCenter() {
        // EPSG:5179 원점: 북위 38, 동경 127.5 = (1,000,000, 2,000,000)
        var origin = NaviDb.toWgs84(1_000_000, 2_000_000);

        assertThat(origin.lat()).isCloseTo(38.0, within(1e-7));
        assertThat(origin.lng()).isCloseTo(127.5, within(1e-7));
    }

    @Test
    void lookUpParcelRoadAndDong(@TempDir Path dir) throws Exception {
        NaviDb navi = FakeNaviDb.load(dir);

        var complex = navi.parcelCoord(new ParcelKey(FakeNaviDb.BJD, false, 10, 0)).orElseThrow();
        var averaged = NaviDb.toWgs84(1_000_100, 2_000_100);
        assertThat(complex.lat()).isCloseTo(averaged.lat(), within(1e-9));
        assertThat(complex.lng()).isCloseTo(averaged.lng(), within(1e-9));

        assertThat(navi.parcelCoord(new ParcelKey(FakeNaviDb.BJD, false, 11, 0))).isEmpty();
        assertThat(navi.parcelCoord(new ParcelKey(FakeNaviDb.BJD, false, 12, 0))).isEmpty();
        assertThat(navi.parcelCoord(new ParcelKey(FakeNaviDb.BJD, true, 10, 0))).isEmpty();
        assertThat(navi.roadCoord(new RoadKey("110000000001", 5, 0))).isPresent();
        assertThat(navi.bjdCode(FakeNaviDb.SGG, " 테스트동 ")).contains(FakeNaviDb.BJD);
        assertThat(navi.bjdCode(FakeNaviDb.SGG, "없는동")).isEmpty();
        assertThat(navi.sggCodes()).containsExactly(FakeNaviDb.SGG);
    }
}
