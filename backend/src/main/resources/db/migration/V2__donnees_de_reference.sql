-- Données de référence : rôles, permissions, découpage administratif, catégories, fonctionnalités.

INSERT INTO roles (name) VALUES ('SUPER_ADMIN'), ('ADMIN'), ('USER');

INSERT INTO permissions (code, super_admin_only) VALUES
  ('STATS_VIEW', FALSE), ('USERS_MANAGE', FALSE), ('GEOGRAPHY_MANAGE', FALSE), ('LANDMARKS_MANAGE', FALSE),
  ('CONTRIBUTIONS_VALIDATE', FALSE), ('REPORTS_VALIDATE', FALSE), ('BUSINESSES_MANAGE', FALSE),
  ('LOGS_VIEW', FALSE), ('MONITORING_VIEW', FALSE),
  ('ADMINS_MANAGE', TRUE), ('SETTINGS_MANAGE', TRUE), ('FEATURES_MANAGE', TRUE);

INSERT INTO role_permissions (role_id, permission_id)
  SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.name = 'SUPER_ADMIN';
INSERT INTO role_permissions (role_id, permission_id)
  SELECT r.id, p.id FROM roles r JOIN permissions p
    ON p.code IN ('STATS_VIEW', 'CONTRIBUTIONS_VALIDATE', 'REPORTS_VALIDATE') WHERE r.name = 'ADMIN';

INSERT INTO regions (name, capital) VALUES
  ('Adamaoua', 'Ngaoundéré'), ('Centre', 'Yaoundé'), ('Est', 'Bertoua'), ('Extrême-Nord', 'Maroua'),
  ('Littoral', 'Douala'), ('Nord', 'Garoua'), ('Nord-Ouest', 'Bamenda'), ('Ouest', 'Bafoussam'),
  ('Sud', 'Ebolowa'), ('Sud-Ouest', 'Buea');

INSERT INTO departments (region_id, name)
SELECT r.id, d.name FROM regions r JOIN (
  SELECT 'Adamaoua' AS region, 'Djérem' AS name UNION ALL SELECT 'Adamaoua', 'Faro-et-Déo'
  UNION ALL SELECT 'Adamaoua', 'Mayo-Banyo' UNION ALL SELECT 'Adamaoua', 'Mbéré' UNION ALL SELECT 'Adamaoua', 'Vina'
  UNION ALL SELECT 'Centre', 'Haute-Sanaga' UNION ALL SELECT 'Centre', 'Lekié' UNION ALL SELECT 'Centre', 'Mbam-et-Inoubou'
  UNION ALL SELECT 'Centre', 'Mbam-et-Kim' UNION ALL SELECT 'Centre', 'Méfou-et-Afamba' UNION ALL SELECT 'Centre', 'Méfou-et-Akono'
  UNION ALL SELECT 'Centre', 'Mfoundi' UNION ALL SELECT 'Centre', 'Nyong-et-Kellé' UNION ALL SELECT 'Centre', 'Nyong-et-Mfoumou'
  UNION ALL SELECT 'Centre', 'Nyong-et-So''o'
  UNION ALL SELECT 'Est', 'Boumba-et-Ngoko' UNION ALL SELECT 'Est', 'Haut-Nyong' UNION ALL SELECT 'Est', 'Kadey'
  UNION ALL SELECT 'Est', 'Lom-et-Djérem'
  UNION ALL SELECT 'Extrême-Nord', 'Diamaré' UNION ALL SELECT 'Extrême-Nord', 'Logone-et-Chari'
  UNION ALL SELECT 'Extrême-Nord', 'Mayo-Danay' UNION ALL SELECT 'Extrême-Nord', 'Mayo-Kani'
  UNION ALL SELECT 'Extrême-Nord', 'Mayo-Sava' UNION ALL SELECT 'Extrême-Nord', 'Mayo-Tsanaga'
  UNION ALL SELECT 'Littoral', 'Moungo' UNION ALL SELECT 'Littoral', 'Nkam' UNION ALL SELECT 'Littoral', 'Sanaga-Maritime'
  UNION ALL SELECT 'Littoral', 'Wouri'
  UNION ALL SELECT 'Nord', 'Bénoué' UNION ALL SELECT 'Nord', 'Faro' UNION ALL SELECT 'Nord', 'Mayo-Louti'
  UNION ALL SELECT 'Nord', 'Mayo-Rey'
  UNION ALL SELECT 'Nord-Ouest', 'Boyo' UNION ALL SELECT 'Nord-Ouest', 'Bui' UNION ALL SELECT 'Nord-Ouest', 'Donga-Mantung'
  UNION ALL SELECT 'Nord-Ouest', 'Menchum' UNION ALL SELECT 'Nord-Ouest', 'Mezam' UNION ALL SELECT 'Nord-Ouest', 'Momo'
  UNION ALL SELECT 'Nord-Ouest', 'Ngo-Ketunjia'
  UNION ALL SELECT 'Ouest', 'Bamboutos' UNION ALL SELECT 'Ouest', 'Haut-Nkam' UNION ALL SELECT 'Ouest', 'Hauts-Plateaux'
  UNION ALL SELECT 'Ouest', 'Koung-Khi' UNION ALL SELECT 'Ouest', 'Menoua' UNION ALL SELECT 'Ouest', 'Mifi'
  UNION ALL SELECT 'Ouest', 'Ndé' UNION ALL SELECT 'Ouest', 'Noun'
  UNION ALL SELECT 'Sud', 'Dja-et-Lobo' UNION ALL SELECT 'Sud', 'Mvila' UNION ALL SELECT 'Sud', 'Océan'
  UNION ALL SELECT 'Sud', 'Vallée-du-Ntem'
  UNION ALL SELECT 'Sud-Ouest', 'Fako' UNION ALL SELECT 'Sud-Ouest', 'Koupé-Manengouba' UNION ALL SELECT 'Sud-Ouest', 'Lebialem'
  UNION ALL SELECT 'Sud-Ouest', 'Manyu' UNION ALL SELECT 'Sud-Ouest', 'Meme' UNION ALL SELECT 'Sud-Ouest', 'Ndian'
) d ON d.region = r.name;

