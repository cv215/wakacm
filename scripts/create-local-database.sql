-- À exécuter avec un compte administrateur MySQL si vous n'utilisez pas Docker.
-- Remplacez le mot de passe par la valeur de WAKACM_DB_PASSWORD de votre fichier .env.
CREATE DATABASE IF NOT EXISTS wakacm CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE DATABASE IF NOT EXISTS wakacm_test CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER IF NOT EXISTS 'wakacm'@'localhost' IDENTIFIED BY 'REMPLACER';
GRANT ALL PRIVILEGES ON wakacm.* TO 'wakacm'@'localhost';
GRANT ALL PRIVILEGES ON wakacm_test.* TO 'wakacm'@'localhost';
