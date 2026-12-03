package com.livehere.backend.domain.rent.client;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;

class MolitRentClientTest {

    @Test
    void parseItemsAndTotalCount() {
        var page = MolitRentClient.parsePage("""
                <?xml version="1.0" encoding="UTF-8"?>
                <response><header><resultCode>000</resultCode><resultMsg>OK</resultMsg></header>
                <body><items>
                <item><umdNm>테스트동</umdNm><jibun>10</jibun><deposit>1,000</deposit></item>
                <item><umdNm>테스트동</umdNm><jibun></jibun><deposit>500</deposit></item>
                </items><numOfRows>1000</numOfRows><pageNo>1</pageNo><totalCount>2</totalCount></body></response>
                """);

        assertThat(page.totalCount()).isEqualTo(2);
        assertThat(page.items()).hasSize(2);
        assertThat(page.items().get(0)).containsEntry("jibun", "10").containsEntry("deposit", "1,000");
        assertThat(page.items().get(1)).containsEntry("jibun", "");
    }

    @Test
    void rejectErrorResultCode() {
        assertThatThrownBy(() -> MolitRentClient.parsePage("""
                <response><header><resultCode>30</resultCode><resultMsg>SERVICE KEY IS NOT REGISTERED</resultMsg>
                </header></response>
                """))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("30");
    }

    @Test
    void rejectDoctype() {
        assertThatThrownBy(() -> MolitRentClient.parsePage("""
                <?xml version="1.0"?><!DOCTYPE r [<!ENTITY x SYSTEM "file:///etc/passwd">]><r>&x;</r>
                """))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void hideRawAndEncodedKeyInErrorMessage() {
        var client = new MolitRentClient(RestClient.builder(), "ab+c/d==");

        assertThat(client.hideKey("GET https://x?serviceKey=ab%2Bc%2Fd%3D%3D&LAWD_CD=1 and ab+c/d=="))
                .isEqualTo("GET https://x?serviceKey=***&LAWD_CD=1 and ***");
    }
}
