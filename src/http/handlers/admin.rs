use laravel::auth::Authenticated;
use laravel::model::{create, update};
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::http::handlers::{Hasil, cek_admin, dibuat, ok, pesan, tidak_valid};
use crate::models::{
    AuditLog, Guru, GuruMapelKelas, JadwalMengajar, Jurusan, KeputusanKenaikan, Kelas, KelasSiswa,
    KunciNilaiKelas, Mapel, NilaiRapor, Pengaturan, Siswa, TahunAjaran, User, UserRole,
};

async fn ditolak(user: &User) -> laravel::Result<Option<(StatusCode, Json<Value>)>> {
    if cek_admin(user).await? {
        Ok(None)
    } else {
        Ok(Some(pesan(
            StatusCode::FORBIDDEN,
            "Hanya admin yang dapat mengakses data master.",
        )))
    }
}

macro_rules! wajib_admin {
    ($user:expr) => {
        if let Some(tolak) = ditolak($user).await? {
            return Ok(tolak);
        }
    };
}

fn err_field(field: &str, teks: &str) -> (StatusCode, Json<Value>) {
    tidak_valid(json!({ field: [teks] }))
}

/// Validasi kata sandi yang ditetapkan admin (form tambah guru & reset sandi).
/// Tidak dikirim (None) berarti pemanggil memakai perilaku lamanya; bila
/// dikirim, sandi wajib terisi dan minimal 6 karakter. Catatan: middleware
/// mengubah string kosong menjadi null, jadi sandi "" tiba sebagai None.
fn validasi_sandi(
    mentah: Option<&str>,
    field: &str,
) -> Result<Option<String>, (StatusCode, Json<Value>)> {
    match mentah.map(str::trim) {
        None => Ok(None),
        Some("") => Err(err_field(field, "Kata sandi wajib diisi.")),
        Some(s) if s.chars().count() < 6 => {
            Err(err_field(field, "Kata sandi minimal 6 karakter."))
        }
        Some(s) => Ok(Some(s.to_string())),
    }
}

// ---------- Tahun Ajaran ----------

#[laravel::input]
pub struct TahunAjaranBody {
    pub nama: Option<String>,
    pub is_active: Option<bool>,
}

pub async fn tahun_ajaran_store(
    Authenticated(user): Authenticated<User>,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: TahunAjaranBody = request.json()?;
    let Some(nama) = body.nama.clone().filter(|s| !s.trim().is_empty()) else {
        return Ok(err_field("nama", "Nama tahun ajaran wajib diisi."));
    };
    let ta = create!(TahunAjaran {
        nama,
        is_active: body.is_active.unwrap_or(false),
    })
    .await?;
    Ok(dibuat(json!(ta)))
}

pub async fn tahun_ajaran_update(
    Authenticated(user): Authenticated<User>,
    mut ta: TahunAjaran,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: TahunAjaranBody = request.json()?;
    let id = ta.id;
    update!(ta {
        nama: body.nama.clone().unwrap_or_else(|| ta.nama.clone()),
        is_active: body.is_active.unwrap_or(ta.is_active),
    })
    .await?;
    Ok(ok(json!(TahunAjaran::find(id).await?)))
}

pub async fn tahun_ajaran_destroy(Authenticated(user): Authenticated<User>, ta: TahunAjaran) -> Hasil {
    wajib_admin!(&user);
    ta.delete().await?;
    Ok(pesan(StatusCode::OK, "Tahun ajaran dihapus."))
}

pub async fn tahun_ajaran_aktifkan(Authenticated(user): Authenticated<User>, ta: TahunAjaran) -> Hasil {
    wajib_admin!(&user);
    for mut lain in TahunAjaran::query().get().await? {
        let aktif = lain.id == ta.id;
        if lain.is_active != aktif {
            update!(lain { is_active: aktif }).await?;
        }
    }
    Ok(ok(json!(TahunAjaran::find(ta.id).await?)))
}

// ---------- Jurusan ----------

#[laravel::input]
pub struct JurusanBody {
    pub nama: Option<String>,
}

pub async fn jurusan_index(Authenticated(user): Authenticated<User>) -> Hasil {
    wajib_admin!(&user);
    let rows = Jurusan::query().order_by(Jurusan::id.asc()).get().await?;
    Ok(ok(json!(rows)))
}

pub async fn jurusan_store(
    Authenticated(user): Authenticated<User>,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: JurusanBody = request.json()?;
    let Some(nama) = body.nama.clone().filter(|s| !s.trim().is_empty()) else {
        return Ok(err_field("nama", "Nama jurusan wajib diisi."));
    };
    let row = create!(Jurusan { nama }).await?;
    Ok(dibuat(json!(row)))
}

pub async fn jurusan_update(
    Authenticated(user): Authenticated<User>,
    mut jurusan: Jurusan,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: JurusanBody = request.json()?;
    let id = jurusan.id;
    update!(jurusan {
        nama: body.nama.clone().unwrap_or_else(|| jurusan.nama.clone()),
    })
    .await?;
    Ok(ok(json!(Jurusan::find(id).await?)))
}

pub async fn jurusan_destroy(Authenticated(user): Authenticated<User>, jurusan: Jurusan) -> Hasil {
    wajib_admin!(&user);
    jurusan.delete().await?;
    Ok(pesan(StatusCode::OK, "Jurusan dihapus."))
}

// ---------- Mapel ----------

#[laravel::input]
pub struct MapelBody {
    pub nama: Option<String>,
    pub kode: Option<String>,
    pub alokasi_jam: Option<i64>,
    pub kelompok: Option<String>,
    pub urutan_rapor: Option<i64>,
}

pub async fn mapel_index(Authenticated(user): Authenticated<User>) -> Hasil {
    wajib_admin!(&user);
    let rows = Mapel::query().order_by(Mapel::id.asc()).get().await?;
    Ok(ok(json!(rows)))
}

pub async fn mapel_store(
    Authenticated(user): Authenticated<User>,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: MapelBody = request.json()?;
    let Some(nama) = body.nama.clone().filter(|s| !s.trim().is_empty()) else {
        return Ok(err_field("nama", "Nama mata pelajaran wajib diisi."));
    };
    let row = create!(Mapel {
        nama,
        kode: body.kode.clone(),
        alokasi_jam: body.alokasi_jam,
        kelompok: body.kelompok.clone(),
        urutan_rapor: body.urutan_rapor,
    })
    .await?;
    Ok(dibuat(json!(row)))
}

pub async fn mapel_update(
    Authenticated(user): Authenticated<User>,
    mut mapel: Mapel,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: MapelBody = request.json()?;
    let id = mapel.id;
    update!(mapel {
        nama: body.nama.clone().unwrap_or_else(|| mapel.nama.clone()),
        kode: body.kode.clone().or_else(|| mapel.kode.clone()),
        alokasi_jam: body.alokasi_jam.or(mapel.alokasi_jam),
        kelompok: body.kelompok.clone().or_else(|| mapel.kelompok.clone()),
        urutan_rapor: body.urutan_rapor.or(mapel.urutan_rapor),
    })
    .await?;
    Ok(ok(json!(Mapel::find(id).await?)))
}

pub async fn mapel_destroy(Authenticated(user): Authenticated<User>, mapel: Mapel) -> Hasil {
    wajib_admin!(&user);
    mapel.delete().await?;
    Ok(pesan(StatusCode::OK, "Mata pelajaran dihapus."))
}

// ---------- Guru ----------

#[laravel::input]
pub struct GuruBody {
    pub nama: Option<String>,
    pub nik: Option<String>,
    pub password: Option<String>,
    pub nip: Option<String>,
    pub telepon: Option<String>,
    pub status_kepegawaian: Option<String>,
}

