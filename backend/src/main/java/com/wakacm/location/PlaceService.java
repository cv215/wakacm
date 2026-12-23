package com.wakacm.location;

import com.wakacm.business.Business;
import com.wakacm.business.BusinessPhotoRepository;
import com.wakacm.business.BusinessRepository;
import com.wakacm.common.GeoUtils;
import com.wakacm.exception.BusinessException;
import com.wakacm.featuremanagement.FeatureCode;
import com.wakacm.featuremanagement.FeatureService;
import com.wakacm.geography.City;
import com.wakacm.geography.CityRepository;
import com.wakacm.geography.Neighborhood;
import com.wakacm.geography.NeighborhoodRepository;
import com.wakacm.landmark.AddressKey;
import com.wakacm.landmark.AddressMatch;
import com.wakacm.landmark.ContributionStatus;
import com.wakacm.landmark.Landmark;
import com.wakacm.landmark.LandmarkMapper;
import com.wakacm.landmark.LandmarkRepository;
import com.wakacm.navigation.FavoritePlace;
import com.wakacm.navigation.FavoritePlaceRepository;
import com.wakacm.tourism.TouristPlace;
import com.wakacm.tourism.TouristPlaceRepository;
import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Recherche unifiée : référentiel WAKACM d'abord (noms populaires compris), puis annuaire des lieux du Cameroun. */
@Service
@RequiredArgsConstructor
public class PlaceService {
    /** @param partial vrai si le service externe n'a pas répondu et que seuls les lieux WAKACM sont présents */
    public record SearchResult(List<Place> places, boolean partial) {}

    /**
     * Ville et quartier d'un point.
     *
     * @param nearby quartiers voisins, du plus proche au plus lointain, si le plus proche n'est pas le bon
     */
    public record Area(String city, String neighborhood, List<String> nearby) {}

    /** @param path adresse de la photo dans l'API */
    public record PlacePhoto(String name, String path) {}

    private record Candidate(String name, double distanceM, String path) {}

    private static final int LIMIT = 20;
    /** Adresses WAKACM proposées pour un seul mot tapé, et pour une phrase plus longue. */
    private static final int ONE_WORD = 15;
    private static final int SENTENCE = 6;
    private static final int OUR_NEIGHBORHOOD_M = 3_000;
    /** Au-delà, un lieu du même nom est un autre lieu. */
    private static final int SAME_PLACE_M = 150;
    private static final int SAME_POINT_M = 3;

    private final GeocodingProvider provider;
    private final LandmarkRepository landmarks;
    private final CityRepository cities;
    private final NeighborhoodRepository neighborhoods;
    private final BusinessRepository businesses;
    private final BusinessPhotoRepository businessPhotos;
    private final TouristPlaceRepository touristPlaces;
    private final FeatureService features;
    private final FavoritePlaceRepository favorites;

    @Transactional(readOnly = true)
    public SearchResult search(String query, Double lat, Double lon, String language) {
        return search(query, lat, lon, language, null);
    }

    /**
     * @param userId la personne qui cherche : s'y ajoutent ses favoris et les lieux qu'elle a proposés, même pas
     *               encore validés. Sans elle, seuls les lieux publiés.
     */
    @Transactional(readOnly = true)
    public SearchResult search(String query, Double lat, Double lon, String language, Long userId) {
        String text = query.trim();
        if (text.length() < 2) {
            return new SearchResult(List.of(), false);
        }
        String escaped = text.replace("!", "!!").replace("%", "!%").replace("_", "!_");
        Pageable top = PageRequest.of(0, 5);
        List<Place> found = new ArrayList<>();
        // L'adresse publiée passe en premier : valider le texte tapé sans choisir mène à elle.
        byAddress(text, landmarks.search(escaped, userId, top), userId, lat, lon)
                .forEach(l -> found.add(fromLandmark(l, lat, lon, language)));
        if (userId != null) {
            favorites.search(userId, escaped, top).stream().map(f -> fromFavorite(f, lat, lon, language))
                    .filter(p -> found.stream().noneMatch(f -> same(f, p)))
                    .toList().forEach(found::add);
        }
        cities.searchByPrefix(escaped, top).forEach(c -> found.add(fromCity(c, lat, lon)));
        neighborhoods.search(escaped, top).forEach(n -> found.add(fromNeighborhood(n, lat, lon)));
        businesses.search(escaped, top).forEach(b -> found.add(fromBusiness(b, lat, lon)));
        touristPlaces.search(escaped, top).forEach(t -> found.add(fromTourist(t, lat, lon)));
        boolean partial = false;
        try {
            for (Place place : provider.search(text, lat, lon, language, LIMIT)) {
                if (found.stream().noneMatch(p -> same(p, place))) {
                    found.add(withDistance(place, lat, lon));
                }
            }
        } catch (BusinessException e) {
            if (found.isEmpty()) {
                throw e;
            }
            partial = true;
        }
        return new SearchResult(found.stream().limit(LIMIT).toList(), partial);
    }

