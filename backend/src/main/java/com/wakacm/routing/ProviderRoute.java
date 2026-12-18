package com.wakacm.routing;

import java.util.List;

/** Itinéraire brut renvoyé par un fournisseur. La ligne est encodée en polyline précision 6. */
public record ProviderRoute(int distanceM, int durationS, String shape, List<RouteStep> steps, boolean toll,
                            boolean highway, boolean ferry) {}
