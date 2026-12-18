package com.wakacm.routing;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.MatchResult;
import java.util.regex.Pattern;

/**
 * Reformule les instructions de Valhalla, qui juxtapose ses phrases et les noms bruts d'OpenStreetMap
 * (« Tournez à droite dans N 3, Rue X(N°1.878). »). Le résultat se lit et se prononce naturellement.
 */
final class InstructionWording {
    /** Références administratives entre parenthèses : « (N°1.878) », « (D61) ». */
    private static final Pattern REFERENCE = Pattern.compile("\\s*\\((?:(?:N°|Rue )?\\s*[\\d.]+|[A-Z]{1,2}\\s?\\d+[A-Z]?)\\)");
    /** « Rue 1.803 » est un numéro de rue, pas un nombre décimal. */
    private static final Pattern STREET_NUMBER = Pattern.compile("(?i)\\b(rue|street) (\\d)\\.(\\d{3})\\b");
    private static final Pattern UNNAMED_ROAD = Pattern.compile("(?i), nouvelle route(?=[.,]|$)");
    private static final Pattern LEADING_CAPITAL = Pattern.compile("(?<=, )(Tournez|Entrez|Prenez|Serrez|Gardez|Continuez"
            + "|Quittez|Votre|Vous|Au rond|Turn|Enter|Take|Bear|Keep|Continue|Your|You)");

    private static final String PREPOSITION = "(?<= )(?:dans|sur|pour|vers) ";
    private static final Pattern FRENCH_ROAD = Pattern.compile(PREPOSITION + "(?:la |le |l['’])?([ANPRD]) ?(\\d+)([A-Z]?)\\b");
    private static final Pattern FRENCH_STREET = Pattern.compile(PREPOSITION + "(Rue|Ruelle|Impasse|Allée|Avenue|Boulevard"
            + "|Route|Place|Chemin|Pont|Carrefour|Rond-Point)\\b");
    private static final Map<String, String> FRENCH_ARTICLES = Map.ofEntries(Map.entry("Rue", "dans la rue"),
            Map.entry("Ruelle", "dans la ruelle"), Map.entry("Impasse", "dans l’impasse"),
            Map.entry("Allée", "dans l’allée"), Map.entry("Avenue", "sur l’avenue"),
            Map.entry("Boulevard", "sur le boulevard"), Map.entry("Route", "sur la route"),
            Map.entry("Place", "sur la place"), Map.entry("Chemin", "sur le chemin"), Map.entry("Pont", "sur le pont"),
            Map.entry("Carrefour", "sur le carrefour"), Map.entry("Rond-Point", "sur le rond-point"));
    private static final Map<String, String> FRENCH_ROADS = Map.of("A", "l’autoroute A ", "N", "la nationale ",
            "P", "la provinciale ", "R", "la régionale ", "D", "la départementale ");

    private record Rule(Pattern pattern, String replacement) {
        Rule(String regex, String replacement) {
            this(Pattern.compile(regex), replacement);
        }
    }

    private static final List<Rule> FRENCH = List.of(
            new Rule("(?i)\\bentrez dans rond-point (de |du |des |d['’])(.+?) et prenez", "Au rond-point $1$2, prenez"),
            new Rule("(?i)\\bentrez dans place (.+?) et prenez", "Place $1, prenez"),
            new Rule("(?i)\\bentrez dans .+? et prenez", "Au rond-point, prenez"),
            new Rule("(?i)\\bquittez le rond-point\\b", "Sortez du rond-point"),
            new Rule("(?<=\\w)/(?=\\p{L})", ", "),
            new Rule("^Conduisez vers", "Partez vers"),
            new Rule("(\\d)\\.(\\d) kilomètres", "$1,$2 kilomètres"));

    private InstructionWording() {}

    static String rewrite(String text, String language) {
        if (text == null) {
            return null;
        }
        String result = UNNAMED_ROAD.matcher(street(text)).replaceAll("");
        if (!"en".equals(language)) {
            for (Rule rule : FRENCH) {
                result = rule.pattern().matcher(result).replaceAll(rule.replacement());
            }
            result = FRENCH_ROAD.matcher(result).replaceAll(InstructionWording::road);
            result = FRENCH_STREET.matcher(result).replaceAll(m -> FRENCH_ARTICLES.get(m.group(1)));
        }
        result = LEADING_CAPITAL.matcher(result).replaceAll(m -> m.group().toLowerCase(Locale.ROOT));
        return result.strip();
    }

    /** Nom de rue sans référence administrative. */
    static String street(String name) {
        return name == null ? null
                : STREET_NUMBER.matcher(REFERENCE.matcher(name).replaceAll("")).replaceAll("$1 $2$3").strip();
    }

    private static String road(MatchResult m) {
        String suffix = m.group(3).isEmpty() ? "" : " " + m.group(3);
        return "sur " + FRENCH_ROADS.get(m.group(1)) + m.group(2) + suffix;
    }
}
