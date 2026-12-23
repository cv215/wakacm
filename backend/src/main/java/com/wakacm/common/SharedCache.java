package com.wakacm.common;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.lettuce.core.RedisClient;
import io.lettuce.core.api.StatefulRedisConnection;
import jakarta.annotation.PreDestroy;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.HexFormat;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Cache des recherches fréquentes (géocodage, lieux autour d'un point) à deux niveaux :
 * <ol>
 *   <li>en mémoire, dans le serveur : instantané ;</li>
 *   <li>Redis (Render Key Value, Upstash…) si {@code WAKACM_REDIS_URL} est définie : partagé entre les instances et
 *       conservé après un redémarrage, ce qui évite de rappeler les services de cartes.</li>
 * </ol>
 * Redis est un confort : s'il ne répond pas, le cache mémoire prend le relais et Redis est réessayé une minute plus
 * tard. Une recherche ne doit jamais échouer à cause du cache.
 */
@Slf4j
@Component
public class SharedCache {
    private static final Duration RETRY_AFTER = Duration.ofMinutes(1);

    private final ObjectMapper mapper;
    private final Map<String, TtlCache<String, Object>> memory = new ConcurrentHashMap<>();
    private final RedisClient client;
    private StatefulRedisConnection<String, String> connection;
    private volatile long redisDownUntil;

    public SharedCache(ObjectMapper mapper, @Value("${wakacm.redis-url:}") String url) {
        this.mapper = mapper;
        RedisClient created = null;
        if (!url.isBlank()) {
            try {
                created = RedisClient.create(url);
                created.setDefaultTimeout(Duration.ofMillis(500));
                connection = created.connect();
                log.info("Cache Redis actif.");
            } catch (RuntimeException e) {
                log.warn("Redis injoignable au démarrage ({}) : cache en mémoire seulement.", e.getClass().getSimpleName());
                redisDownUntil = System.currentTimeMillis() + RETRY_AFTER.toMillis();
            }
        }
        this.client = created;
    }

    public boolean redisConfigured() {
        return client != null;
    }

    public boolean redisUp() {
        return redis() != null;
    }

    @SuppressWarnings("unchecked")
    public <T> T get(String namespace, String key, Duration ttl, TypeReference<T> type, Supplier<T> loader) {
        TtlCache<String, Object> local = memory.computeIfAbsent(namespace,
                n -> new TtlCache<>(2000, ttl.toMillis()));
        Object known = local.find(key);
        if (known != null) {
            return (T) known;
        }
        String redisKey = "wakacm:" + namespace + ":" + (key.length() > 200 ? sha256(key) : key);
        StatefulRedisConnection<String, String> redis = redis();
        if (redis != null) {
            try {
                String json = redis.sync().get(redisKey);
                if (json != null) {
                    T value = mapper.readValue(json, type);
                    local.put(key, value);
                    return value;
                }
            } catch (Exception e) {
                down(e);
            }
        }
        T value = loader.get();
        if (value != null) {
            local.put(key, value);
            redis = redis();
            if (redis != null) {
                try {
                    redis.sync().setex(redisKey, ttl.toSeconds(), mapper.writeValueAsString(value));
                } catch (Exception e) {
                    down(e);
                }
            }
        }
        return value;
    }

    private synchronized StatefulRedisConnection<String, String> redis() {
        if (client == null || System.currentTimeMillis() < redisDownUntil) {
            return null;
        }
        if (connection == null || !connection.isOpen()) {
            try {
                connection = client.connect();
            } catch (RuntimeException e) {
                down(e);
                return null;
            }
        }
        return connection;
    }

    private void down(Exception e) {
        if (System.currentTimeMillis() >= redisDownUntil) {
            log.warn("Redis indisponible ({}) : cache en mémoire pendant une minute.", e.getClass().getSimpleName());
        }
        redisDownUntil = System.currentTimeMillis() + RETRY_AFTER.toMillis();
    }

    private static String sha256(String text) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    @PreDestroy
    void close() {
        if (connection != null) {
            connection.close();
        }
        if (client != null) {
            client.shutdown();
        }
    }
}