/// Bentuk baris guru yang sama untuk index, store, dan update — termasuk
/// status akun — agar frontend dapat menyinkronkan state dari respons
/// simpan tanpa memuat ulang seluruh daftar.
async fn guru_json(g: &Guru) -> laravel::Result<Value> {
    let akun_aktif = match g.user_id {
        Some(uid) => User::find(uid).await?.map(|u| u.is_active),
        None => None,
    };
    Ok(json!({
        "id": g.id,
        "user_id": g.user_id,
        "nama": g.nama,
        "nik": g.nik,
        "nip": g.nip,
        "telepon": g.telepon,
        "status_kepegawaian": g.status_kepegawaian,
        "akun_aktif": akun_aktif,
        "created_at": g.created_at,
        "updated_at": g.updated_at,
    }))
}

pub async fn guru_index(Authenticated(user): Authenticated<User>) -> Hasil {
    wajib_admin!(&user);
    let mut hasil = Vec::new();
    for g in Guru::query().order_by(Guru::id.asc()).get().await? {
        hasil.push(guru_json(&g).await?);
    }
    Ok(ok(json!(hasil)))
}

pub async fn guru_store(
    Authenticated(user): Authenticated<User>,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: GuruBody = request.json()?;
    let Some(nama) = body.nama.clone().filter(|s| !s.trim().is_empty()) else {
        return Ok(err_field("nama", "Nama guru wajib diisi."));
    };
    let Some(nik) = body.nik.clone().filter(|s| !s.trim().is_empty()) else {
        return Ok(err_field("nik", "NIK guru wajib diisi."));
    };
    if Guru::first_where(Guru::nik.eq(nik.clone())).await?.is_some() {
        return Ok(err_field("nik", "NIK sudah terdaftar."));
    }
    // Sandi awal dari form tambah guru; bila tidak dikirim sama sekali,
    // perilaku lama berlaku (sandi awal = NIK). Akun yang sudah ada tidak
    // pernah diubah sandinya di sini.
    let sandi = match validasi_sandi(body.password.as_deref(), "password") {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };

    let akun = match User::first_where(User::username.eq(nik.clone())).await? {
        Some(u) => u,
        None => {
            create!(User {
                name: nama.clone(),
                email: format!("{nik}@guru.local"),
                username: Some(nik.clone()),
                password: sandi.clone().unwrap_or_else(|| nik.clone()),
            })
            .await?
        }
    };
    if UserRole::query()
        .filter(UserRole::user_id.eq(akun.id) & UserRole::role.eq("guru".to_string()))
        .first()
        .await?
        .is_none()
    {
        create!(UserRole {
            user_id: akun.id,
            role: "guru",
        })
        .await?;
    }

    let row = create!(Guru {
        user_id: Some(akun.id),
        nama,
        nik,
        nip: body.nip.clone(),
        telepon: body.telepon.clone(),
        status_kepegawaian: body.status_kepegawaian.clone(),
    })
    .await?;
    Ok(dibuat(guru_json(&row).await?))
}

pub async fn guru_update(
    Authenticated(user): Authenticated<User>,
    mut guru: Guru,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: GuruBody = request.json()?;
    let id = guru.id;
    let nik_baru = body.nik.clone().unwrap_or_else(|| guru.nik.clone());
    if nik_baru != guru.nik {
        if let Some(akun_id) = guru.user_id {
            if let Some(mut akun) = User::find(akun_id).await? {
                update!(akun { username: Some(nik_baru.clone()) }).await?;
            }
        }
    }
    update!(guru {
        nama: body.nama.clone().unwrap_or_else(|| guru.nama.clone()),
        nik: nik_baru,
        nip: body.nip.clone().or_else(|| guru.nip.clone()),
        telepon: body.telepon.clone().or_else(|| guru.telepon.clone()),
        status_kepegawaian: body
            .status_kepegawaian
            .clone()
            .or_else(|| guru.status_kepegawaian.clone()),
    })
    .await?;
    let segar = Guru::find_or_fail(id).await?;
    Ok(ok(guru_json(&segar).await?))
}

#[laravel::input]
pub struct StatusAkunBody {
    pub aktif: Option<bool>,
}

pub async fn guru_status_akun(
    Authenticated(user): Authenticated<User>,
    guru: Guru,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: StatusAkunBody = request.json()?;
    let Some(akun_id) = guru.user_id else {
        return Ok(pesan(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Guru ini belum memiliki akun pengguna.",
        ));
    };
    let Some(mut akun) = User::find(akun_id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Akun pengguna tidak ditemukan."));
    };
    let aktif = body.aktif.unwrap_or(true);
    update!(akun { is_active: aktif }).await?;
    Ok(pesan(
        StatusCode::OK,
        if aktif { "Akun guru diaktifkan." } else { "Akun guru dinonaktifkan." },
    ))
}

pub async fn guru_destroy(Authenticated(user): Authenticated<User>, guru: Guru) -> Hasil {
    wajib_admin!(&user);
    guru.delete().await?;
    Ok(pesan(StatusCode::OK, "Guru dihapus."))
}

#[laravel::input]
pub struct ResetSandiBody {
    pub sandi: Option<String>,
}

pub async fn guru_reset_password(
    Authenticated(user): Authenticated<User>,
    guru: Guru,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    // Body JSON opsional: {"sandi": "..."} menetapkan sandi bebas; tanpa body
    // (atau tanpa field sandi) perilaku lama berlaku — sandi diatur ke NIK.
    let ada_body = request
        .content()
        .is_some_and(|b| b.iter().any(|c| !c.is_ascii_whitespace()));
    let sandi = if ada_body {
        let body: ResetSandiBody = request.json()?;
        match validasi_sandi(body.sandi.as_deref(), "sandi") {
            Ok(s) => s,
            Err(e) => return Ok(e),
        }
    } else {
        None
    };
    let Some(akun_id) = guru.user_id else {
        return Ok(pesan(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Guru ini belum memiliki akun pengguna.",
        ));
    };
    let Some(mut akun) = User::find(akun_id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Akun pengguna tidak ditemukan."));
    };
    match sandi {
        Some(s) => {
            update!(akun { password: s }).await?;
            Ok(pesan(StatusCode::OK, "Kata sandi diatur ulang."))
        }
        None => {
            let nik = guru.nik.clone();
            update!(akun { password: nik }).await?;
            Ok(pesan(StatusCode::OK, "Kata sandi diatur ulang ke NIK guru."))
        }
    }
}

// ---------- Siswa ----------

#[laravel::input]
pub struct SiswaBody {
    pub nama: Option<String>,
    pub nis: Option<String>,
    pub nisn: Option<String>,
    pub jenis_kelamin: Option<String>,
    pub tempat_lahir: Option<String>,
    pub tanggal_lahir: Option<laravel::time::civil::Date>,
    pub agama: Option<String>,
    pub alamat: Option<String>,
    pub nama_ayah: Option<String>,
    pub pekerjaan_ayah: Option<String>,
    pub nama_ibu: Option<String>,
    pub pekerjaan_ibu: Option<String>,
    pub nama_wali: Option<String>,
    pub pekerjaan_wali: Option<String>,
    pub telepon_ortu: Option<String>,
    pub status_dalam_keluarga: Option<String>,
    pub anak_ke: Option<i64>,
    pub sekolah_asal: Option<String>,
    pub diterima_kelas: Option<String>,
    pub diterima_tanggal: Option<laravel::time::civil::Date>,
    pub alamat_ortu: Option<String>,
    pub alamat_wali: Option<String>,
    pub status: Option<String>,
}

fn status_siswa_sah(s: &str) -> bool {
    ["aktif", "pindah", "keluar", "lulus"].contains(&s)
}

pub async fn siswa_index(Authenticated(user): Authenticated<User>) -> Hasil {
    wajib_admin!(&user);
    let rows = Siswa::query().order_by(Siswa::id.asc()).get().await?;
    Ok(ok(json!(rows)))
}

