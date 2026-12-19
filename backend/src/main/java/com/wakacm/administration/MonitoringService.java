package com.wakacm.administration;

import com.wakacm.location.GeocodingProvider;
import com.wakacm.notification.MailService;
import com.wakacm.routing.RoutingProvider;
import java.lang.management.ManagementFactory;
import java.util.List;
import java.util.function.BooleanSupplier;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class MonitoringService {
    private final JdbcTemplate jdbc;
    private final RoutingProvider routing;
    private final GeocodingProvider geocoding;
    private final MailService mail;

    public AdminDtos.SystemStatus status() {
        Runtime runtime = Runtime.getRuntime();
        return new AdminDtos.SystemStatus(
                List.of(probe("DATABASE", this::databaseUp), probe("ROUTING", routing::isAvailable),
                        probe("GEOCODING", geocoding::isAvailable)),
                mail.isConfigured(), (runtime.totalMemory() - runtime.freeMemory()) / 1_048_576,
                runtime.maxMemory() / 1_048_576, ManagementFactory.getRuntimeMXBean().getUptime() / 1000);
    }

    private boolean databaseUp() {
        try {
            jdbc.queryForObject("SELECT 1", Integer.class);
            return true;
        } catch (DataAccessException e) {
            return false;
        }
    }

    private AdminDtos.ComponentStatus probe(String name, BooleanSupplier check) {
        long start = System.nanoTime();
        boolean up = check.getAsBoolean();
        return new AdminDtos.ComponentStatus(name, up, (System.nanoTime() - start) / 1_000_000);
    }
}
