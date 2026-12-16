# CloudVault — Distributed File Storage MVP

CloudVault is a portfolio/demo application for uploading, browsing, and retrieving files through a React web interface and a Spring Boot API. It stores metadata in PostgreSQL and writes each completed upload to two Docker-backed local storage volumes.

> **Topology note:** the primary and replica are separate local volumes on the same Docker host. They are not independent physical servers and do not provide multi-machine fault tolerance.

## Problem statement

Small storage services need a simple way to manage uploaded files while preserving useful metadata, checking file integrity, and keeping a second local copy. CloudVault demonstrates those operations, with the limitations of a single-host MVP made explicit.

## Features

- Multi-page dashboard, file listing, file details, storage health, and upload history.
- Multi-file selection and sequential uploads split into 5 MiB chunks; configured maximum file size is 500 MiB per file.
- PostgreSQL metadata, SHA-256 checksum calculation, and checksum comparison between the primary and replica after upload.
- Download from the primary copy when available, with fallback to the replica.
- Search by filename, file sorting, delete confirmation, upload progress, and retry of transient chunk-upload errors.
- Persistent history of completed uploads. Existing file records are backfilled as **unverified** history because their original verification outcomes were not stored.
- Storage path accessibility, file counts, and backing-filesystem capacity reporting.
- Responsive dark interface with shared navigation.

## Architecture

```text
Browser (React / TypeScript / Vite)
        │ HTTP / JSON, multipart chunks
        ▼
Nginx (port 15173) ── /api proxy ──► Spring Boot API (port 18082)
                                           │
                          ┌────────────────┴────────────────┐
                          ▼                                 ▼
                 PostgreSQL 16                    Local volume A + B
                  (port 5433)                  primary + replica, same host
```

PostgreSQL stores file metadata and completed-upload activity. File bytes are stored in the two named Docker volumes. Upload activity is an additive `upload_activity` table managed by Hibernate's existing `ddl-auto: update` setting; it is retained when a file is deleted.

## Technology stack

- Java 17, Spring Boot 3.3.5, Spring Data JPA, Hibernate, Maven
- React, TypeScript, Vite, React Router, Lucide icons
- PostgreSQL 16
- Docker Compose, Nginx
- SHA-256, 5 MiB chunked HTTP uploads

## Project structure

```text
backend/
  src/main/java/com/cloudvault/
    api/        REST controller and response DTOs
    config/     Typed storage configuration
    model/      Stored-file and upload-activity entities
    repo/       Spring Data repositories
    service/    Storage, upload, download, and health logic
  src/main/resources/application.yml
  src/test/
frontend/
  src/
    api.ts      Centralized API and upload/download functions
    App.tsx     Routed pages and shared application shell
    types.ts    API response types
    style.css   Responsive application styles
docker-compose.yml
```

## Requirements

- Docker Desktop with Docker Compose (recommended)
- For local development without Docker: Java 17, Maven 3.9+, Node.js 20+, and PostgreSQL 16

## Docker setup

1. Copy the example environment file and set a private local database password:

   ```powershell
   Copy-Item .env.example .env
   ```

   Edit `.env` before starting. For an existing PostgreSQL volume, retain the password already used to initialize that volume; changing the environment variable does not rotate a password inside an existing database.

2. Start the application from the project root:

   ```powershell
   docker compose up --build
   ```

3. Open:
   - Frontend: <http://localhost:15173>
   - API: <http://localhost:18082/api>
   - PostgreSQL: `localhost:5433`

The Compose file uses named persistent volumes for PostgreSQL and both storage paths. Rebuilding containers does not remove those volumes. Do not use `docker compose down -v` if you need to preserve data.

## Environment variables