pub async fn siswa_store(
    Authenticated(user): Authenticated<User>,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: SiswaBody = request.json()?;
    let Some(nama) = body.nama.clone().filter(|s| !s.trim().is_empty()) else {
        return Ok(err_field("nama", "Nama siswa wajib diisi."));
    };
    let Some(nis) = body.nis.clone().filter(|s| !s.trim().is_empty()) else {
        return Ok(err_field("nis", "NIS siswa wajib diisi."));
    };
    if Siswa::first_where(Siswa::nis.eq(nis.clone())).await?.is_some() {
        return Ok(err_field("nis", "NIS sudah terdaftar."));
    }
    let status = body.status.clone().unwrap_or_else(|| "aktif".to_string());
    if !status_siswa_sah(&status) {
        return Ok(err_field("status", "Status siswa: aktif, pindah, keluar, atau lulus."));
    }
    let row = create!(Siswa {
        nama,
        nis,
        nisn: body.nisn.clone(),
        jenis_kelamin: body.jenis_kelamin.clone(),
        tempat_lahir: body.tempat_lahir.clone(),
        tanggal_lahir: body.tanggal_lahir,
        agama: body.agama.clone(),
        alamat: body.alamat.clone(),
        nama_ayah: body.nama_ayah.clone(),
        pekerjaan_ayah: body.pekerjaan_ayah.clone(),
        nama_ibu: body.nama_ibu.clone(),
        pekerjaan_ibu: body.pekerjaan_ibu.clone(),
        nama_wali: body.nama_wali.clone(),
        pekerjaan_wali: body.pekerjaan_wali.clone(),
        telepon_ortu: body.telepon_ortu.clone(),
        status_dalam_keluarga: body.status_dalam_keluarga.clone(),
        anak_ke: body.anak_ke,
        sekolah_asal: body.sekolah_asal.clone(),
        diterima_kelas: body.diterima_kelas.clone(),
        diterima_tanggal: body.diterima_tanggal,
        alamat_ortu: body.alamat_ortu.clone(),
        alamat_wali: body.alamat_wali.clone(),
        status,
    })
    .await?;
    Ok(dibuat(json!(row)))
}

pub async fn siswa_update(
    Authenticated(user): Authenticated<User>,
    mut siswa: Siswa,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: SiswaBody = request.json()?;
    let id = siswa.id;
    if let Some(status) = &body.status {
        if !status_siswa_sah(status) {
            return Ok(err_field("status", "Status siswa: aktif, pindah, keluar, atau lulus."));
        }
    }
    update!(siswa {
        nama: body.nama.clone().unwrap_or_else(|| siswa.nama.clone()),
        nis: body.nis.clone().unwrap_or_else(|| siswa.nis.clone()),
        nisn: body.nisn.clone().or_else(|| siswa.nisn.clone()),
        jenis_kelamin: body.jenis_kelamin.clone().or_else(|| siswa.jenis_kelamin.clone()),
        tempat_lahir: body.tempat_lahir.clone().or_else(|| siswa.tempat_lahir.clone()),
        tanggal_lahir: body.tanggal_lahir.or(siswa.tanggal_lahir),
        agama: body.agama.clone().or_else(|| siswa.agama.clone()),
        alamat: body.alamat.clone().or_else(|| siswa.alamat.clone()),
        nama_ayah: body.nama_ayah.clone().or_else(|| siswa.nama_ayah.clone()),
        pekerjaan_ayah: body.pekerjaan_ayah.clone().or_else(|| siswa.pekerjaan_ayah.clone()),
        nama_ibu: body.nama_ibu.clone().or_else(|| siswa.nama_ibu.clone()),
        pekerjaan_ibu: body.pekerjaan_ibu.clone().or_else(|| siswa.pekerjaan_ibu.clone()),
        nama_wali: body.nama_wali.clone().or_else(|| siswa.nama_wali.clone()),
        pekerjaan_wali: body.pekerjaan_wali.clone().or_else(|| siswa.pekerjaan_wali.clone()),
        telepon_ortu: body.telepon_ortu.clone().or_else(|| siswa.telepon_ortu.clone()),
        status_dalam_keluarga: body.status_dalam_keluarga.clone().or_else(|| siswa.status_dalam_keluarga.clone()),
        anak_ke: body.anak_ke.or(siswa.anak_ke),
        sekolah_asal: body.sekolah_asal.clone().or_else(|| siswa.sekolah_asal.clone()),
        diterima_kelas: body.diterima_kelas.clone().or_else(|| siswa.diterima_kelas.clone()),
        diterima_tanggal: body.diterima_tanggal.or(siswa.diterima_tanggal),
        alamat_ortu: body.alamat_ortu.clone().or_else(|| siswa.alamat_ortu.clone()),
        alamat_wali: body.alamat_wali.clone().or_else(|| siswa.alamat_wali.clone()),
        status: body.status.clone().unwrap_or_else(|| siswa.status.clone()),
    })
    .await?;
    Ok(ok(json!(Siswa::find(id).await?)))
}

pub async fn siswa_destroy(Authenticated(user): Authenticated<User>, siswa: Siswa) -> Hasil {
    wajib_admin!(&user);
    siswa.delete().await?;
    Ok(pesan(StatusCode::OK, "Siswa dihapus."))
}

// ---------- Kelas ----------

#[laravel::input]
pub struct KelasBody {
    pub tahun_ajaran_id: Option<u64>,
    pub jurusan_id: Option<u64>,
    pub tingkat: Option<i64>,
    pub nomor_rombel: Option<String>,
    pub kurikulum: Option<String>,
    pub wali_kelas_id: Option<u64>,
}

async fn kelas_json(kelas: &Kelas) -> laravel::Result<Value> {
    let jurusan = Jurusan::find(kelas.jurusan_id).await?;
    let ta = TahunAjaran::find(kelas.tahun_ajaran_id).await?;
    let wali = match kelas.wali_kelas_id {
        Some(id) => Guru::find(id).await?,
        None => None,
    };
    let jumlah = KelasSiswa::query()
        .filter(KelasSiswa::kelas_id.eq(kelas.id) & KelasSiswa::status.eq("aktif".to_string()))
        .get()
        .await?
        .len();

    Ok(json!({
        "id": kelas.id,
        "tahun_ajaran_id": kelas.tahun_ajaran_id,
        "tahun_ajaran_nama": ta.map(|t| t.nama),
        "jurusan_id": kelas.jurusan_id,
        "jurusan_nama": jurusan.map(|j| j.nama),
        "tingkat": kelas.tingkat,
        "nomor_rombel": kelas.nomor_rombel,
        "kurikulum": kelas.kurikulum,
        "wali_kelas_id": kelas.wali_kelas_id,
        "wali_kelas_nama": wali.map(|g| g.nama),
        "jumlah_siswa": jumlah,
        "created_at": kelas.created_at,
        "updated_at": kelas.updated_at,
    }))
}

pub async fn kelas_index(Authenticated(user): Authenticated<User>) -> Hasil {
    wajib_admin!(&user);
    let mut hasil = Vec::new();
    for kelas in Kelas::query().order_by(Kelas::id.asc()).get().await? {
        hasil.push(kelas_json(&kelas).await?);
    }
    Ok(ok(json!(hasil)))
}

pub async fn kelas_store(
    Authenticated(user): Authenticated<User>,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: KelasBody = request.json()?;
    let (Some(ta_id), Some(jurusan_id), Some(tingkat)) = (body.tahun_ajaran_id, body.jurusan_id, body.tingkat) else {
        return Ok(tidak_valid(json!({
            "kelas": ["tahun_ajaran_id, jurusan_id, dan tingkat wajib diisi."]
        })));
    };
    // Rombel tidak dipakai di UI; kolom lama diisi bawaan agar data tetap konsisten.
    let rombel = body
        .nomor_rombel
        .clone()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "1".to_string());
    if TahunAjaran::find(ta_id).await?.is_none() {
        return Ok(err_field("tahun_ajaran_id", "Tahun ajaran tidak ditemukan."));
    }
    if Jurusan::find(jurusan_id).await?.is_none() {
        return Ok(err_field("jurusan_id", "Jurusan tidak ditemukan."));
    }
    if let Some(wali_id) = body.wali_kelas_id {
        if Guru::find(wali_id).await?.is_none() {
            return Ok(err_field("wali_kelas_id", "Guru untuk wali kelas tidak ditemukan."));
        }
    }
    let row = create!(Kelas {
        tahun_ajaran_id: ta_id,
        jurusan_id,
        tingkat,
        nomor_rombel: rombel,
        kurikulum: body.kurikulum.clone(),
        wali_kelas_id: body.wali_kelas_id,
    })
    .await?;
    Ok(dibuat(kelas_json(&row).await?))
}

