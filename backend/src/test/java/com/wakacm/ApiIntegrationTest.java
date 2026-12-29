package com.wakacm;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.wakacm.administration.SuperAdminBootstrap;
import com.wakacm.common.GeoPoint;
import com.wakacm.location.GeocodingProvider;
import com.wakacm.location.Place;
import com.wakacm.routing.ProviderRoute;
import com.wakacm.routing.RouteStep;
import com.wakacm.routing.RoutingProvider;
import com.wakacm.routing.TransportMode;
import jakarta.servlet.http.Cookie;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * Parcours complets de l'API sur un vrai PostgreSQL (avec PostGIS). Nécessite une base DÉDIÉE, vidée à chaque exécution :
 * WAKACM_TEST_DB_URL (dont le nom doit se terminer par _test). Sans cette variable, la classe est ignorée.
 */
@EnabledIfEnvironmentVariable(named = "WAKACM_TEST_DB_URL", matches = ".*_test(\\?.*)?$")
@SpringBootTest(properties = {
        "spring.datasource.url=${WAKACM_TEST_DB_URL}",
        "spring.datasource.username=${WAKACM_TEST_DB_USERNAME:wakacm}",
        "spring.datasource.password=${WAKACM_TEST_DB_PASSWORD:}",
        "spring.flyway.clean-disabled=false",
        "wakacm.jwt.secret=secret-de-test-secret-de-test-secret-de-test",
        "wakacm.superadmin.email=frimeurpro@gmail.com",
        "wakacm.superadmin.initial-password=" + ApiIntegrationTest.INITIAL,
        "wakacm.voice.url=http://127.0.0.1:1",
        "wakacm.upload-dir=${java.io.tmpdir}/wakacm-test-uploads"})
