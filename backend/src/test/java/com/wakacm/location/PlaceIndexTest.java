package com.wakacm.location;

import static org.assertj.core.api.Assertions.assertThat;

import com.wakacm.common.GeoUtils;
import java.io.IOException;
import java.util.Comparator;
import java.util.List;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.core.io.ClassPathResource;

/** Recherches réelles, sur l'annuaire réellement livré : une mise à jour des données ne doit pas les casser. */
class PlaceIndexTest {
    private static final double[] YAOUNDE = {3.866, 11.517};
    private static final double[] DOUALA = {4.050, 9.700};

    private static PlaceIndex index;

    @BeforeAll
    static void load() throws IOException {
        index = new PlaceIndex(new ClassPathResource("places/cameroun.tsv.gz").getInputStream());
    }

    private static Place first(String text, double[] from) {
        List<PlaceIndex.Hit> hits = index.search(text, from[0], from[1], 10);
        assertThat(hits).as(text).isNotEmpty();
        return hits.get(0).place();
    }

    /** Le premier résultat doit être le bon lieu, à 400 m près. */
    @ParameterizedTest
    @CsvSource({
            "borne 10 odza,             3.7877, 11.5274",
            "borne10,                   3.7877, 11.5274",
            "odza borne 12,             3.7735, 11.5381",
            "tradex eleveur de ngousso, 3.9010, 11.5584",
            "Tradex Éleveur,            3.9010, 11.5584",
            "station tradex eleveurs,   3.9010, 11.5584",
            "carrefour éleveur,         3.9006, 11.5576",
            "carefour eleveur,          3.9006, 11.5576",
            "total borne 10,            3.7864, 11.5245",
            "marché central yaoundé,    3.8658, 11.5178",
    })
    void findsPlacesInYaounde(String text, double lat, double lon) {
        assertNear(first(text, YAOUNDE), lat, lon);
    }

    @ParameterizedTest
    @CsvSource({
            "carrefour ndokoti,    4.0438, 9.7432",
            "ndokotti,             4.0438, 9.7432",
            "stade japoma,         4.0048, 9.8243",
            "marché central,       4.0359, 9.7047",
            "tradex pk10,          4.0465, 9.7719",
    })
    void findsPlacesInDouala(String text, double lat, double lon) {
        assertNear(first(text, DOUALA), lat, lon);
    }

    @Test
    void theCrossroadsComesBeforeTheStationNamedAfterIt() {
        assertThat(first("borne 10 odza", YAOUNDE).name()).isEqualTo("Borne 10");
        assertThat(first("tradex éleveur ngousso", YAOUNDE).name()).isEqualTo("Tradex Eleveur");
    }

    @Test
    void aCityIsFoundFromAnywhere() {
        for (String city : List.of("Garoua", "Bafoussam", "Kribi", "Bamenda", "Ngaoundere")) {
            assertThat(first(city, YAOUNDE).type()).as(city).isEqualTo("CITY");
        }
    }

    @Test
    void resultsAppearWhileTyping() {
        assertThat(index.search("ngous", YAOUNDE[0], YAOUNDE[1], 10)).anyMatch(h -> h.place().name().startsWith("Ngousso"));
    }

    @Test
    void unknownNamesReturnNothingRatherThanNoise() {
        assertThat(index.search("xqzwvk", YAOUNDE[0], YAOUNDE[1], 10)).isEmpty();
        assertThat(index.search("entrée xqzwvk", DOUALA[0], DOUALA[1], 10)).as("un mot commun ne suffit pas").isEmpty();
        assertThat(index.search("  ", null, null, 10)).isEmpty();
    }

    @Test
    void nearbyIsSortedByDistance() {
        List<Place> pharmacies = index.around(YAOUNDE[0], YAOUNDE[1], 3000, 30, "PHARMACY"::equals);
        assertThat(pharmacies).hasSizeGreaterThan(5).allMatch(p -> p.distanceM() <= 3000)
                .isSortedAccordingTo(Comparator.comparing(Place::distanceM));
    }

