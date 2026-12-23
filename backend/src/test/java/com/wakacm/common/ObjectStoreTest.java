package com.wakacm.common;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;

class ObjectStoreTest {
    @Test
    void withoutBucketPhotosStayInTheDatabase() {
        assertThat(new ObjectStore("", "", "auto", "", "").enabled()).isFalse();
    }

    /**
     * Avec un service compatible S3 (ex. docker run -p 9390:9090 -e initialBuckets=wakacm-photos adobe/s3mock ;
     * WAKACM_TEST_S3_ENDPOINT=http://127.0.0.1:9390).
     */
    @Test
    @EnabledIfEnvironmentVariable(named = "WAKACM_TEST_S3_ENDPOINT", matches = "https?://.+")
    void photoIsWrittenReadAndDeleted() {
        ObjectStore store = new ObjectStore("wakacm-photos", System.getenv("WAKACM_TEST_S3_ENDPOINT"), "us-east-1",
                "test", "test");
        byte[] photo = {(byte) 0xFF, (byte) 0xD8, 1, 2, 3, (byte) 0xFF, (byte) 0xD9};
        String name = "test-" + System.nanoTime() + ".jpg";
        store.put(name, photo);
        assertThat(store.get(name)).hasValueSatisfying(bytes -> assertThat(bytes).isEqualTo(photo));
        store.delete(name);
        assertThat(store.get(name)).isEmpty();
    }
}
