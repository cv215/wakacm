-- Heures d'ouverture et de fermeture d'un lieu (pharmacie, supermarché…), à l'heure du Cameroun.
-- Vides pour un domicile et pour les lieux enregistrés avant : rien n'est inventé.
-- Ouverture égale à la fermeture : ouvert 24 h/24. Fermeture avant l'ouverture : ouvert la nuit (ex. 18:00 – 02:00).
ALTER TABLE landmarks ADD COLUMN opening_time TIME;
ALTER TABLE landmarks ADD COLUMN closing_time TIME;
