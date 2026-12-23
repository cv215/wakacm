package com.wakacm.featuremanagement;

/**
 * Avancement d'un module, distinct de son activation (cahier des charges, 11.0).
 * Seul un module {@link #APPROVED} peut être activé pour tous ; {@link #READY_FOR_REVIEW} peut être essayé en interne.
 */
public enum FeatureDelivery {
    NOT_STARTED, IN_DEVELOPMENT, READY_FOR_REVIEW, APPROVED, CHANGES_REQUIRED, REJECTED;

    /** Le code du module est livré : il peut tourner, au moins en test interne. */
    public boolean delivered() {
        return this == READY_FOR_REVIEW || this == APPROVED;
    }
}
