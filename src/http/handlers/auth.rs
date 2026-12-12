use laravel::auth::Authenticated;
use laravel::hash;
use laravel::model::create;
use laravel::prelude::*;
use serde_json::json;
use sha2::{Digest, Sha256};

use crate::http::handlers::{Hasil, ok, pesan, roles_pengguna, tidak_valid};
use crate::models::{Guru, LogAktivitas, PersonalAccessToken, TahunAjaran, User};

fn ip_dari(request: &Request) -> Option<String> {
    request
        .header("x-forwarded-for")
        .map(|v| v.split(',').next().unwrap_or(v).trim().to_string())
        .filter(|s| !s.is_empty())
}

async fn catat_aktivitas(user_id: Option<u64>, username: &str, aksi: &str, ip: Option<String>) {
    let _ = create!(LogAktivitas {
        user_id,
        username: username.to_string(),
        aksi: aksi.to_string(),
        ip,
    })
    .await;
}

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

    let ip = ip_dari(&request);
    let username = body.username.clone().unwrap_or_default();
    let user = User::first_where(User::username.eq(username.clone())).await?;
    let Some(user) = user else {
        catat_aktivitas(None, &username, "login_gagal", ip).await;
        return Ok(pesan(StatusCode::UNAUTHORIZED, "Username atau password salah."));
    };

    if !user.is_active {
        catat_aktivitas(Some(user.id), &username, "login_gagal", ip).await;
        return Ok(pesan(StatusCode::FORBIDDEN, "Akun dinonaktifkan."));
    }

    let cocok = hash::check(body.password.as_deref().unwrap_or_default(), &user.password).await;
    if !cocok {
        catat_aktivitas(Some(user.id), &username, "login_gagal", ip).await;
        return Ok(pesan(StatusCode::UNAUTHORIZED, "Username atau password salah."));
    }
    catat_aktivitas(Some(user.id), &username, "login", ip).await;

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
    catat_aktivitas(
        Some(user.id),
        user.username.as_deref().unwrap_or_default(),
        "logout",
        ip_dari(&request),
    )
    .await;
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

// ---------- Profil & ganti kata sandi ----------

pub async fn profil_get(Authenticated(user): Authenticated<User>) -> Hasil {
    let roles = roles_pengguna(user.id).await?;
    let guru = Guru::first_where(Guru::user_id.eq(user.id)).await?;
    Ok(ok(serde_json::json!({
        "id": user.id,
        "name": user.name,
        "username": user.username,
        "email": user.email,
        "roles": roles,
        "guru": guru.map(|g| serde_json::json!({
            "id": g.id,
            "nama": g.nama,
            "nik": g.nik,
            "nip": g.nip,
            "telepon": g.telepon,
            "status_kepegawaian": g.status_kepegawaian,
        })),
    })))
}

#[laravel::input]
pub struct ProfilBody {
    pub name: Option<String>,
    pub email: Option<String>,
}

pub async fn profil_put(
    Authenticated(mut user): Authenticated<User>,
    request: Request,
) -> Hasil {
    let body: ProfilBody = request.json()?;
    let id = user.id;
    laravel::model::update!(user {
        name: body.name.clone().unwrap_or_else(|| user.name.clone()),
        email: body.email.clone().unwrap_or_else(|| user.email.clone()),
    })
    .await?;
    let segar = User::find_or_fail(id).await?;
    Ok(ok(serde_json::json!({
        "id": segar.id,
        "name": segar.name,
        "username": segar.username,
        "email": segar.email,
    })))
}

#[laravel::input]
pub struct SandiBody {
    pub sandi_lama: Option<String>,
    pub sandi_baru: Option<String>,
}

pub async fn sandi_put(
    Authenticated(mut user): Authenticated<User>,
    request: Request,
) -> Hasil {
    let body: SandiBody = request.json()?;
    let lama = body.sandi_lama.clone().unwrap_or_default();
    if !hash::check(&lama, &user.password).await {
        return Ok(pesan(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Kata sandi lama salah.",
        ));
    }
    let Some(baru) = body.sandi_baru.clone().filter(|s| s.len() >= 6) else {
        return Ok(pesan(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Kata sandi baru minimal 6 karakter.",
        ));
    };
    laravel::model::update!(user { password: baru }).await?;
    // Cabut token lain agar sesi lama tidak dapat dipakai lagi.
    if let Some(token) = request.bearer_token() {
        let hash_ini = hex::encode(Sha256::digest(token.as_bytes()));
        for akses in PersonalAccessToken::query()
            .filter(PersonalAccessToken::user_id.eq(user.id))
            .get()
            .await?
        {
            if akses.token != hash_ini {
                akses.delete().await?;
            }
        }
    }
    Ok(pesan(StatusCode::OK, "Kata sandi berhasil diubah."))
}
