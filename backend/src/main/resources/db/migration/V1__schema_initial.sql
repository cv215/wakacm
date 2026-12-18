-- WAKACM : schéma initial (MySQL 8). Toutes les dates sont en UTC.

-- ---------------------------------------------------------------- Authentification et utilisateurs
CREATE TABLE roles (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(30) NOT NULL,
  CONSTRAINT uk_roles_name UNIQUE (name)
);

CREATE TABLE permissions (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(60) NOT NULL,
  super_admin_only BIT(1) NOT NULL DEFAULT b'0',
  CONSTRAINT uk_permissions_code UNIQUE (code)
);

CREATE TABLE role_permissions (
  role_id BIGINT NOT NULL,
  permission_id BIGINT NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  CONSTRAINT fk_rp_role FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE CASCADE,
  CONSTRAINT fk_rp_permission FOREIGN KEY (permission_id) REFERENCES permissions (id) ON DELETE CASCADE
);

CREATE TABLE users (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  first_name VARCHAR(80) NOT NULL,
  last_name VARCHAR(80) NOT NULL,
  phone VARCHAR(20) NULL,
  email VARCHAR(190) NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  role_id BIGINT NOT NULL,
  enabled BIT(1) NOT NULL DEFAULT b'1',
  must_change_password BIT(1) NOT NULL DEFAULT b'0',
  failed_login_attempts INT NOT NULL DEFAULT 0,
  locked_until DATETIME(6) NULL,
  last_login_at DATETIME(6) NULL,
  language VARCHAR(5) NOT NULL DEFAULT 'fr',
  theme VARCHAR(10) NOT NULL DEFAULT 'light',
  history_retention_days INT NULL,
  created_at DATETIME(6) NOT NULL,
  CONSTRAINT uk_users_email UNIQUE (email),
  CONSTRAINT uk_users_phone UNIQUE (phone),
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles (id),
  INDEX ix_users_created (created_at)
);

CREATE TABLE user_sessions (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  refresh_token_hash VARCHAR(64) NOT NULL,
  previous_token_hash VARCHAR(64) NULL,
  rotated_at DATETIME(6) NULL,
  user_agent VARCHAR(255) NULL,
  last_used_at DATETIME(6) NOT NULL,
  expires_at DATETIME(6) NOT NULL,
  revoked_at DATETIME(6) NULL,
  created_at DATETIME(6) NOT NULL,
  CONSTRAINT uk_sessions_token UNIQUE (refresh_token_hash),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  INDEX ix_sessions_previous (previous_token_hash)
);

