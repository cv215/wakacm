package com.wakacm.landmark;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

class AddressMatchTest {
    private static final Set<String> NAME = Set.of("chez", "talla", "laverie", "sawa");
    private static final Set<String> ALL = all("chez talla laverie sawa", "ngousso", "yaounde");

    private static Set<String> all(String... parts) {
        Set<String> words = new HashSet<>();
        for (String part : parts) {
            words.addAll(AddressMatch.typed(part));
        }
        return words;
    }

    private static int score(String text) {
        return AddressMatch.score(AddressMatch.typed(text), NAME, ALL);
    }

    @Test
    void findsTheFullAddressAsShared() {
        assertThat(score("Chez Talla, Laverie Sawa, Ngousso, Yaoundé")).isEqualTo(6);
    }

    @Test
    void toleratesExtraWordsOtherNeighborhoodTyposAndUnfinishedWords() {
        assertThat(score("chez talla laverie sawa ngousso yaoundé cameroun")).isPositive();
        assertThat(score("chez talla essos yaoundé")).isPositive(); // quartier différent de celui du GPS
        assertThat(score("chez tallla")).isPositive(); // une lettre en trop
        assertThat(score("chez tlala")).isPositive(); // deux lettres interverties
        assertThat(score("laverie saw")).isPositive(); // mot pas fini
        assertThat(score("TALLA")).isPositive();
    }

    @Test
    void doesNotLeadToAnotherPlace() {
        assertThat(score("chez paul")).isNegative();
        assertThat(score("ngousso yaoundé")).isNegative(); // un quartier n'est pas cette adresse
        assertThat(score("boulangerie la paix")).isNegative();
    }

    @Test
    void oneWordListsEveryAddressThatContainsIt() {
        assertThat(score("talla")).isEqualTo(2); // dans le nom : en tête
        assertThat(score("sawa")).isEqualTo(2);
        assertThat(score("ngousso")).isEqualTo(1); // le quartier suffit quand on ne tape qu'un mot
        assertThat(score("yaoundé")).isEqualTo(1);
        assertThat(score("ngous")).isEqualTo(1); // mot pas fini
        assertThat(score("chez")).isEqualTo(2); // mot courant, mais présent dans le nom
        assertThat(score("paul")).isNegative();
        assertThat(score("boutique")).isNegative(); // mot courant absent du nom
        assertThat(AddressMatch.score(AddressMatch.typed("secteur"), NAME, all("chez talla", "secteur 2")))
                .isNegative(); // un mot courant hors du nom ramènerait n'importe quoi
    }

    @Test
    void numberedNamesStayDistinctButBothAreFound() {
        Set<String> gaetan1 = Set.of("chez", "gaetan1");
        List<String> typed = AddressMatch.typed("chez gaetan");
        assertThat(AddressMatch.score(typed, gaetan1, gaetan1)).isPositive();
        assertThat(AddressMatch.score(AddressMatch.typed("chez gaetan2"), gaetan1, gaetan1)).isNegative();
    }
}
