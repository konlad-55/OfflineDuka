# OfflineDuka

Offline-first order management and demand forecasting for hardware shops.

- `FrontEnd/` plain HTML/CSS/JS PWA (IndexedDB + service worker, no build step)
- `BackEnd/` Spring Boot 3 API (JWT, MySQL or H2, Flyway), forecast = moving average / exponential smoothing

## Run

1. Backend (needs Java 17+): `cd BackEnd` then `./mvnw spring-boot:run -Dspring-boot.run.profiles=h2`
   (no MySQL needed). For MySQL see `BackEnd/README.md`.
2. Frontend: `cd FrontEnd` then `npx serve .` and open http://localhost:3000
   (`FrontEnd/js/config.js` already points to http://localhost:8080 with `MOCK_MODE = false`).
3. Sign up with a Tanzanian number such as 0755 123 456.

## Tests

- `cd FrontEnd && npm install && npm test` (offline + sync flows)
- `cd BackEnd && ./mvnw test` (H2, no MySQL needed)
