package com.wakacm.proof;

import static org.assertj.core.api.Assertions.assertThat;

import com.wakacm.proof.kifaa.KifaaSignature;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

/** Même vecteur que le test côté KIFAA : les deux serveurs doivent produire la même signature. */
class KifaaSignatureTest {
    @Test
    void matchesTheSharedReferenceVector() {
        byte[] body = "{\"lat\":4.05}".getBytes(StandardCharsets.UTF_8);
        assertThat(KifaaSignature.sign("0123456789abcdef0123456789abcdef", 1_800_000_000L, "POST",
                "/api/v1/integrations/wakacm/arrivals", body)).isEqualTo("1a572e4ed7162efc46fa3fa2663632cef0623a140b5be9539a57aa0f15d271c0");
    }
}
