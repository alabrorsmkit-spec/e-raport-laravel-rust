# E-Rapor Laravel Rust — image produksi (uji coba)
# Tiga tahap: aset frontend (Node), binary Rust (release), runtime ramping.

# ---------- Tahap 1: build aset frontend ----------
FROM node:24-bookworm-slim AS frontend
WORKDIR /app
COPY . .
RUN npm ci --no-audit --no-fund && npm run build

# ---------- Tahap 2: build binary Rust ----------
FROM rust:bookworm AS backend
WORKDIR /app
COPY . .
RUN cargo build --release

# ---------- Tahap 3: runtime ----------
FROM debian:bookworm-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=backend /app/target/release/e-raport-laravel-rust ./e-raport-laravel-rust
COPY --from=frontend /app/public ./public
COPY resources/views ./resources/views
COPY storage ./storage
COPY start.sh ./start.sh
RUN chmod +x start.sh e-raport-laravel-rust \
    && mkdir -p storage/app storage/logs storage/framework
ENV APP_ENV=production \
    APP_DEBUG=false \
    SERVER_HOST=0.0.0.0
EXPOSE 8000
CMD ["./start.sh"]
