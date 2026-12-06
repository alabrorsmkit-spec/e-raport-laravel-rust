use laravel::auth::Authenticated;
use laravel::model::{create, update};
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::http::handlers::{Hasil, cek_admin, dibuat, ok, pesan, tidak_valid};
use crate::models::{
    AuditLog, Guru, GuruMapelKelas, Jurusan, Kelas, KelasSiswa, Mapel, Pengaturan, Siswa,
    TahunAjaran, User, UserRole,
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
    pub nip: Option<String>,
}

pub async fn guru_index(Authenticated(user): Authenticated<User>) -> Hasil {
    wajib_admin!(&user);
    let rows = Guru::query().order_by(Guru::id.asc()).get().await?;
    Ok(ok(json!(rows)))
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

    let akun = match User::first_where(User::username.eq(nik.clone())).await? {
        Some(u) => u,
        None => {
            create!(User {
                name: nama.clone(),
                email: format!("{nik}@guru.local"),
                username: Some(nik.clone()),
                password: nik.clone(),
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
    })
    .await?;
    Ok(dibuat(json!(row)))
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
    })
    .await?;
    Ok(ok(json!(Guru::find(id).await?)))
}

pub async fn guru_destroy(Authenticated(user): Authenticated<User>, guru: Guru) -> Hasil {
    wajib_admin!(&user);
    guru.delete().await?;
    Ok(pesan(StatusCode::OK, "Guru dihapus."))
}

pub async fn guru_reset_password(Authenticated(user): Authenticated<User>, guru: Guru) -> Hasil {
    wajib_admin!(&user);
    let Some(akun_id) = guru.user_id else {
        return Ok(pesan(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Guru ini belum memiliki akun pengguna.",
        ));
    };
    let Some(mut akun) = User::find(akun_id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Akun pengguna tidak ditemukan."));
    };
    let nik = guru.nik.clone();
    update!(akun { password: nik }).await?;
    Ok(pesan(StatusCode::OK, "Kata sandi diatur ulang ke NIK guru."))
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
    let row = create!(Siswa {
        nama,
        nis,
        nisn: body.nisn.clone(),
        jenis_kelamin: body.jenis_kelamin.clone(),
        tempat_lahir: body.tempat_lahir.clone(),
        tanggal_lahir: body.tanggal_lahir,
        agama: body.agama.clone(),
        alamat: body.alamat.clone(),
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
    update!(siswa {
        nama: body.nama.clone().unwrap_or_else(|| siswa.nama.clone()),
        nis: body.nis.clone().unwrap_or_else(|| siswa.nis.clone()),
        nisn: body.nisn.clone().or_else(|| siswa.nisn.clone()),
        jenis_kelamin: body.jenis_kelamin.clone().or_else(|| siswa.jenis_kelamin.clone()),
        tempat_lahir: body.tempat_lahir.clone().or_else(|| siswa.tempat_lahir.clone()),
        tanggal_lahir: body.tanggal_lahir.or(siswa.tanggal_lahir),
        agama: body.agama.clone().or_else(|| siswa.agama.clone()),
        alamat: body.alamat.clone().or_else(|| siswa.alamat.clone()),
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
    let (Some(ta_id), Some(jurusan_id), Some(tingkat), Some(rombel)) = (
        body.tahun_ajaran_id,
        body.jurusan_id,
        body.tingkat,
        body.nomor_rombel.clone().filter(|s| !s.trim().is_empty()),
    ) else {
        return Ok(tidak_valid(json!({
            "kelas": ["tahun_ajaran_id, jurusan_id, tingkat, dan nomor_rombel wajib diisi."]
        })));
    };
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
    Ok(json!({
        "id": row.id,
        "guru_id": row.guru_id,
        "guru_nama": guru.map(|g| g.nama),
        "mapel_id": row.mapel_id,
        "mapel_nama": mapel.map(|m| m.nama),
        "kelas_id": row.kelas_id,
        "kelas_label": kelas.map(|k| format!("{} {}", k.tingkat, k.nomor_rombel)),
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
        hasil.push(entri);
    }
    Ok(ok(json!(hasil)))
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
    update!(gmk { dikirim_pada: None }).await?;
    create!(AuditLog {
        user_id: Some(user.id),
        username: user.username.clone().unwrap_or_default(),
        aksi: "nilai.reopen",
        keterangan: Some(format!("guru_mapel_kelas_id={id}; alasan: {alasan}")),
    })
    .await?;
    Ok(pesan(StatusCode::OK, "Nilai dibuka kembali dan tercatat di audit log."))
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
    pub alamat_sekolah: Option<String>,
    pub nama_kepala_sekolah: Option<String>,
    pub nip_kepala_sekolah: Option<String>,
    pub tempat_rapor: Option<String>,
    pub tanggal_rapor: Option<String>,
}

const KUNCI_PENGATURAN: [&str; 6] = [
    "nama_sekolah",
    "alamat_sekolah",
    "nama_kepala_sekolah",
    "nip_kepala_sekolah",
    "tempat_rapor",
    "tanggal_rapor",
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
    let body: PengaturanBody = request.json()?;
    let pasangan: [(&str, &Option<String>); 6] = [
        ("nama_sekolah", &body.nama_sekolah),
        ("alamat_sekolah", &body.alamat_sekolah),
        ("nama_kepala_sekolah", &body.nama_kepala_sekolah),
        ("nip_kepala_sekolah", &body.nip_kepala_sekolah),
        ("tempat_rapor", &body.tempat_rapor),
        ("tanggal_rapor", &body.tanggal_rapor),
    ];
    for (kunci, nilai) in pasangan {
        if let Some(nilai) = nilai {
            let ada = Pengaturan::first_where(Pengaturan::key.eq(kunci.to_string())).await?;
            match ada {
                Some(mut row) => {
                    update!(row { value: Some(nilai.clone()) }).await?;
                }
                None => {
                    create!(Pengaturan {
                        key: kunci.to_string(),
                        value: Some(nilai.clone()),
                    })
                    .await?;
                }
            }
        }
    }
    pengaturan_get(Authenticated(user)).await
}