pub async fn kelas_update(
    Authenticated(user): Authenticated<User>,
    mut kelas: Kelas,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: KelasBody = request.json()?;
    let id = kelas.id;
    update!(kelas {
        tahun_ajaran_id: body.tahun_ajaran_id.unwrap_or(kelas.tahun_ajaran_id),
        jurusan_id: body.jurusan_id.unwrap_or(kelas.jurusan_id),
        tingkat: body.tingkat.unwrap_or(kelas.tingkat),
        nomor_rombel: body.nomor_rombel.clone().unwrap_or_else(|| kelas.nomor_rombel.clone()),
        kurikulum: body.kurikulum.clone().or_else(|| kelas.kurikulum.clone()),
        wali_kelas_id: body.wali_kelas_id.or(kelas.wali_kelas_id),
    })
    .await?;
    let segar = Kelas::find_or_fail(id).await?;
    Ok(ok(kelas_json(&segar).await?))
}

pub async fn kelas_destroy(Authenticated(user): Authenticated<User>, kelas: Kelas) -> Hasil {
    wajib_admin!(&user);
    kelas.delete().await?;
    Ok(pesan(StatusCode::OK, "Kelas dihapus."))
}

#[laravel::input]
pub struct KelasSiswaBody {
    pub siswa_ids: Vec<u64>,
}

pub async fn kelas_siswa_index(Authenticated(user): Authenticated<User>, kelas: Kelas) -> Hasil {
    wajib_admin!(&user);
    let rows = KelasSiswa::query()
        .filter(KelasSiswa::kelas_id.eq(kelas.id) & KelasSiswa::status.eq("aktif".to_string()))
        .get()
        .await?;
    let mut hasil = Vec::new();
    for row in rows {
        if let Some(siswa) = Siswa::find(row.siswa_id).await? {
            hasil.push(json!(siswa));
        }
    }
    Ok(ok(json!(hasil)))
}

pub async fn kelas_siswa_sync(
    Authenticated(user): Authenticated<User>,
    kelas: Kelas,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: KelasSiswaBody = request.json()?;
    for row in KelasSiswa::query()
        .filter(KelasSiswa::kelas_id.eq(kelas.id))
        .get()
        .await?
    {
        row.delete().await?;
    }
    for siswa_id in &body.siswa_ids {
        if Siswa::find(*siswa_id).await?.is_some() {
            create!(KelasSiswa {
                kelas_id: kelas.id,
                siswa_id: *siswa_id,
                status: "aktif",
            })
            .await?;
        }
    }
    Ok(ok(json!({ "kelas_id": kelas.id, "siswa_ids": body.siswa_ids })))
}

// ---------- Pengampu (guru_mapel_kelas) ----------

#[laravel::input]
pub struct PengampuBody {
    pub guru_id: Option<u64>,
    pub mapel_id: Option<u64>,
    pub kelas_id: Option<u64>,
    pub semester: Option<String>,
}

async fn pengampu_json(row: &GuruMapelKelas) -> laravel::Result<Value> {
    let guru = Guru::find(row.guru_id).await?;
    let mapel = Mapel::find(row.mapel_id).await?;
    let kelas = Kelas::find(row.kelas_id).await?;
    let kelas_label = match &kelas {
        Some(k) => match Jurusan::find(k.jurusan_id).await? {
            Some(j) => Some(format!("{} {}", k.tingkat, j.nama)),
            None => Some(format!("{}", k.tingkat)),
        },
        None => None,
    };
    Ok(json!({
        "id": row.id,
        "guru_id": row.guru_id,
        "guru_nama": guru.map(|g| g.nama),
        "mapel_id": row.mapel_id,
        "mapel_nama": mapel.map(|m| m.nama),
        "kelas_id": row.kelas_id,
        "kelas_label": kelas_label,
        "semester": row.semester,
        "created_at": row.created_at,
        "updated_at": row.updated_at,
    }))
}

pub async fn pengampu_index(Authenticated(user): Authenticated<User>) -> Hasil {
    wajib_admin!(&user);
    let mut hasil = Vec::new();
    for row in GuruMapelKelas::query()
        .order_by(GuruMapelKelas::id.asc())
        .get()
        .await?
    {
        hasil.push(pengampu_json(&row).await?);
    }
    Ok(ok(json!(hasil)))
}

async fn bobot_default(kunci: &str) -> i64 {
    crate::http::handlers::nilai_pengaturan(kunci)
        .await
        .ok()
        .flatten()
        .and_then(|v| v.trim().parse::<i64>().ok())
        .filter(|v| *v >= 0)
        .unwrap_or(1)
}

pub async fn pengampu_store(
    Authenticated(user): Authenticated<User>,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: PengampuBody = request.json()?;
    let semester = body.semester.clone().unwrap_or_default();
    if semester != "ganjil" && semester != "genap" {
        return Ok(err_field("semester", "Semester harus ganjil atau genap."));
    }
    let (Some(guru_id), Some(mapel_id), Some(kelas_id)) = (body.guru_id, body.mapel_id, body.kelas_id)
    else {
        return Ok(tidak_valid(json!({
            "pengampu": ["guru_id, mapel_id, dan kelas_id wajib diisi."]
        })));
    };
    if Guru::find(guru_id).await?.is_none() {
        return Ok(err_field("guru_id", "Guru tidak ditemukan."));
    }
    if Mapel::find(mapel_id).await?.is_none() {
        return Ok(err_field("mapel_id", "Mata pelajaran tidak ditemukan."));
    }
    if Kelas::find(kelas_id).await?.is_none() {
        return Ok(err_field("kelas_id", "Kelas tidak ditemukan."));
    }
    let row = create!(GuruMapelKelas {
        guru_id,
        mapel_id,
        kelas_id,
        semester,
        bobot_sumatif: bobot_default("bobot_default_sumatif").await,
        bobot_sas: bobot_default("bobot_default_sas").await,
    })
    .await?;
    Ok(dibuat(pengampu_json(&row).await?))
}

pub async fn pengampu_update(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: PengampuBody = request.json()?;
    let mut row = GuruMapelKelas::find_or_fail(id).await?;
    let semester = body
        .semester
        .clone()
        .unwrap_or_else(|| row.semester.clone());
    if semester != "ganjil" && semester != "genap" {
        return Ok(err_field("semester", "Semester harus ganjil atau genap."));
    }
    update!(row {
        guru_id: body.guru_id.unwrap_or(row.guru_id),
        mapel_id: body.mapel_id.unwrap_or(row.mapel_id),
        kelas_id: body.kelas_id.unwrap_or(row.kelas_id),
        semester,
    })
    .await?;
    let segar = GuruMapelKelas::find_or_fail(id).await?;
    Ok(ok(pengampu_json(&segar).await?))
}

pub async fn pengampu_destroy(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
) -> Hasil {
    wajib_admin!(&user);
    GuruMapelKelas::find_or_fail(id).await?.delete().await?;
    Ok(pesan(StatusCode::OK, "Pengampu dihapus."))
}

// ---------- Monitoring, reopen, audit log, pengaturan ----------

