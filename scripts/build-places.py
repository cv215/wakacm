"""
Fabrique l'annuaire des lieux du Cameroun utilisé par la recherche de WAKACM.

    pip install osmium duckdb shapely scipy
    python scripts/build-places.py cameroon-latest.osm.pbf 2026-12-16.0

Sources, toutes deux ouvertes :
  - OpenStreetMap (ODbL), extrait https://download.geofabrik.de/africa/cameroon-latest.osm.pbf
  - Overture Maps, thème « places » (CDLA-Permissive 2.0, Apache 2.0, CC0) ; l'argument est le numéro de version,
    ou le chemin d'une base DuckDB déjà téléchargée (table p).

Résultat : backend/src/main/resources/places/cameroun.tsv.gz
Colonnes : nom, autres noms (;), type, latitude, longitude, quartier et ville (, ), mots alentour (;), importance.
Aucune position n'est devinée : un lieu absent des deux sources reste absent.
"""
import collections
import gzip
import pathlib
import re
import sys
import unicodedata

import duckdb
import osmium
import shapely
from scipy.spatial import cKDTree
from shapely import STRtree

NAMES = ("name", "name:fr", "name:en", "alt_name", "loc_name", "old_name", "short_name", "official_name", "local_name")
M = 111_195  # mètres par degré ; au Cameroun, la longitude vaut presque autant que la latitude
OUT = pathlib.Path(__file__).parent.parent / "backend/src/main/resources/places/cameroun.tsv.gz"

# étiquette OSM -> (type WAKACM, importance, mots que les gens emploient)
OSM = {
    "amenity=marketplace": ("MARKET", 3, "marché market"), "shop=supermarket": ("MARKET", 2, "supermarché supermarket"),
    "shop=mall": ("MARKET", 3, "centre commercial mall"), "amenity=hospital": ("HOSPITAL", 3, "hôpital hospital"),
    "amenity=clinic": ("HOSPITAL", 2, "clinique clinic"), "amenity=doctors": ("HOSPITAL", 1, "santé clinique"),
    "amenity=pharmacy": ("PHARMACY", 2, "pharmacie pharmacy"), "amenity=university": ("UNIVERSITY", 3, "université university"),
    "amenity=college": ("UNIVERSITY", 2, "collège college institut"), "amenity=school": ("SCHOOL", 1.5, "école school lycée"),
    "amenity=kindergarten": ("SCHOOL", 0, "maternelle école"), "amenity=restaurant": ("RESTAURANT", 0.5, "restaurant"),
    "amenity=fast_food": ("RESTAURANT", 0, "restaurant"), "amenity=cafe": ("RESTAURANT", 0, "café"),
    "amenity=bar": ("OTHER", 0, "bar"), "amenity=nightclub": ("OTHER", 0.5, "boîte de nuit club"),
    "tourism=hotel": ("HOTEL", 1, "hôtel hotel"), "tourism=guest_house": ("HOTEL", 0, "auberge hôtel"),
    "tourism=motel": ("HOTEL", 0, "motel auberge hôtel"), "amenity=fuel": ("FUEL", 3, "station service essence carburant"),
    "shop=car_repair": ("GARAGE", 0, "garage"), "shop=motorcycle": ("GARAGE", 0, "moto"), "shop=car": ("GARAGE", 0, "garage"),
    "amenity=townhall": ("ADMINISTRATION", 3, "mairie commune town hall"), "amenity=police": ("ADMINISTRATION", 2, "police commissariat"),
    "amenity=courthouse": ("ADMINISTRATION", 2, "tribunal palais de justice"), "amenity=post_office": ("ADMINISTRATION", 2, "poste campost"),
    "office=government": ("ADMINISTRATION", 2, "administration"), "office=diplomatic": ("ADMINISTRATION", 2, "ambassade embassy"),
    "amenity=embassy": ("ADMINISTRATION", 2, "ambassade embassy"), "amenity=fire_station": ("ADMINISTRATION", 2, "pompiers"),
    "historic=monument": ("MONUMENT", 3, "monument"), "historic=memorial": ("MONUMENT", 2, "monument mémorial"),
    "tourism=attraction": ("TOURISM", 2, "tourisme"), "tourism=museum": ("TOURISM", 3, "musée museum"),
    "tourism=viewpoint": ("TOURISM", 1, "point de vue"), "amenity=bus_station": ("TRANSPORT", 3, "gare routière agence bus"),
    "highway=bus_stop": ("TRANSPORT", 1, "arrêt bus"), "amenity=taxi": ("TRANSPORT", 1, "taxi"),
    "railway=station": ("TRANSPORT", 3, "gare train"), "railway=halt": ("TRANSPORT", 1, "gare train"),
    "aeroway=aerodrome": ("TRANSPORT", 3, "aéroport airport"), "aeroway=terminal": ("TRANSPORT", 1, "aéroport"),
    "amenity=ferry_terminal": ("TRANSPORT", 2, "bac ferry"), "amenity=place_of_worship": ("WORSHIP", 1, "église mosquée temple"),
    "amenity=bank": ("OTHER", 1.5, "banque bank"), "amenity=bureau_de_change": ("OTHER", 0, "change"),
    "leisure=stadium": ("OTHER", 3, "stade stadium"), "leisure=sports_centre": ("OTHER", 1.5, "complexe sportif stade"),
    "leisure=pitch": ("OTHER", 0, "terrain stade"), "leisure=park": ("TOURISM", 2, "parc jardin park"),
    "amenity=theatre": ("TOURISM", 1.5, "théâtre"), "amenity=cinema": ("TOURISM", 1.5, "cinéma"),
    "amenity=library": ("OTHER", 1, "bibliothèque"), "amenity=community_centre": ("OTHER", 1, "foyer salle"),
    "amenity=events_venue": ("OTHER", 1, "salle des fêtes"), "junction=roundabout": ("CROSSROADS", 4, "rond-point carrefour"),
    "man_made=bridge": ("OTHER", 2, "pont"), "natural=beach": ("TOURISM", 2, "plage"), "natural=peak": ("TOURISM", 1, "mont"),
    "waterway=waterfall": ("TOURISM", 2, "chute cascade"), "power=plant": ("OTHER", 1, "centrale"),
}
PLACES = {"city": ("CITY", 8), "town": ("CITY", 6), "village": ("VILLAGE", 2), "hamlet": ("VILLAGE", 1),
          "suburb": ("NEIGHBORHOOD", 4), "quarter": ("NEIGHBORHOOD", 4), "neighbourhood": ("NEIGHBORHOOD", 4),
          "locality": ("NEIGHBORHOOD", 3), "isolated_dwelling": ("VILLAGE", 0), "square": ("CROSSROADS", 3)}
