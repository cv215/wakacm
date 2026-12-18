package com.wakacm.routing;

/**
 * Manœuvre d'un itinéraire.
 *
 * @param kind       famille d'icône : START, LEFT, RIGHT, SLIGHT_LEFT, SLIGHT_RIGHT, SHARP_LEFT, SHARP_RIGHT, UTURN,
 *                   STRAIGHT, ROUNDABOUT, EXIT_ROUNDABOUT, FERRY, ARRIVE
 * @param shapeIndex index du point de la ligne où la manœuvre a lieu
 * @param voice      phrase à prononcer au moment de la manœuvre
 * @param voiceAlert phrase courte à prononcer à l'approche (peut être nulle)
 */
public record RouteStep(String kind, String instruction, int distanceM, int durationS, int shapeIndex, String street,
                        String voice, String voiceAlert) {}
