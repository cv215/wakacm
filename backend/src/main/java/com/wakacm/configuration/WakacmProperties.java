package com.wakacm.configuration;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "wakacm")
public record WakacmProperties(
        Jwt jwt,
        boolean cookieSecure,
        List<String> corsOrigins,
        String frontendUrl,
        String mailFrom,
        String uploadDir,
        Superadmin superadmin,
        Routing routing,
        Geocoding geocoding,
        Voice voice,
        String userAgent) {

    public record Jwt(String secret, long accessMinutes, long refreshDays) {
        @Override
        public String toString() {
            return "Jwt[secret=***]";
        }
    }

    /** @param reset {@code true} : au démarrage, remet le compte au mot de passe initial (secours, à retirer ensuite) */
    public record Superadmin(String email, String initialPassword, boolean reset) {
        @Override
        public String toString() {
            return "Superadmin[initialPassword=***]";
        }
    }

    public record Routing(String valhallaUrl) {}

    public record Geocoding(String photonUrl) {}

    /** @param url service de synthèse vocale (dossier « voice ») ; vide pour s'en passer */
    public record Voice(String url) {}
}