@AutoConfigureMockMvc
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ApiIntegrationTest {
    static final String INITIAL = "Initial-Pass-2026";
    private static final String ADMIN_PASSWORD = "Nouveau-Pass-2026";
    private static final String PASSWORD = "Motdepasse123";
    private static final String SHAPE = "qmslFkjn}T|GnDfSca@";

    @TestConfiguration
    static class Config {
        static final List<GeoPoint> AVOIDED = new CopyOnWriteArrayList<>();

        @Bean
        FlywayMigrationStrategy cleanThenMigrate() {
            return flyway -> {
                flyway.clean();
                flyway.migrate();
            };
        }

        @Bean
        @Primary
        RoutingProvider fakeRouting() {
            return new RoutingProvider() {
                @Override
                public List<ProviderRoute> route(GeoPoint from, GeoPoint to, TransportMode mode, String language,
                                                 List<GeoPoint> avoid) {
                    AVOIDED.clear();
                    AVOIDED.addAll(avoid);
                    String go = "en".equals(language) ? "Drive" : "Démarrez";
                    List<RouteStep> steps = List.of(new RouteStep("START", go, 60, 100, 0, null, go, null), new RouteStep("ARRIVE", "Arrivée", 0, 0, 2, null, "Arrivée", null));
                    return List.of(new ProviderRoute(900, 300, SHAPE, steps, false, false, false),
                            new ProviderRoute(700, 200, SHAPE, steps, false, false, false));
                }

                @Override
                public boolean isAvailable() {
                    return true;
                }
            };
        }

        @Bean
        @Primary
        GeocodingProvider fakeGeocoding() {
            return new GeocodingProvider() {
                @Override
                public List<Place> search(String text, Double lat, Double lon, String language, int limit) {
                    return List.of(new Place("OSM", "OTHER", "Résultat OSM", "Yaoundé", 3.87, 11.52, null, null));
                }

                @Override
                public List<Place> nearby(String category, double lat, double lon, int radius, String language,
                                          int limit) {
                    return List.of(new Place("OSM", category, "Proche", "", lat, lon, 12, null));
                }

                @Override
                public Place reverse(double lat, double lon, String language) {
                    return null;
                }

                @Override
                public List<Place> neighborhoods(double lat, double lon) {
                    return (lon < 10 ? List.of("Deïdo", "Akwa") : lat > 3.88 ? List.of("Ngousso", "Fouda")
                            : List.of("Mvan")).stream()
                            .map(name -> new Place("OSM", "NEIGHBORHOOD", name, "", lat, lon, 100, null)).toList();
                }

                @Override
                public String town(double lat, double lon) {
                    return lon < 10 ? "Douala" : "Yaoundé";
                }

                @Override
                public boolean isAvailable() {
                    return true;
                }
            };
        }
    }

    private final ObjectMapper json = new ObjectMapper();
    private final AtomicInteger phones = new AtomicInteger(650_000_000);
    private final AtomicInteger addresses = new AtomicInteger();
    private String remoteAddress;
    private String admin;

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private SuperAdminBootstrap bootstrap;

    @BeforeEach
    void newClientAddress() {
        remoteAddress = "10.0.0." + addresses.incrementAndGet();
    }

    /** Le Super Administrateur ne peut rien faire avant d'avoir changé son mot de passe initial. */
    @BeforeAll
    void firstSuperAdminLogin() throws Exception {
        newClientAddress();
        JsonNode login = login("frimeurpro@gmail.com", INITIAL);
        assertThat(login.path("user").path("mustChangePassword").asBoolean()).isTrue();
        assertThat(login.path("user").path("role").asText()).isEqualTo("SUPER_ADMIN");
        String token = login.path("accessToken").asText();
        call(get("/api/v1/admin/dashboard"), token, null, 403, "PASSWORD_CHANGE_REQUIRED");
        call(put("/api/v1/users/me/password"), token,
                "{\"currentPassword\":\"%s\",\"newPassword\":\"%s\"}".formatted(INITIAL, ADMIN_PASSWORD), 204, null);
        admin = token;
        call(get("/api/v1/admin/dashboard"), admin, null, 200, null);
    }

    // ------------------------------------------------------------------ Super Administrateur

    @Test
    void bootstrapNeverRunsTwiceAndStoresOnlyBcrypt() {
        bootstrap.run(null);
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'SUPER_ADMIN'""",
                Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT password_hash FROM users WHERE email = 'frimeurpro@gmail.com'",
                String.class)).startsWith("$2a$10$");
    }

    // ------------------------------------------------------------------ Authentification

    @Test
    void refreshTokenRotatesAndTheftClosesTheSession() throws Exception {
        MvcResult registered = register(email());
        Cookie first = refreshCookie(registered);
        assertThat(first.isHttpOnly()).isTrue();
        assertThat(registered.getResponse().getHeader("Set-Cookie")).contains("SameSite=Strict");

        MvcResult rotated = mvc.perform(account("refresh", registered).cookie(first)).andExpect(status().isOk())
                .andReturn();
        Cookie second = refreshCookie(rotated);
        assertThat(second.getValue()).isNotEqualTo(first.getValue());

        jdbc.update("UPDATE user_sessions SET rotated_at = rotated_at - INTERVAL '1 minute'");
        mvc.perform(account("refresh", registered).cookie(first)).andExpect(status().isUnauthorized());
        mvc.perform(account("refresh", registered).cookie(second)).andExpect(status().isUnauthorized());
    }

    @Test
    void twoAccountsStayIndependentInTheSameBrowser() throws Exception {
        MvcResult one = register(email());
        MvcResult two = register(email());
        Cookie[] browser = {refreshCookie(one), refreshCookie(two)};
        assertThat(browser[0].getName()).isNotEqualTo(browser[1].getName());

        for (MvcResult opened : List.of(one, two)) {
            MvcResult renewed = mvc.perform(account("refresh", opened).cookie(browser)).andExpect(status().isOk())
                    .andReturn();
            assertThat(userId(renewed)).isEqualTo(userId(opened));
        }
        mvc.perform(account("logout", two).cookie(browser)).andExpect(status().isNoContent());
        call(get("/api/v1/users/me"), token(two), null, 401, "AUTHENTICATION_REQUIRED");
        call(get("/api/v1/users/me"), token(one), null, 200, null);
    }

    private long userId(MvcResult session) throws Exception {
        return json.readTree(session.getResponse().getContentAsString()).path("user").path("id").asLong();
    }

    private Cookie refreshCookie(MvcResult session) throws Exception {
        return session.getResponse().getCookie("wakacm_refresh_" + userId(session));
    }

    private MockHttpServletRequestBuilder account(String action, MvcResult session) throws Exception {
        return post("/api/v1/auth/" + action).contentType(MediaType.APPLICATION_JSON)
                .content("{\"accountId\":%d}".formatted(userId(session)));
    }

    @Test
    void logoutInvalidatesTheAccessTokenImmediately() throws Exception {
        MvcResult registered = register(email());
        String token = token(registered);
        call(get("/api/v1/users/me"), token, null, 200, null);
        mvc.perform(account("logout", registered).cookie(refreshCookie(registered)))
                .andExpect(status().isNoContent());
        call(get("/api/v1/users/me"), token, null, 401, "AUTHENTICATION_REQUIRED");
    }

    /** Trois essais, 10 minutes, trois essais, 10 minutes, un dernier essai, 24 heures. */
    @Test
    void wrongPasswordsAreSlowedDownThenBlockedForADay() throws Exception {
        String email = email();
        register(email);
        for (String account : List.of(email, email())) { // Un compte inexistant se comporte pareil.
            assertThat(failedLogin(account, 401, "INVALID_CREDENTIALS").path("attemptsLeft").asInt()).isEqualTo(2);
            failedLogin(account, 401, "INVALID_CREDENTIALS");
            assertPause(failedLogin(account, 429, "TOO_MANY_ATTEMPTS"), 600, 3);
            attemptLogin(account, PASSWORD, 429, "TOO_MANY_ATTEMPTS");
            endPause();
            failedLogin(account, 401, "INVALID_CREDENTIALS");
            failedLogin(account, 401, "INVALID_CREDENTIALS");
            JsonNode second = failedLogin(account, 429, "TOO_MANY_ATTEMPTS");
            assertPause(second, 600, 1);
            assertThat(second.path("nextPauseS").asLong()).isEqualTo(86_400);
            endPause();
            assertPause(failedLogin(account, 429, "TOO_MANY_ATTEMPTS"), 86_400, 3);
            endPause();
            newClientAddress();
        }
        login(email, PASSWORD);
        assertThat(failedLogin(email, 401, "INVALID_CREDENTIALS").path("attemptsLeft").asInt())
                .as("une réussite remet le compteur à zéro").isEqualTo(2);
    }

    @Test
    void simultaneousWrongPasswordsCannotExceedTheLimit() throws Exception {
        String email = email();
        register(email);
        List<Integer> statuses = java.util.stream.IntStream.range(0, 12).parallel().mapToObj(i -> {
            try {
                return mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"%s\",\"password\":\"Mauvais-mot-2\"}".formatted(email)))
                        .andReturn().getResponse().getStatus();
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        }).toList();
        assertThat(statuses).containsOnly(401, 429);
        assertThat(statuses.stream().filter(s -> s == 401).count()).isEqualTo(2);
    }

    @Test
    void refusedRegistrationsAreLimitedPerDevice() throws Exception {
        String taken = email();
        register(taken);
        MvcResult first = registerFrom(null, taken);
        assertThat(first.getResponse().getStatus()).isEqualTo(409);
        Cookie device = first.getResponse().getCookie("wakacm_device");
        assertThat(device.isHttpOnly()).isTrue();
        assertThat(registerFrom(device, taken).getResponse().getStatus()).isEqualTo(409);
        assertThat(registerFrom(device, taken).getResponse().getStatus()).isEqualTo(429);
        assertThat(registerFrom(device, email()).getResponse().getStatus()).isEqualTo(429);
        assertThat(registerFrom(null, email()).getResponse().getStatus())
                .as("un autre appareil n'est pas gêné").isEqualTo(201);
        endPause();
        assertThat(registerFrom(device, email()).getResponse().getStatus()).isEqualTo(201);
    }

    @Test
    void emailedCodeUnlocksTheAccount() throws Exception {
        String email = email();
        register(email);
        for (int i = 0; i < 3; i++) {
            failedLogin(email, i < 2 ? 401 : 429, i < 2 ? "INVALID_CREDENTIALS" : "TOO_MANY_ATTEMPTS");
        }
        call(post("/api/v1/auth/forgot-password"), null, "{\"email\":\"%s\"}".formatted(email), 202, null);
        Long userId = jdbc.queryForObject("SELECT id FROM users WHERE email = ?", Long.class, email);
        // Le code envoyé n'est connu que par son empreinte : on le remplace par un code connu.
        jdbc.update("UPDATE password_reset_tokens SET token_hash = ? WHERE user_id = ?",
                com.wakacm.common.Tokens.hash(userId + ":123456"), userId);
        String verify = "/api/v1/auth/verify-reset-code";
        String body = "{\"email\":\"%s\",\"code\":\"%s\"}";
        call(post(verify), null, body.formatted(email, "000000"), 400, "RESET_CODE_INVALID");
        call(post(verify), null, body.formatted(email, "123456"), 204, null);
        call(post("/api/v1/auth/reset-password"), null,
                "{\"email\":\"%s\",\"code\":\"123456\",\"password\":\"Autre-Pass-2026\"}".formatted(email), 204, null);
        login(email, "Autre-Pass-2026");
        call(post(verify), null, body.formatted(email, "123456"), 400, "RESET_CODE_EXPIRED");
    }

    @Test
    void resetCodeDiesAfterFiveWrongTries() throws Exception {
        String email = email();
        register(email);
        call(post("/api/v1/auth/forgot-password"), null, "{\"email\":\"%s\"}".formatted(email), 202, null);
        Long userId = jdbc.queryForObject("SELECT id FROM users WHERE email = ?", Long.class, email);
        jdbc.update("UPDATE password_reset_tokens SET token_hash = ? WHERE user_id = ?",
                com.wakacm.common.Tokens.hash(userId + ":654321"), userId);
        String body = "{\"email\":\"%s\",\"code\":\"%s\"}";
        for (int i = 1; i <= 5; i++) {
            call(post("/api/v1/auth/verify-reset-code"), null, body.formatted(email, "11111" + i), 400,
                    i < 5 ? "RESET_CODE_INVALID" : "RESET_CODE_EXPIRED");
        }
        call(post("/api/v1/auth/verify-reset-code"), null, body.formatted(email, "654321"), 400, "RESET_CODE_EXPIRED");
    }

    private MvcResult registerFrom(Cookie device, String email) throws Exception {
        MockHttpServletRequestBuilder request = post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(registration(email, PASSWORD));
        return mvc.perform(device == null ? request : request.cookie(device)).andReturn();
    }

    private JsonNode failedLogin(String email, int status, String code) throws Exception {
        return call(post("/api/v1/auth/login"), null,
                "{\"email\":\"%s\",\"password\":\"Mauvais-mot-2\"}".formatted(email), status, code).path("attempt");
    }

    private static void assertPause(JsonNode attempt, long seconds, int attemptsLeft) {
        assertThat(attempt.path("retryAfterS").asLong()).isBetween(seconds - 5, seconds);
        assertThat(attempt.path("attemptsLeft").asInt()).isEqualTo(attemptsLeft);
    }

    private void endPause() {
        jdbc.update("UPDATE access_attempts SET locked_until = 0");
    }

    @Test
    void weakPasswordAndDuplicateEmailAreRejected() throws Exception {
        String email = email();
        register(email);
        String body = registration(email, PASSWORD);
        call(post("/api/v1/auth/register"), null, body, 409, "EMAIL_ALREADY_USED");
        call(post("/api/v1/auth/register"), null, registration(email(), "court1"), 400, "VALIDATION_ERROR");
    }

    @Test
    void forgotPasswordDoesNotRevealAccounts() throws Exception {
        call(post("/api/v1/auth/forgot-password"), null, "{\"email\":\"inconnu@exemple.cm\"}", 202, null);
        call(post("/api/v1/auth/reset-password"), null,
                "{\"email\":\"inconnu@exemple.cm\",\"code\":\"123456\",\"password\":\"%s\"}".formatted(PASSWORD), 400,
                "RESET_CODE_EXPIRED");
    }

    // ------------------------------------------------------------------ Autorisations

    @Test
    void regularUserCannotReachAdministration() throws Exception {
        String user = token(register(email()));
        for (String path : List.of("dashboard", "users", "reports", "contributions", "features", "logs", "settings",
                "permissions", "monitoring", "road-conditions")) {
            call(get("/api/v1/admin/" + path), user, null, 403, "ACCESS_DENIED");
            call(get("/api/v1/admin/" + path), null, null, 401, "AUTHENTICATION_REQUIRED");
        }
    }

    @Test
    void adminPermissionsAreConfigurableAndCriticalOnesReserved() throws Exception {
        MvcResult registered = register(email());
        long id = body(registered).path("user").path("id").asLong();
        String token = token(registered);
        call(put("/api/v1/admin/users/" + id + "/role"), admin, "{\"role\":\"ADMIN\"}", 200, null);
        call(get("/api/v1/admin/reports"), token, null, 200, null);
        call(get("/api/v1/admin/users"), token, null, 403, "ACCESS_DENIED");
        call(put("/api/v1/admin/permissions"), admin,
                "{\"permissions\":[\"REPORTS_VALIDATE\",\"STATS_VIEW\",\"CONTRIBUTIONS_VALIDATE\",\"USERS_MANAGE\"]}",
                200, null);
        call(get("/api/v1/admin/users"), token, null, 200, null);
        call(put("/api/v1/admin/permissions"), admin, "{\"permissions\":[\"FEATURES_MANAGE\"]}", 403,
                "PERMISSION_RESERVED");
        call(put("/api/v1/admin/users/1/status"), token, "{\"enabled\":false}", 403, "USER_PROTECTED");
    }

    @Test
    void adminFindsAUserByPhoneNumber() throws Exception {
        MvcResult registered = register(email());
        long id = body(registered).path("user").path("id").asLong();
        String phone = body(registered).path("user").path("phone").asText();
        // Saisi avec espaces et sans « + », comme le ferait un administrateur.
        String typed = phone.replace("+", "").replaceAll("(\\d{3})(\\d{3})", "$1 $2 ");
        JsonNode found = call(get("/api/v1/admin/users").param("q", typed), admin, null, 200, null);
        assertThat(found.path("items").findValuesAsText("id")).containsExactly(String.valueOf(id));
    }

    // ------------------------------------------------------------------ Itinéraires, trajets, partage

    @Test
    void fullTripWithSharing() throws Exception {
        String user = token(register(email()));
        JsonNode routes = calculate(user, "CAR").path("routes");
        assertThat(routes).hasSize(2);
        assertThat(routes.get(0).path("recommended").asBoolean()).isTrue();
        assertThat(routes.get(0).path("durationS").asInt()).isEqualTo(200);
        long routeId = routes.get(0).path("id").asLong();

        long trip = call(post("/api/v1/trips"), user, "{\"routeId\":%d}".formatted(routeId), 201, null)
                .path("id").asLong();
        String position = "{\"position\":{\"lat\":3.8934,\"lon\":11.5094},\"remainingM\":650,\"remainingS\":180}";
        call(put("/api/v1/trips/" + trip + "/position"), user, position, 204, null);
        assertThat(jdbc.queryForObject("SELECT last_latitude FROM trips WHERE id = ?", Double.class, trip))
                .as("sans partage, la position n'est pas enregistrée").isNull();

        String share = call(post("/api/v1/trips/" + trip + "/share"), user, null, 201, null).path("token").asText();
        call(put("/api/v1/trips/" + trip + "/position"), user, position, 204, null);
        JsonNode shared = call(get("/api/v1/shared-trips/" + share), null, null, 200, null);
        assertThat(shared.path("position").path("lat").asDouble()).isEqualTo(3.8934);
        assertThat(shared.toString()).doesNotContain("email", "phone", "Testeur", "userId");

        call(delete("/api/v1/trips/" + trip + "/share"), user, null, 204, null);
        call(get("/api/v1/shared-trips/" + share), null, null, 404, "SHARE_EXPIRED");

        call(post("/api/v1/trips/" + trip + "/finish"), user, "{\"distanceM\":710,\"arrived\":true}", 200, null);
        mvc.perform(auth(get("/api/v1/trips/history"), user)).andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].status").value("FINISHED"))
                .andExpect(jsonPath("$.items[0].distanceM").value(710));
        call(delete("/api/v1/trips/history"), user, null, 204, null);
        mvc.perform(auth(get("/api/v1/trips/history"), user)).andExpect(jsonPath("$.items", hasSize(0)));
    }

    @Test
    void instructionsFollowTheChosenLanguage() throws Exception {
        String user = token(register(email()));
        JsonNode route = calculate(user, "CAR").path("routes").get(0);
        assertThat(route.path("language").asText()).isEqualTo("fr");
        String url = "/api/v1/routes/instructions?language=en&ids=" + route.path("id").asLong();

        JsonNode english = call(get(url), user, null, 200, null);
        assertThat(english.get(0).path("id").asLong()).isEqualTo(route.path("id").asLong());
        assertThat(english.get(0).path("steps").get(0).path("voice").asText()).isEqualTo("Drive");
        call(get(url), token(register(email())), null, 404, "ROUTE_EXPIRED");
    }

    @Test
    void voiceRequiresAnAccountAndAValidRequest() throws Exception {
        mvc.perform(get("/api/v1/voice?lang=fr&text=Bonjour")).andExpect(status().isUnauthorized());
        String user = token(register(email()));
        mvc.perform(auth(get("/api/v1/voice?lang=de&text=Hallo"), user)).andExpect(status().isBadRequest());
        call(get("/api/v1/voice?lang=fr&text=Bonjour"), user, null, 503, "VOICE_UNAVAILABLE");
    }

    @Test
    void anotherUserCannotSeeMyTrips() throws Exception {
        String owner = token(register(email()));
        String intruder = token(register(email()));
        long route = calculate(owner, "WALK").path("routes").get(0).path("id").asLong();
        long trip = call(post("/api/v1/trips"), owner, "{\"routeId\":%d}".formatted(route), 201, null)
                .path("id").asLong();
        call(get("/api/v1/routes/" + route), intruder, null, 404, "ROUTE_EXPIRED");
        call(get("/api/v1/trips/" + trip), intruder, null, 404, "TRIP_NOT_FOUND");
        call(post("/api/v1/trips/" + trip + "/share"), intruder, null, 404, "TRIP_NOT_FOUND");
        call(post("/api/v1/trips"), intruder, "{\"routeId\":%d}".formatted(route), 404, "ROUTE_EXPIRED");
    }

    @Test
    void routeOutsideCameroonIsRefused() throws Exception {
        String user = token(register(email()));
        call(post("/api/v1/routes/calculate"), user, """
                {"origin":{"label":"Paris","point":{"lat":48.85,"lon":2.35}},
                 "destination":{"label":"Yaoundé","point":{"lat":3.86,"lon":11.51}},"mode":"CAR"}""", 400,
                "OUTSIDE_COVERAGE");
    }

    // ------------------------------------------------------------------ Signalements et contributions

    @Test
    void reportBecomesAnAlertOnlyOnceValidated() throws Exception {
        String user = token(register(email()));
        String box = "?south=3.88&west=11.50&north=3.90&east=11.52";
        long report = call(post("/api/v1/reports"), user,
                "{\"type\":\"ROAD_BLOCKED\",\"description\":\"Arbre tombé\",\"lat\":3.8934,\"lon\":11.5093}", 201, null)
                .path("id").asLong();

        mvc.perform(auth(multipart("/api/v1/reports/" + report + "/photos").file(new MockMultipartFile("file", "a.png",
                "image/png", png())), user)).andExpect(status().isOk()).andExpect(jsonPath("$.photoIds", hasSize(1)));
        mvc.perform(auth(multipart("/api/v1/reports/" + report + "/photos").file(new MockMultipartFile("file", "a.png",
                "image/png", "<script>".getBytes())), user)).andExpect(status().isBadRequest());

        mvc.perform(auth(get("/api/v1/alerts" + box), user))
                .andExpect(jsonPath("$[*].id", not(hasItem((int) report))));
        call(put("/api/v1/admin/reports/" + report), admin, "{\"approved\":true}", 200, null);
        mvc.perform(auth(get("/api/v1/alerts" + box), user)).andExpect(jsonPath("$[*].id", hasItem((int) report)));
        call(put("/api/v1/admin/reports/" + report), admin, "{\"approved\":true}", 409, "ALREADY_PROCESSED");

        JsonNode result = calculate(user, "CAR");
        assertThat(result.path("avoided").asInt()).isPositive();
        assertThat(Config.AVOIDED).contains(new GeoPoint(3.8934, 11.5093));
        mvc.perform(auth(get("/api/v1/notifications"), user))
                .andExpect(jsonPath("$.page.items[0].type").value("REPORT_VALIDATED"));
        call(post("/api/v1/admin/reports/" + report + "/close"), admin, null, 200, null);
        mvc.perform(auth(get("/api/v1/alerts" + box), user))
                .andExpect(jsonPath("$[*].id", not(hasItem((int) report))));
    }

    @Test
    void crashesAreGroupedAndShownToTheSuperadminOnly() throws Exception {
        String crash = """
                {"source":"MOBILE","kind":"StateError","message":"Bad state: écran 12 fermé",
                 "detail":"StateError: Bad state\\n#0 PlannerScreen._start (planner_screen.dart:120)","path":"/planificateur",
                 "appVersion":"1.0.0","platform":"Android 15"}""";
        call(post("/api/v1/errors"), null, crash, 202, null);
        // Même erreur, autre numéro dans le message : comptée, pas répétée.
        call(post("/api/v1/errors"), null, crash.replace("12", "57"), 202, null);
        call(post("/api/v1/errors"), null, "{\"source\":\"SERVER\",\"kind\":\"X\"}", 400, "VALIDATION_ERROR");
        JsonNode item = null;
        for (int i = 0; i < 50 && (item == null || item.path("occurrences").asInt() < 2); i++) {
            Thread.sleep(100);
            for (JsonNode e : call(get("/api/v1/admin/errors"), admin, null, 200, null).path("items")) {
                if ("StateError".equals(e.path("kind").asText())) {
                    item = e;
                }
            }
        }
        assertThat(item).as("la panne apparaît dans l'espace superadmin").isNotNull();
        assertThat(item.path("occurrences").asInt()).isEqualTo(2);
        assertThat(item.path("source").asText()).isEqualTo("MOBILE");
        assertThat(call(get("/api/v1/notifications"), admin, null, 200, null).toString())
                .as("le superadmin est notifié").contains("SYSTEM_ERROR").contains("StateError");
        assertThat(call(get("/api/v1/admin/errors/summary"), admin, null, 200, null).path("open").asLong()).isPositive();
        String user = token(register(email()));
        call(get("/api/v1/admin/errors"), user, null, 403, "ACCESS_DENIED");
        call(put("/api/v1/admin/errors/" + item.path("id").asLong() + "/resolved"), admin, null, 204, null);
        assertThat(call(get("/api/v1/admin/errors?resolved=true"), admin, null, 200, null).toString()).contains("StateError");
    }

    @Test
    void nearbyUsesTheGeographicIndexAndSortsByDistance() throws Exception {
        String user = token(register(email()));
        long far = call(post("/api/v1/contributions"), user, """
                {"name":"Pharmacie Lointaine","category":"PHARMACY","city":"Yaoundé","neighborhood":"Mvan",
                 "lat":3.8300,"lon":11.5000,"accuracyM":8,"openingTime":"08:00","closingTime":"20:00"}""", 201, null).path("id").asLong();
        long near = call(post("/api/v1/contributions"), user, """
                {"name":"Pharmacie Toute Proche","category":"PHARMACY","city":"Yaoundé","neighborhood":"Mvan",
                 "lat":3.8212,"lon":11.5012,"accuracyM":8,"openingTime":"08:00","closingTime":"20:00"}""", 201, null).path("id").asLong();
        long outside = call(post("/api/v1/contributions"), user, """
                {"name":"Pharmacie Hors Rayon","category":"PHARMACY","city":"Yaoundé","neighborhood":"Mvan",
                 "lat":3.9500,"lon":11.5000,"accuracyM":8,"openingTime":"08:00","closingTime":"20:00"}""", 201, null).path("id").asLong();
        for (long id : List.of(far, near, outside)) {
            call(put("/api/v1/admin/contributions/" + id), admin, "{\"approved\":true}", 200, null);
        }
        JsonNode list = call(get("/api/v1/places/nearby?category=PHARMACY&lat=3.8200&lon=11.5000&lang=fr"), user, null, 200, null);
        List<String> names = new java.util.ArrayList<>();
        list.forEach(p -> names.add(p.path("name").asText()));
        assertThat(names).contains("Pharmacie Toute Proche", "Pharmacie Lointaine").doesNotContain("Pharmacie Hors Rayon");
        assertThat(names.indexOf("Pharmacie Toute Proche")).isLessThan(names.indexOf("Pharmacie Lointaine"));
    }

    @Test
    void nearbyFindsPublishedHomes() throws Exception {
        String user = token(register(email()));
        long home = call(post("/api/v1/contributions"), user, """
                {"name":"Maison Famille Essomba","category":"HOME","city":"Yaoundé","neighborhood":"Mvan",
                 "lat":3.8405,"lon":11.5205,"accuracyM":8}""", 201, null).path("id").asLong();
        call(post("/api/v1/contributions"), user, """
                {"name":"Maison En Attente","category":"HOME","city":"Yaoundé","neighborhood":"Mvan",
                 "lat":3.8408,"lon":11.5208,"accuracyM":8}""", 201, null);
        call(put("/api/v1/admin/contributions/" + home), admin, "{\"approved\":true}", 200, null);
        JsonNode list = call(get("/api/v1/places/nearby?category=HOME&lat=3.8400&lon=11.5200&lang=fr"), user, null, 200, null);
        List<String> names = new java.util.ArrayList<>();
        list.forEach(p -> names.add(p.path("name").asText()));
        assertThat(names).as("seules les maisons publiées sont montrées").contains("Maison Famille Essomba")
                .doesNotContain("Maison En Attente");
    }

    @Test
    void adminQueueFollowsPermissionsAndDashboardHasTrends() throws Exception {
        String user = token(register(email()));
        call(post("/api/v1/contributions"), user, """
                {"name":"Carrefour de la File","category":"CROSSROADS","city":"Yaoundé","neighborhood":"Mvan",
                 "lat":3.8101,"lon":11.5101,"accuracyM":8,"openingTime":"00:00","closingTime":"00:00"}""", 201, null);
        JsonNode queue = call(get("/api/v1/admin/queue"), admin, null, 200, null);
        java.util.Map<String, Long> counts = new java.util.HashMap<>();
        queue.forEach(q -> counts.put(q.path("key").asText(), q.path("count").asLong()));
        assertThat(counts).as("le superadmin voit toute la file").containsKeys("REPORTS", "CONTRIBUTIONS", "PHOTOS", "ERRORS");
        assertThat(counts.get("CONTRIBUTIONS")).isPositive();
        call(get("/api/v1/admin/queue"), user, null, 403, "ACCESS_DENIED");
        JsonNode dashboard = call(get("/api/v1/admin/dashboard?days=7"), admin, null, 200, null);
        assertThat(dashboard.path("signupsPerDay")).hasSize(7);
        assertThat(dashboard.path("reportsPerDay")).hasSize(7);
        assertThat(dashboard.path("signupsPerDay").get(6).path("total").asLong()).as("inscriptions du jour comptées").isPositive();
        assertThat(dashboard.has("previousTrips")).isTrue();
    }

    @Test
    void popularNameIsSearchableAfterApproval() throws Exception {
        String user = token(register(email()));
        long id = call(post("/api/v1/contributions"), user, """
                {"name":"Carrefour de la Réunification","localNames":["Carrefour Tampon"],"category":"CROSSROADS",
                 "city":"Yaoundé","neighborhood":"Mvog-Mbi","lat":3.85,"lon":11.51,"accuracyM":8,
                 "openingTime":"00:00","closingTime":"00:00"}""", 201, null).path("id").asLong();
        JsonNode mine = search(user, "tampon").path("places").get(0);
        assertThat(mine.path("name").asText()).as("l'auteur retrouve son lieu avant la validation")
                .isEqualTo("Carrefour de la Réunification");
        assertThat(mine.path("detail").asText()).startsWith("Votre lieu · en attente de validation");
        String other = token(register(email()));
        assertThat(search(other, "tampon").toString()).as("les autres attendent la validation")
                .doesNotContain("Réunification");
        call(post("/api/v1/favorites"), other, "{\"label\":\"Chez Tantine Ébanda\",\"lat\":3.86,\"lon\":11.52}", 201, null);
        JsonNode favorite = search(other, "tantine ebanda").path("places").get(0);
        assertThat(favorite.path("name").asText()).as("un favori se retrouve par la recherche").isEqualTo("Chez Tantine Ébanda");
        assertThat(favorite.path("source").asText()).isEqualTo("USER");
        assertThat(search(user, "tantine ebanda").toString()).doesNotContain("Tantine");
        call(put("/api/v1/admin/contributions/" + id), admin, "{\"approved\":true}", 200, null);
        JsonNode found = search(user, "carrefour tampon").path("places").get(0);
        assertThat(found.path("name").asText()).isEqualTo("Carrefour de la Réunification");
        assertThat(found.path("source").asText()).isEqualTo("WAKACM");
        assertThat(found.path("detail").asText()).doesNotContain("attente");
        assertThat(search(other, "reunification").path("places").get(0).path("name").asText())
                .as("la recherche ignore les accents").isEqualTo("Carrefour de la Réunification");
    }

    @Test
    void placeIsLocatedOnSiteAndItsAddressIsUniqueInTheNeighborhood() throws Exception {
        String author = token(register(email()));
        String other = token(register(email()));
        String place = """
                {"name":"%s","category":"HOME","lat":%s,"lon":11.5412%s}""";
        String here = ",\"accuracyM\":9.5";
        String url = "/api/v1/contributions";
        call(post(url), author, place.formatted("Laverie Sawa", "3.9011", ""), 400, "POSITION_NOT_PRECISE");
        call(post(url), author, place.formatted("Laverie Sawa", "3.9011", ",\"accuracyM\":80"), 400,
                "POSITION_NOT_PRECISE");
        JsonNode created = call(post(url), author, place.formatted("Laverie Sawa", "3.9011", here), 201, null);
        assertThat(created.path("accuracyM").asDouble()).isEqualTo(9.5);
        assertThat(created.path("address").asText()).isEqualTo("Laverie Sawa, Ngousso, Yaoundé");
        call(post(url), other, place.formatted("LAVERIE  sawa, Ngousso", "3.9020", here), 409,
                "ADDRESS_ALREADY_USED");
        long elsewhere = call(post(url), other, place.formatted("Laverie Sawa", "3.8200", here), 201, null)
                .path("id").asLong();

        String admins = "/api/v1/admin/contributions/";
        call(put(admins + created.path("id").asLong()), admin, "{\"approved\":true}", 200, null);
        call(put(admins + elsewhere), admin, "{\"approved\":true}", 200, null);
        for (String typed : List.of("laverie sawa ngousso yaounde", "Laverie Sawa, Ngousso, Yaoundé")) {
            JsonNode first = search(other, typed).path("places").get(0);
            assertThat(first.path("lat").asDouble()).isEqualTo(3.9011);
            assertThat(first.path("lon").asDouble()).isEqualTo(11.5412);
        }
        assertThat(search(other, "laverie sawa mvan").path("places").get(0).path("lat").asDouble()).isEqualTo(3.82);

        // Le quartier voisin peut être choisi, mais seulement parmi ceux que propose la position.
        String fouda = place.formatted("Laverie Sawa", "3.90116", here + ",\"neighborhood\":\"Fouda\"");
        assertThat(call(post(url), other, fouda, 201, null).path("address").asText())
                .isEqualTo("Laverie Sawa, Fouda, Yaoundé");

        // Un point exact ne porte qu'une adresse ; des noms proches restent possibles à quelques mètres.
        String gaetan = place.formatted("Chez Gaetan", "3.9050", here + ",\"sector\":\" Ébang \"");
        JsonNode first = call(post(url), author, gaetan, 201, null);
        assertThat(first.path("address").asText()).isEqualTo("Chez Gaetan, Ngousso, Ébang, Yaoundé");
        call(post(url), other, place.formatted("Chez Gaetan1", "3.90502", here), 409, "ADDRESS_POINT_TAKEN");
        call(post(url), other, place.formatted("Chez Gaetan1", "3.90506", here), 201, null);
        call(put(admins + first.path("id").asLong()), admin, "{\"approved\":true}", 200, null);
        assertThat(search(other, "chez gaetan ebang").path("places").get(0).path("name").asText())
                .isEqualTo("Chez Gaetan");
        // Un seul mot de l'adresse suffit : toutes les adresses complètes qui le contiennent sont proposées.
        JsonNode ebang = search(other, "ebang").path("places").get(0);
        assertThat(ebang.path("name").asText()).isEqualTo("Chez Gaetan");
        assertThat(ebang.path("detail").asText()).isEqualTo("Ngousso, Ébang, Yaoundé");
        assertThat(search(other, "ngousso").path("places").findValuesAsText("name"))
                .contains("Laverie Sawa", "Chez Gaetan");

        // Une adresse refusée redevient disponible.
        long refused = call(post(url), author, place.formatted("Salon Bella", "3.9030", here), 201, null)
                .path("id").asLong();
        call(post(url), other, place.formatted("Salon Bella", "3.9031", here), 409, "ADDRESS_ALREADY_USED");
        call(put(admins + refused), admin, "{\"approved\":false}", 200, null);
        call(post(url), other, place.formatted("Salon Bella", "3.9031", here), 201, null);
    }

    @Test
    void locationProofIsSharedByLinkThenRevoked() throws Exception {
        String user = token(register(email()));
        String other = token(register(email()));
        MockMultipartFile photo = new MockMultipartFile("photo", "p.png", "image/png", png());
        String url = "/api/v1/location-proofs";
        call(multipart(url).file(photo).param("lat", "3.9011").param("lon", "11.5412").param("accuracyM", "150"),
                user, null, 400, "POSITION_NOT_PRECISE");
        call(multipart(url).param("lat", "3.9011").param("lon", "11.5412").param("accuracyM", "8"), user, null, 400,
                null);
        call(multipart(url).file(photo).param("lat", "3.9011").param("lon", "11.5412").param("accuracyM", "8"),
                null, null, 401, null);
        JsonNode created = call(multipart(url).file(photo).param("lat", "3.9011").param("lon", "11.5412")
                .param("accuracyM", "8.26").param("mocked", "false"), user, null, 201, null);
        String token = created.path("token").asText();
        assertThat(token).hasSizeGreaterThanOrEqualTo(43);
        assertThat(created.path("url").asText()).endsWith("/preuve/" + token);
        assertThat(java.time.Duration.between(java.time.Instant.now(),
                java.time.Instant.parse(created.path("expiresAt").asText())).toHours()).isBetween(71L, 72L);

        // Sans compte : le lien suffit pour voir la personne, le point, la précision, l'heure et la photo.
        JsonNode seen = call(get("/api/v1/proofs/" + token), null, null, 200, null);
        assertThat(seen.path("person").asText()).isEqualTo("Testeur Wakacm");
        assertThat(seen.path("lat").asDouble()).isEqualTo(3.9011);
        assertThat(seen.path("accuracyM").asDouble()).isEqualTo(8.3);
        assertThat(seen.path("mocked").asBoolean(true)).isFalse();
        assertThat(seen.path("reference").asText()).startsWith("MW-").hasSize(11);
        assertThat(seen.path("views").asInt()).isEqualTo(1);
        mvc.perform(get("/api/v1/proofs/" + token + "/photo")).andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content()
                        .contentType(MediaType.IMAGE_JPEG));
        call(get("/api/v1/proofs/" + token + "x"), null, null, 404, "PROOF_EXPIRED");

        JsonNode mine = call(get(url), user, null, 200, null).get(0);
        assertThat(mine.path("active").asBoolean()).isTrue();
        assertThat(mine.path("views").asInt()).isEqualTo(1);
        assertThat(call(get(url), other, null, 200, null)).isEmpty();
        long id = created.path("id").asLong();
        call(delete(url + "/" + id), other, null, 404, "PROOF_NOT_FOUND");
        call(delete(url + "/" + id), user, null, 204, null);
        call(get("/api/v1/proofs/" + token), null, null, 404, "PROOF_EXPIRED");
        call(get("/api/v1/proofs/" + token + "/photo"), null, null, 404, "PROOF_EXPIRED");
        assertThat(call(get(url), user, null, 200, null).get(0).path("active").asBoolean()).isFalse();
    }

    @Test
    void featureAnnouncementIsSentWhenTheFeatureIsSwitchedOn() throws Exception {
        String user = token(register(email()));
        long id = featureId("LOCATION_PROOF");
        String url = "/api/v1/admin/announcements/LOCATION_PROOF";
        // Coupée : plus de création de preuve.
        call(put("/api/v1/admin/features/" + id), admin, "{\"state\":\"DISABLED\",\"percentage\":100}", 200, null);
        MockMultipartFile photo = new MockMultipartFile("photo", "p.png", "image/png", png());
        call(multipart("/api/v1/location-proofs").file(photo).param("lat", "3.9").param("lon", "11.5")
                .param("accuracyM", "8"), user, null, 403, "FEATURE_DISABLED");

        String text = """
                {"titleFr":"Prouvez votre position","titleEn":"Prove your location",
                 "benefitFr":"KIFAA certifie que vous êtes sur place.","benefitEn":"KIFAA certifies you are there.",
                 "howToFr":"Menu, Prouver ma position, photo puis lien.","howToEn":"Menu, Prove my location."}""";
        call(put(url), user, text, 403, null);
        call(put(url), admin, text, 200, null);
        byte[] mp4 = new byte[64];
        System.arraycopy("ftypisom".getBytes(), 0, mp4, 4, 8);
        call(multipart(url + "/video").file(new MockMultipartFile("file", "v.txt", "text/plain", "pas une vidéo".getBytes())),
                admin, null, 400, "VIDEO_INVALID");
        assertThat(call(multipart(url + "/video").file(new MockMultipartFile("file", "v.mp4", "video/mp4", mp4)),
                admin, null, 200, null).path("hasVideo").asBoolean()).isTrue();
        JsonNode ready = call(post(url + "/publish"), admin, null, 200, null);
        assertThat(ready.path("ready").asBoolean()).isTrue();
        assertThat(ready.has("publishedAt")).as("attend l'activation").isFalse();
        assertThat(call(get("/api/v1/announcements/pending"), user, null, 200, null)).isEmpty();

        // Activée : notification et annonce à l'ouverture, une seule fois.
        call(put("/api/v1/admin/features/" + id), admin, "{\"state\":\"ENABLED\",\"percentage\":100}", 200, null);
        JsonNode pending = call(get("/api/v1/announcements/pending"), user, null, 200, null);
        assertThat(pending).hasSize(1);
        assertThat(pending.get(0).path("titleEn").asText()).isEqualTo("Prove your location");
        assertThat(pending.get(0).path("hasVideo").asBoolean()).isTrue();
        long announcement = pending.get(0).path("id").asLong();
        JsonNode notes = call(get("/api/v1/notifications"), user, null, 200, null).path("page").path("items");
        assertThat(notes.toString()).contains("FEATURE_ANNOUNCED").contains("Prouvez votre position");
        mvc.perform(auth(get("/api/v1/announcements/" + announcement + "/video"), user))
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content()
                        .contentType("video/mp4"));
        call(post("/api/v1/announcements/" + announcement + "/seen"), user, null, 204, null);
        assertThat(call(get("/api/v1/announcements/pending"), user, null, 200, null)).isEmpty();
        assertThat(call(get("/api/v1/announcements"), user, null, 200, null).get(0).path("id").asLong()).isEqualTo(announcement);
        call(delete(url), admin, null, 204, null);
    }

    @Test
    void futureModulesFollowDeliveryApprovalThenActivation() throws Exception {
        String user = token(register(email()));
        long portal = featureId("BUSINESS_PORTAL");
        long subscriptions = featureId("SUBSCRIPTIONS");
        String on = "{\"state\":\"ENABLED\",\"percentage\":100%s}";
        JsonNode listed = null;
        for (JsonNode f : call(get("/api/v1/admin/features"), admin, null, 200, null)) {
            if ("PAYMENTS_ORANGE_MONEY".equals(f.path("code").asText())) {
                listed = f;
            }
        }
        assertThat(listed).isNotNull();
        assertThat(listed.path("delivery").asText()).isEqualTo("NOT_STARTED");
        assertThat(listed.path("paid").asBoolean()).isTrue();
        assertThat(listed.path("requires").toString()).contains("SUBSCRIPTIONS");
        try {
            // Pas de code livré : impossible d'allumer, même en test interne, ni d'approuver.
            call(put("/api/v1/admin/features/" + portal), admin, on.formatted(""), 409, "FEATURE_NOT_DELIVERED");
            call(put("/api/v1/admin/features/" + portal), admin, "{\"state\":\"TEST\",\"percentage\":100}", 409,
                    "FEATURE_NOT_DELIVERED");
            call(post("/api/v1/admin/features/" + portal + "/review"), admin, "{\"decision\":\"APPROVE\"}", 409,
                    "FEATURE_REVIEW_INVALID");
            assertThat(call(get("/api/v1/features"), user, null, 200, null).toString()).doesNotContain("BUSINESS_PORTAL");

            // Livraison des deux modules (faite par la mise en production de leur code).
            jdbc.update("UPDATE feature_flags SET delivery = 'READY_FOR_REVIEW' WHERE code IN ('BUSINESS_PORTAL', 'SUBSCRIPTIONS')");
            call(put("/api/v1/admin/features/" + portal), admin, on.formatted(""), 409, "FEATURE_NOT_APPROVED");
            call(post("/api/v1/admin/features/" + subscriptions + "/review"), admin, "{\"decision\":\"CHANGES\"}", 400,
                    "FEATURE_REVIEW_NOTE_REQUIRED");
            assertThat(call(post("/api/v1/admin/features/" + subscriptions + "/review"), admin,
                    "{\"decision\":\"CHANGES\",\"note\":\"Afficher la devise XAF\"}", 200, null).path("delivery").asText())
                    .isEqualTo("CHANGES_REQUIRED");
            jdbc.update("UPDATE feature_flags SET delivery = 'READY_FOR_REVIEW' WHERE code = 'SUBSCRIPTIONS'");
            call(post("/api/v1/admin/features/" + portal + "/review"), admin, "{\"decision\":\"APPROVE\"}", 200, null);
            call(post("/api/v1/admin/features/" + subscriptions + "/review"), admin, "{\"decision\":\"APPROVE\"}", 200, null);
            call(post("/api/v1/admin/features/" + portal + "/review"), user, "{\"decision\":\"APPROVE\"}", 403, null);

            // Dépendance, puis seconde confirmation pour une fonction payante.
            call(put("/api/v1/admin/features/" + subscriptions), admin, on.formatted(",\"confirmation\":\"SUBSCRIPTIONS\""),
                    409, "FEATURE_DEPENDENCY");
            call(put("/api/v1/admin/features/" + portal), admin, on.formatted(""), 400, "FEATURE_CONFIRMATION_REQUIRED");
            call(put("/api/v1/admin/features/" + portal), admin, on.formatted(",\"confirmation\":\"BUSINESS_PORTAL\""), 200, null);
            call(put("/api/v1/admin/features/" + subscriptions), admin, on.formatted(",\"confirmation\":\"SUBSCRIPTIONS\""),
                    200, null);
            assertThat(call(get("/api/v1/features"), user, null, 200, null).toString())
                    .contains("BUSINESS_PORTAL").contains("SUBSCRIPTIONS");
            // Les annonces payantes ne partent jamais vers les comptes ordinaires.
            call(put("/api/v1/admin/announcements/BUSINESS_PORTAL"), admin, """
                    {"titleFr":"Espace Pro","titleEn":"Pro space","benefitFr":"x","benefitEn":"x","howToFr":"x","howToEn":"x"}""",
                    409, "ANNOUNCEMENT_BUSINESS_ONLY");

            // Couper le portail coupe aussi les abonnements qui en dépendent.
            call(put("/api/v1/admin/features/" + portal), admin, "{\"state\":\"DISABLED\",\"percentage\":100}", 200, null);
            assertThat(call(get("/api/v1/features"), user, null, 200, null).toString()).doesNotContain("SUBSCRIPTIONS");
            for (JsonNode f : call(get("/api/v1/admin/features"), admin, null, 200, null)) {
                if ("SUBSCRIPTIONS".equals(f.path("code").asText())) {
                    assertThat(f.path("blockedBy").toString()).contains("BUSINESS_PORTAL");
                }
            }
        } finally {
            call(put("/api/v1/admin/features/" + subscriptions), admin, "{\"state\":\"DISABLED\",\"percentage\":100}", 200, null);
            call(put("/api/v1/admin/features/" + portal), admin, "{\"state\":\"DISABLED\",\"percentage\":100}", 200, null);
            jdbc.update("UPDATE feature_flags SET delivery = 'NOT_STARTED' WHERE code IN ('BUSINESS_PORTAL', 'SUBSCRIPTIONS')");
        }
    }

    @Test
    void administratorsAddPlaceCategoriesThatPeopleCanUse() throws Exception {
        String user = token(register(email()));
        String url = "/api/v1/admin/landmark-categories";
        String edit = """
                {"labelFr":"Salle de fête %s","labelEn":"Party hall %s","icon":"star"}""";
        String suffix = String.valueOf(System.nanoTime() % 100000);
        call(post(url), user, edit.formatted(suffix, suffix), 403, null);
        call(post(url), admin, "{\"labelFr\":\"X\",\"labelEn\":\"X\",\"icon\":\"rocket\"}", 400, null);
        JsonNode created = call(post(url), admin, edit.formatted(suffix, suffix), 201, null);
        String code = created.path("code").asText();
        assertThat(code).isEqualTo("SALLE_DE_FETE_" + suffix);
        call(post(url), admin, edit.formatted(suffix, suffix), 409, "CATEGORY_EXISTS");
        assertThat(call(get("/api/v1/landmark-categories"), null, null, 200, null).toString()).contains(code);

        String place = """
                {"name":"Salle Les Palmiers %s","category":"%s","city":"Yaoundé","neighborhood":"Mvan","lat":3.8%s,"lon":%s,"accuracyM":7,
                 "openingTime":"08:00","closingTime":"23:00"}""";
        call(post("/api/v1/contributions"), user, place.formatted(suffix, code, suffix, "11.51"), 201, null);

        long id = created.path("id").asLong();
        call(put(url + "/" + id), admin, """
                {"labelFr":"Salle de fête %s","labelEn":"Party hall %s","icon":"star","active":false}"""
                .formatted(suffix, suffix), 200, null);
        assertThat(call(get("/api/v1/landmark-categories"), null, null, 200, null).toString()).doesNotContain(code);
        call(post("/api/v1/contributions"), user, place.formatted(suffix + "b", code, suffix, "11.56"), 400,
                "CATEGORY_UNKNOWN");
        assertThat(call(get(url), admin, null, 200, null).toString()).contains(code);
    }

    @Test
    void acceptingThePhotoOfAPendingPlacePublishesIt() throws Exception {
        String author = token(register(email()));
        String other = token(register(email()));
        long id = call(post("/api/v1/contributions"), author, """
                {"name":"Boutique Mama Ngono","category":"SHOP","city":"Yaoundé","neighborhood":"Essos",
                 "lat":3.873,"lon":11.538,"accuracyM":6,"openingTime":"07:30","closingTime":"21:00"}""", 201, null)
                .path("id").asLong();
        mvc.perform(auth(multipart("/api/v1/contributions/" + id + "/photo")
                .file(new MockMultipartFile("file", "a.png", "image/png", png())), author)).andExpect(status().isOk());
        assertThat(search(other, "mama ngono").toString()).doesNotContain("Mama Ngono");
        call(put("/api/v1/admin/photos/" + id), admin, "{\"approved\":true}", 200, null);
        JsonNode found = search(other, "boutique mama ngono").path("places").get(0);
        assertThat(found.path("name").asText()).as("« Photo correcte » publie aussi le lieu en attente")
                .isEqualTo("Boutique Mama Ngono");
        assertThat(found.path("openingTime").asText()).as("les horaires suivent le lieu dans la recherche")
                .isEqualTo("07:30");
        assertThat(found.path("closingTime").asText()).isEqualTo("21:00");
        call(put("/api/v1/admin/contributions/" + id), admin, "{\"approved\":true}", 409, "ALREADY_PROCESSED");

        // N'importe qui tape l'adresse et obtient le chemin depuis sa position, quel que soit le moyen choisi.
        for (String mode : List.of("WALK", "BICYCLE", "MOTORCYCLE", "CAR")) {
            JsonNode routes = call(post("/api/v1/routes/calculate"), other, """
                    {"origin":{"label":"Ma position","point":{"lat":3.8935,"lon":11.5094}},
                     "destination":{"label":"%s","point":{"lat":%s,"lon":%s}},"mode":"%s","language":"fr"}"""
                    .formatted(found.path("name").asText(), found.path("lat").asText(), found.path("lon").asText(),
                            mode), 200, null).path("routes");
            assertThat(routes).as(mode).isNotEmpty();
            assertThat(routes.get(0).path("mode").asText()).isEqualTo(mode);
            assertThat(routes.get(0).path("destination").path("label").asText()).isEqualTo("Boutique Mama Ngono");
        }
    }

    @Test
    void placePhotoIsShownAtDestinationOnlyOnceApproved() throws Exception {
        String author = token(register(email()));
        String other = token(register(email()));
        String place = """
                {"name":"Marché des Photos","category":"MARKET","neighborhood":"%s","lat":4.061,"lon":9.721,
                 "accuracyM":8,"openingTime":"06:00","closingTime":"18:30"}""";
        JsonNode created = call(post("/api/v1/contributions"), author, place.formatted("Quartier inventé"), 201, null);
        String area = created.path("neighborhood").asText() + ", Douala";
        assertThat(created.path("city").asText()).isEqualTo("Douala");
        assertThat(created.path("neighborhood").asText()).isNotBlank().isNotEqualTo("Quartier inventé");
        assertThat(created.hasNonNull("photoPath")).isFalse();
        String contribution = "/api/v1/contributions/" + created.path("id").asLong() + "/photo";
        String image = "/api/v1/landmarks/" + created.path("id").asLong() + "/photo";
        MockMultipartFile file = new MockMultipartFile("file", "a.png", "image/png", png());

        mvc.perform(auth(get(image), author)).andExpect(status().isNotFound());
        mvc.perform(auth(multipart(contribution).file(file), other)).andExpect(status().isNotFound());
        mvc.perform(auth(multipart(contribution).file(file), author)).andExpect(status().isOk())
                .andExpect(jsonPath("$.photoPath").isNotEmpty());
        mvc.perform(auth(get(image), author)).andExpect(status().isOk());
        mvc.perform(auth(get(image), admin)).andExpect(status().isOk());
        mvc.perform(auth(get(image), other)).andExpect(status().isNotFound());
        destinationPhoto(other, "Marché des Photos", 4.061, 9.721).andExpect(status().isNoContent());

        call(put("/api/v1/admin/contributions/" + created.path("id").asLong()), admin, "{\"approved\":true}", 200, null);
        mvc.perform(auth(get(image), other)).andExpect(status().isOk());
        mvc.perform(auth(multipart(contribution).file(file), author)).andExpect(status().isConflict());
        assertThat(search(other, "marché des photos").path("places").get(0).path("detail").asText())
                .isEqualTo(area);
        destinationPhoto(other, "Marché des Photos", 4.061, 9.721).andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Marché des Photos"));
        destinationPhoto(other, "Mon marché", 4.061, 9.721).andExpect(status().isOk());
        destinationPhoto(other, "Boutique voisine", 4.0612, 9.721).andExpect(status().isNoContent());

        call(delete(image.replace("/api/v1/", "/api/v1/admin/")), other, null, 403, null);
        call(delete(image.replace("/api/v1/", "/api/v1/admin/")), admin, null, 200, null);
        destinationPhoto(other, "Marché des Photos", 4.061, 9.721).andExpect(status().isNoContent());

        // Lieu publié sans photo : l'auteur en envoie une, qui attend la vérification d'un administrateur.
        long id = created.path("id").asLong();
        String review = "/api/v1/admin/photos/" + id;
        mvc.perform(auth(multipart(contribution).file(file), author)).andExpect(status().isOk())
                .andExpect(jsonPath("$.photoChecked").value(false));
        mvc.perform(auth(get("/api/v1/admin/photos"), admin)).andExpect(jsonPath("$.items[*].id", hasItem((int) id)));
        call(get("/api/v1/admin/photos"), other, null, 403, null);
        call(put(review), other, "{\"approved\":false}", 403, null);

        // Photo refusée : supprimée, et l'auteur est prévenu avec le motif.
        call(put(review), admin, "{\"approved\":false,\"comment\":\"Photo floue, reprenez la façade\"}", 200, null);
        mvc.perform(auth(get(image), other)).andExpect(status().isNotFound());
        mvc.perform(auth(get("/api/v1/notifications"), author))
                .andExpect(jsonPath("$.page.items[0].type").value("PHOTO_REJECTED"))
                .andExpect(jsonPath("$.page.items[0].comment").value("Photo floue, reprenez la façade"));
        call(put(review), admin, "{\"approved\":true}", 404, "PHOTO_NOT_FOUND");

        // Nouvelle photo acceptée : elle quitte la liste et s'affiche à l'arrivée.
        mvc.perform(auth(multipart(contribution).file(file), author)).andExpect(status().isOk());
        call(put(review), admin, "{\"approved\":true}", 200, null);
        mvc.perform(auth(get("/api/v1/admin/photos"), admin))
                .andExpect(jsonPath("$.items[*].id", not(hasItem((int) id))));
        destinationPhoto(other, "Marché des Photos", 4.061, 9.721).andExpect(status().isOk());
        mvc.perform(auth(multipart(contribution).file(file), author)).andExpect(status().isConflict());
    }

    @Test
    void reviewerCanAskTheAuthorToFixTheirAddress() throws Exception {
        String author = token(register(email()));
        String other = token(register(email()));
        String place = """
                {"name":"%s","category":"SHOP","lat":%s,"lon":11.5121,"accuracyM":%s,
                 "openingTime":"08:00","closingTime":"20:00"}""";
        JsonNode created = call(post("/api/v1/contributions"), author, place.formatted("Boutik Tanty", "3.8661", "7"),
                201, null);
        long id = created.path("id").asLong();
        String fix = "/api/v1/admin/contributions/" + id + "/fix";

        call(post(fix), other, "{\"issues\":[\"PHOTO\"]}", 403, null);
        call(post(fix), admin, "{\"issues\":[]}", 400, null);
        call(post(fix), admin, "{\"issues\":[\"COLOR\"]}", 400, null);
        JsonNode asked = call(post(fix), admin,
                "{\"issues\":[\"PHOTO\",\"NAME\",\"PHOTO\"],\"comment\":\" Photo floue, nom mal écrit \"}", 200, null);
        assertThat(asked.path("status").asText()).isEqualTo("TO_FIX");
        assertThat(asked.path("fixIssues").toString()).isEqualTo("[\"PHOTO\",\"NAME\"]");
        assertThat(asked.path("fixComment").asText()).isEqualTo("Photo floue, nom mal écrit");

        // L'auteur est prévenu, voit ce qu'il doit corriger, et son adresse lui reste réservée.
        mvc.perform(auth(get("/api/v1/notifications"), author))
                .andExpect(jsonPath("$.page.items[0].type").value("CONTRIBUTION_TO_FIX"))
                .andExpect(jsonPath("$.page.items[0].subject").value(created.path("address").asText()))
                .andExpect(jsonPath("$.page.items[0].comment").value("Photo floue, nom mal écrit"));
        mvc.perform(auth(get("/api/v1/contributions"), author))
                .andExpect(jsonPath("$[0].status").value("TO_FIX"))
                .andExpect(jsonPath("$[0].fixIssues[0]").value("PHOTO"));
        call(post("/api/v1/contributions"), other, place.formatted("Boutik Tanty", "3.8662", "7"), 409,
                "ADDRESS_ALREADY_USED");
        call(put("/api/v1/admin/contributions/" + id), admin, "{\"approved\":true}", 409, "ALREADY_PROCESSED");
        mvc.perform(auth(get("/api/v1/admin/contributions").param("status", "TO_FIX"), admin))
                .andExpect(jsonPath("$.items[*].id", hasItem((int) id)));

        // Seul l'auteur corrige ; un nouveau point doit être précis, l'ancien peut être gardé.
        String url = "/api/v1/contributions/" + id;
        call(put(url), other, place.formatted("Boutique Tanty", "3.8661", "7"), 404, "LANDMARK_NOT_FOUND");
        call(put(url), author, place.formatted("Boutique Tanty", "3.8665", "90"), 400, "POSITION_NOT_PRECISE");
        mvc.perform(auth(multipart(url + "/photo")
                .file(new MockMultipartFile("file", "a.png", "image/png", png())), author)).andExpect(status().isOk());
        JsonNode corrected = call(put(url), author, place.formatted("Boutique Tanty", "3.8661", "90"), 200, null);
        assertThat(corrected.path("status").asText()).isEqualTo("PENDING");
        assertThat(corrected.path("name").asText()).isEqualTo("Boutique Tanty");
        assertThat(corrected.path("accuracyM").asDouble()).as("point d'origine gardé avec sa précision").isEqualTo(7);
        assertThat(corrected.path("fixIssues")).isEmpty();
        assertThat(corrected.hasNonNull("fixComment")).isFalse();
        call(put(url), author, place.formatted("Boutique Tanty", "3.8661", "7"), 409, "ALREADY_PROCESSED");

        // Repartie en attente : elle peut maintenant être publiée.
        call(put("/api/v1/admin/contributions/" + id), admin, "{\"approved\":true}", 200, null);
        assertThat(search(other, "boutique tanty").path("places").get(0).path("name").asText())
                .isEqualTo("Boutique Tanty");
    }

    private ResultActions destinationPhoto(String token, String label, double lat, double lon) throws Exception {
        return mvc.perform(auth(get("/api/v1/places/photo").param("label", label).param("lat", "" + lat)
                .param("lon", "" + lon), token));
    }

    // ------------------------------------------------------------------ Gestion des fonctionnalités

    @Test
    void disabledFeatureDisappearsAndIsRefusedByTheBackend() throws Exception {
        String user = token(register(email()));
        long id = featureId("FAVORITES");
        call(get("/api/v1/favorites"), user, null, 200, null);
        call(put("/api/v1/admin/features/" + id), admin, "{\"state\":\"DISABLED\",\"percentage\":100}", 200, null);
        assertThat(call(get("/api/v1/features"), user, null, 200, null).path("features").has("FAVORITES")).isFalse();
        call(get("/api/v1/favorites"), user, null, 403, "FEATURE_DISABLED");
        call(put("/api/v1/admin/features/" + id), admin, "{\"state\":\"TEST\",\"percentage\":100}", 200, null);
        call(get("/api/v1/favorites"), user, null, 403, "FEATURE_DISABLED");
        call(get("/api/v1/favorites"), admin, null, 200, null);
        call(put("/api/v1/admin/features/" + id), admin, "{\"state\":\"ENABLED\",\"percentage\":100}", 200, null);
        call(post("/api/v1/admin/features/" + id + "/schedule"), admin, "{\"startsAt\":\"2099-01-01T00:00:00Z\"}", 200,
                null);
        call(get("/api/v1/favorites"), user, null, 403, "FEATURE_DISABLED");
        call(post("/api/v1/admin/features/" + id + "/schedule"), admin, "{}", 200, null);
        call(get("/api/v1/favorites"), user, null, 200, null);
    }

    @Test
    void openingHoursAreRequiredExceptForAHome() throws Exception {
        String author = token(register(email()));
        String url = "/api/v1/contributions";
        String pharmacy = """
                {"name":"Pharmacie des Horaires","category":"PHARMACY","lat":3.8712,"lon":11.5150,"accuracyM":7%s}""";
        call(post(url), author, pharmacy.formatted(""), 400, "OPENING_HOURS_REQUIRED");
        call(post(url), author, pharmacy.formatted(",\"openingTime\":\"08:00\""), 400, "OPENING_HOURS_REQUIRED");
        call(post(url), author, pharmacy.formatted(",\"openingTime\":\"8h\",\"closingTime\":\"20:00\""), 400, null);
        JsonNode night = call(post(url), author,
                pharmacy.formatted(",\"openingTime\":\"18:00\",\"closingTime\":\"02:00\""), 201, null);
        assertThat(night.path("openingTime").asText()).isEqualTo("18:00");
        assertThat(night.path("closingTime").asText()).as("fermeture après minuit acceptée").isEqualTo("02:00");

        JsonNode home = call(post(url), author, """
                {"name":"Chez Horaires","category":"HOME","lat":3.8790,"lon":11.5150,"accuracyM":7,
                 "openingTime":"08:00","closingTime":"20:00"}""", 201, null);
        // Champs vides omis par le serveur (default-property-inclusion: non_null) : absents ou nuls.
        assertThat(home.path("openingTime").isMissingNode() || home.path("openingTime").isNull())
                .as("un domicile n'a pas d'horaires").isTrue();
        assertThat(home.path("closingTime").isMissingNode() || home.path("closingTime").isNull()).isTrue();
    }

    // ------------------------------------------------------------------ Établissements, compte

    @Test
    void businessReviewsAreUniquePerUser() throws Exception {
        String user = token(register(email()));
        long id = call(post("/api/v1/admin/businesses"), admin, """
                {"category":"HOTEL","name":"Hôtel de test","lat":3.87,"lon":11.52}""", 201, null).path("id").asLong();
        call(put("/api/v1/businesses/" + id + "/review"), user, "{\"rating\":2}", 200, null);
        JsonNode detail = call(put("/api/v1/businesses/" + id + "/review"), user,
                "{\"rating\":5,\"comment\":\"Très bien\"}", 200, null);
        assertThat(detail.path("business").path("reviewCount").asInt()).isEqualTo(1);
        assertThat(detail.path("business").path("rating").asDouble()).isEqualTo(5.0);
        call(put("/api/v1/businesses/" + id + "/review"), user, "{\"rating\":9}", 400, "VALIDATION_ERROR");
    }

    @Test
    void accountDeletionErasesPersonalData() throws Exception {
        MvcResult registered = register(email());
        long id = body(registered).path("user").path("id").asLong();
        String user = token(registered);
        calculate(user, "MOTORCYCLE");
        call(post("/api/v1/favorites"), user, "{\"label\":\"Maison\",\"lat\":3.87,\"lon\":11.52}", 201, null);
        call(delete("/api/v1/users/me"), user, "{\"password\":\"Mauvais-mot-2\"}", 400, "PASSWORD_INCORRECT");
        call(delete("/api/v1/users/me"), user, "{\"password\":\"%s\"}".formatted(PASSWORD), 204, null);
        for (String table : List.of("favorite_places", "trip_routes", "user_sessions")) {
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM " + table + " WHERE user_id = ?", Integer.class, id))
                    .as(table).isZero();
        }
    }

    @Test
    void dashboardListsEveryDayOfThePeriod() throws Exception {
        mvc.perform(auth(get("/api/v1/admin/dashboard?days=7"), admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$.tripsPerDay", hasSize(7)));
        call(get("/api/v1/admin/monitoring"), admin, null, 200, null);
        call(get("/api/v1/geography/regions"), admin, null, 200, null);
    }

    // ------------------------------------------------------------------ Outils

    private MockHttpServletRequestBuilder auth(MockHttpServletRequestBuilder request, String token) {
        return token == null ? request : request.header("Authorization", "Bearer " + token);
    }

    private JsonNode call(MockHttpServletRequestBuilder request, String token, String body, int status, String code)
            throws Exception {
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        MvcResult result = mvc.perform(auth(request, token).with(r -> {
            r.setRemoteAddr(remoteAddress);
            return r;
        })).andReturn();
        String content = result.getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        assertThat(result.getResponse().getStatus()).as(content).isEqualTo(status);
        JsonNode node = content.isEmpty() ? json.createObjectNode() : json.readTree(content);
        if (code != null) {
            assertThat(node.path("code").asText()).isEqualTo(code);
        }
        return node;
    }

    private JsonNode calculate(String token, String mode) throws Exception {
        return call(post("/api/v1/routes/calculate"), token, """
                {"origin":{"label":"Bastos","point":{"lat":3.8935,"lon":11.5094}},
                 "destination":{"label":"Musée national","point":{"lat":3.862,"lon":11.514}},
                 "mode":"%s","language":"fr"}""".formatted(mode), 200, null);
    }

    private JsonNode search(String token, String text) throws Exception {
        return call(get("/api/v1/places/search").param("q", text), token, null, 200, null);
    }

    private long featureId(String code) throws Exception {
        for (JsonNode feature : call(get("/api/v1/admin/features"), admin, null, 200, null)) {
            if (code.equals(feature.path("code").asText())) {
                return feature.path("id").asLong();
            }
        }
        throw new AssertionError(code);
    }

    private String email() {
        return UUID.randomUUID() + "@exemple.cm";
    }

    private String registration(String email, String password) {
        return """
                {"firstName":"Testeur","lastName":"Wakacm","phone":"+237%d","email":"%s","password":"%s"}"""
                .formatted(phones.incrementAndGet(), email, password);
    }

    private MvcResult register(String email) throws Exception {
        return mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(registration(email, PASSWORD)).with(r -> {
                    r.setRemoteAddr(remoteAddress);
                    return r;
                })).andExpect(status().isCreated()).andReturn();
    }

    private JsonNode login(String email, String password) throws Exception {
        return call(post("/api/v1/auth/login"), null,
                "{\"email\":\"%s\",\"password\":\"%s\"}".formatted(email, password), 200, null);
    }

    private void attemptLogin(String email, String password, int status, String code) throws Exception {
        call(post("/api/v1/auth/login"), null, "{\"email\":\"%s\",\"password\":\"%s\"}".formatted(email, password),
                status, code);
    }

    private JsonNode body(MvcResult result) throws Exception {
        return json.readTree(result.getResponse().getContentAsString());
    }

    private String token(MvcResult result) throws Exception {
        return body(result).path("accessToken").asText();
    }

    private static byte[] png() throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(20, 10, BufferedImage.TYPE_INT_ARGB), "png", out);
        return out.toByteArray();
    }
}
