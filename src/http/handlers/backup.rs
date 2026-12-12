//! Backup & pulihkan seluruh database (khusus admin).
//!
//! Backup mengunduh satu berkas JSON berisi semua tabel skema `public`
//! (termasuk akun beserta hash kata sandinya) plus manifest. Pulihkan
//! mengganti seluruh isi database dari berkas itu dalam satu transaksi:
//! pemicu (termasuk foreign key) dimatikan sementara, tabel dikosongkan,
//! baris dimasukkan kembali, lalu sequence diatur ulang. Berkas yang
//! tidak valid ditolak sebelum data disentuh.

use laravel::auth::Authenticated;
use laravel::db;
use laravel::db::sqlx::AssertSqlSafe;
use laravel::http::{Download, UploadedFile};
use laravel::model::create;
use laravel::prelude::*;
use serde_json::{Map, Value, json};

use crate::http::handlers::{Hasil, cek_admin, ok, pesan};
use crate::models::{AuditLog, User};

const FORMAT_BACKUP: &str = "backup-e-rapor";
const VERSI_FORMAT: u64 = 1;

fn kutip_ident(nama: &str) -> String {
    format!("\"{}\"", nama.replace('"', "\"\""))
}

/// Semua tabel data aplikasi di skema public, urut nama. Diambil dari
/// katalog Postgres agar tabel baru ikut ter-backup tanpa ubah kode.
async fn daftar_tabel() -> laravel::Result<Vec<String>> {
    let rows = db::query!(
        "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename"
    )
    .select()
    .await?;
    let mut tabel = Vec::new();
    for row in rows {
        tabel.push(row.try_get::<String>("tablename")?);
    }
    Ok(tabel)
}

async fn migrasi_terakhir() -> Option<String> {
    db::query!("SELECT migration FROM migrations ORDER BY migration DESC LIMIT 1")
        .scalar::<String>()
        .await
        .ok()
        .flatten()
}

pub async fn backup_unduh(
    Authenticated(user): Authenticated<User>,
) -> laravel::Result<Download> {
    if !cek_admin(&user).await? {
        return Err(laravel::abort_with(
            403,
            "Hanya admin yang dapat mengunduh backup.",
        ));
    }
    let koneksi = db::default_connection()?;
    let mut tabel_json = Map::new();
    let mut jumlah_baris = Map::new();
    let mut total_baris: usize = 0;
    for tabel in daftar_tabel().await? {
        let sql = format!(
            "SELECT COALESCE(jsonb_agg(to_jsonb(t)), '[]'::jsonb)::text FROM {} t",
            kutip_ident(&tabel)
        );
        let teks: String = koneksi
            .query(AssertSqlSafe(sql))
            .scalar::<String>()
            .await?
            .unwrap_or_else(|| "[]".to_string());
        let baris: Value = serde_json::from_str(&teks).unwrap_or_else(|_| json!([]));
        let jumlah = baris.as_array().map_or(0, |a| a.len());
        total_baris += jumlah;
        jumlah_baris.insert(tabel.clone(), json!(jumlah));
        tabel_json.insert(tabel, baris);
    }

    let sekarang = laravel::now();
    let isi = json!({
        "aplikasi": "E-Rapor SMK IT AL-ABROR",
        "format": FORMAT_BACKUP,
        "versi_format": VERSI_FORMAT,
        "dibuat_pada": sekarang.format("%Y-%m-%dT%H:%M:%S%:z"),
        "migrasi_terakhir": migrasi_terakhir().await,
        "jumlah_baris": jumlah_baris,
        "tabel": tabel_json,
    });
    let bytes = serde_json::to_vec_pretty(&isi)
        .map_err(|e| laravel::abort_with(500, format!("Gagal menyusun berkas backup: {e}")))?;

    // Audit best-effort: kegagalan mencatat tidak boleh menggagalkan unduhan.
    let _ = create!(AuditLog {
        user_id: Some(user.id),
        username: user.username.clone().unwrap_or_default(),
        aksi: "backup.unduh",
        keterangan: Some(format!(
            "total_baris={total_baris}; ukuran_byte={}",
            bytes.len()
        )),
    })
    .await;

    Ok(Download::new(
        format!("backup-e-rapor-{}.json", sekarang.format("%Y%m%d-%H%M")),
        bytes,
    ))
}

