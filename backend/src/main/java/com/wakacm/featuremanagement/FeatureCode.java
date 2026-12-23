package com.wakacm.featuremanagement;

import java.util.List;

/**
 * Catalogue fermé des fonctionnalités. Les modules du cahier des charges qui ne sont pas encore livrés y figurent aussi,
 * avec un état de livraison ({@link FeatureDelivery}) qui interdit de les activer tant que leur code n'existe pas
 * (cahier des charges, 11 : « un feature flag ne crée pas une fonctionnalité absente du code »).
 */
public enum FeatureCode {
    VOICE_GUIDANCE, MAP_3D, OFFLINE_MAPS, REPORTS, ROAD_RATINGS, CONTRIBUTIONS, TRIP_SHARING, FAVORITES,
    HISTORY, NEARBY, BUSINESSES, TOURISM, NOTIFICATIONS, LOCATION_PROOF, TAXI,

    // Modules payants (cahier des charges 9, 10, 11) : l'ordre compte, un module ne dépend que de ceux déclarés avant.
    BUSINESS_PORTAL(true),
    SUBSCRIPTIONS(true, BUSINESS_PORTAL),
    PAYMENTS_ORANGE_MONEY(true, SUBSCRIPTIONS),
    PAYMENTS_MTN_MOMO(true, SUBSCRIPTIONS),
    PAYMENTS_CARD(true, SUBSCRIPTIONS),
    BUSINESS_BOOST(true, SUBSCRIPTIONS),
    BUSINESS_ANALYTICS(true, BUSINESS_PORTAL),
    MULTI_LOCATION(true, SUBSCRIPTIONS),
    BUSINESS_NOTIFICATIONS(true, BUSINESS_PORTAL),

    // Évolutions V3.0 (cahier des charges 22) non payantes.
    ROAD_INCIDENTS(false),
    MOBILITY_YANGO(false),
    SOCIAL_SHARING(false);

    private final boolean paid;
    private final List<FeatureCode> requires;

    FeatureCode() {
        this(false);
    }

    FeatureCode(boolean paid, FeatureCode... requires) {
        this.paid = paid;
        this.requires = List.of(requires);
    }

    /** Fonction commerciale : invisible des administrateurs ordinaires et double confirmation à l'activation. */
    public boolean paid() {
        return paid;
    }

    /** Modules qui doivent être actifs pour que celui-ci le soit (par exemple, pas de paiement sans abonnements). */
    public List<FeatureCode> requires() {
        return requires;
    }
}
