# Production image for Render (docs/DEPLOYMENT.md).
# Stage 1 builds the React frontend; stage 2 is PHP 8.5 + nginx serving Laravel and the built SPA.

# ---- 1. Frontend assets ---------------------------------------------------------------------------
FROM node:24-bookworm-slim AS assets
WORKDIR /app

# Dependencies first, so this layer is cached until package-lock.json changes.
# (.npmrc sets ignore-scripts=true: no package install scripts run.)
COPY package.json package-lock.json .npmrc ./
RUN npm ci

COPY vite.config.ts tsconfig.json ./
COPY resources ./resources
RUN npm run build


# ---- 2. Application -------------------------------------------------------------------------------
# serversideup/php: PHP-FPM + nginx, runs as www-data, includes pdo_pgsql and Composer.
# Pinned to a release so builds are reproducible.
FROM serversideup/php:8.5-fpm-nginx-bookworm-v5.2.2

ENV PHP_OPCACHE_ENABLE=1 \
    # nginx listens here; Render routes to the port in its PORT variable (set PORT=8080 there).
    NGINX_HTTP_PORT=8080 \
    # On start: clear and rebuild config/route/view/event caches (php artisan optimize).
    AUTORUN_ENABLED=true \
    # Never migrate automatically: production schema changes are a deliberate, approved step.
    AUTORUN_LARAVEL_MIGRATION=false \
    # No public file uploads, so no storage symlink is needed.
    AUTORUN_LARAVEL_STORAGE_LINK=false \
    # Container health check hits Laravel's /up route (the app, not just PHP-FPM).
    HEALTHCHECK_PATH=/up \
    # Logs go to Render's log stream.
    LOG_CHANNEL=stderr

WORKDIR /var/www/html

# PHP dependencies first (cached until composer.lock changes). No dev packages, no scripts yet.
COPY --chown=www-data:www-data composer.json composer.lock ./
RUN composer install --no-dev --no-interaction --prefer-dist --no-scripts --no-autoloader --no-progress

# Application code (.dockerignore keeps out .env files, .git, tests, docs, node_modules, local builds).
COPY --chown=www-data:www-data . .
COPY --chown=www-data:www-data --from=assets /app/public/build ./public/build

RUN composer dump-autoload --no-dev --optimize --classmap-authoritative \
    && php artisan package:discover --ansi
