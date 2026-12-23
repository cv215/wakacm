package com.wakacm.common;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;

class SharedCacheTest {
    private static final TypeReference<List<String>> LIST = new TypeReference<>() {};

    @Test
    void withoutRedisTheMemoryCacheAvoidsRepeatedCalls() {
        SharedCache cache = new SharedCache(new ObjectMapper(), "");
        AtomicInteger calls = new AtomicInteger();
        for (int i = 0; i < 3; i++) {
            assertThat(cache.get("t", "k", Duration.ofMinutes(1), LIST, () -> List.of("a", String.valueOf(calls.incrementAndGet()))))
                    .containsExactly("a", "1");
        }
        assertThat(calls).hasValue(1);
        assertThat(cache.redisConfigured()).isFalse();
    }

    @Test
    void unreachableRedisNeverBreaksASearch() {
        SharedCache cache = new SharedCache(new ObjectMapper(), "redis://127.0.0.1:1");
        assertThat(cache.get("t", "k", Duration.ofMinutes(1), LIST, () -> List.of("ok"))).containsExactly("ok");
        assertThat(cache.redisUp()).isFalse();
    }

    /** Avec un vrai Redis (ex. docker run -p 6390:6379 redis:7-alpine ; WAKACM_TEST_REDIS_URL=redis://127.0.0.1:6390). */
    @Test
    @EnabledIfEnvironmentVariable(named = "WAKACM_TEST_REDIS_URL", matches = "rediss?://.+")
    void redisSharesResultsBetweenServerInstances() {
        String url = System.getenv("WAKACM_TEST_REDIS_URL");
        String key = "k" + System.nanoTime();
        SharedCache first = new SharedCache(new ObjectMapper(), url);
        assertThat(first.redisUp()).isTrue();
        assertThat(first.get("t", key, Duration.ofMinutes(1), LIST, () -> List.of("depuis", "le", "serveur", "1")))
                .hasSize(4);
        // Une autre instance (ou le serveur après redémarrage) relit Redis au lieu de rappeler le service.
        SharedCache second = new SharedCache(new ObjectMapper(), url);
        AtomicInteger calls = new AtomicInteger();
        assertThat(second.get("t", key, Duration.ofMinutes(1), LIST, () -> {
            calls.incrementAndGet();
            return List.of();
        })).containsExactly("depuis", "le", "serveur", "1");
        assertThat(calls).hasValue(0);
    }
}
