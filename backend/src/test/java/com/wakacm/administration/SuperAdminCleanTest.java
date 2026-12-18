package com.wakacm.administration;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class SuperAdminCleanTest {

    @Test
    void removesSpacesAndQuotesAroundHostValues() {
        assertThat(SuperAdminBootstrap.clean("  \"Motdepasse-2026\" ")).isEqualTo("Motdepasse-2026");
        assertThat(SuperAdminBootstrap.clean("'admin@exemple.cm'")).isEqualTo("admin@exemple.cm");
        assertThat(SuperAdminBootstrap.clean("Sans-Changement-1")).isEqualTo("Sans-Changement-1");
        assertThat(SuperAdminBootstrap.clean(null)).isNull();
    }
}