pub async fn monitoring_index(Authenticated(user): Authenticated<User>) -> Hasil {
    wajib_admin!(&user);
    let mut hasil = Vec::new();
    for gmk in GuruMapelKelas::query()
        .order_by(GuruMapelKelas::id.asc())
        .get()
        .await?
    {
        let mut entri = pengampu_json(&gmk).await?;
        entri["status"] = json!(if gmk.dikirim_pada.is_some() { "terkirim" } else { "belum_upload" });
        entri["dikirim_pada"] = json!(gmk.dikirim_pada);
        entri["status_validasi"] = json!(gmk.status_validasi);
        entri["catatan_validasi"] = json!(gmk.catatan_validasi);
        entri["divalidasi_pada"] = json!(gmk.divalidasi_pada);
        hasil.push(entri);
    }
    Ok(ok(json!(hasil)))
}

pub async fn statistik_index(Authenticated(user): Authenticated<User>, request: Request) -> Hasil {
    wajib_admin!(&user);
    let semester = match request.header("x-semester") {
        Some("genap") => "genap",
        _ => "ganjil",
    }
    .to_string();
    let ta_filter: Option<u64> = request.header("x-tahun-ajaran-id").and_then(|v| v.parse().ok());
    let mut per_kelas = Vec::new();
    for kelas in Kelas::query()
        .order_by(Kelas::tingkat.asc())
        .order_by(Kelas::id.asc())
        .get()
        .await?
    {
        if let Some(ta) = ta_filter {
            if kelas.tahun_ajaran_id != ta {
                continue;
            }
        }
        let jurusan = Jurusan::find(kelas.jurusan_id).await?;
        let label = match jurusan {
            Some(j) => format!("{} {}", kelas.tingkat, j.nama),
            None => format!("{}", kelas.tingkat),
        };
        let jumlah_siswa = KelasSiswa::query()
            .filter(KelasSiswa::kelas_id.eq(kelas.id) & KelasSiswa::status.eq("aktif".to_string()))
            .get()
            .await?
            .len();
        let mut total = 0.0f64;
        let mut n = 0u32;
        for gmk in GuruMapelKelas::query()
            .filter(GuruMapelKelas::kelas_id.eq(kelas.id) & GuruMapelKelas::semester.eq(semester.clone()))
            .get()
            .await?
        {
            for nr in NilaiRapor::query()
                .filter(NilaiRapor::guru_mapel_kelas_id.eq(gmk.id))
                .get()
                .await?
            {
                if let Some(v) = nr.nilai_rapor {
                    total += v;
                    n += 1;
                }
            }
        }
        let rata = if n > 0 {
            json!(((total / n as f64) * 100.0).round() / 100.0)
        } else {
            Value::Null
        };
        per_kelas.push(json!({
            "kelas_id": kelas.id,
            "label": label,
            "jumlah_siswa": jumlah_siswa,
            "rata_nilai": rata,
        }));
    }
    Ok(ok(json!({ "per_kelas": per_kelas })))
}

#[laravel::input]
pub struct ReopenBody {
    pub alasan: Option<String>,
}

pub async fn pengampu_reopen(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: ReopenBody = request.json()?;
    let Some(alasan) = body.alasan.clone().filter(|s| !s.trim().is_empty()) else {
        return Ok(err_field("alasan", "Alasan membuka kembali wajib diisi."));
    };
    let mut gmk = GuruMapelKelas::find_or_fail(id).await?;
    if gmk.dikirim_pada.is_none() {
        return Ok(pesan(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Pengampu ini belum dikirim, tidak perlu dibuka kembali.",
        ));
    }
    update!(gmk {
        dikirim_pada: None,
        status_validasi: "menunggu".to_string(),
        catatan_validasi: None,
        divalidasi_pada: None,
    })
    .await?;
    create!(AuditLog {
        user_id: Some(user.id),
        username: user.username.clone().unwrap_or_default(),
        aksi: "nilai.reopen",
        keterangan: Some(format!("guru_mapel_kelas_id={id}; alasan: {alasan}")),
    })
    .await?;
    Ok(pesan(StatusCode::OK, "Nilai dibuka kembali dan tercatat di audit log."))
}

#[laravel::input]
pub struct ValidasiBody {
    pub keputusan: Option<String>,
    pub catatan: Option<String>,
}

pub async fn pengampu_validasi(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: ValidasiBody = request.json()?;
    let keputusan = body.keputusan.clone().unwrap_or_default();
    if keputusan != "terima" && keputusan != "kembalikan" {
        return Ok(err_field("keputusan", "Keputusan harus terima atau kembalikan."));
    }
    let mut gmk = GuruMapelKelas::find_or_fail(id).await?;
    if gmk.dikirim_pada.is_none() {
        return Ok(pesan(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Nilai belum dikirim guru, tidak dapat divalidasi.",
        ));
    }
    if keputusan == "terima" {
        if gmk.status_validasi == "diterima" {
            return Ok(pesan(StatusCode::UNPROCESSABLE_ENTITY, "Nilai ini sudah diterima."));
        }
        update!(gmk {
            status_validasi: "diterima".to_string(),
            catatan_validasi: body.catatan.clone(),
            divalidasi_pada: Some(laravel::now()),
        })
        .await?;
        create!(AuditLog {
            user_id: Some(user.id),
            username: user.username.clone().unwrap_or_default(),
            aksi: "nilai.validasi.terima",
            keterangan: Some(format!("guru_mapel_kelas_id={id}")),
        })
        .await?;
        Ok(pesan(StatusCode::OK, "Nilai diterima. Rapor dapat diterbitkan setelah semua nilai tervalidasi dan penerbitan dibuka."))
    } else {
        let Some(catatan) = body.catatan.clone().filter(|s| !s.trim().is_empty()) else {
            return Ok(err_field("catatan", "Catatan/alasan pengembalian wajib diisi."));
        };
        update!(gmk {
            dikirim_pada: None,
            status_validasi: "dikembalikan".to_string(),
            catatan_validasi: Some(catatan.clone()),
            divalidasi_pada: Some(laravel::now()),
        })
        .await?;
        create!(AuditLog {
            user_id: Some(user.id),
            username: user.username.clone().unwrap_or_default(),
            aksi: "nilai.validasi.kembalikan",
            keterangan: Some(format!("guru_mapel_kelas_id={id}; catatan: {catatan}")),
        })
        .await?;
        Ok(pesan(StatusCode::OK, "Nilai dikembalikan ke guru untuk diperbaiki."))
    }
}

pub async fn kunci_nilai_index(
    Authenticated(user): Authenticated<User>,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let semester = match request.header("x-semester") {
        Some("genap") => "genap",
        _ => "ganjil",
    };
    let ta_filter: Option<u64> = request.header("x-tahun-ajaran-id").and_then(|v| v.parse().ok());
    let mut hasil = Vec::new();
    for kunci in KunciNilaiKelas::query()
        .filter(KunciNilaiKelas::semester.eq(semester.to_string()))
        .get()
        .await?
    {
        let Some(kelas) = Kelas::find(kunci.kelas_id).await? else {
            continue;
        };
        if let Some(ta) = ta_filter {
            if kelas.tahun_ajaran_id != ta {
                continue;
            }
        }
        let jurusan = Jurusan::find(kelas.jurusan_id).await?;
        let label = match jurusan {
            Some(j) => format!("{} {}", kelas.tingkat, j.nama),
            None => format!("{}", kelas.tingkat),
        };
        let oleh = match kunci.dikunci_oleh {
            Some(gid) => Guru::find(gid).await?.map(|g| g.nama),
            None => None,
        };
        hasil.push(json!({
            "id": kunci.id,
            "kelas_id": kelas.id,
            "kelas_label": label,
            "semester": kunci.semester,
            "dikunci_oleh_nama": oleh,
            "dikunci_pada": kunci.dikunci_pada,
        }));
    }
    Ok(ok(json!(hasil)))
}

#[laravel::input]
pub struct BukaKunciBody {
    pub alasan: Option<String>,
}

