pub mod admin;
pub mod app_page;
pub mod auth;
pub mod ekspor;
pub mod guru;
pub mod tahun_ajaran;
pub mod wali;
pub mod welcome;

use laravel::prelude::*;
use serde_json::{Value, json};

use crate::models::{User, UserRole};

pub type Hasil = laravel::Result<(StatusCode, Json<Value>)>;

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
