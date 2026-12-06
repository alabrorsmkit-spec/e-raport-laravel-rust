use laravel::auth::Authenticated;
use laravel::hash;
use laravel::model::create;
use laravel::prelude::*;
use serde_json::json;
use sha2::{Digest, Sha256};

use crate::http::handlers::{Hasil, ok, pesan, roles_pengguna, tidak_valid};
use crate::models::{Guru, PersonalAccessToken, TahunAjaran, User};

#[laravel::input]
pub struct LoginBody {
    pub username: Option<String>,
    pub password: Option<String>,
    pub tahun_ajaran_id: Option<u64>,
    pub semester: Option<String>,
}

pub async fn login(request: Request) -> Hasil {
    let body: LoginBody = request.json()?;
    let mut errors = serde_json::Map::new();

    let semester = body.semester.clone().unwrap_or_default();
    if semester != "ganjil" && semester != "genap" {
        errors.insert(
            "semester".into(),
            json!(["Semester harus ganjil atau genap."]),
        );
    }

    let tahun_ajaran = match body.tahun_ajaran_id {
        Some(id) => TahunAjaran::find(id).await?,
        None => None,
    };
    if tahun_ajaran.is_none() {
        errors.insert(
            "tahun_ajaran_id".into(),
            json!(["Tahun ajaran tidak ditemukan."]),
        );
    }

    if !errors.is_empty() {
        return Ok(tidak_valid(serde_json::Value::Object(errors)));
    }

    let username = body.username.clone().unwrap_or_default();
    let user = User::first_where(User::username.eq(username)).await?;
    let Some(user) = user else {
        return Ok(pesan(StatusCode::UNAUTHORIZED, "Username atau password salah."));
    };

    if !user.is_active {
        return Ok(pesan(StatusCode::FORBIDDEN, "Akun dinonaktifkan."));
    }

    let cocok = hash::check(body.password.as_deref().unwrap_or_default(), &user.password).await;
    if !cocok {
        return Ok(pesan(StatusCode::UNAUTHORIZED, "Username atau password salah."));
    }

    let mentah: [u8; 32] = rand::random();
    let token = hex::encode(mentah);
    let hash_token = hex::encode(Sha256::digest(token.as_bytes()));

    create!(PersonalAccessToken {
        user_id: user.id,
        name: "api",
        token: hash_token,
    })
    .await?;

    let roles = roles_pengguna(user.id).await?;

    Ok(ok(json!({
        "token": token,
        "user": {
            "id": user.id,
            "name": user.name,
            "username": user.username,
        },
        "roles": roles,
        "konteks": {
            "tahun_ajaran_id": body.tahun_ajaran_id,
            "semester": semester,
        },
    })))
}

pub async fn me(Authenticated(user): Authenticated<User>) -> Hasil {
    let roles = roles_pengguna(user.id).await?;
    let guru = Guru::first_where(Guru::user_id.eq(user.id)).await?;

    Ok(ok(json!({
        "id": user.id,
        "name": user.name,
        "username": user.username,
        "roles": roles,
        "guru_id": guru.map(|g| g.id),
    })))
}

pub async fn logout(Authenticated(user): Authenticated<User>, request: Request) -> Hasil {
    if let Some(token) = request.bearer_token() {
        let hash_token = hex::encode(Sha256::digest(token));
        if let Some(access) =
            PersonalAccessToken::first_where(PersonalAccessToken::token.eq(hash_token)).await?
        {
            if access.user_id == user.id {
                access.delete().await?;
            }
        }
    }

    Ok(pesan(StatusCode::OK, "Berhasil keluar."))
}
