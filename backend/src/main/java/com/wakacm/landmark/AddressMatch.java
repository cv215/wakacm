package com.wakacm.landmark;

import java.util.Collection;
import java.util.List;
import java.util.Set;

/**
 * Rapproche une adresse tapée d'une adresse enregistrée, sans exiger chaque mot : la personne peut ajouter
 * « Cameroun », se tromper d'une lettre, ne pas finir le dernier mot ou nommer un quartier voisin de celui que le GPS a
 * retenu. Il faut pourtant qu'un mot distinctif du nom (« talla » dans « chez Talla ») corresponde : « chez Paul » ne
 * mène pas chez Talla.
 */
public final class AddressMatch {
    /** Mots qui n'aident pas à distinguer une adresse. */
    static final Set<String> IGNORED = Set.of("cameroun", "cameroon", "a", "au", "aux", "de", "du", "des", "la", "le",
            "les", "l", "d", "et", "en", "the", "of", "at");
    /** Mots courants dans les noms : ils comptent, mais ne suffisent pas à reconnaître un lieu. */
    static final Set<String> GENERIC = Set.of("chez", "maison", "boutique", "bar", "restaurant", "quartier", "carrefour",
            "face", "derriere", "pres", "entree", "cote", "rue", "home", "shop", "secteur", "bloc");

    private AddressMatch() {}

    /** Mots utiles d'une recherche. */
    public static List<String> typed(String text) {
        return AddressKey.words(text).stream().filter(w -> !w.isBlank() && !IGNORED.contains(w)).distinct().toList();
    }

    /**
     * @param name mots du nom du lieu (et de ses noms populaires)
     * @param all  tous les mots de l'adresse : nom, quartier, secteur, ville
     * @return nombre de mots tapés retrouvés, ou -1 si le lieu ne correspond pas
     */
    public static int score(List<String> typed, Collection<String> name, Collection<String> all) {
        if (typed.isEmpty()) {
            return -1;
        }
        if (typed.size() == 1) {
            return single(typed.get(0), name, all);
        }
        int matched = 0;
        boolean distinctive = false;
        for (String word : typed) {
            if (all.stream().anyMatch(candidate -> same(word, candidate))) {
                matched++;
                if (!GENERIC.contains(word) && name.stream().anyMatch(candidate -> same(word, candidate))) {
                    distinctive = true;
                }
            }
        }
        return distinctive && matched * 2 >= typed.size() ? matched : -1;
    }

    /**
     * Un seul mot tapé (« talla », « ngousso », « sawa ») : toutes les adresses qui le contiennent, où qu'il soit — nom,
     * quartier, secteur ou ville. Celles qui l'ont dans leur nom passent devant (2), les autres suivent (1). Un mot
     * courant (« chez », « boutique ») ne compte que dans le nom : sinon il ramènerait n'importe quoi.
     */
    private static int single(String word, Collection<String> name, Collection<String> all) {
        if (name.stream().anyMatch(candidate -> same(word, candidate))) {
            return 2;
        }
        return !GENERIC.contains(word) && all.stream().anyMatch(candidate -> same(word, candidate)) ? 1 : -1;
    }

    /**
     * Même mot, début de mot (saisie en cours), ou une seule lettre de différence pour un mot assez long. Un numéro
     * distingue deux lieux (« gaetan1 », « gaetan2 ») : il n'admet aucune faute.
     */
    static boolean same(String typed, String stored) {
        if (stored.equals(typed) || typed.length() >= 2 && stored.startsWith(typed)) {
            return true;
        }
        boolean numbered = typed.chars().anyMatch(Character::isDigit) || stored.chars().anyMatch(Character::isDigit);
        return !numbered && typed.length() >= 5 && Math.abs(typed.length() - stored.length()) <= 1 && distance(typed, stored) <= 1;
    }

    /** Nombre de lettres à changer, ajouter, retirer ou intervertir (« mbarag » et « mbarga » : une). */
    static int distance(String a, String b) {
        int[][] d = new int[a.length() + 1][b.length() + 1];
        for (int i = 0; i <= a.length(); i++) {
            d[i][0] = i;
        }
        for (int j = 0; j <= b.length(); j++) {
            d[0][j] = j;
        }
        for (int i = 1; i <= a.length(); i++) {
            for (int j = 1; j <= b.length(); j++) {
                int change = a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1;
                d[i][j] = Math.min(Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1), d[i - 1][j - 1] + change);
                if (i > 1 && j > 1 && a.charAt(i - 1) == b.charAt(j - 2) && a.charAt(i - 2) == b.charAt(j - 1)) {
                    d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
                }
            }
        }
        return d[a.length()][b.length()];
    }
}