CREATE TABLE password_reset_tokens (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  token_hash VARCHAR(64) NOT NULL,
  expires_at DATETIME(6) NOT NULL,
  used_at DATETIME(6) NULL,
  created_at DATETIME(6) NOT NULL,
  CONSTRAINT uk_reset_token UNIQUE (token_hash),
  CONSTRAINT fk_reset_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------- Géographie
CREATE TABLE regions (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  capital VARCHAR(80) NOT NULL,
  CONSTRAINT uk_regions_name UNIQUE (name)
);

CREATE TABLE departments (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  region_id BIGINT NOT NULL,
  name VARCHAR(80) NOT NULL,
  CONSTRAINT uk_departments UNIQUE (region_id, name),
  CONSTRAINT fk_departments_region FOREIGN KEY (region_id) REFERENCES regions (id)
);

CREATE TABLE subdivisions (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  department_id BIGINT NOT NULL,
  name VARCHAR(100) NOT NULL,
  CONSTRAINT uk_subdivisions UNIQUE (department_id, name),
  CONSTRAINT fk_subdivisions_department FOREIGN KEY (department_id) REFERENCES departments (id)
);

CREATE TABLE cities (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  region_id BIGINT NOT NULL,
  name VARCHAR(100) NOT NULL,
  latitude DOUBLE NOT NULL,
  longitude DOUBLE NOT NULL,
  CONSTRAINT uk_cities UNIQUE (region_id, name),
  CONSTRAINT fk_cities_region FOREIGN KEY (region_id) REFERENCES regions (id),
  INDEX ix_cities_name (name)
);

CREATE TABLE neighborhoods (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  city_id BIGINT NOT NULL,
  name VARCHAR(100) NOT NULL,
  latitude DOUBLE NOT NULL,
  longitude DOUBLE NOT NULL,
  CONSTRAINT uk_neighborhoods UNIQUE (city_id, name),
  CONSTRAINT fk_neighborhoods_city FOREIGN KEY (city_id) REFERENCES cities (id),
  INDEX ix_neighborhoods_coord (latitude, longitude)
);

-- Référentiel routier propre à WAKACM. Le calcul d'itinéraire s'appuie sur OpenStreetMap ;
-- ces tables accueilleront les compléments validés par l'administration.
CREATE TABLE roads (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  city_id BIGINT NULL,
  name VARCHAR(150) NOT NULL,
  road_type VARCHAR(30) NOT NULL,
  CONSTRAINT fk_roads_city FOREIGN KEY (city_id) REFERENCES cities (id)
);

CREATE TABLE road_segments (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  road_id BIGINT NOT NULL,
  position_index INT NOT NULL,
  path LINESTRING NOT NULL SRID 4326,
  CONSTRAINT uk_segments UNIQUE (road_id, position_index),
  CONSTRAINT fk_segments_road FOREIGN KEY (road_id) REFERENCES roads (id) ON DELETE CASCADE,
  SPATIAL INDEX sx_segments_path (path)
);

CREATE TABLE landmark_categories (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(40) NOT NULL,
  CONSTRAINT uk_landmark_categories UNIQUE (code)
);

CREATE TABLE landmarks (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  category_id BIGINT NOT NULL,
  name VARCHAR(150) NOT NULL,
  description VARCHAR(1000) NULL,
  city VARCHAR(100) NULL,
  latitude DOUBLE NOT NULL,
  longitude DOUBLE NOT NULL,
  location POINT GENERATED ALWAYS AS (ST_SRID(POINT(longitude, latitude), 4326)) STORED NOT NULL SRID 4326,
  status VARCHAR(20) NOT NULL,
  created_by BIGINT NULL,
  created_at DATETIME(6) NOT NULL,
  CONSTRAINT fk_landmarks_category FOREIGN KEY (category_id) REFERENCES landmark_categories (id),
  CONSTRAINT fk_landmarks_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  INDEX ix_landmarks_status_name (status, name),
  SPATIAL INDEX sx_landmarks_location (location)
);

CREATE TABLE local_place_names (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  landmark_id BIGINT NOT NULL,
  name VARCHAR(150) NOT NULL,
  CONSTRAINT uk_local_names UNIQUE (landmark_id, name),
  CONSTRAINT fk_local_names_landmark FOREIGN KEY (landmark_id) REFERENCES landmarks (id) ON DELETE CASCADE,
  INDEX ix_local_names (name)
);

-- ---------------------------------------------------------------- Navigation
CREATE TABLE trips (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  mode VARCHAR(20) NOT NULL,
  status VARCHAR(20) NOT NULL,
  origin_label VARCHAR(200) NOT NULL,
  destination_label VARCHAR(200) NOT NULL,
  destination_latitude DOUBLE NOT NULL,
  destination_longitude DOUBLE NOT NULL,
  distance_m INT NOT NULL,
  started_at DATETIME(6) NOT NULL,
  ended_at DATETIME(6) NULL,
  reroute_count INT NOT NULL DEFAULT 0,
  last_latitude DOUBLE NULL,
  last_longitude DOUBLE NULL,
  last_position_at DATETIME(6) NULL,
  remaining_m INT NULL,
  remaining_s INT NULL,
  created_at DATETIME(6) NOT NULL,
  CONSTRAINT fk_trips_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  INDEX ix_trips_user_started (user_id, started_at),
  INDEX ix_trips_status (status),
  INDEX ix_trips_started (started_at)
);

CREATE TABLE trip_routes (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  trip_id BIGINT NULL,
  mode VARCHAR(20) NOT NULL,
  origin_label VARCHAR(200) NOT NULL,
  destination_label VARCHAR(200) NOT NULL,
  distance_m INT NOT NULL,
  duration_s INT NOT NULL,
  shape MEDIUMTEXT NOT NULL,
  payload MEDIUMTEXT NOT NULL,
  created_at DATETIME(6) NOT NULL,
  CONSTRAINT fk_trip_routes_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_trip_routes_trip FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE,
  INDEX ix_trip_routes_created (created_at)
);

-- Points de passage significatifs (départ, recalculs, arrivée). Le tracé GPS complet n'est jamais conservé.
CREATE TABLE trip_route_points (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  trip_id BIGINT NOT NULL,
  point_type VARCHAR(20) NOT NULL,
  latitude DOUBLE NOT NULL,
  longitude DOUBLE NOT NULL,
  created_at DATETIME(6) NOT NULL,
  CONSTRAINT fk_trip_points_trip FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE
);

CREATE TABLE trip_events (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  trip_id BIGINT NOT NULL,
  event_type VARCHAR(30) NOT NULL,
  created_at DATETIME(6) NOT NULL,
  CONSTRAINT fk_trip_events_trip FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE
);

CREATE TABLE favorite_places (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  label VARCHAR(200) NOT NULL,
  detail VARCHAR(255) NULL,
  latitude DOUBLE NOT NULL,
  longitude DOUBLE NOT NULL,
  created_at DATETIME(6) NOT NULL,
  CONSTRAINT uk_favorites UNIQUE (user_id, latitude, longitude),
  CONSTRAINT fk_favorites_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE offline_map_downloads (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  name VARCHAR(120) NOT NULL,
  south DOUBLE NOT NULL,
  west DOUBLE NOT NULL,
  north DOUBLE NOT NULL,
  east DOUBLE NOT NULL,
  tile_count INT NOT NULL,
  created_at DATETIME(6) NOT NULL,
  CONSTRAINT fk_offline_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------- Signalements
CREATE TABLE reports (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  type VARCHAR(30) NOT NULL,
  status VARCHAR(20) NOT NULL,
  description VARCHAR(1000) NULL,
  latitude DOUBLE NOT NULL,
  longitude DOUBLE NOT NULL,
  location POINT GENERATED ALWAYS AS (ST_SRID(POINT(longitude, latitude), 4326)) STORED NOT NULL SRID 4326,
  validated_at DATETIME(6) NULL,
  expires_at DATETIME(6) NULL,
  created_at DATETIME(6) NOT NULL,
  CONSTRAINT fk_reports_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  INDEX ix_reports_status_created (status, created_at),
  SPATIAL INDEX sx_reports_location (location)
);

CREATE TABLE report_photos (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  report_id BIGINT NOT NULL,
  file_name VARCHAR(60) NOT NULL,
  created_at DATETIME(6) NOT NULL,
  CONSTRAINT fk_report_photos FOREIGN KEY (report_id) REFERENCES reports (id) ON DELETE CASCADE
);

CREATE TABLE report_validations (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  report_id BIGINT NOT NULL,
  validator_id BIGINT NULL,
  decision VARCHAR(20) NOT NULL,
  comment VARCHAR(500) NULL,
  created_at DATETIME(6) NOT NULL,
  CONSTRAINT fk_validations_report FOREIGN KEY (report_id) REFERENCES reports (id) ON DELETE CASCADE,
  CONSTRAINT fk_validations_user FOREIGN KEY (validator_id) REFERENCES users (id) ON DELETE SET NULL
);

CREATE TABLE road_conditions (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  road_name VARCHAR(150) NULL,
  rating INT NOT NULL,
  comment VARCHAR(500) NULL,
  latitude DOUBLE NOT NULL,
  longitude DOUBLE NOT NULL,
  status VARCHAR(20) NOT NULL,
  created_at DATETIME(6) NOT NULL,
  CONSTRAINT ck_road_rating CHECK (rating BETWEEN 1 AND 5),
  CONSTRAINT fk_road_conditions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  INDEX ix_road_conditions (status, latitude, longitude)
);

-- ---------------------------------------------------------------- Établissements et tourisme
CREATE TABLE business_categories (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(40) NOT NULL,
  CONSTRAINT uk_business_categories UNIQUE (code)
);

CREATE TABLE businesses (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  category_id BIGINT NOT NULL,
  name VARCHAR(150) NOT NULL,
  description VARCHAR(2000) NULL,
  address VARCHAR(255) NULL,
  city VARCHAR(100) NULL,
  phone VARCHAR(30) NULL,
  opening_hours VARCHAR(255) NULL,
  services VARCHAR(500) NULL,
  latitude DOUBLE NOT NULL,
  longitude DOUBLE NOT NULL,
  created_at DATETIME(6) NOT NULL,
  CONSTRAINT fk_businesses_category FOREIGN KEY (category_id) REFERENCES business_categories (id),
  INDEX ix_businesses_name (name),
  INDEX ix_businesses_coord (latitude, longitude)
);

CREATE TABLE business_photos (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT NOT NULL,
  file_name VARCHAR(60) NOT NULL,
  created_at DATETIME(6) NOT NULL,
  CONSTRAINT fk_business_photos FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE
);

CREATE TABLE business_reviews (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT NOT NULL,
  user_id BIGINT NOT NULL,
  rating INT NOT NULL,
  comment VARCHAR(1000) NULL,
  created_at DATETIME(6) NOT NULL,
  CONSTRAINT ck_review_rating CHECK (rating BETWEEN 1 AND 5),
  CONSTRAINT uk_review UNIQUE (business_id, user_id),
  CONSTRAINT fk_reviews_business FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT fk_reviews_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE tourist_places (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  description VARCHAR(2000) NOT NULL,
  city VARCHAR(100) NULL,
  latitude DOUBLE NOT NULL,
  longitude DOUBLE NOT NULL,
  photo_file VARCHAR(60) NULL,
  created_at DATETIME(6) NOT NULL,
  INDEX ix_tourist_name (name)
);

-- ---------------------------------------------------------------- Partage
CREATE TABLE trip_shares (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  trip_id BIGINT NOT NULL,
  token_hash VARCHAR(64) NOT NULL,
  expires_at DATETIME(6) NOT NULL,
  revoked_at DATETIME(6) NULL,
  created_at DATETIME(6) NOT NULL,
  CONSTRAINT uk_share_token UNIQUE (token_hash),
  CONSTRAINT fk_shares_trip FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE
);

CREATE TABLE trip_share_access (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  share_id BIGINT NOT NULL,
  access_count INT NOT NULL DEFAULT 0,
  last_access_at DATETIME(6) NULL,
  CONSTRAINT uk_share_access UNIQUE (share_id),
  CONSTRAINT fk_share_access FOREIGN KEY (share_id) REFERENCES trip_shares (id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------- Administration
CREATE TABLE feature_flags (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(40) NOT NULL,
  state VARCHAR(20) NOT NULL,
  CONSTRAINT uk_feature_code UNIQUE (code)
);

CREATE TABLE feature_configurations (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  feature_id BIGINT NOT NULL,
  config_key VARCHAR(60) NOT NULL,
  config_value INT NOT NULL,
  min_value INT NOT NULL,
  max_value INT NOT NULL,
  CONSTRAINT uk_feature_config UNIQUE (feature_id, config_key),
  CONSTRAINT fk_feature_config FOREIGN KEY (feature_id) REFERENCES feature_flags (id) ON DELETE CASCADE
);

CREATE TABLE feature_rollouts (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  feature_id BIGINT NOT NULL,
  percentage INT NOT NULL DEFAULT 100,
  starts_at DATETIME(6) NULL,
  ends_at DATETIME(6) NULL,
  CONSTRAINT uk_rollout_feature UNIQUE (feature_id),
  CONSTRAINT ck_rollout_percentage CHECK (percentage BETWEEN 0 AND 100),
  CONSTRAINT fk_rollout_feature FOREIGN KEY (feature_id) REFERENCES feature_flags (id) ON DELETE CASCADE
);

CREATE TABLE admin_logs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  actor_id BIGINT NULL,
  actor_email VARCHAR(190) NOT NULL,
  action VARCHAR(60) NOT NULL,
  target VARCHAR(120) NULL,
  detail VARCHAR(1000) NULL,
  created_at DATETIME(6) NOT NULL,
  CONSTRAINT fk_admin_logs_actor FOREIGN KEY (actor_id) REFERENCES users (id) ON DELETE SET NULL,
  INDEX ix_admin_logs_created (created_at)
);

CREATE TABLE application_settings (
  setting_key VARCHAR(80) PRIMARY KEY,
  setting_value VARCHAR(500) NOT NULL,
  description VARCHAR(255) NULL,
  internal BIT(1) NOT NULL DEFAULT b'0',
  updated_at DATETIME(6) NULL
);

-- ---------------------------------------------------------------- Notifications
CREATE TABLE notifications (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  type VARCHAR(40) NOT NULL,
  subject VARCHAR(200) NULL,
  comment VARCHAR(500) NULL,
  read_at DATETIME(6) NULL,
  created_at DATETIME(6) NOT NULL,
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  INDEX ix_notifications_user (user_id, read_at)
);

CREATE TABLE notification_preferences (
  user_id BIGINT PRIMARY KEY,
  reports BIT(1) NOT NULL DEFAULT b'1',
  contributions BIT(1) NOT NULL DEFAULT b'1',
  trips BIT(1) NOT NULL DEFAULT b'1',
  CONSTRAINT fk_notification_prefs_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);