#[laravel::input]
#[validate(authenticated)]
pub struct PulihkanForm {
    pub file: UploadedFile,
}

fn berkas_tidak_valid(teks: &str) -> (StatusCode, Json<Value>) {
    pesan(StatusCode::UNPROCESSABLE_ENTITY, teks)
}

pub async fn backup_pulihkan(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<PulihkanForm>,
) -> Hasil {
    if !cek_admin(&user).await? {
        return Ok(pesan(
            StatusCode::FORBIDDEN,
            "Hanya admin yang dapat memulihkan backup.",
        ));
    }
    let bytes = form.file.bytes().await?;
    let isi: Value = match serde_json::from_slice(&bytes) {
        Ok(v) => v,
        Err(_) => {
            return Ok(berkas_tidak_valid(
                "Berkas bukan JSON yang valid. Data tidak diubah.",
            ));
        }
    };
    if isi.get("format").and_then(Value::as_str) != Some(FORMAT_BACKUP)
        || isi.get("versi_format").and_then(Value::as_u64) != Some(VERSI_FORMAT)
    {
        return Ok(berkas_tidak_valid(
            "Berkas bukan backup E-Rapor (format/versi tidak dikenal). Data tidak diubah.",
        ));
    }
    let Some(tabel_berkas) = isi.get("tabel").and_then(Value::as_object).cloned() else {
        return Ok(berkas_tidak_valid(
            "Berkas backup tidak memuat data tabel. Data tidak diubah.",
        ));
    };
    if tabel_berkas.is_empty() {
        return Ok(berkas_tidak_valid(
            "Berkas backup kosong. Data tidak diubah.",
        ));
    }
    for (nama, baris) in &tabel_berkas {
        let Some(baris) = baris.as_array() else {
            return Ok(berkas_tidak_valid(&format!(
                "Data tabel {nama} pada berkas tidak berbentuk daftar baris. Data tidak diubah."
            )));
        };
        if baris.iter().any(|b| !b.is_object()) {
            return Ok(berkas_tidak_valid(&format!(
                "Ada baris tabel {nama} pada berkas yang tidak berbentuk objek. Data tidak diubah."
            )));
        }
    }
    // Cegah terkunci di luar aplikasi: backup wajib memuat akun admin.
    let ada_admin = tabel_berkas
        .get("user_roles")
        .and_then(Value::as_array)
        .is_some_and(|rows| {
            rows.iter()
                .any(|r| r.get("role").and_then(Value::as_str) == Some("admin"))
        });
    let ada_pengguna = tabel_berkas
        .get("users")
        .and_then(Value::as_array)
        .is_some_and(|rows| !rows.is_empty());
    if !ada_pengguna || !ada_admin {
        return Ok(berkas_tidak_valid(
            "Berkas backup tidak memuat akun admin. Data tidak diubah.",
        ));
    }

    let tabel_db = daftar_tabel().await?;
    let asing: Vec<&String> = tabel_berkas
        .keys()
        .filter(|nama| !tabel_db.contains(nama))
        .collect();
    if !asing.is_empty() {
        return Ok(berkas_tidak_valid(&format!(
            "Berkas memuat tabel yang tidak dikenal aplikasi ini: {}. Data tidak diubah.",
            asing
                .iter()
                .map(|s| s.as_str())
                .collect::<Vec<_>>()
                .join(", ")
        )));
    }
    let dikosongkan: Vec<String> = tabel_db
        .iter()
        .filter(|nama| !tabel_berkas.contains_key(*nama))
        .cloned()
        .collect();

    let username = user.username.clone().unwrap_or_default();
    let dibuat_pada = isi
        .get("dibuat_pada")
        .and_then(Value::as_str)
        .unwrap_or("-")
        .to_string();
    let mut dipulihkan = Map::new();
    for (nama, baris) in &tabel_berkas {
        dipulihkan.insert(
            nama.clone(),
            json!(baris.as_array().map_or(0, |a| a.len())),
        );
    }
    let total_baris: usize = tabel_berkas
        .values()
        .map(|b| b.as_array().map_or(0, |a| a.len()))
        .sum();

    // Kolom ber-sequence (identity/serial) untuk diatur ulang sesudah isi.
    let koneksi = db::default_connection()?;
    let kolom_sequence: Vec<(String, String)> = koneksi
        .query(
            "SELECT table_name, column_name FROM information_schema.columns \
             WHERE table_schema = 'public' \
               AND (is_identity = 'YES' OR column_default LIKE 'nextval%')",
        )
        .select()
        .await?
        .iter()
        .map(|row| {
            Ok((
                row.try_get::<String>("table_name")?,
                row.try_get::<String>("column_name")?,
            ))
        })
        .collect::<laravel::Result<Vec<_>>>()?;

    let hasil = db::transaction(async move |tx| {
        for tabel in &tabel_db {
            tx.query(AssertSqlSafe(format!(
                "ALTER TABLE {} DISABLE TRIGGER ALL",
                kutip_ident(tabel)
            )))
            .statement()
            .await?;
        }
        let semua_tabel = tabel_db
            .iter()
            .map(|t| kutip_ident(t))
            .collect::<Vec<_>>()
            .join(", ");
        tx.query(AssertSqlSafe(format!(
            "TRUNCATE TABLE {semua_tabel} RESTART IDENTITY CASCADE"
        )))
        .statement()
        .await?;
        for (nama, baris) in &tabel_berkas {
            if baris.as_array().is_some_and(|a| a.is_empty()) {
                continue;
            }
            let sql = format!(
                "INSERT INTO {0} SELECT * FROM jsonb_populate_recordset(NULL::{0}, $1::jsonb)",
                kutip_ident(nama)
            );
            tx.query(AssertSqlSafe(sql))
                .bind(baris.to_string())
                .insert()
                .await?;
        }
        for (tabel, kolom) in &kolom_sequence {
            if !tabel_db.contains(tabel) {
                continue;
            }
            let sql = format!(
                "SELECT setval(pg_get_serial_sequence('{0}', '{1}'), \
                        COALESCE((SELECT MAX({2}) FROM {0}), 1), \
                        (SELECT MAX({2}) IS NOT NULL FROM {0})) \
                 WHERE pg_get_serial_sequence('{0}', '{1}') IS NOT NULL",
                kutip_ident(tabel),
                kolom.replace('\'', "''"),
                kutip_ident(kolom),
            );
            tx.query(AssertSqlSafe(sql)).statement().await?;
        }
        for tabel in &tabel_db {
            tx.query(AssertSqlSafe(format!(
                "ALTER TABLE {} ENABLE TRIGGER ALL",
                kutip_ident(tabel)
            )))
            .statement()
            .await?;
        }
        if tabel_db.iter().any(|t| t == "audit_log") {
            tx.query(
                "INSERT INTO audit_log (user_id, username, aksi, keterangan, created_at, updated_at) \
                 VALUES (NULL, $1, 'backup.pulihkan', $2, now(), now())",
            )
            .bind(username.clone())
            .bind(format!(
                "backup_dibuat_pada={dibuat_pada}; total_baris={total_baris}"
            ))
            .insert()
            .await?;
        }
        Ok(())
    })
    .await;

    if let Err(e) = hasil {
        return Ok(pesan(
            StatusCode::UNPROCESSABLE_ENTITY,
            &format!(
                "Pemulihan gagal dan dibatalkan seluruhnya; data tidak berubah. ({e})"
            ),
        ));
    }

    Ok(ok(json!({
        "dipulihkan": dipulihkan,
        "tabel_dikosongkan": dikosongkan,
        "total_baris": total_baris,
        "pesan": "Data berhasil dipulihkan dari backup. Silakan masuk kembali bila sesi Anda tidak lagi berlaku.",
    })))
}
