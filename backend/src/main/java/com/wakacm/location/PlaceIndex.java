package com.wakacm.location;

import com.wakacm.common.GeoUtils;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.function.Predicate;
import java.util.regex.Pattern;
import java.util.stream.IntStream;
import java.util.stream.Stream;
import java.util.zip.GZIPInputStream;

/**
 * Annuaire des lieux du Cameroun, gardé en mémoire : la recherche répond en quelques millisecondes et sans dépendre
 * d'un service extérieur. Les données viennent de {@code scripts/build-places.py}.
 *
 * <p>Un lieu se trouve par son nom, ses autres noms, mais aussi par ce qui l'entoure : « tradex éleveur » désigne la
 * station Tradex voisine du carrefour Éleveur, même si son nom officiel est seulement « Tradex ».
 */
public class PlaceIndex {
    /** @param weight importance : une ville ou un grand carrefour passe avant une boutique du même nom */
    record Entry(String name, String folded, List<String> aliases, String type, double lat, double lon, String detail,
                 double weight) {}

    public record Hit(Place place, double score) {}

    private static final Pattern MARKS = Pattern.compile("\\p{M}+");
    private static final Pattern CAMEL = Pattern.compile("(?<=\\p{Ll})(?=\\p{Lu})");
    private static final Pattern SEPARATORS = Pattern.compile("[^a-z0-9]+");
    /** « PK14 » et « PK 14 », « borne10 » et « borne 10 ». */
    private static final Pattern LETTERS_DIGITS = Pattern.compile("(?<=[a-z]{2})(?=\\d)");
    private static final Set<String> EMPTY_WORDS = Set.of("de", "du", "des", "la", "le", "les", "l", "d", "a", "au",
            "aux", "en", "et", "the", "of", "at", "in", "chez", "vers", "cameroun", "cameroon");
    /** Formes courantes ramenées à une seule écriture. */
    private static final Map<String, String> SAME = Map.ofEntries(Map.entry("crossroads", "carrefour"),
            Map.entry("crossroad", "carrefour"), Map.entry("junction", "carrefour"), Map.entry("carref", "carrefour"),
            Map.entry("cfr", "carrefour"), Map.entry("rondpoint", "rond"), Map.entry("rpt", "rond"),
            Map.entry("point", "rond"), Map.entry("roundabout", "rond"), Map.entry("totalenergies", "total"),
            Map.entry("saint", "st"), Map.entry("sainte", "ste"), Map.entry("bld", "boulevard"),
            Map.entry("bd", "boulevard"), Map.entry("av", "avenue"), Map.entry("ave", "avenue"),
            Map.entry("dix", "10"), Map.entry("douze", "12"));

    /** Mots trop communs pour désigner un lieu à eux seuls. */
    private static final Set<String> COMMON = Set.of("carrefour", "rond", "entree", "montee", "descente", "marche",
            "hopital", "pharmacie", "ecole", "lycee", "college", "station", "stade", "quartier", "hotel", "gare",
            "mairie", "eglise", "mosquee", "centre", "clinique", "rue", "avenue", "boulevard", "route", "place",
            "total", "tradex", "banque", "restaurant", "bar", "universite", "immeuble", "grand", "petit", "nouveau",
            "ancien", "face", "pont", "feu", "borne");

    private static final double NAME = 10;
    private static final double AROUND = 4;
    private static final int MAX_VARIANTS = 400;
    private static final double CELL = 0.02;
    private static final Set<String> METROPOLES = Set.of("Douala", "Yaoundé");
    private static final int SUBURB_M = 12_000;
    private static final int NEIGHBORHOOD_M = 3_000;
    private static final int MAX_NEIGHBORHOODS = 8;

    private final List<Entry> entries = new ArrayList<>();
    private final List<Entry> metropoles;
    /** Mot vers les lieux qui le portent : numéro positif dans le nom, négatif (complément) aux alentours. */
    private final TreeMap<String, int[]> words = new TreeMap<>();
    private final Map<Long, List<Entry>> grid = new HashMap<>();