| Variable | Purpose | Default / requirement |
| --- | --- | --- |
| `DB_USERNAME` | PostgreSQL user | `cloudvault` |
| `DB_PASSWORD` | PostgreSQL password used by PostgreSQL and the backend | Required; configure in the ignored `.env` file |
| `DB_URL` | Backend JDBC URL | Compose: `jdbc:postgresql://postgres:5432/cloudvault`; local backend: `jdbc:postgresql://localhost:5432/cloudvault` |
| `STORAGE_PRIMARY` | Primary storage directory | `./data/storage-a` locally; `/app/data/storage-a` in Compose |
| `STORAGE_REPLICA` | Replica storage directory | `./data/storage-b` locally; `/app/data/storage-b` in Compose |
| `MAX_FILE_SIZE_BYTES` | Maximum upload size | `524288000` (500 MiB) |

Never commit `.env` or use development credentials in a public deployment. The checked-in `.env.example` contains placeholders only.

## Local development

Configure PostgreSQL and the backend environment variables, then run:

```powershell
cd backend
mvn spring-boot:run
```

In another terminal:

```powershell
cd frontend
npm install
npm run dev
```

The Vite development server defaults to port `5173`; the API CORS configuration allows both that origin and the Compose frontend origin (`15173`).

## Application pages

- Dashboard: `/`
- My Files: `/files`
- File details: `/files/:id`
- Storage health: `/storage`
- Upload history: `/activity`

## API overview

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/uploads` | Create an upload session |
| `PUT` | `/api/uploads/{uploadId}/chunks/{index}` | Send a multipart chunk in the `chunk` field |
| `POST` | `/api/uploads/{uploadId}/complete` | Assemble, hash, replicate, and persist the upload |
| `GET` | `/api/files?query=...` | List/search the latest 100 matching files |
| `GET` | `/api/files/{id}` | Read file metadata and storage availability |
| `GET` | `/api/files/{id}/download` | Download from primary, falling back to replica |
| `DELETE` | `/api/files/{id}` | Delete file metadata and both copies |
| `GET` | `/api/dashboard` | Read current file totals and recent activity |
| `GET` | `/api/storage/health` | Check configured storage directories |
| `GET` | `/api/activity?query=...` | Read/search the latest 500 upload records |
| `GET` | `/api/health` | Check API availability |

## Upload and integrity workflow

1. The frontend creates an upload session with the filename, media type, and expected size.
2. The browser sends the file in 5 MiB chunks. Transient server/network failures are retried up to two times after the first attempt.
3. The backend checks that chunk indexes and final size are consistent, assembles the file, and writes the primary and replica copies.
4. It computes SHA-256 for both copies and only commits file metadata when the hashes match.
5. A completed-upload activity record is stored separately so it remains after the file is deleted.

SHA-256 comparison occurs when an upload is completed. Downloads are not re-hashed on every request.

## Security considerations and limitations

- This MVP has no authentication or per-user authorization. Do not expose it to untrusted networks or use it for sensitive data.
- Configure `DB_PASSWORD` through a local ignored `.env`; keep the example value as a placeholder and use a secrets manager in deployment.
- CORS allows the project's local development and Compose frontend origins; CORS is not an authentication mechanism.
- Upload sessions are held in memory and do not survive a backend restart. Completed-file metadata and upload history are persisted.
- The two local volumes share a host and failure domain. There is no multi-host replication, automated replica repair, object-store integration, encryption-at-rest, virus scanning, or consensus-based metadata replication.
- File listing and activity endpoints return at most 100 files and 500 activity records respectively; pagination is not implemented.
- Hibernate `ddl-auto: update` adds/updates mapped schema at startup. Production deployments should use reviewed, versioned database migrations.

## Build and tests

Frontend production build:

```powershell
cd frontend
npm.cmd run build
```

Backend package and tests (set `DB_URL`, `DB_USERNAME`, and `DB_PASSWORD` for a reachable PostgreSQL instance):

```powershell
cd backend
mvn clean package
```

The Spring context test connects to PostgreSQL; it is not an isolated in-memory test.