pub async fn kelas_buka_kunci_nilai(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: BukaKunciBody = request.json()?;
    let Some(alasan) = body.alasan.clone().filter(|s| !s.trim().is_empty()) else {
        return Ok(err_field("alasan", "Alasan membuka kunci wajib diisi."));
    };
    let semester = match request.header("x-semester") {
        Some("genap") => "genap",
        _ => "ganjil",
    };
    let Some(kunci) = crate::http::handlers::kunci_kelas(id, semester).await? else {
        return Ok(pesan(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Nilai kelas ini tidak sedang dikunci.",
        ));
    };
    kunci.delete().await?;
    create!(AuditLog {
        user_id: Some(user.id),
        username: user.username.clone().unwrap_or_default(),
        aksi: "nilai.buka_kunci_kelas",
        keterangan: Some(format!("kelas_id={id}; semester={semester}; alasan: {alasan}")),
    })
    .await?;
    Ok(pesan(StatusCode::OK, "Kunci nilai kelas dibuka dan tercatat di audit log."))
}

pub async fn audit_log_index(Authenticated(user): Authenticated<User>) -> Hasil {
    wajib_admin!(&user);
    let mut rows = AuditLog::query().get().await?;
    rows.sort_by_key(|r| std::cmp::Reverse(r.id));
    rows.truncate(100);
    Ok(ok(json!(rows)))
}

#[laravel::input]
pub struct PengaturanBody {
    pub nama_sekolah: Option<String>,
    pub npsn_sekolah: Option<String>,
    pub alamat_sekolah: Option<String>,
    pub kontak_sekolah: Option<String>,
    pub logo_sekolah: Option<String>,
    pub nama_kepala_sekolah: Option<String>,
    pub nip_kepala_sekolah: Option<String>,
    pub tempat_rapor: Option<String>,
    pub tanggal_rapor: Option<String>,
    pub periode_mulai: Option<String>,
    pub periode_selesai: Option<String>,
    pub penerbitan_dibuka: Option<String>,
}

const KUNCI_PENGATURAN: [&str; 20] = [
    "nama_sekolah",
    "npsn_sekolah",
    "alamat_sekolah",
    "kontak_sekolah",
    "logo_sekolah",
    "nama_kepala_sekolah",
    "nip_kepala_sekolah",
    "tempat_rapor",
    "tanggal_rapor",
    "periode_mulai",
    "periode_selesai",
    "penerbitan_dibuka",
    "bobot_default_sumatif",
    "bobot_default_sas",
    "predikat_default_sangat_baik",
    "predikat_default_baik",
    "predikat_default_cukup",
    "predikat_default_cukup_10",
    "predikat_default_cukup_11",
    "predikat_default_cukup_12",
];

pub async fn pengaturan_get(Authenticated(user): Authenticated<User>) -> Hasil {
    wajib_admin!(&user);
    let mut peta = serde_json::Map::new();
    for kunci in KUNCI_PENGATURAN {
        let row = Pengaturan::first_where(Pengaturan::key.eq(kunci.to_string())).await?;
        peta.insert(kunci.to_string(), json!(row.and_then(|r| r.value)));
    }
    Ok(ok(serde_json::Value::Object(peta)))
}

pub async fn pengaturan_put(
    Authenticated(user): Authenticated<User>,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    // Baca JSON mentah agar kunci yang dikirim kosong/null dapat diartikan
    // "hapus nilai" (lapisan input mengubah string kosong menjadi null,
    // sehingga dari body terurai tidak bisa dibedakan dari kunci absen).
    let mentah: Value = request.json()?;
    for kunci in KUNCI_PENGATURAN {
        let Some(v) = mentah.get(kunci) else { continue };
        let nilai_baru: Option<String> = match v {
            Value::String(s) if !s.trim().is_empty() => Some(s.clone()),
            Value::String(_) => None,
            Value::Null => None,
            lain => Some(lain.to_string()),
        };
        let ada = Pengaturan::first_where(Pengaturan::key.eq(kunci.to_string())).await?;
        match ada {
            Some(mut row) => {
                update!(row { value: nilai_baru }).await?;
            }
            None => {
                create!(Pengaturan {
                    key: kunci.to_string(),
                    value: nilai_baru,
                })
                .await?;
            }
        }
    }
    pengaturan_get(Authenticated(user)).await
}

/// Terapkan KKM per tingkat ke seluruh pengampu pada tahun ajaran + semester
/// konteks aktif: predikat_cukup diatur ke KKM tingkat kelasnya. Ambang
/// Baik/Sangat Baik tidak diubah kecuali urutannya jadi tidak valid
/// (Baik harus > Cukup, Sangat Baik > Baik) — saat itu dinaikkan seperlunya.
pub async fn kkm_terapkan(Authenticated(user): Authenticated<User>, request: Request) -> Hasil {
    wajib_admin!(&user);
    let ta_id: Option<u64> = request
        .header("x-tahun-ajaran-id")
        .and_then(|v| v.parse().ok());
    let semester = request.header("x-semester").unwrap_or_default().to_string();
    if ta_id.is_none() || (semester != "ganjil" && semester != "genap") {
        return Ok(tidak_valid(json!({
            "konteks": ["Header X-Tahun-Ajaran-Id dan X-Semester (ganjil/genap) wajib dikirim."]
        })));
    }
    let ta_id = ta_id.unwrap();

    let mut kkm_per_tingkat: std::collections::BTreeMap<i64, f64> = Default::default();
    for tingkat in [10, 11, 12] {
        kkm_per_tingkat.insert(
            tingkat,
            crate::http::handlers::kkm_tingkat(tingkat).await?,
        );
    }

    let mut diubah_per_tingkat: std::collections::BTreeMap<String, i64> = Default::default();
    let mut total_pengampu: i64 = 0;
    let mut total_diubah: i64 = 0;
    let mut baik_disesuaikan: i64 = 0;

    for gmk in GuruMapelKelas::query()
        .filter(GuruMapelKelas::semester.eq(semester.clone()))
        .get()
        .await?
    {
        let Some(kelas) = Kelas::find(gmk.kelas_id).await? else {
            continue;
        };
        if kelas.tahun_ajaran_id != ta_id {
            continue;
        }
        total_pengampu += 1;
        let kkm = match kkm_per_tingkat.get(&kelas.tingkat) {
            Some(n) => *n,
            None => crate::http::handlers::kkm_tingkat(kelas.tingkat).await?,
        };

        let baik_efektif = gmk.predikat_baik.unwrap_or(80.0);
        let baik_baru = if baik_efektif > kkm {
            gmk.predikat_baik
        } else {
            Some((kkm + 1.0).min(100.0))
        };
        let baik_baru_efektif = baik_baru.unwrap_or(80.0);
        let sb_efektif = gmk.predikat_sangat_baik.unwrap_or(90.0);
        let sb_baru = if sb_efektif > baik_baru_efektif {
            gmk.predikat_sangat_baik
        } else {
            Some((baik_baru_efektif + 1.0).min(100.0))
        };

        if gmk.predikat_cukup == Some(kkm)
            && baik_baru == gmk.predikat_baik
            && sb_baru == gmk.predikat_sangat_baik
        {
            continue;
        }
        if baik_baru != gmk.predikat_baik {
            baik_disesuaikan += 1;
        }
        let mut gmk = gmk;
        update!(gmk {
            predikat_cukup: Some(kkm),
            predikat_baik: baik_baru,
            predikat_sangat_baik: sb_baru,
        })
        .await?;
        total_diubah += 1;
        *diubah_per_tingkat
            .entry(kelas.tingkat.to_string())
            .or_insert(0) += 1;
    }

    create!(AuditLog {
        user_id: Some(user.id),
        username: user.username.clone().unwrap_or_default(),
        aksi: "kkm.terapkan",
        keterangan: Some(format!(
            "tahun_ajaran_id={ta_id}; semester={semester}; diubah={total_diubah} dari {total_pengampu} pengampu"
        )),
    })
    .await?;

    Ok(ok(json!({
        "kkm": kkm_per_tingkat
            .iter()
            .map(|(t, n)| (t.to_string(), json!(n)))
            .collect::<serde_json::Map<String, Value>>(),
        "diubah_per_tingkat": diubah_per_tingkat,
        "total_pengampu": total_pengampu,
        "total_diubah": total_diubah,
        "baik_disesuaikan": baik_disesuaikan,
    })))
}