STREETS = {"motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street", "pedestrian", "service", "road", "track"}
JUNK = re.compile(r"^(borne fontaine|nborne fontaine|forage|puits|latrines?|toilettes?|wc|fixme|maison|house|shop|boutique|bar|école|ecole|school"
                  r"|church|église|eglise|mosquée|mosquee|carrefour|rue|route|piste|yes|no|\W*|\d+|[a-z]{2,4}-\d{3}|[a-z]\d{2})$", re.I)
CROSSROADS = re.compile(r"^(carrefour|carref\.?|rond[- ]?point|rd[- ]?pt|feu[xs]? (rouge|tricolore)|entr[ée]e |borne \d|montée |descente |échangeur|echangeur)", re.I)

# Le nom renseigne mieux que l'étiquette quand celle-ci est vague.
BY_NAME = [(re.compile(p, re.I), tag) for p, tag in (
    (r"^(grand |petit |nouveau )?(marché|marche) ", "amenity=marketplace"), (r"^(h[ôo]pital|chu|centre hospitalier)\b", "amenity=hospital"),
    (r"^(lyc[ée]e|coll[èe]ge|cetic|ces|groupe scolaire|[ée]cole) ", "amenity=school"), (r"^(iu|université|universite)\b", "amenity=university"),
    (r"^stade ", "leisure=stadium"), (r"^gare (routi[èe]re|voyageur|ferroviaire)", "amenity=bus_station"),
    (r"^(mairie|hôtel de ville|commune de) ?", "amenity=townhall"), (r"^(pharmacie) ", "amenity=pharmacy"),
    (r"^(station )?(tradex|total|totalenergies|oilibya|ola energy|mrs|neptune|bocom|green oil|gulfin) ", "amenity=fuel"))]
