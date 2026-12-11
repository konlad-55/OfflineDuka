# OfflineDuka backend

## Run locally

Start MySQL 8, then create the database user if your local MySQL server does not already have one. The application creates the `OFFLINEDUKA` database itself.

```powershell
$env:DB_USER = 'root'
$env:DB_PASSWORD = 'your-password'
$env:JWT_SECRET = 'use-a-long-random-secret-in-real-environments'
$env:CORS_ORIGIN = 'http://localhost:3000'
.\mvnw.cmd spring-boot:run
```

The development profile additionally loads migrations from `db/dev-migration` and exposes Swagger at `http://localhost:8080/swagger-ui/index.html`:

```powershell
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"
```

The frontend starts in mock mode. To use this API, set `MOCK_MODE` to `false` in `FrontEnd/js/config.js`; its existing `API_BASE` already points to `http://localhost:8080`.

## Run without MySQL (H2 file database)

```powershell
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=h2"
```

Data is kept in `BackEnd/data/`. Delete that folder to start fresh.

## Verify

```powershell
.\mvnw.cmd test
```

The test profile uses H2 and does not require MySQL.
