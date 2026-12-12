use laravel::prelude::*;
use serde_json::json;

use crate::models::{Pengaturan, TahunAjaran};

pub async fn index() -> laravel::Result<Json<serde_json::Value>> {
    let daftar = TahunAjaran::query()
        .order_by(TahunAjaran::id.asc())
        .get()
        .await?;

    Ok(Json(json!({ "data": daftar })))
}

/// Identitas sekolah yang aman tampil publik (untuk halaman login & sidebar).
pub async fn sekolah() -> laravel::Result<Json<serde_json::Value>> {
    let mut ambil = |kunci: &'static str| async move {
        Pengaturan::first_where(Pengaturan::key.eq(kunci.to_string()))
            .await
            .ok()
            .flatten()
            .and_then(|r| r.value)
    };
    Ok(Json(json!({ "data": {
        "nama_sekolah": ambil("nama_sekolah").await,
        "npsn_sekolah": ambil("npsn_sekolah").await,
        "logo_sekolah": ambil("logo_sekolah").await,
    } })))
}