// ---------- Akun admin & log aktivitas ----------

async fn daftar_admin() -> laravel::Result<Vec<User>> {
    let mut hasil = Vec::new();
    for peran in UserRole::query()
        .filter(UserRole::role.eq("admin".to_string()))
        .get()
        .await?
    {
        if let Some(u) = User::find(peran.user_id).await? {
            hasil.push(u);
        }
    }
    hasil.sort_by_key(|u| u.id);
    Ok(hasil)
}

fn akun_json(u: &User) -> Value {
    json!({
        "id": u.id,
        "name": u.name,
        "username": u.username,
        "email": u.email,
        "is_active": u.is_active,
        "created_at": u.created_at,
    })
}

pub async fn akun_admin_index(Authenticated(user): Authenticated<User>) -> Hasil {
    wajib_admin!(&user);
    let rows = daftar_admin().await?;
    Ok(ok(json!(rows.iter().map(akun_json).collect::<Vec<_>>())))
}

#[laravel::input]
pub struct AkunAdminBody {
    pub name: Option<String>,
    pub username: Option<String>,
    pub sandi: Option<String>,
    pub is_active: Option<bool>,
}

pub async fn akun_admin_store(
    Authenticated(user): Authenticated<User>,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: AkunAdminBody = request.json()?;
    let Some(name) = body.name.clone().filter(|s| !s.trim().is_empty()) else {
        return Ok(err_field("name", "Nama admin wajib diisi."));
    };
    let Some(username) = body.username.clone().filter(|s| !s.trim().is_empty()) else {
        return Ok(err_field("username", "Username wajib diisi."));
    };
    let Some(sandi) = body.sandi.clone().filter(|s| s.len() >= 6) else {
        return Ok(err_field("sandi", "Kata sandi minimal 6 karakter."));
    };
    if User::first_where(User::username.eq(username.clone())).await?.is_some() {
        return Ok(err_field("username", "Username sudah dipakai."));
    }
    let akun = create!(User {
        name: name.clone(),
        email: format!("{username}@admin.local"),
        username: Some(username.clone()),
        password: sandi,
    })
    .await?;
    create!(UserRole {
        user_id: akun.id,
        role: "admin",
    })
    .await?;
    Ok(dibuat(akun_json(&akun)))
}

pub async fn akun_admin_update(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: AkunAdminBody = request.json()?;
    let mut akun = User::find_or_fail(id).await?;
    if !roles_admin_memuat(id).await? {
        return Ok(pesan(StatusCode::NOT_FOUND, "Akun admin tidak ditemukan."));
    }
    if body.is_active == Some(false) && akun.id == user.id {
        return Ok(pesan(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Anda tidak dapat menonaktifkan akun Anda sendiri.",
        ));
    }
    let id_simpan = akun.id;
    update!(akun {
        name: body.name.clone().unwrap_or_else(|| akun.name.clone()),
        is_active: body.is_active.unwrap_or(akun.is_active),
    })
    .await?;
    Ok(ok(akun_json(&User::find_or_fail(id_simpan).await?)))
}

async fn roles_admin_memuat(user_id: u64) -> laravel::Result<bool> {
    Ok(UserRole::query()
        .filter(UserRole::user_id.eq(user_id) & UserRole::role.eq("admin".to_string()))
        .first()
        .await?
        .is_some())
}

pub async fn akun_admin_reset(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: AkunAdminBody = request.json()?;
    let Some(sandi) = body.sandi.clone().filter(|s| s.len() >= 6) else {
        return Ok(err_field("sandi", "Kata sandi baru minimal 6 karakter."));
    };
    if !roles_admin_memuat(id).await? {
        return Ok(pesan(StatusCode::NOT_FOUND, "Akun admin tidak ditemukan."));
    }
    let mut akun = User::find_or_fail(id).await?;
    update!(akun { password: sandi }).await?;
    Ok(pesan(StatusCode::OK, "Kata sandi admin diatur ulang."))
}

pub async fn akun_admin_destroy(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
) -> Hasil {
    wajib_admin!(&user);
    if id == user.id {
        return Ok(pesan(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Anda tidak dapat menghapus akun Anda sendiri.",
        ));
    }
    if !roles_admin_memuat(id).await? {
        return Ok(pesan(StatusCode::NOT_FOUND, "Akun admin tidak ditemukan."));
    }
    if daftar_admin().await?.len() <= 1 {
        return Ok(pesan(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Tidak dapat menghapus admin terakhir.",
        ));
    }
    User::find_or_fail(id).await?.delete().await?;
    Ok(pesan(StatusCode::OK, "Akun admin dihapus."))
}

pub async fn aktivitas_index(Authenticated(user): Authenticated<User>) -> Hasil {
    wajib_admin!(&user);
    let mut rows = crate::models::LogAktivitas::query().get().await?;
    rows.sort_by_key(|r| std::cmp::Reverse(r.id));
    rows.truncate(100);
    Ok(ok(json!(rows)))
}

// ---------- Jadwal mengajar & kenaikan kelas massal ----------

const HARI_SAH: [&str; 6] = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

async fn jadwal_json(j: &JadwalMengajar) -> laravel::Result<Value> {
    let mut entri = json!({
        "id": j.id,
        "guru_mapel_kelas_id": j.guru_mapel_kelas_id,
        "hari": j.hari,
        "jam_mulai": j.jam_mulai,
        "jam_selesai": j.jam_selesai,
        "ruang": j.ruang,
    });
    if let Some(gmk) = GuruMapelKelas::find(j.guru_mapel_kelas_id).await? {
        let guru_nama = Guru::find(gmk.guru_id).await?.map(|g| g.nama);
        let mapel_nama = Mapel::find(gmk.mapel_id).await?.map(|m| m.nama);
        let kelas = Kelas::find(gmk.kelas_id).await?;
        let kelas_label = match &kelas {
            Some(k) => match Jurusan::find(k.jurusan_id).await? {
                Some(j) => Some(format!("{} {}", k.tingkat, j.nama)),
                None => Some(format!("{}", k.tingkat)),
            },
            None => None,
        };
        entri["guru_nama"] = json!(guru_nama);
        entri["mapel_nama"] = json!(mapel_nama);
        entri["kelas_label"] = json!(kelas_label);
        entri["semester"] = json!(gmk.semester.clone());
        entri["pengampu_label"] = json!(format!(
            "{} — {} — Kelas {} ({})",
            guru_nama.unwrap_or_default(),
            mapel_nama.unwrap_or_default(),
            kelas_label.unwrap_or_default(),
            gmk.semester
        ));
    }
    Ok(entri)
}

pub async fn jadwal_index(Authenticated(user): Authenticated<User>) -> Hasil {
    wajib_admin!(&user);
    let mut rows = JadwalMengajar::query().get().await?;
    rows.sort_by(|a, b| {
        let urutan = |h: &str| HARI_SAH.iter().position(|x| *x == h).unwrap_or(9);
        urutan(&a.hari)
            .cmp(&urutan(&b.hari))
            .then(a.jam_mulai.cmp(&b.jam_mulai))
    });
    let mut hasil = Vec::new();
    for j in &rows {
        hasil.push(jadwal_json(j).await?);
    }
    Ok(ok(json!(hasil)))
}

#[laravel::input]
pub struct JadwalBody {
    pub guru_mapel_kelas_id: Option<u64>,
    pub hari: Option<String>,
    pub jam_mulai: Option<String>,
    pub jam_selesai: Option<String>,
    pub ruang: Option<String>,
}

