#!/bin/sh
# Runs once, when the Postgres volume is first created: adds a separate database for integration tests,
# so tests (which drop their tables) never touch the app's data.
set -e
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c "CREATE DATABASE \"${POSTGRES_DB}_test\";"
