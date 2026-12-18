package com.wakacm.routing;

import com.wakacm.common.GeoPoint;
import java.util.List;

/** Fournisseur d'itinéraires. Chaque moyen de transport doit utiliser un profil de calcul distinct. */
public interface RoutingProvider {
    /** @param avoid points bloqués (signalements validés) que l'itinéraire doit contourner */
    List<ProviderRoute> route(GeoPoint from, GeoPoint to, TransportMode mode, String language, List<GeoPoint> avoid);

    boolean isAvailable();
}
