package com.wakacm.landmark;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.stream.Stream;

/** Forme comparable d'une adresse : « Laverie SAWA, Ngousso » et « laverie sawa » à Ngousso sont la même. */
public final class AddressKey {
    private AddressKey() {}

    public static String of(String name, String neighborhood, String city) {
        String area = String.join(" ", words(neighborhood));
        String town = String.join(" ", words(city));
        String place = String.join(" ", words(name));
        // Beaucoup de personnes répètent le quartier ou la ville à la fin du nom.
        for (String shorter = ""; !shorter.equals(place); ) {
            shorter = place;
            place = withoutEnd(withoutEnd(place, town), area);
        }
        return place + "|" + area + "|" + town;
    }

    /** « Chez Talla, Ngousso, Yaoundé » devient « Chez Talla » : le quartier et la ville sont ajoutés à part. */
    public static String placeName(String name, String neighborhood, String city) {
        String text = name.trim();
        for (int comma = text.lastIndexOf(','); comma > 0; comma = text.lastIndexOf(',')) {
            List<String> end = words(text.substring(comma + 1));
            if (!end.equals(words(neighborhood)) && !end.equals(words(city)) && !end.equals(List.of(""))) {
                break;
            }
            text = text.substring(0, comma).trim();
        }
        return text;
    }

    /** Mots en minuscules, sans accents ni ponctuation. */
    public static List<String> words(String text) {
        String plain = Normalizer.normalize(text, Normalizer.Form.NFD).replaceAll("\\p{M}+", "")
                .toLowerCase(Locale.ROOT);
        List<String> words = Stream.of(plain.split("[^\\p{L}\\p{N}]+")).filter(w -> !w.isEmpty()).toList();
        return words.isEmpty() ? List.of(plain.trim()) : words;
    }

    private static String withoutEnd(String text, String end) {
        return text.endsWith(" " + end) ? text.substring(0, text.length() - end.length() - 1) : text;
    }
}
