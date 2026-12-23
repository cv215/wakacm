package com.wakacm.monitoring;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class ErrorEventServiceTest {
    @Test
    void sameErrorWithVariableNumbersHasTheSameFingerprint() {
        String a = ErrorEventService.fingerprint("SERVER", "java.lang.IllegalStateException", "Trajet 42 introuvable",
                "java.lang.IllegalStateException\n    at com.wakacm.trip.TripService.find(TripService.java:88)");
        String b = ErrorEventService.fingerprint("SERVER", "java.lang.IllegalStateException", "Trajet 977 introuvable",
                "java.lang.IllegalStateException\n    at com.wakacm.trip.TripService.find(TripService.java:88)");
        String other = ErrorEventService.fingerprint("WEB", "java.lang.IllegalStateException", "Trajet 42 introuvable",
                "java.lang.IllegalStateException\n    at com.wakacm.trip.TripService.find(TripService.java:88)");
        assertThat(a).isEqualTo(b).hasSize(64).isNotEqualTo(other);
    }

    @Test
    void stackKeepsTheRootCause() {
        String stack = ErrorEventService.stackOf(new RuntimeException("enveloppe", new IllegalArgumentException("cause réelle")));
        assertThat(stack).contains("RuntimeException: enveloppe").contains("Caused by: java.lang.IllegalArgumentException: cause réelle");
    }
}
