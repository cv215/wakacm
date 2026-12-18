package com.wakacm.routing;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** Phrases réellement renvoyées par Valhalla pour Douala et Buea. */
class InstructionWordingTest {
    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "Tournez à droite dans Rue de Deido Bassa(N°1.878).|Tournez à droite dans la rue de Deido Bassa.",
            "Tournez à gauche dans Avenue du Géneral de Gaulle (N°1.051).|Tournez à gauche sur l’avenue du Géneral de Gaulle.",
            "Tournez à gauche dans Route Deido Bonanjo (N°1.705).|Tournez à gauche sur la route Deido Bonanjo.",
            "Tournez à droite dans N 8.|Tournez à droite sur la nationale 8.",
            "Entrez dans le rond-point et prenez la deuxième sortie dans Rue Bonajinje(N°1.809).|Au rond-point, prenez la deuxième sortie dans la rue Bonajinje.",
            "Entrez dans Rond-Point de Deido et prenez la deuxième sortie dans N 3.|Au rond-point de Deido, prenez la deuxième sortie sur la nationale 3.",
            "Entrez dans Place de Dakar et prenez la première sortie dans N 3.|Place de Dakar, prenez la première sortie sur la nationale 3.",
            "Entrez dans nouvelle route et prenez la deuxième sortie dans N 3, Nouvelle route.|Au rond-point, prenez la deuxième sortie sur la nationale 3.",
            "Quittez le rond-point pour N8A, Molyko Avenue (D61).|Sortez du rond-point sur la nationale 8 A, Molyko Avenue.",
            "Gardez la gauche pour rester sur N3, nouvelle route.|Gardez la gauche pour rester sur la nationale 3.",
            "Conduisez vers le sud-ouest sur Rue 1.803. Ensuite, dans 70 mètres, Tournez à droite dans Rue X.|Partez vers le sud-ouest dans la rue 1803. Ensuite, dans 70 mètres, tournez à droite dans la rue X.",
            "Quittez le rond-point dans N 3/Boulevard de la Liberté.|Sortez du rond-point sur la nationale 3, Boulevard de la Liberté.",
            "Tournez à gauche dans Boulevard de la République(Rue 1729).|Tournez à gauche sur le boulevard de la République.",
            "Votre destination est sur la gauche.|Votre destination est sur la gauche."})
    void frenchInstructionsReadNaturally(String raw, String expected) {
        assertThat(InstructionWording.rewrite(raw, "fr")).isEqualTo(expected);
    }

    @Test
    void englishKeepsItsWordingWithoutReferences() {
        assertThat(InstructionWording.rewrite("Turn right onto Rue 1.803(N°1.878).", "en"))
                .isEqualTo("Turn right onto Rue 1803.");
        assertThat(InstructionWording.rewrite(null, "fr")).isNull();
    }
}