GENERIC = {"station", "service", "de", "du", "la", "le"}

# catégorie Overture -> (étiquette équivalente, confiance minimale)
OVERTURE = {
    "gas_station": ("amenity=fuel", .4), "hospital": ("amenity=hospital", .45), "health_care": ("amenity=clinic", .55),
    "clinic": ("amenity=clinic", .5), "dental_clinic": ("amenity=doctors", .6), "diagnostics_imaging_or_lab_service": ("amenity=doctors", .6),
    "pharmacy_and_drug_store": ("amenity=pharmacy", .45), "college_university": ("amenity=university", .5),
    "campus_building": ("amenity=university", .6), "high_school": ("amenity=school", .5), "middle_school": ("amenity=school", .5),
    "elementary_school": ("amenity=school", .5), "place_of_learning": ("amenity=school", .55), "education": ("amenity=school", .55),
    "specialty_school": ("amenity=college", .6), "preschool": ("amenity=kindergarten", .6), "hotel": ("tourism=hotel", .5),
    "lodging": ("tourism=guest_house", .6), "resort": ("tourism=hotel", .55), "restaurant": ("amenity=restaurant", .55),
    "casual_eatery": ("amenity=restaurant", .6), "fast_food_restaurant": ("amenity=fast_food", .6), "cafe": ("amenity=cafe", .6),
    "bar": ("amenity=bar", .6), "lounge": ("amenity=bar", .6), "dance_club": ("amenity=nightclub", .6),
    "music_venue": ("amenity=events_venue", .6), "stadium_arena": ("leisure=stadium", .5), "park": ("leisure=park", .5),
    "public_plaza": ("place=square", .5), "historic_site": ("", .5), "geographic_entities": ("", .6),
    "bank_or_credit_union": ("amenity=bank", .5), "government_office": ("office=government", .5), "embassy": ("office=diplomatic", .5),
    "community_and_government": ("office=government", .6), "police_station": ("amenity=police", .45), "civic_organization": ("", .65),
    "christian_place_of_worship": ("amenity=place_of_worship", .6), "muslim_place_of_worship": ("amenity=place_of_worship", .5),
    "religious_organization": ("amenity=place_of_worship", .65), "airport": ("aeroway=aerodrome", .6),
    "travel_and_transportation": ("amenity=bus_station", .55), "bus_station": ("amenity=bus_station", .4),
    "shopping_mall": ("shop=mall", .45), "warehouse_club_store": ("shop=supermarket", .55), "department_store": ("shop=supermarket", .55),
    "food_and_beverage_store": ("shop=supermarket", .6), "convenience_store": ("", .6), "museum": ("tourism=museum", .5),
    "tourist_attraction": ("tourism=attraction", .5), "beach": ("natural=beach", .5), "community_center": ("amenity=community_centre", .55),
    "sport_or_fitness_facility": ("leisure=sports_centre", .6), "sports_and_recreation": ("leisure=sports_centre", .6),
    "auto_dealer": ("shop=car", .65), "automotive_service": ("shop=car_repair", .65), "radio_station": ("", .55),
}
DEFAULT_CONFIDENCE = .7

# Appellations relevées dans les adresses de plusieurs établissements voisins, absentes du nom officiel.
ALIASES = {("total odza", 3.786, 11.524): ["Total Borne 10"]}


def fold(text):
    text = unicodedata.normalize("NFD", text.lower().replace("œ", "oe"))
    return " ".join(re.findall(r"[a-z0-9]+", "".join(c for c in text if not unicodedata.combining(c))))


def clean(text):
    return re.sub(r"\s+", " ", re.sub(r"[;\t|\"]", " ", text)).strip(" ,.-")


def title(name):
    if len(name) > 4 and name.isupper():
        name = name.title().replace("'S", "'s")
    return name[:1].upper() + name[1:]


def by_name(name, kind):
    return next((OSM[tag] for pattern, tag in BY_NAME if pattern.match(name)), None) if kind == "OTHER" else None