-- Centres-villes approximatifs : ils servent à centrer la carte, pas à guider.
INSERT INTO cities (region_id, name, latitude, longitude)
SELECT r.id, c.name, c.lat, c.lon FROM regions r JOIN (
  SELECT 'Centre' AS region, 'Yaoundé' AS name, 3.8667 AS lat, 11.5167 AS lon
  UNION ALL SELECT 'Littoral', 'Douala', 4.0483, 9.7043
  UNION ALL SELECT 'Ouest', 'Bafoussam', 5.4778, 10.4176
  UNION ALL SELECT 'Nord-Ouest', 'Bamenda', 5.9597, 10.1459
  UNION ALL SELECT 'Nord', 'Garoua', 9.3014, 13.3977
  UNION ALL SELECT 'Extrême-Nord', 'Maroua', 10.5910, 14.3159
  UNION ALL SELECT 'Adamaoua', 'Ngaoundéré', 7.3277, 13.5847
  UNION ALL SELECT 'Est', 'Bertoua', 4.5773, 13.6846
  UNION ALL SELECT 'Sud', 'Ebolowa', 2.9000, 11.1500
  UNION ALL SELECT 'Sud', 'Kribi', 2.9391, 9.9100
  UNION ALL SELECT 'Sud-Ouest', 'Limbé', 4.0242, 9.2149
  UNION ALL SELECT 'Sud-Ouest', 'Buea', 4.1527, 9.2410
  UNION ALL SELECT 'Ouest', 'Foumban', 5.7268, 10.9009
  UNION ALL SELECT 'Ouest', 'Dschang', 5.4443, 10.0533
) c ON c.region = r.name;

INSERT INTO landmark_categories (code) VALUES
  ('CROSSROADS'), ('MARKET'), ('HOSPITAL'), ('PHARMACY'), ('UNIVERSITY'), ('SCHOOL'), ('RESTAURANT'), ('HOTEL'),
  ('FUEL'), ('GARAGE'), ('ADMINISTRATION'), ('MONUMENT'), ('TOURISM'), ('TRANSPORT'), ('WORSHIP'), ('OTHER');

INSERT INTO business_categories (code) VALUES
  ('MARKET'), ('HOSPITAL'), ('PHARMACY'), ('UNIVERSITY'), ('SCHOOL'), ('RESTAURANT'), ('HOTEL'), ('FUEL'),
  ('GARAGE'), ('ADMINISTRATION'), ('OTHER');

-- Seules les fonctionnalités réellement livrées figurent ici : un interrupteur ne peut pas activer du code absent.
INSERT INTO feature_flags (code, state) VALUES
  ('VOICE_GUIDANCE', 'ENABLED'), ('MAP_3D', 'ENABLED'), ('OFFLINE_MAPS', 'ENABLED'), ('REPORTS', 'ENABLED'),
  ('ROAD_RATINGS', 'ENABLED'), ('CONTRIBUTIONS', 'ENABLED'), ('TRIP_SHARING', 'ENABLED'), ('FAVORITES', 'ENABLED'),
  ('HISTORY', 'ENABLED'), ('NEARBY', 'ENABLED'), ('BUSINESSES', 'ENABLED'), ('TOURISM', 'ENABLED'),
  ('NOTIFICATIONS', 'ENABLED');
INSERT INTO feature_rollouts (feature_id, percentage) SELECT id, 100 FROM feature_flags;
INSERT INTO feature_configurations (feature_id, config_key, config_value, min_value, max_value)
  SELECT id, 'durationHours', 4, 1, 48 FROM feature_flags WHERE code = 'TRIP_SHARING'
  UNION ALL SELECT id, 'maxTiles', 3000, 200, 10000 FROM feature_flags WHERE code = 'OFFLINE_MAPS'
  UNION ALL SELECT id, 'radiusMeters', 3000, 500, 20000 FROM feature_flags WHERE code = 'NEARBY';

INSERT INTO application_settings (setting_key, setting_value, description, internal) VALUES
  ('alerts.traffic.hours', '2', 'Durée d''affichage d''un embouteillage validé (heures)', FALSE),
  ('alerts.accident.hours', '6', 'Durée d''affichage d''un accident validé (heures)', FALSE),
  ('alerts.road.days', '30', 'Durée d''affichage d''un problème de route validé (jours)', FALSE);

-- Catégories ajoutées avec les adresses des particuliers.
INSERT INTO landmark_categories (code) VALUES ('HOME'), ('SHOP');
