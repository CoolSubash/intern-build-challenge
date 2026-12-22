# Postgres with the test-database init script baked in (no bind mount, so it works
# even where Docker Desktop is not allowed to share the project folder).
FROM postgres:16-alpine
COPY --chmod=755 init-test-db.sh /docker-entrypoint-initdb.d/10-init-test-db.sh
