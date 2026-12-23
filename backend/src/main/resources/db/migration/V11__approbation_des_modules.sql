-- Cahier des charges 11.0 : l'avancement d'un module (livré, approuvé…) est distinct de son activation.
-- Les fonctionnalités déjà livrées et utilisées sont approuvées ; les modules du cahier des charges qui ne sont pas
-- encore développés sont inscrits « non commencés » et coupés : le serveur refuse de les activer tant que leur code
-- n'est pas livré.
ALTER TABLE feature_flags ADD COLUMN delivery VARCHAR(30) NOT NULL DEFAULT 'APPROVED';
ALTER TABLE feature_flags ADD COLUMN review_note VARCHAR(500) NULL;
ALTER TABLE feature_flags ADD COLUMN reviewed_by VARCHAR(190) NULL;
ALTER TABLE feature_flags ADD COLUMN reviewed_at TIMESTAMPTZ(6) NULL;
ALTER TABLE feature_flags ADD CONSTRAINT ck_feature_delivery CHECK (delivery IN
  ('NOT_STARTED', 'IN_DEVELOPMENT', 'READY_FOR_REVIEW', 'APPROVED', 'CHANGES_REQUIRED', 'REJECTED'));

INSERT INTO feature_flags (code, state, delivery) VALUES
  ('BUSINESS_PORTAL', 'DISABLED', 'NOT_STARTED'),
  ('SUBSCRIPTIONS', 'DISABLED', 'NOT_STARTED'),
  ('PAYMENTS_ORANGE_MONEY', 'DISABLED', 'NOT_STARTED'),
  ('PAYMENTS_MTN_MOMO', 'DISABLED', 'NOT_STARTED'),
  ('PAYMENTS_CARD', 'DISABLED', 'NOT_STARTED'),
  ('BUSINESS_BOOST', 'DISABLED', 'NOT_STARTED'),
  ('BUSINESS_ANALYTICS', 'DISABLED', 'NOT_STARTED'),
  ('MULTI_LOCATION', 'DISABLED', 'NOT_STARTED'),
  ('BUSINESS_NOTIFICATIONS', 'DISABLED', 'NOT_STARTED'),
  ('ROAD_INCIDENTS', 'DISABLED', 'NOT_STARTED'),
  ('MOBILITY_YANGO', 'DISABLED', 'NOT_STARTED'),
  ('SOCIAL_SHARING', 'DISABLED', 'NOT_STARTED')
ON CONFLICT (code) DO NOTHING;

INSERT INTO feature_rollouts (feature_id, percentage)
  SELECT f.id, 100 FROM feature_flags f
  WHERE NOT EXISTS (SELECT 1 FROM feature_rollouts r WHERE r.feature_id = f.id);
