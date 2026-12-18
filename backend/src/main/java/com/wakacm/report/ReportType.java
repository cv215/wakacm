package com.wakacm.report;

public enum ReportType {
    TRAFFIC_JAM(true), ACCIDENT(true), ROAD_BLOCKED(true), ROADWORKS(true), ROAD_DEGRADED(true),
    ROAD_IMPASSABLE(true), DANGEROUS_INTERSECTION(true), ACCIDENT_PRONE_AREA(true),
    MAP_ERROR(false), WRONG_LOCATION(false);

    private final boolean alert;

    ReportType(boolean alert) {
        this.alert = alert;
    }

    /** Vrai si un signalement validé de ce type devient une alerte visible de tous. */
    public boolean isAlert() {
        return alert;
    }
}