    @Test
    void shopsAreRecognisedByTheirName() {
        assertThat(PlaceIndex.kind("OTHER", "Alimentation Bon Prix")).isEqualTo("SHOP");
        assertThat(PlaceIndex.kind("OTHER", "Quincaillerie Éléphant")).isEqualTo("SHOP");
        assertThat(PlaceIndex.kind("OTHER", "Aliacafé coffee shop")).as("un café n'est pas une boutique").isEqualTo("OTHER");
        assertThat(PlaceIndex.kind("OTHER", "Carrefour Shell")).isEqualTo("OTHER");
        assertThat(PlaceIndex.kind("PHARMACY", "Boutique santé")).as("la catégorie connue reste").isEqualTo("PHARMACY");
        List<Place> shops = index.around(YAOUNDE[0], YAOUNDE[1], 5000, 30, "SHOP"::equals);
        assertThat(shops).isNotEmpty().isSortedAccordingTo(Comparator.comparing(Place::distanceM));
    }

    @Test
    void supermarketsChiefdomsAndCrossroadsCanBeFoundAround() {
        assertThat(PlaceIndex.kind("MARKET", "Santa Lucia", 2)).isEqualTo("SUPERMARKET");
        assertThat(PlaceIndex.kind("MARKET", "Bon Prix", 2)).as("supermarché OpenStreetMap").isEqualTo("SUPERMARKET");
        assertThat(PlaceIndex.kind("MARKET", "Marché Mokolo", 3)).isEqualTo("MARKET");
        assertThat(PlaceIndex.kind("MARKET", "Benakuma local Market", 2)).isEqualTo("MARKET");
        assertThat(PlaceIndex.kind("ADMINISTRATION", "Chefferie Bafou", 2)).isEqualTo("CHIEFDOM");
        assertThat(PlaceIndex.kind("TOURISM", "Bafut Fon's palace", 2)).isEqualTo("CHIEFDOM");
        assertThat(PlaceIndex.kind("NEIGHBORHOOD", "Ancien chefferie", 3)).as("un quartier reste un quartier")
                .isEqualTo("NEIGHBORHOOD");
        for (String category : List.of("SUPERMARKET", "CHIEFDOM", "CROSSROADS", "MARKET")) {
            List<Place> found = index.around(YAOUNDE[0], YAOUNDE[1], 6000, 30, category::equals);
            assertThat(found).as(category).isNotEmpty().isSortedAccordingTo(Comparator.comparing(Place::distanceM));
        }
        assertThat(CameroonPlaces.NEARBY).contains("SHOP", "SUPERMARKET", "CHIEFDOM", "CROSSROADS", "PHARMACY");
    }

    private static void assertNear(Place place, double lat, double lon) {
        assertThat(GeoUtils.distance(place.lat(), place.lon(), lat, lon))
                .as("%s (%s)", place.name(), place.detail()).isLessThan(400);
    }

    @ParameterizedTest
    @CsvSource({"3.9012,11.5413,Ngousso,Yaoundé", "3.8934,11.5093,Bastos,Yaoundé", "3.838,11.485,Biyem-Assi,Yaoundé",
            "3.82,11.515,Mvan,Yaoundé", "4.0751,9.6651,Bonaberi,Douala", "4.083,9.748,Makepe II Bonamoussadi,Douala",
            "5.4778,10.4176,Famla,Bafoussam"})
    void knowsTheNeighborhoodAndTownOfAPoint(double lat, double lon, String neighborhood, String town) {
        assertThat(index.neighborhoods(lat, lon).get(0).name()).isEqualTo(neighborhood);
        assertThat(index.town(lat, lon)).isEqualTo(town);
    }

    @ParameterizedTest
    @CsvSource({"3.975,11.593,Soa", "4.167,11.533,Obala", "4.155,9.24,Buea", "3.8,10.13,Edéa", "3.515,11.503,Mbalmayo"})
    void smallTownsAreNotSwallowedByTheirNeighbors(double lat, double lon, String town) {
        assertThat(index.town(lat, lon)).isEqualTo(town);
    }

    /** Aucun endroit du pays ne laisse une adresse sans quartier ni ville. */
    @ParameterizedTest
    @CsvSource({"5.0,12.5", "2.3,15.5", "12.8,14.5", "6.5,13.0", "4.9,8.9"})
    void everyPointHasAnArea(double lat, double lon) {
        assertThat(index.neighborhoods(lat, lon)).isNotEmpty();
        assertThat(index.town(lat, lon)).isNotBlank();
    }
}
