-- Adresse « à corriger » (statut TO_FIX) : ce que l'examen demande de reprendre et son message.
ALTER TABLE landmarks ADD COLUMN fix_issues VARCHAR(200) NULL;
ALTER TABLE landmarks ADD COLUMN fix_comment VARCHAR(500) NULL;
