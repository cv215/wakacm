package com.wakacm.proof.kifaa;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Liaison avec KIFAA (paiement sécurisé) : arrivée du livreur au lieu de livraison.
 *
 * @param apiUrl       API KIFAA, se terminant par /api/v1
 * @param sharedSecret secret partagé avec KIFAA (32 caractères minimum), jamais affiché
 */
@ConfigurationProperties(prefix = "wakacm.kifaa")
public record KifaaLinkProperties(String apiUrl, String sharedSecret, int timeoutSeconds) {

    public KifaaLinkProperties {
        if (timeoutSeconds <= 0) {
            timeoutSeconds = 20;
        }
    }

    public boolean ready() {
        return apiUrl != null && !apiUrl.isBlank() && sharedSecret != null && sharedSecret.length() >= 32;
    }

    @Override
    public String toString() {
        return "KifaaLinkProperties[apiUrl=" + apiUrl + ", sharedSecret=***]";
    }
}
