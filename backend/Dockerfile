FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /src
COPY pom.xml .
RUN mvn -q -B dependency:go-offline
COPY src ./src
RUN mvn -q -B package

FROM eclipse-temurin:17-jre
RUN useradd --system --uid 10001 wakacm && mkdir -p /data/uploads /app/uploads && chown -R wakacm /data /app
WORKDIR /app
COPY --from=build /src/target/wakacm-backend.jar app.jar
USER wakacm
ENV WAKACM_UPLOAD_DIR=/data/uploads
# Réglé pour un petit serveur (fraction de processeur, 512 Mo) : compilation rapide C1 seulement, ramasse-miettes
# simple, piles de threads réduites. Le démarrage est nettement plus court et la mémoire reste sous la limite.
ENV JAVA_OPTS="-XX:MaxRAMPercentage=70 -XX:TieredStopAtLevel=1 -XX:+UseSerialGC -XX:CICompilerCount=1 -Xss512k -XX:ReservedCodeCacheSize=64m -Dspring.jmx.enabled=false -Djava.security.egd=file:/dev/./urandom"
EXPOSE 8080
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar app.jar"]