    /**
     * Adresse tapée en entier ou en partie : « laverie sawa ngousso yaoundé ». Les lieux qui partagent au moins un mot
     * sont relus, puis classés par {@link AddressMatch} : l'adresse exacte d'abord, puis celle qui reprend le plus de
     * mots. Un mot en trop, une lettre de travers ou un quartier voisin n'empêchent plus de la retrouver.
     */
    private Stream<Landmark> byAddress(String text, List<Landmark> named, Long userId, Double lat, Double lon) {
        List<String> typed = AddressMatch.typed(text);
        List<String> searchable = typed.stream().filter(w -> w.length() >= 3 && w.matches("[\\p{L}\\p{N}]+"))
                .limit(12).toList();
        Specification<Landmark> any = (landmark, query, sql) -> {
            Predicate[] each = searchable.stream()
                    // Pour un mot long, ses quatre premières lettres suffisent : « tallla » retrouve « talla ».
                    .map(word -> "%" + (word.length() >= 5 ? word.substring(0, 4) : word) + "%")
                    .map(like -> sql.or(sql.like(landmark.get("addressKey"), like),
                            sql.like(sql.function("wk_plain", String.class, landmark.get("sector")), like)))
                    .toArray(Predicate[]::new);
            Predicate visible = sql.equal(landmark.get("status"), ContributionStatus.APPROVED);
            if (userId != null) {
                visible = sql.or(visible, sql.and(sql.equal(landmark.get("status"), ContributionStatus.PENDING),
                        sql.equal(landmark.get("createdBy"), userId)));
            }
            return sql.and(visible, sql.or(each));
        };
        List<Landmark> candidates = searchable.isEmpty() ? List.of()
                : landmarks.findAll(any, PageRequest.of(0, 200)).getContent();
        Set<String> exact = new HashSet<>(typed);
        record Scored(Landmark landmark, int score, boolean exact) {}
        return Stream.concat(named.stream(), candidates.stream()).distinct()
                .map(l -> {
                    Set<String> all = addressWords(l);
                    int score = AddressMatch.score(typed, nameWords(l), all);
                    return new Scored(l, named.contains(l) ? Math.max(score, typed.size()) : score, exact.equals(all));
                })
                .filter(s -> s.score() >= 0)
                // À score égal, la plus proche d'abord : « ngousso » montre en tête les adresses d'à côté.
                .sorted(Comparator.comparing((Scored s) -> !s.exact()).thenComparing(s -> -s.score())
                        .thenComparing(s -> away(s.landmark(), lat, lon)))
                .limit(typed.size() == 1 ? ONE_WORD : SENTENCE)
                .map(Scored::landmark);
    }

    private static double away(Landmark l, Double lat, Double lon) {
        Integer d = distance(l.getLatitude(), l.getLongitude(), lat, lon);
        return d == null ? 0 : d;
    }

    private static Set<String> nameWords(Landmark l) {
        Set<String> words = new HashSet<>(AddressKey.words(l.getName()));
        l.getLocalNames().forEach(n -> words.addAll(AddressKey.words(n)));
        return words;
    }

    private static Set<String> addressWords(Landmark l) {
        Set<String> words = new HashSet<>(AddressMatch.typed(l.getName()));
        if (l.getAddressKey() != null) {
            words.addAll(AddressMatch.typed(l.getAddressKey()));
        }
        for (String part : new String[] {l.getSector(), l.getNeighborhood(), l.getCity()}) {
            if (part != null) {
                words.addAll(AddressMatch.typed(part));
            }
        }
        l.getLocalNames().forEach(n -> words.addAll(AddressMatch.typed(n)));
        return words;
    }

