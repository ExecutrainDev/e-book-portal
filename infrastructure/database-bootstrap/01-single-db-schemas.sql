-- Single-database bootstrap: one PostgreSQL database, three schemas.
-- Used by docker-compose.single.yml deployments (e.g. the pitching stack).
--
-- Prerequisite: the application database must already exist
--   CREATE DATABASE mis_db;
--
-- Run once as a database superuser, connected to the application database:
--   psql "postgresql://<admin>:<password>@<host>:<port>/mis_db" -v ON_ERROR_STOP=1 \
--     -v student_user=mis_student -v student_schema=student -v student_password='<random>' \
--     -v internal_user=mis_internal -v internal_schema=internal -v internal_password='<random>' \
--     -v keycloak_user=mis_keycloak -v keycloak_schema=keycloak -v keycloak_password='<random>' \
--     -f 01-single-db-schemas.sql
--
-- Each application keeps its own login role; the role's default search_path
-- makes every unqualified table/sequence resolve inside its schema, so the
-- applications and all Sequelize migrations need no code changes.
-- Keycloak additionally receives KC_DB_SCHEMA at runtime.

CREATE ROLE :student_user LOGIN PASSWORD :'student_password';
CREATE ROLE :internal_user LOGIN PASSWORD :'internal_password';
CREATE ROLE :keycloak_user LOGIN PASSWORD :'keycloak_password';

CREATE SCHEMA :student_schema AUTHORIZATION :student_user;
CREATE SCHEMA :internal_schema AUTHORIZATION :internal_user;
CREATE SCHEMA :keycloak_schema AUTHORIZATION :keycloak_user;

ALTER ROLE :student_user SET search_path TO :student_schema, public;
ALTER ROLE :internal_user SET search_path TO :internal_schema, public;
ALTER ROLE :keycloak_user SET search_path TO :keycloak_schema, public;
