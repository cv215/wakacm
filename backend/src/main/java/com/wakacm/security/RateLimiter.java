package com.wakacm.security;

import com.wakacm.exception.BusinessException;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Limitation de débit en mémoire, par fenêtre glissante. Suffisant pour une instance unique ;
 * avec plusieurs instances, chacune applique sa propre limite.
 */
@Component
public class RateLimiter {
    private static final long MAX_WINDOW_MS = Duration.ofHours(1).toMillis();

    private final Map<String, Deque<Long>> hits = new ConcurrentHashMap<>();

    public void check(String bucket, String key, int limit, Duration window) {
        long now = System.currentTimeMillis();
        boolean[] rejected = {false};
        hits.compute(bucket + ':' + key, (k, existing) -> {
            Deque<Long> queue = existing == null ? new ArrayDeque<>() : existing;
            while (!queue.isEmpty() && queue.peekFirst() <= now - window.toMillis()) {
                queue.pollFirst();
            }
            if (queue.size() >= limit) {
                rejected[0] = true;
            } else {
                queue.addLast(now);
            }
            return queue;
        });
        if (rejected[0]) {
            throw new BusinessException(HttpStatus.TOO_MANY_REQUESTS, "TOO_MANY_REQUESTS");
        }
    }

    @Scheduled(fixedDelay = 600_000)
    void purge() {
        long limit = System.currentTimeMillis() - MAX_WINDOW_MS;
        hits.keySet().forEach(key -> hits.computeIfPresent(key,
                (k, queue) -> queue.isEmpty() || queue.peekLast() < limit ? null : queue));
    }
}