class Spot:
    def __init__(self, name, others, kind, weight, words, lat, lon, source):
        self.name, self.kind, self.weight, self.words, self.lat, self.lon, self.source = name, kind, weight, words, lat, lon, source
        self.others = {o for o in others if fold(o) != fold(name)}
        self.keywords = []


def describe(tags, name):
    for tag, found in OSM.items():
        key, value = tag.split("=")
        if tags.get(key) == value:
            return found
    place = PLACES.get(tags.get("place"))
    if place:
        return (*place, "")
    for key, weight in (("office", 0), ("shop", 0), ("craft", 0), ("tourism", 0), ("amenity", 0), ("leisure", 0), ("healthcare", 1),
                        ("historic", 1), ("landuse", 0), ("building", 0), ("public_transport", 1), ("man_made", 0), ("natural", 0)):
        if key in tags:
            return "OTHER", weight, ""
    return None


def read_osm(path):
    spots, streets, cities, quarters = [], collections.defaultdict(list), [], []
    files = osmium.FileProcessor(path).with_areas(osmium.filter.KeyFilter(*NAMES)).with_filter(osmium.filter.KeyFilter(*NAMES))
    wkb = osmium.geom.WKBFactory()
    for o in files:
        tags = dict(o.tags)
        raw = [clean(v) for k in NAMES if k in tags for v in re.split(r"\s*;\s*", tags[k])]
        raw = [v for v in raw if v and not JUNK.match(v)]
        if not raw:
            continue
        name, others = title(raw[0]), {title(v) for v in raw[1:]}
        if o.is_node():
            lat, lon = o.location.lat, o.location.lon
        elif o.is_way():
            if tags.get("highway") in STREETS and tags.get("junction") != "roundabout":
                at = [(n.location.lat, n.location.lon) for n in o.nodes if n.location.valid()]
                if at:
                    streets[name].append((*at[len(at) // 2], others))
                continue
            if o.is_closed() or not o.nodes or not o.nodes[0].location.valid():
                continue  # les contours fermés reviennent sous forme de surface
            middle = o.nodes[len(o.nodes) // 2].location
            lat, lon = middle.lat, middle.lon
        elif o.is_area():
            try:
                shape = shapely.from_wkb(wkb.create_multipolygon(o))
            except RuntimeError:
                continue
            point = shape.representative_point()
            lat, lon = point.y, point.x
            if tags.get("boundary") == "administrative":
                if tags.get("admin_level") in ("8", "9", "10"):
                    quarters.append((int(tags["admin_level"]), name, shape))
                if tags.get("admin_level") != "10":
                    continue
                tags["place"] = "suburb"
        else:
            continue
        found = describe(tags, name)
        if CROSSROADS.match(name):
            found = ("CROSSROADS", 4, "carrefour")
        if not found:
            # Un nom posé seul sur la carte est presque toujours un lieu-dit (« Borne 12 »).
            if not o.is_node() or any(k in tags for k in ("highway", "waterway", "power", "barrier", "route", "railway")):
                continue
            found = ("NEIGHBORHOOD", 3, "")
        found = by_name(name, found[0]) or found
        kind, weight, words = found
        for key in ("brand", "operator"):
            if key in tags and fold(tags[key]) not in fold(name):
                words += " " + clean(tags[key])
        if tags.get("place") in ("city", "town"):
            cities.append((name, lat, lon, tags["place"]))
        spots.append(Spot(name, others, kind, weight, words, lat, lon, "OSM"))
    return spots, streets, cities, quarters


def read_overture(source):
    path = pathlib.Path(source)
    db = duckdb.connect(str(path), read_only=True) if path.exists() else duckdb.connect()
    if not path.exists():
        db.sql("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2'; SET http_timeout=120000; SET http_retries=8")
        db.sql(f"""CREATE TABLE p AS SELECT * EXCLUDE (geometry) FROM read_parquet(
            's3://overturemaps-us-west-2/release/{source}/theme=places/type=place/*', hive_partitioning=1)
            WHERE bbox.xmin BETWEEN 8.3 AND 16.3 AND bbox.ymin BETWEEN 1.6 AND 13.1""")
    rows = db.execute("""SELECT names.primary, coalesce(map_values(names.common), []), basic_category, confidence, addresses[1].freeform,
        bbox.ymin, bbox.xmin, coalesce(operating_status, 'open') FROM p WHERE addresses[1].country = 'CM'""").fetchall()
    # Quand un établissement n'a pas été placé, le fournisseur l'empile au centre de la ville : position fausse, on l'écarte.
    piles = collections.Counter((round(r[5], 4), round(r[6], 4)) for r in rows)
    spots = []
    for name, common, category, confidence, address, lat, lon, status in rows:
        name = clean(name or "")
        tag, minimum = OVERTURE.get(category, (None, DEFAULT_CONFIDENCE))
        if (status != "open" or confidence < minimum or piles[round(lat, 4), round(lon, 4)] >= 4 or JUNK.match(name)
                or not 2 < len(name) <= 70 or re.search(r"\d{6}|https?:|@", name) or not re.search(r"[^\W\d_]", name)):
            continue
        if category in ("river", "mountain", "lake"):
            continue
        if tag and tag.startswith("place="):
            found = (*PLACES[tag.split("=")[1]], "place")
        else:
            found = OSM.get(tag) or ("OTHER", 1 if category == "historic_site" else 0, "")
        if CROSSROADS.match(name):
            found = ("CROSSROADS", 4, "carrefour")
        found = by_name(name, found[0]) or found
        spot = Spot(title(name), {title(clean(v)) for v in common if v and not re.search(r"[^\x00-ɏ’]", v)}, *found, lat, lon, "Overture")
        if address and not re.search(r"\d{6}|@", address):
            spot.keywords.append(clean(address)[:90])
        spots.append(spot)
    return spots


def merge(spots, extra):
    """Ajoute les lieux d'Overture, en complétant ceux d'OpenStreetMap plutôt qu'en les doublant."""
    tree = cKDTree([(s.lat, s.lon) for s in spots])
    added, merged, misplaced = [], 0, 0
    known = collections.defaultdict(list)
    for s in spots:
        for name in (s.name, *s.others):
            known[frozenset(set(fold(name).split()) - GENERIC)].append((s.lat, s.lon))
    for e in extra:
        words = set(fold(e.name).split()) - GENERIC
        twin = None
        for i in tree.query_ball_point((e.lat, e.lon), 300 / M):
            s = spots[i]
            mine = set(fold(s.name).split()) - GENERIC
            away = max(abs(s.lat - e.lat), abs(s.lon - e.lon)) * M
            # « Tradex » et « Tradex Eleveur » à 80 m l'un de l'autre sont la même station.
            if mine == words or (s.kind == e.kind and s.kind != "OTHER" and away < 150 and mine and (mine <= words or words <= mine)):
                twin = s
                break
        if twin:
            merged += 1
            if fold(e.name) != fold(twin.name):
                if len(words) > len(set(fold(twin.name).split()) - GENERIC):
                    twin.others.add(twin.name)
                    twin.name = e.name
                else:
                    twin.others.add(e.name)
            twin.keywords += e.keywords
        elif len(words) > 1 and any(abs(a - e.lat) + abs(b - e.lon) < 15_000 / M for a, b in known[frozenset(words)]):
            misplaced += 1  # même nom ailleurs dans la ville : la position d'OpenStreetMap fait foi
        else:
            added.append(e)
    seen, unique = {}, []
    for e in added:
        key = fold(e.name)
        if any(abs(a - e.lat) + abs(b - e.lon) < 400 / M for a, b in seen.get(key, [])):
            continue
        seen.setdefault(key, []).append((e.lat, e.lon))
        unique.append(e)
    print(f"Overture : {merged} fusionnés, {misplaced} mal placés, {len(unique)} ajoutés")
    return spots + unique


def unique_osm(spots):
    seen, kept = collections.defaultdict(list), []
    for s in sorted(spots, key=lambda s: -s.weight):
        key = fold(s.name)
        radius = (8000 if s.kind == "CITY" else 1500 if s.kind in ("NEIGHBORHOOD", "VILLAGE") else 250) / M
        if any(abs(a - s.lat) + abs(b - s.lon) < radius and (k == s.kind or s.kind in ("NEIGHBORHOOD", "VILLAGE")) for a, b, k in seen[key]):
            continue
        seen[key].append((s.lat, s.lon, s.kind))
        kept.append(s)
    return kept


def main(pbf, overture):
    osm, streets, cities, quarters = read_osm(pbf)
    print(f"OpenStreetMap : {len(osm)} lieux, {len(streets)} noms de rue, {len(cities)} villes")
    for (key, lat, lon), names in ALIASES.items():
        for s in osm:
            if fold(s.name) == key and abs(s.lat - lat) + abs(s.lon - lon) < .004:
                s.others.update(names)
    spots = merge(unique_osm(osm), read_overture(overture))

    city_tree = cKDTree([(c[1], c[2]) for c in cities])

    def city(lat, lon):
        best = None
        for d, i in zip(*city_tree.query((lat, lon), k=8)):
            reach = 16_000 if cities[i][3] == "city" else 6_000
            if d * M < reach and (best is None or d * M / reach < best[0]):
                best = (d * M / reach, cities[i][0])
        return best[1] if best else ""

    for s in spots:
        if s.kind == "VILLAGE" and (lambda d, i: d * M < 12_000 and cities[i][3] == "city")(*city_tree.query((s.lat, s.lon))):
            s.kind, s.weight = "NEIGHBORHOOD", 4  # en ville, les anciens villages sont des quartiers

    # Une rue est découpée en dizaines de tronçons : un seul résultat par ville.
    for name, parts in streets.items():
        groups = collections.defaultdict(list)
        for lat, lon, others in parts:
            groups[city(lat, lon) or f"{lat:.1f},{lon:.1f}"].append((lat, lon, others))
        for group in groups.values():
            group.sort()
            lat, lon, _ = group[len(group) // 2]
            spots.append(Spot(name, set().union(*(g[2] for g in group)), "STREET", -1, "", lat, lon, "OSM"))

    areas = [s for s in spots if s.kind in ("NEIGHBORHOOD", "CROSSROADS", "VILLAGE")]
    area_tree = cKDTree([(a.lat, a.lon) for a in areas])
    quarters.sort(key=lambda q: -q[0])
    shapes = STRtree([q[2] for q in quarters])
    lines = []
    for s in spots:
        inside = sorted((quarters[i] for i in shapes.query(shapely.Point(s.lon, s.lat), predicate="within")), key=lambda q: -q[0])
        reach = {"NEIGHBORHOOD": 900, "CROSSROADS": 900}.get(s.kind, 700)
        close = sorted(((areas[i].lat - s.lat) ** 2 + (areas[i].lon - s.lon) ** 2, i)
                       for i in area_tree.query_ball_point((s.lat, s.lon), reach / M))
        near = [areas[i].name for _, i in close if areas[i] is not s and fold(areas[i].name) != fold(s.name)][:5]
        far = [areas[i] for i in area_tree.query((s.lat, s.lon), k=12)[1]]
        quarter = next((q[1] for q in inside if q[0] == 10), None) or next(
            (a.name for a in far if a.kind != "CROSSROADS" and a is not s and ((a.lat - s.lat) ** 2 + (a.lon - s.lon) ** 2) ** .5 * M < 2500), "")
        town = city(s.lat, s.lon)
        detail = [] if s.kind == "CITY" else [p for p in (quarter, town) if p and fold(p) != fold(s.name)]
        around = list(dict.fromkeys([*near, *(q[1] for q in inside), *s.keywords, s.words.strip()]))
        lines.append("\t".join([s.name, ";".join(sorted(s.others)[:6]), s.kind, f"{s.lat:.5f}", f"{s.lon:.5f}", ", ".join(dict.fromkeys(detail)),
                                ";".join(a for a in around if a), f"{s.weight:g}"]))
    lines.sort()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT, "wb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0) as out:
        out.write("\n".join(lines).encode())
    print(len(lines), "lieux,", OUT.stat().st_size // 1024, "Ko", collections.Counter(l.split("\t")[2] for l in lines).most_common())


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
