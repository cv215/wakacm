-- Le lien de réinitialisation devient un code à 6 chiffres : on compte les essais ratés pour chaque code.
ALTER TABLE password_reset_tokens ADD COLUMN failures INT NOT NULL DEFAULT 0;

-- Autre nom du quartier ou secteur, indiqué par l'auteur d'une adresse.
ALTER TABLE landmarks ADD COLUMN sector VARCHAR(100) NULL AFTER neighborhood;
