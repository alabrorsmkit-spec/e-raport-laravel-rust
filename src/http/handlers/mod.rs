pub mod admin;
pub mod app_page;
pub mod backup;
pub mod auth;
pub mod ekspor;
pub mod guru;
pub mod tahun_ajaran;
pub mod wali;
pub mod welcome;

use laravel::prelude::*;
use serde_json::{Value, json};

use crate::models::{KunciNilaiKelas, User, UserRole};

pub type Hasil = laravel::Result<(StatusCode, Json<Value>)>;


/// Label kelas untuk tampilan: romawi saja (10 -> X, 11 -> XI, 12 -> XII),
/// tanpa nama jurusan. Tingkat di luar 10-12 tampil apa adanya.
pub fn romawi(tingkat: i64) -> String {
    match tingkat {
        10 => "X".to_string(),
        11 => "XI".to_string(),
        12 => "XII".to_string(),
        lain => lain.to_string(),
    }
}

pub fn ok(data: Value) -> (StatusCode, Json<Value>) {
    (StatusCode::OK, Json(json!({ "data": data })))
}

pub fn dibuat(data: Value) -> (StatusCode, Json<Value>) {
    (StatusCode::CREATED, Json(json!({ "data": data })))
}

pub fn pesan(status: StatusCode, teks: &str) -> (StatusCode, Json<Value>) {
    (status, Json(json!({ "message": teks })))
}

pub fn tidak_valid(errors: Value) -> (StatusCode, Json<Value>) {
    (
        StatusCode::UNPROCESSABLE_ENTITY,
        Json(json!({ "message": "Data yang diberikan tidak valid.", "errors": errors })),
    )
}

pub async fn nilai_pengaturan(key: &str) -> laravel::Result<Option<String>> {
    let row = crate::models::Pengaturan::first_where(
        crate::models::Pengaturan::key.eq(key.to_string()),
    )
    .await?;
    Ok(row.and_then(|r| r.value))
}

fn parse_angka(teks: &str) -> Option<f64> {
    teks.trim().replace(',', ".").parse::<f64>().ok()
}

/// Pengaturan angka (mis. ambang predikat); kosong/tidak terbaca -> bawaan.
pub async fn pengaturan_angka(key: &str, bawaan: f64) -> laravel::Result<f64> {
    Ok(nilai_pengaturan(key)
        .await?
        .and_then(|v| parse_angka(&v))
        .unwrap_or(bawaan))
}

/// KKM (ambang "Cukup") untuk tingkat kelas tertentu: kunci per tingkat
/// `predikat_default_cukup_<tingkat>` bila diisi, selain itu kunci global
/// `predikat_default_cukup`, selain itu 70.
pub async fn kkm_tingkat(tingkat: i64) -> laravel::Result<f64> {
    if let Some(nilai) = nilai_pengaturan(&format!("predikat_default_cukup_{tingkat}"))
        .await?
        .and_then(|v| parse_angka(&v))
    {
        return Ok(nilai);
    }
    pengaturan_angka("predikat_default_cukup", 70.0).await
}

/// Periode pengisian nilai ditutup bila tanggal hari ini berada di luar
/// rentang periode_mulai..periode_selesai yang diatur admin (bila diisi).
pub async fn periode_ditutup() -> laravel::Result<bool> {
    let hari_ini = laravel::time::today();
    if let Some(mulai) = nilai_pengaturan("periode_mulai").await? {
        if let Ok(batas) = mulai.trim().parse::<laravel::time::civil::Date>() {
            if hari_ini < batas {
                return Ok(true);
            }
        }
    }
    if let Some(selesai) = nilai_pengaturan("periode_selesai").await? {
        if let Ok(batas) = selesai.trim().parse::<laravel::time::civil::Date>() {
            if hari_ini > batas {
                return Ok(true);
            }
        }
    }
    Ok(false)
}

pub async fn tolak_bila_periode_ditutup() -> laravel::Result<Option<(StatusCode, Json<Value>)>> {
    if periode_ditutup().await? {
        Ok(Some(pesan(
            StatusCode::LOCKED,
            "Periode pengisian nilai sedang ditutup oleh admin.",
        )))
    } else {
        Ok(None)
    }
}

/// Kunci nilai tingkat kelas oleh wali kelas: baris di kunci_nilai_kelas
/// untuk (kelas, semester) berarti seluruh nilai kelas itu terkunci.
pub async fn kunci_kelas(
    kelas_id: u64,
    semester: &str,
) -> laravel::Result<Option<KunciNilaiKelas>> {
    KunciNilaiKelas::query()
        .filter(
            KunciNilaiKelas::kelas_id.eq(kelas_id)
                & KunciNilaiKelas::semester.eq(semester.to_string()),
        )
        .first()
        .await
}

pub async fn tolak_bila_kelas_terkunci(
    kelas_id: u64,
    semester: &str,
) -> laravel::Result<Option<(StatusCode, Json<Value>)>> {
    if kunci_kelas(kelas_id, semester).await?.is_some() {
        Ok(Some(pesan(
            StatusCode::LOCKED,
            "Nilai kelas ini sudah dikunci oleh wali kelas. Minta admin membuka kuncinya bila perlu diubah.",
        )))
    } else {
        Ok(None)
    }
}

pub async fn roles_pengguna(user_id: u64) -> laravel::Result<Vec<String>> {
    let rows = UserRole::query()
        .filter(UserRole::user_id.eq(user_id))
        .get()
        .await?;

    Ok(rows.into_iter().map(|r| r.role).collect())
}

pub async fn cek_admin(user: &User) -> laravel::Result<bool> {
    Ok(roles_pengguna(user.id).await?.iter().any(|r| r == "admin"))
}