fn validasi_jadwal(body: &JadwalBody) -> Result<(u64, String, String, String), (StatusCode, Json<Value>)> {
    let Some(gmk_id) = body.guru_mapel_kelas_id else {
        return Err(err_field("guru_mapel_kelas_id", "Pengampu wajib dipilih."));
    };
    let hari = body.hari.clone().unwrap_or_default();
    if !HARI_SAH.contains(&hari.as_str()) {
        return Err(err_field("hari", "Hari harus Senin sampai Sabtu."));
    }
    let mulai = body.jam_mulai.clone().unwrap_or_default();
    let selesai = body.jam_selesai.clone().unwrap_or_default();
    if mulai.len() != 5 || selesai.len() != 5 || mulai >= selesai {
        return Err(err_field("jam_mulai", "Jam harus format JJ:MM dan jam selesai setelah jam mulai."));
    }
    Ok((gmk_id, hari, mulai, selesai))
}

pub async fn jadwal_store(
    Authenticated(user): Authenticated<User>,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: JadwalBody = request.json()?;
    let (gmk_id, hari, mulai, selesai) = match validasi_jadwal(&body) {
        Ok(v) => v,
        Err(e) => return Ok(e),
    };
    if GuruMapelKelas::find(gmk_id).await?.is_none() {
        return Ok(err_field("guru_mapel_kelas_id", "Pengampu tidak ditemukan."));
    }
    let row = create!(JadwalMengajar {
        guru_mapel_kelas_id: gmk_id,
        hari,
        jam_mulai: mulai,
        jam_selesai: selesai,
        ruang: body.ruang.clone(),
    })
    .await?;
    Ok(dibuat(jadwal_json(&row).await?))
}

pub async fn jadwal_update(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: JadwalBody = request.json()?;
    let (gmk_id, hari, mulai, selesai) = match validasi_jadwal(&body) {
        Ok(v) => v,
        Err(e) => return Ok(e),
    };
    let mut row = JadwalMengajar::find_or_fail(id).await?;
    update!(row {
        guru_mapel_kelas_id: gmk_id,
        hari,
        jam_mulai: mulai,
        jam_selesai: selesai,
        ruang: body.ruang.clone().or_else(|| row.ruang.clone()),
    })
    .await?;
    let segar = JadwalMengajar::find_or_fail(id).await?;
    Ok(ok(jadwal_json(&segar).await?))
}

pub async fn jadwal_destroy(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
) -> Hasil {
    wajib_admin!(&user);
    JadwalMengajar::find_or_fail(id).await?.delete().await?;
    Ok(pesan(StatusCode::OK, "Jadwal dihapus."))
}

#[laravel::input]
pub struct KenaikanBody {
    pub tahun_ajaran_asal_id: Option<u64>,
    pub tahun_ajaran_tujuan_id: Option<u64>,
}

pub async fn kenaikan_kelas(
    Authenticated(user): Authenticated<User>,
    request: Request,
) -> Hasil {
    wajib_admin!(&user);
    let body: KenaikanBody = request.json()?;
    let (Some(asal_id), Some(tujuan_id)) = (body.tahun_ajaran_asal_id, body.tahun_ajaran_tujuan_id) else {
        return Ok(tidak_valid(json!({
            "tahun_ajaran": ["Tahun ajaran asal dan tujuan wajib dipilih."]
        })));
    };
    if asal_id == tujuan_id {
        return Ok(err_field("tahun_ajaran_tujuan_id", "Tahun ajaran tujuan harus berbeda dari asal."));
    }
    if TahunAjaran::find(asal_id).await?.is_none() || TahunAjaran::find(tujuan_id).await?.is_none() {
        return Ok(err_field("tahun_ajaran", "Tahun ajaran tidak ditemukan."));
    }

    // Siswa yang sudah punya kelas di TA tujuan tidak diproses lagi.
    let mut sudah_punya: Vec<u64> = Vec::new();
    for k in Kelas::query()
        .filter(Kelas::tahun_ajaran_id.eq(tujuan_id))
        .get()
        .await?
    {
        for ks in KelasSiswa::query()
            .filter(KelasSiswa::kelas_id.eq(k.id))
            .get()
            .await?
        {
            sudah_punya.push(ks.siswa_id);
        }
    }

    let mut kelas_dibuat = 0usize;
    let mut siswa_dipindah = 0usize;
    let mut siswa_lulus = 0usize;

    for kelas_asal in Kelas::query()
        .filter(Kelas::tahun_ajaran_id.eq(asal_id))
        .get()
        .await?
    {
        let anggota = KelasSiswa::query()
            .filter(
                KelasSiswa::kelas_id.eq(kelas_asal.id)
                    & KelasSiswa::status.eq("aktif".to_string()),
            )
            .get()
            .await?;
        // Kelompokkan siswa per tingkat tujuan: naik (+1), tinggal (sama), lulus (None).
        let mut per_tingkat: Vec<(Option<i64>, Vec<u64>)> = Vec::new();
        for ks in &anggota {
            if sudah_punya.contains(&ks.siswa_id) {
                continue;
            }
            let kep = KeputusanKenaikan::query()
                .filter(
                    KeputusanKenaikan::kelas_id.eq(kelas_asal.id)
                        & KeputusanKenaikan::siswa_id.eq(ks.siswa_id),
                )
                .first()
                .await?;
            let keputusan = kep.map(|k| k.keputusan).unwrap_or_else(|| {
                if kelas_asal.tingkat >= 12 { "lulus".to_string() } else { "naik".to_string() }
            });
            let tujuan_tingkat: Option<i64> = match keputusan.as_str() {
                "lulus" => None,
                "tidak_lulus" => Some(kelas_asal.tingkat),
                "tidak_naik" => Some(kelas_asal.tingkat),
                _ => Some(kelas_asal.tingkat + 1),
            };
            match per_tingkat.iter_mut().find(|(t, _)| *t == tujuan_tingkat) {
                Some((_, daftar)) => daftar.push(ks.siswa_id),
                None => per_tingkat.push((tujuan_tingkat, vec![ks.siswa_id])),
            }
        }
        for (tingkat_tujuan, daftar_siswa) in per_tingkat {
            match tingkat_tujuan {
                None => {
                    for siswa_id in daftar_siswa {
                        if let Some(mut siswa) = Siswa::find(siswa_id).await? {
                            if siswa.status != "lulus" {
                                update!(siswa { status: "lulus".to_string() }).await?;
                                siswa_lulus += 1;
                            }
                        }
                    }
                }
                Some(tingkat) => {
                    let ada = Kelas::query()
                        .filter(
                            Kelas::tahun_ajaran_id.eq(tujuan_id)
                                & Kelas::jurusan_id.eq(kelas_asal.jurusan_id)
                                & Kelas::tingkat.eq(tingkat)
                                & Kelas::nomor_rombel.eq(kelas_asal.nomor_rombel.clone()),
                        )
                        .first()
                        .await?;
                    let kelas_baru = match ada {
                        Some(k) => k,
                        None => {
                            kelas_dibuat += 1;
                            create!(Kelas {
                                tahun_ajaran_id: tujuan_id,
                                jurusan_id: kelas_asal.jurusan_id,
                                tingkat,
                                nomor_rombel: kelas_asal.nomor_rombel.clone(),
                                kurikulum: kelas_asal.kurikulum.clone(),
                                wali_kelas_id: kelas_asal.wali_kelas_id,
                            })
                            .await?
                        }
                    };
                    for siswa_id in daftar_siswa {
                        create!(KelasSiswa {
                            kelas_id: kelas_baru.id,
                            siswa_id,
                            status: "aktif",
                        })
                        .await?;
                        siswa_dipindah += 1;
                    }
                }
            }
        }
    }

    create!(AuditLog {
        user_id: Some(user.id),
        username: user.username.clone().unwrap_or_default(),
        aksi: "kenaikan_kelas.massal",
        keterangan: Some(format!(
            "dari TA {asal_id} ke TA {tujuan_id}: {kelas_dibuat} kelas dibuat, {siswa_dipindah} siswa dipindah, {siswa_lulus} siswa lulus"
        )),
    })
    .await?;

    Ok(ok(json!({
        "kelas_dibuat": kelas_dibuat,
        "siswa_dipindah": siswa_dipindah,
        "siswa_lulus": siswa_lulus,
    })))
}
