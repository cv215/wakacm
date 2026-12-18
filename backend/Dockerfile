FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /src
COPY pom.xml .
RUN mvn -q -B dependency:go-offline
COPY src ./src
RUN mvn -q -B package

FROM eclipse-temurin:17-jre
RUN useradd --system --uid 10001 wakacm && mkdir -p /data/uploads && chown -R wakacm /data
WORKDIR /app
COPY --from=build /src/target/wakacm-backend.jar app.jar
USER wakacm
ENV JAVA_OPTS="-XX:MaxRAMPercentage=70"
EXPOSE 8080
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar app.jar"]