    public PlaceIndex(InputStream gzip) {
        Map<String, List<Integer>> building = new HashMap<>();
        try (BufferedReader in = new BufferedReader(new InputStreamReader(new GZIPInputStream(gzip),
                StandardCharsets.UTF_8))) {
            for (String line = in.readLine(); line != null; line = in.readLine()) {
                String[] c = line.split("\t", -1);
                List<String> aliases = c[1].isEmpty() ? List.of() : List.of(c[1].split(";"));
                Entry entry = new Entry(c[0], String.join(" ", tokens(c[0])), aliases, kind(c[2], c[0], Double.parseDouble(c[7])).intern(),
                        Double.parseDouble(c[3]), Double.parseDouble(c[4]), c[5], Double.parseDouble(c[7]));
                int id = entries.size();
                entries.add(entry);
                grid.computeIfAbsent(cell(entry.lat(), entry.lon()), k -> new ArrayList<>(4)).add(entry);
                Set<String> own = new HashSet<>(tokens(c[0]));
                aliases.forEach(alias -> own.addAll(tokens(alias)));
                own.forEach(word -> building.computeIfAbsent(word, k -> new ArrayList<>(2)).add(id));
                Set<String> around = new HashSet<>(tokens(c[5] + ' ' + c[6]));
                around.removeAll(own);
                around.forEach(word -> building.computeIfAbsent(word, k -> new ArrayList<>(2)).add(~id));
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        metropoles = entries.stream().filter(e -> e.type().equals("CITY") && METROPOLES.contains(e.name())).toList();
        building.forEach((word, ids) -> words.put(word, ids.stream().mapToInt(Integer::intValue).toArray()));
    }

    public int size() {
        return entries.size();
    }

    /**
     * Affine la catégorie livrée par l'annuaire, pour que « supermarché », « boutique » ou « chefferie » trouvent les
     * bons lieux autour de soi :
     * <ul>
     *   <li>les supermarchés OpenStreetMap sont rangés parmi les marchés avec une importance de 2 (les marchés et
     *       centres commerciaux ont 3) ; leur nom ou celui des grandes enseignes les trahit aussi ;</li>
     *   <li>les chefferies, lamidats et palais des Fons sont des lieux divers, administratifs ou touristiques ;</li>
     *   <li>les commerces sont des lieux divers dont le nom dit clairement qu'ils vendent quelque chose.</li>
     * </ul>
     */
    static String kind(String type, String name, double weight) {
        String plain = MARKS.matcher(Normalizer.normalize(name, Normalizer.Form.NFD)).replaceAll("")
                .toLowerCase(Locale.ROOT);
        boolean shopLike = "OTHER".equals(type) || "MARKET".equals(type) || "SHOP".equals(type);
        if (shopLike && SUPERMARKET_NAME.matcher(plain).find()) {
            return "SUPERMARKET";
        }
        if ("MARKET".equals(type) && weight < 3 && !MARKET_NAME.matcher(plain).find()) {
            return "SUPERMARKET";
        }
        if (CHIEFDOM_FROM.contains(type) && CHIEFDOM_NAME.matcher(plain).find()) {
            return "CHIEFDOM";
        }
        if ("OTHER".equals(type) && SHOP_NAME.matcher(plain).find() && !NOT_SHOP.matcher(plain).find()) {
            return "SHOP";
        }
        return type;
    }

    static String kind(String type, String name) {
        return kind(type, name, 0);
    }

    private static final Pattern SUPERMARKET_NAME = Pattern.compile("\\b(supermarches?|super marche|supermarkets?"
            + "|hypermarches?|superettes?|santa lucia|mahima|dovv|super u|spar|casino|carrefour market|niki)\\b");
    private static final Pattern MARKET_NAME = Pattern.compile("\\b(marches?|markets?|mall|centre commercial)\\b");
    private static final Set<String> CHIEFDOM_FROM = Set.of("OTHER", "ADMINISTRATION", "TOURISM", "MONUMENT");
    private static final Pattern CHIEFDOM_NAME = Pattern.compile("\\b(chefferies?|lamidats?|lamido|sultanats?"
            + "|palais (royal|du roi|du sultan|du lamido)|fon'?s palace|fons palace|chiefdom|chieftaincy)\\b");

    private static final Pattern SHOP_NAME = Pattern.compile("\\b(boutiques?|shop|shopping|store|supermarche|superette"
            + "|alimentation|quincaillerie|librairie|magasins?|epicerie|mini ?market|bazar|cosmetiques?|boulangerie"
            + "|cash and carry)\\b");
    private static final Pattern NOT_SHOP = Pattern.compile("\\b(coffee|restaurant|snack|cafe)\\b");

    /** Mots d'un texte, sans accents ni casse. Les mots vides sont ignorés, sauf s'il n'y a qu'eux. */
    static List<String> tokens(String text) {
        String plain = MARKS.matcher(Normalizer.normalize(CAMEL.matcher(text).replaceAll(" "), Normalizer.Form.NFD))
                .replaceAll("").toLowerCase(Locale.ROOT).replace("œ", "oe");
        List<String> all = Stream.of(SEPARATORS.split(LETTERS_DIGITS.matcher(plain).replaceAll(" ")))
                .filter(word -> !word.isEmpty()).map(word -> SAME.getOrDefault(word, word)).distinct().toList();
        List<String> useful = all.stream().filter(word -> !EMPTY_WORDS.contains(word)).toList();
        return useful.isEmpty() ? all : useful;
    }

    public List<Hit> search(String text, Double lat, Double lon, int limit) {
        List<String> query = tokens(text);
        if (query.isEmpty()) {
            return List.of();
        }
        Map<Integer, double[]> matches = new HashMap<>();
        for (int i = 0; i < query.size(); i++) {
            int position = i;
            variants(query.get(i), i == query.size() - 1).forEach((word, quality) -> {
                for (int code : words.get(word)) {
                    double gain = quality * (code >= 0 ? NAME : AROUND);
                    double[] gains = matches.computeIfAbsent(code >= 0 ? code : ~code, k -> new double[query.size()]);
                    gains[position] = Math.max(gains[position], gain);
                }
            });
        }
        // Tous les mots doivent correspondre ; à défaut, on accepte qu'un seul manque.
        List<Hit> hits = rank(matches, query, 0, lat, lon);
        if (hits.isEmpty() && query.size() > 1) {
            hits = rank(matches, query, 1, lat, lon);
        }
        List<Hit> kept = new ArrayList<>();
        for (Hit hit : hits) {
            if (kept.stream().noneMatch(k -> sameSpot(k.place(), hit.place()))) {
                kept.add(hit);
                if (kept.size() == limit) {
                    break;
                }
            }
        }
        return kept;
    }

    private List<Hit> rank(Map<Integer, double[]> matches, List<String> query, int missing, Double lat, Double lon) {
        String whole = String.join(" ", query);
        List<Hit> hits = new ArrayList<>();
        matches.forEach((id, gains) -> {
            long found = Arrays.stream(gains).filter(g -> g > 0).count();
            double best = Arrays.stream(gains).max().orElse(0);
            // Un lieu connu seulement par son voisinage n'est pas une réponse.
            if (found < query.size() - missing || best < NAME * 0.5) {
                return;
            }
            if (missing > 0 && IntStream.range(0, gains.length).noneMatch(i -> gains[i] > 0
                    && !COMMON.contains(query.get(i)) && !Character.isDigit(query.get(i).charAt(0)))) {
                return;
            }
            Entry e = entries.get(id);
            double score = Arrays.stream(gains).sum() / query.size() + e.weight();
            if (e.folded().equals(whole) || e.aliases().stream().anyMatch(a -> String.join(" ", tokens(a)).equals(whole))) {
                score += 8;
            } else if (whole.startsWith(e.folded() + ' ')
                    && tokens(e.detail()).containsAll(tokens(whole.substring(e.folded().length())))) {
                score += 8; // « borne 10 odza » : le nom, puis son quartier ou sa ville
            } else if (e.folded().startsWith(whole)) {
                score += 4;
            }
            // Un nom chargé de mots étrangers à la recherche répond moins bien.
            score -= Math.min(3, 0.6 * Math.max(0, e.folded().split(" ").length - query.size()));
            if (lat != null && lon != null) {
                double km = GeoUtils.distance(lat, lon, e.lat(), e.lon()) / 1000;
                score += 4 * Math.exp(-km / 4) + 5 * Math.exp(-km / 40);
            }
            hits.add(new Hit(place(e, lat, lon), score));
        });
        hits.sort(Comparator.comparingDouble(Hit::score).reversed());
        return hits;
    }

    /** Mots de l'annuaire qui répondent au mot cherché, avec leur fidélité de 0 à 1. */
    private Map<String, Double> variants(String word, boolean typing) {
        Map<String, Double> found = new HashMap<>();
        if (words.containsKey(word)) {
            found.put(word, 1.0);
        }
        boolean number = Character.isDigit(word.charAt(0));
        if (!number && (typing || word.length() >= 3)) {
            for (String longer : words.subMap(word, word + '\uffff').keySet()) {
                if (found.size() >= MAX_VARIANTS) {
                    break;
                }
                found.putIfAbsent(longer, longer.length() - word.length() <= 1 ? 0.9 : 0.75);
            }
        }
        if (!number && word.length() >= 4 && found.size() < 3) {
            int allowed = word.length() >= 7 ? 2 : 1;
            for (String other : words.keySet()) {
                if (Math.abs(other.length() - word.length()) <= allowed && !Character.isDigit(other.charAt(0))
                        && !found.containsKey(other)) {
                    int distance = distance(word, other, allowed);
                    if (distance <= allowed) {
                        found.put(other, distance == 1 ? 0.65 : 0.5);
                    }
                }
            }
        }
        return found;
    }

    /** Lieux d'une catégorie dans un rayon, du plus proche au plus lointain. */
    public List<Place> around(double lat, double lon, int radius, int limit, Predicate<String> type) {
        return within(GeoUtils.BoundingBox.around(lat, lon, radius)).filter(e -> type.test(e.type()))
                .map(e -> place(e, lat, lon)).filter(p -> p.distanceM() <= radius)
                .sorted(Comparator.comparing(Place::distanceM)).limit(limit).toList();
    }

    /**
     * Quartiers ou villages autour d'un point, du plus proche au plus lointain ; il y en a toujours au moins un. Les
     * simples lieux-dits (poids 3) sont écartés : on y trouve des boutiques et des fabriques.
     */
    public List<Place> neighborhoods(double lat, double lon) {
        List<Place> nearest = entries.stream().filter(this::isNeighborhood).map(e -> place(e, lat, lon))
                .sorted(Comparator.comparing(Place::distanceM)).limit(MAX_NEIGHBORHOODS).toList();
        int reach = nearest.isEmpty() ? 0 : Math.max(NEIGHBORHOOD_M, nearest.get(0).distanceM());
        return nearest.stream().filter(p -> p.distanceM() <= reach).toList();
    }

    private boolean isNeighborhood(Entry e) {
        return switch (e.type()) {
            case "NEIGHBORHOOD" -> e.weight() >= 4;
            case "VILLAGE" -> e.weight() >= 1;
            case "CITY" -> insideMetropolis(e);
            default -> false;
        };
    }

    /** Deido ou Makepe figurent parmi les villes, mais ce sont des quartiers de Douala. */
    private boolean insideMetropolis(Entry e) {
        return !METROPOLES.contains(e.name()) && metropoles.stream()
                .anyMatch(m -> GeoUtils.distance(m.lat(), m.lon(), e.lat(), e.lon()) <= SUBURB_M);
    }

    /** Ville d'un point : une grande ville s'étend plus loin de son centre qu'une petite. */
    public String town(double lat, double lon) {
        Entry nearest = entries.stream().filter(e -> e.type().equals("CITY") && !insideMetropolis(e))
                .min(Comparator.comparingDouble(e -> GeoUtils.distance(lat, lon, e.lat(), e.lon()) / extent(e)))
                .orElse(null);
        if (nearest != null && GeoUtils.distance(lat, lon, nearest.lat(), nearest.lon()) <= extent(nearest) * 1.3) {
            return nearest.name();
        }
        // Hors de ces villes, les lieux voisins indiquent leur commune à la fin de leur détail.
        return within(GeoUtils.BoundingBox.around(lat, lon, NEIGHBORHOOD_M)).filter(e -> !e.detail().isBlank())
                .min(Comparator.comparingDouble(e -> GeoUtils.distance(lat, lon, e.lat(), e.lon())))
                .map(e -> e.detail().substring(e.detail().lastIndexOf(',') + 1).trim())
                .orElse(nearest == null ? null : nearest.name());
    }

    private static int extent(Entry city) {
        return METROPOLES.contains(city.name()) ? 16_000 : city.weight() >= 8 ? 8_000 : 6_000;
    }

    /** Lieux publics les plus importants d'une portion de carte. */
    public List<Place> notable(GeoUtils.BoundingBox box, double minWeight, int limit) {
        return within(box).filter(e -> e.weight() >= minWeight && box.contains(e.lat(), e.lon()))
                .sorted(Comparator.comparingDouble(Entry::weight).reversed()).limit(limit)
                .map(e -> place(e, null, null)).toList();
    }

    private Stream<Entry> within(GeoUtils.BoundingBox box) {
        Stream.Builder<Collection<Entry>> cells = Stream.builder();
        for (double lat = box.south(); lat < box.north() + CELL; lat += CELL) {
            for (double lon = box.west(); lon < box.east() + CELL; lon += CELL) {
                cells.add(grid.getOrDefault(cell(lat, lon), List.of()));
            }
        }
        return cells.build().flatMap(Collection::stream);
    }

    private static long cell(double lat, double lon) {
        return (long) Math.floor(lat / CELL) * 100_000 + (long) Math.floor(lon / CELL);
    }

    private static Place place(Entry e, Double lat, Double lon) {
        Integer distance = lat == null || lon == null ? null : (int) GeoUtils.distance(lat, lon, e.lat(), e.lon());
        return new Place("OSM", e.type(), e.name(), e.detail(), e.lat(), e.lon(), distance, null);
    }

    private static boolean sameSpot(Place a, Place b) {
        return a.type().equals(b.type()) && tokens(a.name()).equals(tokens(b.name()))
                && GeoUtils.distance(a.lat(), a.lon(), b.lat(), b.lon()) < 400;
    }

    /** Distance de Levenshtein, abandonnée dès qu'elle dépasse la limite. */
    static int distance(String a, String b, int limit) {
        int[] previous = new int[b.length() + 1];
        for (int j = 0; j <= b.length(); j++) {
            previous[j] = j;
        }
        for (int i = 1; i <= a.length(); i++) {
            int[] row = new int[b.length() + 1];
            row[0] = i;
            int best = i;
            for (int j = 1; j <= b.length(); j++) {
                int cost = a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1;
                row[j] = Math.min(Math.min(row[j - 1], previous[j]) + 1, previous[j - 1] + cost);
                best = Math.min(best, row[j]);
            }
            if (best > limit) {
                return limit + 1;
            }
            previous = row;
        }
        return previous[b.length()];
    }
}
