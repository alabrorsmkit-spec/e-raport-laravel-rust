#!/bin/sh
# Skrip mulai container: siapkan APP_KEY bila belum ada, migrasi, seed, layani.
set -e
cd "$(dirname "$0")"

mkdir -p storage/app storage/logs storage/framework

# APP_KEY khusus container bila tidak diberikan dari luar (cukup untuk uji coba;
# sesi login akan tereset setiap container dimulai ulang).
if [ -z "$APP_KEY" ]; then
  APP_KEY="$(./e-raport-laravel-rust key:generate --show)"
  export APP_KEY
fi

# Railway menyediakan PORT; framework membaca SERVER_PORT.
export SERVER_PORT="${PORT:-8000}"
export SERVER_HOST="${SERVER_HOST:-0.0.0.0}"

./e-raport-laravel-rust migrate --force
# --force wajib: tanpa itu db:seed batal di mode production (meminta konfirmasi).
./e-raport-laravel-rust db:seed --force || echo "db:seed dilewati (kemungkinan data sudah ada)"

exec ./e-raport-laravel-rust
