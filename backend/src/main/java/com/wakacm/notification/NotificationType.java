package com.wakacm.notification;

/** Le texte est composé par le frontend dans la langue de l'utilisateur, à partir du type. */
public enum NotificationType {
    REPORT_VALIDATED(Group.REPORTS), REPORT_REJECTED(Group.REPORTS),
    CONTRIBUTION_APPROVED(Group.CONTRIBUTIONS), CONTRIBUTION_REJECTED(Group.CONTRIBUTIONS),
    PHOTO_REJECTED(Group.CONTRIBUTIONS),
    /** Adresse à corriger : envoyée même si les notifications de contributions sont coupées, car elle attend une action. */
    CONTRIBUTION_TO_FIX(Group.ALWAYS),
    TRIP_FINISHED(Group.TRIPS), TRIP_SHARED(Group.TRIPS),
    ACCOUNT_ROLE_CHANGED(Group.ALWAYS),
    /** Nouvelle fonctionnalité disponible : sujet = titre, commentaire = son avantage (langue de la personne). */
    FEATURE_ANNOUNCED(Group.ALWAYS),
    /** Panne de l'application, pour les superadmins uniquement. */
    SYSTEM_ERROR(Group.ALWAYS);

    enum Group { REPORTS, CONTRIBUTIONS, TRIPS, ALWAYS }

    final Group group;

    NotificationType(Group group) {
        this.group = group;
    }
}