    @Transactional(readOnly = true)
    public List<Place> nearby(String category, double lat, double lon, String language) {
        int radius = features.config(FeatureCode.NEARBY, "radiusMeters");
        GeoUtils.BoundingBox box = GeoUtils.BoundingBox.around(lat, lon, radius);
        List<Place> found = new ArrayList<>();
        // PostGIS : seuls les lieux du cercle sont lus, déjà triés par distance grâce aux index GiST.
        businesses.findNear(category, lat, lon, radius, box.south(), box.west(), box.north(), box.east())
                .forEach(b -> found.add(fromBusiness(b, lat, lon)));
        landmarks.findApprovedNear(category, lat, lon, radius, box.south(), box.west(), box.north(), box.east()).stream()
                .map(l -> fromLandmark(l, lat, lon, language))
                .filter(p -> found.stream().noneMatch(f -> same(f, p)))
                .toList().forEach(found::add);
        provider.nearby(category, lat, lon, radius, language, 30).stream()
                .filter(p -> found.stream().noneMatch(f -> same(f, p)))
                .toList().forEach(found::add);
        return found.stream().filter(p -> p.distanceM() <= radius)
                .sorted(Comparator.comparing(Place::distanceM)).toList();
    }

    /** Plus la carte est proche, plus on montre de lieux ; de loin, seulement les plus importants. */
    public List<Place> onMap(double south, double west, double north, double east) {
        double span = Math.max(north - south, east - west);
        if (span > 0.25) {
            return List.of();
        }
        return provider.notable(new GeoUtils.BoundingBox(south, west, north, east), span > 0.08 ? 4 : span > 0.03 ? 3 : 2,
                60);
    }

    public Place reverse(double lat, double lon, String language) {
        return provider.reverse(lat, lon, language);
    }

    @Transactional(readOnly = true)
    public Area area(double lat, double lon) {
        Stream<Place> ours = neighborhoods.findAll().stream().map(n -> fromNeighborhood(n, lat, lon))
                .filter(n -> n.distanceM() <= OUR_NEIGHBORHOOD_M);
        List<String> nearby = Stream.concat(ours, provider.neighborhoods(lat, lon).stream())
                .sorted(Comparator.comparing(Place::distanceM)).map(n -> n.name().replace('_', ' ').trim())
                .distinct().toList();
        String town = provider.town(lat, lon);
        return new Area(town, nearby.isEmpty() ? town : nearby.get(0), nearby);
    }

    /**
     * Photo du lieu où mène un trajet, ou {@code null}. Un trajet ne garde que le nom et le point d'arrivée : on
     * reconnaît le lieu à son nom tout près de ce point, sinon au point exact (favori renommé).
     */
    @Transactional(readOnly = true)
    public PlacePhoto photo(String label, double lat, double lon) {
        GeoUtils.BoundingBox box = GeoUtils.BoundingBox.around(lat, lon, SAME_PLACE_M);
        Stream<Candidate> candidates = Stream.of(
                landmarks.findApprovedInBox(box.south(), box.west(), box.north(), box.east()).stream()
                        .filter(l -> l.getPhotoFile() != null)
                        .map(l -> new Candidate(l.getName(),
                                GeoUtils.distance(lat, lon, l.getLatitude(), l.getLongitude()), l.photoPath())),
                businesses.findByLatitudeBetweenAndLongitudeBetween(box.south(), box.north(), box.west(), box.east())
                        .stream().flatMap(b -> businessPhotos.findByBusinessId(b.getId()).stream().limit(1)
                                .map(p -> new Candidate(b.getName(),
                                        GeoUtils.distance(lat, lon, b.getLatitude(), b.getLongitude()),
                                        "/businesses/" + b.getId() + "/photos/" + p.getId()))),
                touristPlaces.findByPhotoFileIsNotNullAndLatitudeBetweenAndLongitudeBetween(box.south(), box.north(),
                        box.west(), box.east()).stream()
                        .map(t -> new Candidate(t.getName(),
                                GeoUtils.distance(lat, lon, t.getLatitude(), t.getLongitude()),
                                "/tourist-places/" + t.getId() + "/photo"))).flatMap(s -> s);
        return candidates.filter(c -> named(label, c.name()) || c.distanceM() <= SAME_POINT_M)
                .min(Comparator.comparing((Candidate c) -> !named(label, c.name()))
                        .thenComparingDouble(Candidate::distanceM))
                .map(c -> new PlacePhoto(c.name(), c.path())).orElse(null);
    }

