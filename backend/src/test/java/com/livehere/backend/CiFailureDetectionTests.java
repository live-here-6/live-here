package com.livehere.backend;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.fail;

class CiFailureDetectionTests {

    @Test
    void intentionalFailureForCiVerification() {
        fail("Intentional failure for issue #5 CI verification; remove after validation");
    }

}
