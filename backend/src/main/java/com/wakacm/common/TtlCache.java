package com.wakacm.common;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.Supplier;

/** Petit cache mémoire borné (LRU) avec expiration. */
public class TtlCache<K, V> {
    private record CachedValue<V>(V value, long expiresAt) {}

    private final long ttlMillis;
    private final Map<K, CachedValue<V>> entries;

    public TtlCache(int maxSize, long ttlMillis) {
        this.ttlMillis = ttlMillis;
        this.entries = new LinkedHashMap<>(64, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<K, CachedValue<V>> eldest) {
                return size() > maxSize;
            }
        };
    }

    public V get(K key, Supplier<V> loader) {
        long now = System.currentTimeMillis();
        synchronized (entries) {
            CachedValue<V> entry = entries.get(key);
            if (entry != null && entry.expiresAt() > now) {
                return entry.value();
            }
        }
        V value = loader.get();
        synchronized (entries) {
            entries.put(key, new CachedValue<>(value, now + ttlMillis));
        }
        return value;
    }

    /** Valeur encore valide, sinon {@code null} (une valeur nulle mise en cache se lit aussi comme absente). */
    public V find(K key) {
        synchronized (entries) {
            CachedValue<V> entry = entries.get(key);
            return entry != null && entry.expiresAt() > System.currentTimeMillis() ? entry.value() : null;
        }
    }

    public void put(K key, V value) {
        synchronized (entries) {
            entries.put(key, new CachedValue<>(value, System.currentTimeMillis() + ttlMillis));
        }
    }
}