    /** Le libellé d'un trajet est le nom du lieu, parfois suivi de la ville : « Marché central, Douala ». */
    private static boolean named(String label, String name) {
        String text = label.trim().toLowerCase(Locale.ROOT);
        String expected = name.trim().toLowerCase(Locale.ROOT);
        return text.equals(expected) || text.startsWith(expected + ",");
    }

    private static boolean same(Place a, Place b) {
        return a.name().equalsIgnoreCase(b.name()) && GeoUtils.distance(a.lat(), a.lon(), b.lat(), b.lon())
                < ("CITY".equals(a.type()) ? 15_000 : 250);
    }

    private static Place withDistance(Place p, Double lat, Double lon) {
        return new Place(p.source(), p.type(), p.name(), p.detail(), p.lat(), p.lon(),
                distance(p.lat(), p.lon(), lat, lon), p.businessId(), p.openingTime(), p.closingTime());
    }

    private static Integer distance(double toLat, double toLon, Double lat, Double lon) {
        return lat == null || lon == null ? null : (int) GeoUtils.distance(lat, lon, toLat, toLon);
    }

    private static Place internal(String type, String name, String detail, double pLat, double pLon, Double lat,
                                  Double lon, Long businessId) {
        return new Place("WAKACM", type, name, detail == null ? "" : detail, pLat, pLon,
                distance(pLat, pLon, lat, lon), businessId);
    }

    /** Un favori est un lieu à soi : source USER, comme dans la liste des favoris. */
    private static Place fromFavorite(FavoritePlace f, Double lat, Double lon, String language) {
        String star = "en".equals(language) ? "★ Favourite" : "★ Favori";
        String detail = f.getDetail() == null || f.getDetail().isBlank() ? star : star + " · " + f.getDetail();
        return new Place("USER", "FAVORITE", f.getLabel(), detail, f.getLatitude(), f.getLongitude(),
                distance(f.getLatitude(), f.getLongitude(), lat, lon), null);
    }

    private static Place fromLandmark(Landmark l, Double lat, Double lon, String language) {
        List<String> detail = new ArrayList<>();
        if (l.getStatus() == ContributionStatus.PENDING) {
            detail.add("en".equals(language) ? "Your place · awaiting approval" : "Votre lieu · en attente de validation");
        }
        detail.addAll(l.getLocalNames());
        Stream.of(l.getNeighborhood(), l.getSector()).filter(part -> part != null && !part.isBlank())
                .forEach(detail::add);
        if (l.getCity() != null && !l.getCity().isBlank()) {
            detail.add(l.getCity());
        }
        return new Place("WAKACM", l.getCategory().getCode(), l.getName(), String.join(", ", detail),
                l.getLatitude(), l.getLongitude(), distance(l.getLatitude(), l.getLongitude(), lat, lon), null,
                LandmarkMapper.hhmm(l.getOpeningTime()), LandmarkMapper.hhmm(l.getClosingTime()));
    }

    private static Place fromCity(City c, Double lat, Double lon) {
        return internal("CITY", c.getName(), "Cameroun", c.getLatitude(), c.getLongitude(), lat, lon, null);
    }

    private static Place fromNeighborhood(Neighborhood n, Double lat, Double lon) {
        return internal("NEIGHBORHOOD", n.getName(), null, n.getLatitude(), n.getLongitude(), lat, lon, null);
    }

    private static Place fromBusiness(Business b, Double lat, Double lon) {
        return internal(b.getCategory().getCode(), b.getName(), b.getAddress() == null ? b.getCity() : b.getAddress(),
                b.getLatitude(), b.getLongitude(), lat, lon, b.getId());
    }

    private static Place fromTourist(TouristPlace t, Double lat, Double lon) {
        return internal("TOURISM", t.getName(), t.getCity(), t.getLatitude(), t.getLongitude(), lat, lon, null);
    }
}
