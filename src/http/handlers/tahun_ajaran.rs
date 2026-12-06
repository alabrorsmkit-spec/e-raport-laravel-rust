use laravel::prelude::*;
use serde_json::json;

use crate::models::TahunAjaran;

pub async fn index() -> laravel::Result<Json<serde_json::Value>> {
    let daftar = TahunAjaran::query()
        .order_by(TahunAjaran::id.asc())
        .get()
        .await?;

    Ok(Json(json!({ "data": daftar })))
}
