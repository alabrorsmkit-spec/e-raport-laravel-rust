use laravel::auth::Authenticated;
use laravel::model::{create, update};
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::http::handlers::{Hasil, ok, pesan, tidak_valid};
use crate::models::{
    CatatanWaliKelas, Ekstrakurikuler, Guru, GuruMapelKelas, Jurusan, Kehadiran, KeputusanKenaikan,
    Kelas, KelasSiswa, Kokurikuler, Mapel, NilaiRapor, Pengaturan, Pkl, Prestasi, Siswa,
    TahunAjaran, User,
};

// ---------- Pembantu ----------

/// Nilai tampil bulat tanpa koma (bilangan bulat terdekat), termasuk
/// nilai tersimpan lama yang masih berkoma.
fn bulat(x: f64) -> f64 {
    x.round()
}

fn frasa_capaian(gmk: &GuruMapelKelas, nilai: f64) -> String {
    let sb = gmk.predikat_sangat_baik.unwrap_or(90.0);
    let b = gmk.predikat_baik.unwrap_or(80.0);
    let c = gmk.predikat_cukup.unwrap_or(70.0);
    if nilai >= sb {
        "Menunjukkan penguasaan yang sangat baik pada aspek pengetahuan.".to_string()
    } else if nilai >= b {
        "Menunjukkan penguasaan yang baik pada aspek pengetahuan.".to_string()
    } else if nilai >= c {
        "Menunjukkan penguasaan yang cukup pada aspek pengetahuan.".to_string()
    } else {
        "Perlu bimbingan lebih lanjut pada aspek pengetahuan.".to_string()
    }
}

fn label_predikat(gmk: &GuruMapelKelas, nilai: Option<f64>) -> Option<String> {
    let nilai = bulat(nilai?);
    let sb = gmk.predikat_sangat_baik.unwrap_or(90.0);
    let b = gmk.predikat_baik.unwrap_or(80.0);
    let c = gmk.predikat_cukup.unwrap_or(70.0);
    Some(
        if nilai >= sb {
            "Sangat Baik"
        } else if nilai >= b {
            "Baik"
        } else if nilai >= c {
            "Cukup"
        } else {
            "Perlu Bimbingan"
        }
        .to_string(),
    )
}

fn teks_polosan(html: &str) -> String {
    let mut teks = String::new();
    let mut di_tag = false;
    for c in html.chars() {
        match c {
            '<' => di_tag = true,
            '>' => di_tag = false,
            _ if !di_tag => teks.push(c),
            _ => {}
        }
    }
    teks.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn sanitasi_html(html: &str) -> String {
    let mut bersih = html.to_string();
    for tag in ["script", "style", "iframe", "object", "embed"] {
        loop {
            let bawah = bersih.to_lowercase();
            let Some(mulai) = bawah.find(&format!("<{tag}")) else {
                break;
            };
            let akhir = bawah[mulai..]
                .find(&format!("</{tag}>"))
                .map(|i| mulai + i + tag.len() + 3)
                .unwrap_or(bawah.len());
            bersih.replace_range(mulai..akhir.min(bersih.len()), "");
        }
    }
    bersih.replace("javascript:", "")
}

async fn guru_dari(user: &User) -> laravel::Result<Option<Guru>> {
    Guru::first_where(Guru::user_id.eq(user.id)).await
}

async fn kelas_walian(user: &User, kelas_id: u64) -> laravel::Result<Option<Kelas>> {
    let Some(guru) = guru_dari(user).await? else {
        return Ok(None);
    };
    let Some(kelas) = Kelas::find(kelas_id).await? else {
        return Ok(None);
    };
    if kelas.wali_kelas_id != Some(guru.id) {
        return Ok(None);
    }
    Ok(Some(kelas))
}

fn semester_dari(request: &Request) -> Result<String, (StatusCode, Json<Value>)> {
    let semester = request.header("x-semester").unwrap_or_default().to_string();
    if semester == "ganjil" || semester == "genap" {
        Ok(semester)
    } else {
        Err(tidak_valid(json!({
            "konteks": ["Header X-Semester (ganjil/genap) wajib dikirim."]
        })))
    }
}

async fn pengampu_kelas(kelas_id: u64, semester: &str) -> laravel::Result<Vec<GuruMapelKelas>> {
    Ok(GuruMapelKelas::query()
        .filter(
            GuruMapelKelas::kelas_id.eq(kelas_id)
                & GuruMapelKelas::semester.eq(semester.to_string()),
        )
        .get()
        .await?)
}

async fn penerbitan_dibuka() -> laravel::Result<bool> {
    Ok(pengaturan("penerbitan_dibuka").await?.as_deref() == Some("1"))
}

async fn ringkasan(kelas_id: u64, semester: &str) -> laravel::Result<(usize, usize, usize, bool)> {
    let gmks = pengampu_kelas(kelas_id, semester).await?;
    let total = gmks.len();
    let terkirim = gmks.iter().filter(|g| g.dikirim_pada.is_some()).count();
    let tervalidasi = gmks
        .iter()
        .filter(|g| g.status_validasi == "diterima")
        .count();
    // Gerbang cetak: nilai sudah dikunci wali kelas (Kunci Nilai mensyaratkan
    // semua mapel Terkirim) dan penerbitan dibuka. Tanpa validasi admin.
    let nilai_terkunci = crate::http::handlers::kunci_kelas(kelas_id, semester)
        .await?
        .is_some();
    let kunci = total == 0 || !nilai_terkunci || !penerbitan_dibuka().await?;
    Ok((total, terkirim, tervalidasi, kunci))
}

async fn siswa_aktif(kelas_id: u64) -> laravel::Result<Vec<Siswa>> {
    let mut hasil = Vec::new();
    for ks in KelasSiswa::query()
        .filter(KelasSiswa::kelas_id.eq(kelas_id) & KelasSiswa::status.eq("aktif".to_string()))
        .get()
        .await?
    {
        if let Some(siswa) = Siswa::find(ks.siswa_id).await? {
            hasil.push(siswa);
        }
    }
    hasil.sort_by(|a, b| a.nama.cmp(&b.nama));
    Ok(hasil)
}

async fn label_kelas(kelas: &Kelas) -> laravel::Result<String> {
    let jurusan = Jurusan::find(kelas.jurusan_id).await?;
    Ok(match jurusan {
        Some(j) => format!("{} {}", kelas.tingkat, j.nama),
        None => format!("{}", kelas.tingkat),
    })
}

async fn pengaturan(key: &str) -> laravel::Result<Option<String>> {
    let row = Pengaturan::first_where(Pengaturan::key.eq(key.to_string())).await?;
    Ok(row.and_then(|r| r.value))
}

/// Pengaturan angka (mis. ambang predikat); kosong/tidak terbaca -> bawaan.
async fn pengaturan_angka(key: &str, bawaan: f64) -> laravel::Result<f64> {
    Ok(pengaturan(key)
        .await?
        .and_then(|v| v.trim().replace(',', ".").parse::<f64>().ok())
        .unwrap_or(bawaan))
}

// ---------- Kelas saya & monitoring ----------

pub async fn kelas_saya(Authenticated(user): Authenticated<User>, request: Request) -> Hasil {
    let Some(guru) = guru_dari(&user).await? else {
        return Ok(ok(json!([])));
    };
    let ta_id: Option<u64> = request
        .header("x-tahun-ajaran-id")
        .and_then(|v| v.parse().ok());
    let semester = match semester_dari(&request) {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };
    let Some(ta_id) = ta_id else {
        return Ok(tidak_valid(json!({
            "konteks": ["Header X-Tahun-Ajaran-Id wajib dikirim."]
        })));
    };

    let mut hasil = Vec::new();
    for kelas in Kelas::query()
        .filter(Kelas::wali_kelas_id.eq(guru.id) & Kelas::tahun_ajaran_id.eq(ta_id))
        .get()
        .await?
    {
        let (total, terkirim, tervalidasi, kunci) = ringkasan(kelas.id, &semester).await?;
        let mut total_sakit = 0i64;
        let mut total_izin = 0i64;
        let mut total_alpa = 0i64;
        for s in siswa_aktif(kelas.id).await? {
            if let Some(h) = Kehadiran::query()
                .filter(
                    Kehadiran::kelas_id.eq(kelas.id)
                        & Kehadiran::siswa_id.eq(s.id)
                        & Kehadiran::semester.eq(semester.clone()),
                )
                .first()
                .await?
            {
                total_sakit += h.sakit;
                total_izin += h.izin;
                total_alpa += h.alpa;
            }
        }
        hasil.push(json!({
            "id": kelas.id,
            "label": label_kelas(&kelas).await?,
            "tingkat": kelas.tingkat,
            "nomor_rombel": kelas.nomor_rombel,
            "jumlah_siswa": siswa_aktif(kelas.id).await?.len(),
            "total_mapel": total,
            "mapel_terkirim": terkirim,
            "mapel_tervalidasi": tervalidasi,
            "penerbitan_dibuka": penerbitan_dibuka().await?,
            "rapor_cetak_terkunci": kunci,
            "nilai_terkunci": crate::http::handlers::kunci_kelas(kelas.id, &semester).await?.is_some(),
            "kehadiran_total": { "sakit": total_sakit, "izin": total_izin, "alpa": total_alpa },
        }));
    }
    Ok(ok(json!(hasil)))
}

pub async fn monitoring(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> Hasil {
    let Some(kelas) = kelas_walian(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Kelas tidak ditemukan atau Anda bukan wali kelasnya."));
    };
    let semester = match semester_dari(&request) {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };
    let mut daftar = Vec::new();
    for gmk in pengampu_kelas(kelas.id, &semester).await? {
        let mapel = Mapel::find(gmk.mapel_id).await?;
        let guru = Guru::find(gmk.guru_id).await?;
        daftar.push(json!({
            "id": gmk.id,
            "mapel_id": gmk.mapel_id,
            "mapel_nama": mapel.map(|m| m.nama),
            "guru_id": gmk.guru_id,
            "guru_nama": guru.map(|g| g.nama),
            "status": if gmk.dikirim_pada.is_some() { "terkirim" } else { "belum_upload" },
            "status_label": if gmk.dikirim_pada.is_some() { "Terkirim" } else { "Belum Upload" },
            "status_validasi": gmk.status_validasi,
            "dikirim_pada": gmk.dikirim_pada,
        }));
    }
    let (total, terkirim, tervalidasi, kunci) = ringkasan(kelas.id, &semester).await?;
    let kunci_kelas = crate::http::handlers::kunci_kelas(kelas.id, &semester).await?;
    Ok(ok(json!({
        "kelas_id": kelas.id,
        "kelas_label": label_kelas(&kelas).await?,
        "total_mapel": total,
        "mapel_terkirim": terkirim,
        "mapel_tervalidasi": tervalidasi,
        "penerbitan_dibuka": penerbitan_dibuka().await?,
        "rapor_cetak_terkunci": kunci,
        "nilai_terkunci": kunci_kelas.is_some(),
        "dikunci_pada": kunci_kelas.as_ref().map(|k| k.dikunci_pada),
        "semua_terkirim": total > 0 && terkirim == total,
        "pengampu": daftar,
    })))
}

pub async fn kunci_nilai(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> Hasil {
    let Some(kelas) = kelas_walian(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Kelas tidak ditemukan atau Anda bukan wali kelasnya."));
    };
    let semester = match semester_dari(&request) {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };
    if crate::http::handlers::kunci_kelas(kelas.id, &semester)
        .await?
        .is_some()
    {
        return Ok(pesan(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Nilai kelas ini sudah dikunci.",
        ));
    }
    let gmks = pengampu_kelas(kelas.id, &semester).await?;
    if gmks.is_empty() || gmks.iter().any(|g| g.dikirim_pada.is_none()) {
        return Ok(pesan(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Nilai hanya dapat dikunci setelah semua pengampu berstatus Terkirim.",
        ));
    }
    let guru = guru_dari(&user).await?;
    create!(crate::models::KunciNilaiKelas {
        kelas_id: kelas.id,
        semester: semester.clone(),
        dikunci_oleh: guru.map(|g| g.id),
        dikunci_pada: laravel::now(),
    })
    .await?;
    create!(crate::models::AuditLog {
        user_id: Some(user.id),
        username: user.username.clone().unwrap_or_default(),
        aksi: "nilai.kunci_kelas",
        keterangan: Some(format!("kelas_id={}; semester={semester}", kelas.id)),
    })
    .await?;
    Ok(pesan(StatusCode::OK, "Nilai kelas berhasil dikunci."))
}

// ---------- Rekap & peringkat ----------

struct BarisRekap {
    siswa: Siswa,
    per_mapel: serde_json::Map<String, Value>,
    jumlah: Option<f64>,
    rata: Option<f64>,
    peringkat: Option<i64>,
}

async fn hitung_rekap(kelas_id: u64, semester: &str) -> laravel::Result<Vec<BarisRekap>> {
    let gmks = pengampu_kelas(kelas_id, semester).await?;
    let mut baris: Vec<BarisRekap> = Vec::new();
    for siswa in siswa_aktif(kelas_id).await? {
        let mut per_mapel = serde_json::Map::new();
        let mut jumlah = 0.0;
        let mut banyak = 0u32;
        for gmk in &gmks {
            let row = NilaiRapor::query()
                .filter(
                    NilaiRapor::guru_mapel_kelas_id.eq(gmk.id)
                        & NilaiRapor::siswa_id.eq(siswa.id),
                )
                .first()
                .await?;
            let nilai = row.and_then(|r| r.nilai_rapor).map(bulat);
            per_mapel.insert(gmk.mapel_id.to_string(), json!(nilai));
            if let Some(n) = nilai {
                jumlah += n;
                banyak += 1;
            }
        }
        baris.push(BarisRekap {
            siswa,
            per_mapel,
            jumlah: if banyak > 0 { Some(jumlah) } else { None },
            rata: if banyak > 0 {
                Some(bulat(jumlah / banyak as f64))
            } else {
                None
            },
            peringkat: None,
        });
    }
    let mut urut: Vec<Option<f64>> = baris.iter().map(|b| b.rata).collect();
    urut.sort_by(|a, b| b.partial_cmp(a).unwrap_or(std::cmp::Ordering::Equal));
    for b in baris.iter_mut() {
        if let Some(rata) = b.rata {
            let posisi = urut
                .iter()
                .position(|r| *r == Some(rata))
                .map(|i| i as i64 + 1);
            b.peringkat = posisi;
        }
    }
    Ok(baris)
}

async fn rekap_dari_kelas(kelas: &Kelas, semester: &str) -> laravel::Result<Value> {
    let gmks = pengampu_kelas(kelas.id, semester).await?;
    let mut daftar_mapel = Vec::new();
    for gmk in &gmks {
        if let Some(mapel) = Mapel::find(gmk.mapel_id).await? {
            daftar_mapel.push(json!({ "mapel_id": mapel.id, "mapel_nama": mapel.nama, "mapel_kode": mapel.kode }));
        }
    }
    let baris = hitung_rekap(kelas.id, semester).await?;
    let ta = TahunAjaran::find(kelas.tahun_ajaran_id).await?;
    let wali = match kelas.wali_kelas_id {
        Some(id) => Guru::find(id).await?.map(|g| g.nama),
        None => None,
    };
    Ok(json!({
        "kelas_id": kelas.id,
        "kelas_label": label_kelas(kelas).await?,
        "tahun_ajaran": ta.map(|t| t.nama),
        "semester": semester,
        "wali_kelas_nama": wali,
        "sekolah": {
            "nama": pengaturan("nama_sekolah").await?.filter(|v| !v.trim().is_empty()).unwrap_or_else(|| "SMK IT AL-ABROR".to_string()),
            "alamat": pengaturan("alamat_sekolah").await?,
            "logo": pengaturan("logo_sekolah").await?,
        },
        "mapel": daftar_mapel,
        "siswa": baris.iter().map(|b| json!({
            "siswa_id": b.siswa.id,
            "nama": b.siswa.nama,
            "nis": b.siswa.nis,
            "nilai": b.per_mapel,
            "jumlah": b.jumlah,
            "rata_rata": b.rata,
            "peringkat": b.peringkat,
        })).collect::<Vec<_>>(),
    }))
}

/// Rekap untuk admin (Pengelolaan Rapor) — tanpa pemeriksaan wali kelas.
pub async fn rekap_json_admin(kelas_id: u64, semester: &str) -> laravel::Result<Option<Value>> {
    let Some(kelas) = Kelas::find(kelas_id).await? else {
        return Ok(None);
    };
    Ok(Some(rekap_dari_kelas(&kelas, semester).await?))
}

/// Rekap leger untuk admin (halaman Leger di Pengelolaan Rapor).
pub async fn rekap_admin(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> Hasil {
    let peran = crate::models::UserRole::query()
        .filter(
            crate::models::UserRole::user_id.eq(user.id)
                & crate::models::UserRole::role.eq("admin".to_string()),
        )
        .first()
        .await?;
    if peran.is_none() {
        return Ok(pesan(StatusCode::FORBIDDEN, "Hanya admin."));
    }
    let semester = match semester_dari(&request) {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };
    match rekap_json_admin(id, &semester).await? {
        Some(data) => Ok(ok(data)),
        None => Ok(pesan(StatusCode::NOT_FOUND, "Kelas tidak ditemukan.")),
    }
}

pub async fn rekap_json(user: &User, kelas_id: u64, semester: &str) -> laravel::Result<Option<Value>> {
    let Some(kelas) = kelas_walian(user, kelas_id).await? else {
        return Ok(None);
    };
    Ok(Some(rekap_dari_kelas(&kelas, semester).await?))
}

pub async fn rekap(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> Hasil {
    let semester = match semester_dari(&request) {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };
    match rekap_json(&user, id, &semester).await? {
        Some(data) => Ok(ok(data)),
        None => Ok(pesan(StatusCode::NOT_FOUND, "Kelas tidak ditemukan atau Anda bukan wali kelasnya.")),
    }
}

// ---------- Catatan & kehadiran ----------

pub async fn catatan_get(
    Authenticated(user): Authenticated<User>,
    Params((id, siswa_id)): Params<(u64, u64)>,
    request: Request,
) -> Hasil {
    let Some(kelas) = kelas_walian(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Kelas tidak ditemukan atau Anda bukan wali kelasnya."));
    };
    let semester = match semester_dari(&request) {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };
    let row = CatatanWaliKelas::query()
        .filter(
            CatatanWaliKelas::kelas_id.eq(kelas.id)
                & CatatanWaliKelas::siswa_id.eq(siswa_id)
                & CatatanWaliKelas::semester.eq(semester),
        )
        .first()
        .await?;
    Ok(ok(json!({
        "siswa_id": siswa_id,
        "catatan_html": row.as_ref().and_then(|r| r.catatan_html.clone()),
        "catatan_plain": row.as_ref().and_then(|r| r.catatan_plain.clone()),
        "karakter_html": row.as_ref().and_then(|r| r.karakter_html.clone()),
        "karakter_plain": row.and_then(|r| r.karakter_plain),
    })))
}

#[laravel::input]
pub struct KarakterBody {
    pub karakter_html: Option<String>,
}

pub async fn karakter_put(
    Authenticated(user): Authenticated<User>,
    Params((id, siswa_id)): Params<(u64, u64)>,
    request: Request,
) -> Hasil {
    let Some(kelas) = kelas_walian(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Kelas tidak ditemukan atau Anda bukan wali kelasnya."));
    };
    let semester = match semester_dari(&request) {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };
    if !siswa_aktif(kelas.id).await?.iter().any(|s| s.id == siswa_id) {
        return Ok(pesan(StatusCode::NOT_FOUND, "Siswa tidak ditemukan di kelas ini."));
    }
    let body: KarakterBody = request.json()?;
    let html = sanitasi_html(body.karakter_html.as_deref().unwrap_or_default());
    let plain = teks_polosan(&html);
    let ada = CatatanWaliKelas::query()
        .filter(
            CatatanWaliKelas::kelas_id.eq(kelas.id)
                & CatatanWaliKelas::siswa_id.eq(siswa_id)
                & CatatanWaliKelas::semester.eq(semester.clone()),
        )
        .first()
        .await?;
    match ada {
        Some(mut row) => {
            update!(row {
                karakter_html: Some(html),
                karakter_plain: Some(plain),
            })
            .await?;
        }
        None => {
            create!(CatatanWaliKelas {
                kelas_id: kelas.id,
                siswa_id,
                semester,
                catatan_html: None,
                catatan_plain: None,
                karakter_html: Some(html),
                karakter_plain: Some(plain),
            })
            .await?;
        }
    }
    Ok(pesan(StatusCode::OK, "Perkembangan karakter disimpan."))
}

#[laravel::input]
pub struct CatatanBody {
    pub catatan_html: Option<String>,
}

pub async fn catatan_put(
    Authenticated(user): Authenticated<User>,
    Params((id, siswa_id)): Params<(u64, u64)>,
    request: Request,
) -> Hasil {
    let Some(kelas) = kelas_walian(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Kelas tidak ditemukan atau Anda bukan wali kelasnya."));
    };
    let semester = match semester_dari(&request) {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };
    if !siswa_aktif(kelas.id).await?.iter().any(|s| s.id == siswa_id) {
        return Ok(pesan(StatusCode::NOT_FOUND, "Siswa tidak ditemukan di kelas ini."));
    }
    let body: CatatanBody = request.json()?;
    let html = sanitasi_html(body.catatan_html.as_deref().unwrap_or_default());
    let plain = teks_polosan(&html);
    let ada = CatatanWaliKelas::query()
        .filter(
            CatatanWaliKelas::kelas_id.eq(kelas.id)
                & CatatanWaliKelas::siswa_id.eq(siswa_id)
                & CatatanWaliKelas::semester.eq(semester.clone()),
        )
        .first()
        .await?;
    match ada {
        Some(mut row) => {
            update!(row {
                catatan_html: Some(html),
                catatan_plain: Some(plain),
            })
            .await?;
        }
        None => {
            create!(CatatanWaliKelas {
                kelas_id: kelas.id,
                siswa_id,
                semester,
                catatan_html: Some(html),
                catatan_plain: Some(plain),
            })
            .await?;
        }
    }
    Ok(pesan(StatusCode::OK, "Catatan wali kelas disimpan."))
}

pub async fn kehadiran_get(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> Hasil {
    let Some(kelas) = kelas_walian(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Kelas tidak ditemukan atau Anda bukan wali kelasnya."));
    };
    let semester = match semester_dari(&request) {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };
    let mut daftar = Vec::new();
    for siswa in siswa_aktif(kelas.id).await? {
        let row = Kehadiran::query()
            .filter(
                Kehadiran::kelas_id.eq(kelas.id)
                    & Kehadiran::siswa_id.eq(siswa.id)
                    & Kehadiran::semester.eq(semester.clone()),
            )
            .first()
            .await?;
        daftar.push(json!({
            "siswa_id": siswa.id,
            "nama": siswa.nama,
            "sakit": row.as_ref().map(|r| r.sakit).unwrap_or(0),
            "izin": row.as_ref().map(|r| r.izin).unwrap_or(0),
            "alpa": row.as_ref().map(|r| r.alpa).unwrap_or(0),
        }));
    }
    Ok(ok(json!({ "siswa": daftar })))
}

#[laravel::input]
pub struct KehadiranBody {
    pub sakit: Option<i64>,
    pub izin: Option<i64>,
    pub alpa: Option<i64>,
}

pub async fn kehadiran_put(
    Authenticated(user): Authenticated<User>,
    Params((id, siswa_id)): Params<(u64, u64)>,
    request: Request,
) -> Hasil {
    let Some(kelas) = kelas_walian(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Kelas tidak ditemukan atau Anda bukan wali kelasnya."));
    };
    let semester = match semester_dari(&request) {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };
    if !siswa_aktif(kelas.id).await?.iter().any(|s| s.id == siswa_id) {
        return Ok(pesan(StatusCode::NOT_FOUND, "Siswa tidak ditemukan di kelas ini."));
    }
    let body: KehadiranBody = request.json()?;
    let (sakit, izin, alpa) = (
        body.sakit.unwrap_or(0),
        body.izin.unwrap_or(0),
        body.alpa.unwrap_or(0),
    );
    if sakit < 0 || izin < 0 || alpa < 0 {
        return Ok(tidak_valid(json!({ "kehadiran": ["Jumlah hari tidak boleh negatif."] })));
    }
    let ada = Kehadiran::query()
        .filter(
            Kehadiran::kelas_id.eq(kelas.id)
                & Kehadiran::siswa_id.eq(siswa_id)
                & Kehadiran::semester.eq(semester.clone()),
        )
        .first()
        .await?;
    match ada {
        Some(mut row) => {
            update!(row { sakit, izin, alpa }).await?;
        }
        None => {
            create!(Kehadiran {
                kelas_id: kelas.id,
                siswa_id,
                semester,
                sakit,
                izin,
                alpa,
            })
            .await?;
        }
    }
    Ok(pesan(StatusCode::OK, "Kehadiran disimpan."))
}

// ---------- Rapor ----------

pub enum RaporHasil {
    BukanWali,
    Terkunci,
    SiswaTidakAda,
    Siap(Value),
}

pub async fn susun_rapor(
    user: &User,
    kelas_id: u64,
    siswa_id: u64,
    semester: &str,
) -> laravel::Result<RaporHasil> {
    let Some(kelas) = kelas_walian(user, kelas_id).await? else {
        return Ok(RaporHasil::BukanWali);
    };
    let (_, _, _, kunci) = ringkasan(kelas.id, semester).await?;
    if kunci {
        return Ok(RaporHasil::Terkunci);
    }
    let Some(siswa) = Siswa::find(siswa_id).await? else {
        return Ok(RaporHasil::SiswaTidakAda);
    };
    let _ = &siswa;
    match susun_inti(&kelas, siswa_id, semester).await? {
        Some(data) => Ok(RaporHasil::Siap(data)),
        None => Ok(RaporHasil::SiswaTidakAda),
    }
}

pub async fn susun_inti(
    kelas: &Kelas,
    siswa_id: u64,
    semester: &str,
) -> laravel::Result<Option<Value>> {
    let Some(siswa) = Siswa::find(siswa_id).await? else {
        return Ok(None);
    };
    let ta = TahunAjaran::find(kelas.tahun_ajaran_id).await?;
    let gmks = pengampu_kelas(kelas.id, &semester).await?;
    let mut daftar_nilai = Vec::new();
    for gmk in &gmks {
        let Some(mapel) = Mapel::find(gmk.mapel_id).await? else {
            continue;
        };
        let row = NilaiRapor::query()
            .filter(
                NilaiRapor::guru_mapel_kelas_id.eq(gmk.id) & NilaiRapor::siswa_id.eq(siswa_id),
            )
            .first()
            .await?;
        let nilai = row.as_ref().and_then(|r| r.nilai_rapor).map(bulat);
        // Capaian otomatis mengikuti nilai bulat; capaian manual guru tetap.
        let capaian = match (&row, nilai) {
            (Some(r), _) if r.capaian_manual => r.capaian_plain.clone(),
            (_, Some(n)) => Some(frasa_capaian(gmk, n)),
            _ => row.as_ref().and_then(|r| r.capaian_plain.clone()),
        };
        daftar_nilai.push(json!({
            "mapel_id": mapel.id,
            "mapel_nama": mapel.nama,
            "kelompok": mapel.kelompok,
            "urutan_rapor": mapel.urutan_rapor,
            "nilai_rapor": nilai,
            "predikat": label_predikat(gmk, nilai),
            "capaian_plain": capaian,
        }));
    }
    daftar_nilai.sort_by_key(|n| n["urutan_rapor"].as_i64().unwrap_or(999));

    let baris = hitung_rekap(kelas.id, &semester).await?;
    let milik = baris.iter().find(|b| b.siswa.id == siswa_id);
    let catatan = CatatanWaliKelas::query()
        .filter(
            CatatanWaliKelas::kelas_id.eq(kelas.id)
                & CatatanWaliKelas::siswa_id.eq(siswa_id)
                & CatatanWaliKelas::semester.eq(semester.clone()),
        )
        .first()
        .await?;
    let hadir = Kehadiran::query()
        .filter(
            Kehadiran::kelas_id.eq(kelas.id)
                & Kehadiran::siswa_id.eq(siswa_id)
                & Kehadiran::semester.eq(semester.clone()),
        )
        .first()
        .await?;
    let ekskul = Ekstrakurikuler::query()
        .filter(
            Ekstrakurikuler::kelas_id.eq(kelas.id)
                & Ekstrakurikuler::siswa_id.eq(siswa_id)
                & Ekstrakurikuler::semester.eq(semester.clone()),
        )
        .get()
        .await?;
    let prestasi = Prestasi::query()
        .filter(
            Prestasi::kelas_id.eq(kelas.id)
                & Prestasi::siswa_id.eq(siswa_id)
                & Prestasi::semester.eq(semester.clone()),
        )
        .get()
        .await?;
    let kokurikuler = Kokurikuler::query()
        .filter(
            Kokurikuler::kelas_id.eq(kelas.id)
                & Kokurikuler::siswa_id.eq(siswa_id)
                & Kokurikuler::semester.eq(semester.clone()),
        )
        .first()
        .await?;
    let pkl = Pkl::query()
        .filter(
            Pkl::kelas_id.eq(kelas.id)
                & Pkl::siswa_id.eq(siswa_id)
                & Pkl::semester.eq(semester.clone()),
        )
        .first()
        .await?;
    let keputusan = KeputusanKenaikan::query()
        .filter(
            KeputusanKenaikan::kelas_id.eq(kelas.id)
                & KeputusanKenaikan::siswa_id.eq(siswa_id),
        )
        .first()
        .await?;

    let wali_guru = match kelas.wali_kelas_id {
        Some(gid) => Guru::find(gid).await?,
        None => None,
    };
    // Ambang predikat satuan pendidikan; KKM = ambang "Cukup" per tingkat kelas.
    let ambang_sangat_baik = pengaturan_angka("predikat_default_sangat_baik", 90.0).await?;
    let ambang_baik = pengaturan_angka("predikat_default_baik", 80.0).await?;
    let ambang_cukup = crate::http::handlers::kkm_tingkat(kelas.tingkat).await?;
    Ok(Some(json!({
        "sekolah": {
            "nama": pengaturan("nama_sekolah").await?.unwrap_or_else(|| "SMK IT AL-ABROR".to_string()),
            "npsn": pengaturan("npsn_sekolah").await?,
            "logo": pengaturan("logo_sekolah").await?,
            "alamat": pengaturan("alamat_sekolah").await?,
            "kepala_sekolah": pengaturan("nama_kepala_sekolah").await?,
            "nip_kepala_sekolah": pengaturan("nip_kepala_sekolah").await?,
            "tempat_rapor": pengaturan("tempat_rapor").await?,
            "tanggal_rapor": pengaturan("tanggal_rapor").await?,
        },
        "siswa": {
            "id": siswa.id,
            "nama": siswa.nama,
            "nis": siswa.nis,
            "nisn": siswa.nisn,
            "alamat": siswa.alamat,
            "nama_ayah": siswa.nama_ayah,
            "nama_ibu": siswa.nama_ibu,
            "nama_wali": siswa.nama_wali,
        },
        "wali_kelas": {
            "nama": wali_guru.as_ref().map(|g| g.nama.clone()),
            "nip": wali_guru.as_ref().and_then(|g| g.nip.clone()),
        },
        "kelas_label": label_kelas(&kelas).await?,
        "fase": if kelas.tingkat == 10 { "E" } else { "F" },
        "tahun_ajaran": ta.map(|t| t.nama),
        "semester": semester,
        "kkm": ambang_cukup,
        "predikat_ambang": {
            "sangat_baik": ambang_sangat_baik,
            "baik": ambang_baik,
            "cukup": ambang_cukup,
        },
        "nilai": daftar_nilai,
        "rata_rata": milik.and_then(|b| b.rata),
        "peringkat": milik.and_then(|b| b.peringkat),
        "catatan_wali_kelas": catatan.and_then(|c| c.catatan_plain),
        "kehadiran": {
            "sakit": hadir.as_ref().map(|h| h.sakit).unwrap_or(0),
            "izin": hadir.as_ref().map(|h| h.izin).unwrap_or(0),
            "alpa": hadir.as_ref().map(|h| h.alpa).unwrap_or(0),
        },
        "ekstrakurikuler": ekskul.iter().map(|e| json!({
            "kegiatan": e.kegiatan,
            "predikat": e.predikat,
            "keterangan": e.keterangan,
        })).collect::<Vec<_>>(),
        "prestasi": prestasi.iter().map(|p| json!({
            "nama_prestasi": p.nama_prestasi,
            "tingkat": p.tingkat,
            "keterangan": p.keterangan,
        })).collect::<Vec<_>>(),
        "kokurikuler_plain": kokurikuler.and_then(|k| k.deskripsi_plain),
        "pkl": pkl.map(|p| json!({
            "nama_perusahaan": p.nama_perusahaan,
            "alamat": p.alamat,
            "tanggal_mulai": p.tanggal_mulai,
            "tanggal_selesai": p.tanggal_selesai,
            "nilai": p.nilai,
            "keterangan": p.keterangan,
        })),
        "keputusan": keputusan.map(|k| json!({
            "keputusan": k.keputusan,
            "label": match k.keputusan.as_str() {
                "naik" => "Naik Kelas",
                "tidak_naik" => "Tidak Naik Kelas",
                "lulus" => "Lulus",
                "tidak_lulus" => "Tidak Lulus",
                _ => "-",
            },
            "keterangan": k.keterangan,
        })),
    })))
}

pub async fn rapor(
    Authenticated(user): Authenticated<User>,
    Params((id, siswa_id)): Params<(u64, u64)>,
    request: Request,
) -> Hasil {
    let semester = match semester_dari(&request) {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };
    match susun_rapor(&user, id, siswa_id, &semester).await? {
        RaporHasil::Siap(data) => Ok(ok(data)),
        RaporHasil::Terkunci => Ok(pesan(
            StatusCode::LOCKED,
            "Rapor belum dapat dicetak: nilai belum dikunci wali kelas atau penerbitan belum dibuka.",
        )),
        RaporHasil::SiswaTidakAda => Ok(pesan(StatusCode::NOT_FOUND, "Siswa tidak ditemukan.")),
        RaporHasil::BukanWali => Ok(pesan(
            StatusCode::NOT_FOUND,
            "Kelas tidak ditemukan atau Anda bukan wali kelasnya.",
        )),
    }
}

// ---------- Paket A: ekstrakurikuler, prestasi, kokurikuler, PKL, keputusan ----------

async fn pastikan_wali_siswa(
    user: &User,
    kelas_id: u64,
    siswa_id: u64,
) -> laravel::Result<Result<Kelas, (StatusCode, Json<Value>)>> {
    let Some(kelas) = kelas_walian(user, kelas_id).await? else {
        return Ok(Err(pesan(
            StatusCode::NOT_FOUND,
            "Kelas tidak ditemukan atau Anda bukan wali kelasnya.",
        )));
    };
    if !siswa_aktif(kelas.id).await?.iter().any(|s| s.id == siswa_id) {
        return Ok(Err(pesan(
            StatusCode::NOT_FOUND,
            "Siswa tidak ditemukan di kelas ini.",
        )));
    }
    Ok(Ok(kelas))
}

pub async fn ekstrakurikuler_get(
    Authenticated(user): Authenticated<User>,
    Params((id, siswa_id)): Params<(u64, u64)>,
    request: Request,
) -> Hasil {
    let kelas = match pastikan_wali_siswa(&user, id, siswa_id).await? {
        Ok(k) => k,
        Err(e) => return Ok(e),
    };
    let semester = match semester_dari(&request) {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };
    let rows = Ekstrakurikuler::query()
        .filter(
            Ekstrakurikuler::kelas_id.eq(kelas.id)
                & Ekstrakurikuler::siswa_id.eq(siswa_id)
                & Ekstrakurikuler::semester.eq(semester),
        )
        .get()
        .await?;
    Ok(ok(json!({ "items": rows.iter().map(|r| json!({
        "kegiatan": r.kegiatan, "predikat": r.predikat, "keterangan": r.keterangan,
    })).collect::<Vec<_>>() })))
}

#[laravel::input]
pub struct EkskulItem {
    pub kegiatan: Option<String>,
    pub predikat: Option<String>,
    pub keterangan: Option<String>,
}

#[laravel::input]
pub struct EkskulBody {
    pub items: Vec<EkskulItem>,
}

pub async fn ekstrakurikuler_put(
    Authenticated(user): Authenticated<User>,
    Params((id, siswa_id)): Params<(u64, u64)>,
    request: Request,
) -> Hasil {
    let kelas = match pastikan_wali_siswa(&user, id, siswa_id).await? {
        Ok(k) => k,
        Err(e) => return Ok(e),
    };
    let semester = match semester_dari(&request) {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };
    let body: EkskulBody = request.json()?;
    for row in Ekstrakurikuler::query()
        .filter(
            Ekstrakurikuler::kelas_id.eq(kelas.id)
                & Ekstrakurikuler::siswa_id.eq(siswa_id)
                & Ekstrakurikuler::semester.eq(semester.clone()),
        )
        .get()
        .await?
    {
        row.delete().await?;
    }
    for item in &body.items {
        let Some(kegiatan) = item.kegiatan.clone().filter(|s| !s.trim().is_empty()) else {
            continue;
        };
        create!(Ekstrakurikuler {
            kelas_id: kelas.id,
            siswa_id,
            semester: semester.clone(),
            kegiatan,
            predikat: item.predikat.clone(),
            keterangan: item.keterangan.clone(),
        })
        .await?;
    }
    Ok(pesan(StatusCode::OK, "Ekstrakurikuler disimpan."))
}

pub async fn prestasi_get(
    Authenticated(user): Authenticated<User>,
    Params((id, siswa_id)): Params<(u64, u64)>,
    request: Request,
) -> Hasil {
    let kelas = match pastikan_wali_siswa(&user, id, siswa_id).await? {
        Ok(k) => k,
        Err(e) => return Ok(e),
    };
    let semester = match semester_dari(&request) {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };
    let rows = Prestasi::query()
        .filter(
            Prestasi::kelas_id.eq(kelas.id)
                & Prestasi::siswa_id.eq(siswa_id)
                & Prestasi::semester.eq(semester),
        )
        .get()
        .await?;
    Ok(ok(json!({ "items": rows.iter().map(|r| json!({
        "nama_prestasi": r.nama_prestasi, "tingkat": r.tingkat, "keterangan": r.keterangan,
    })).collect::<Vec<_>>() })))
}

#[laravel::input]
pub struct PrestasiItem {
    pub nama_prestasi: Option<String>,
    pub tingkat: Option<String>,
    pub keterangan: Option<String>,
}

#[laravel::input]
pub struct PrestasiBody {
    pub items: Vec<PrestasiItem>,
}

pub async fn prestasi_put(
    Authenticated(user): Authenticated<User>,
    Params((id, siswa_id)): Params<(u64, u64)>,
    request: Request,
) -> Hasil {
    let kelas = match pastikan_wali_siswa(&user, id, siswa_id).await? {
        Ok(k) => k,
        Err(e) => return Ok(e),
    };
    let semester = match semester_dari(&request) {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };
    let body: PrestasiBody = request.json()?;
    for row in Prestasi::query()
        .filter(
            Prestasi::kelas_id.eq(kelas.id)
                & Prestasi::siswa_id.eq(siswa_id)
                & Prestasi::semester.eq(semester.clone()),
        )
        .get()
        .await?
    {
        row.delete().await?;
    }
    for item in &body.items {
        let Some(nama) = item.nama_prestasi.clone().filter(|s| !s.trim().is_empty()) else {
            continue;
        };
        create!(Prestasi {
            kelas_id: kelas.id,
            siswa_id,
            semester: semester.clone(),
            nama_prestasi: nama,
            tingkat: item.tingkat.clone(),
            keterangan: item.keterangan.clone(),
        })
        .await?;
    }
    Ok(pesan(StatusCode::OK, "Prestasi disimpan."))
}

pub async fn kokurikuler_get(
    Authenticated(user): Authenticated<User>,
    Params((id, siswa_id)): Params<(u64, u64)>,
    request: Request,
) -> Hasil {
    let kelas = match pastikan_wali_siswa(&user, id, siswa_id).await? {
        Ok(k) => k,
        Err(e) => return Ok(e),
    };
    let semester = match semester_dari(&request) {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };
    let row = Kokurikuler::query()
        .filter(
            Kokurikuler::kelas_id.eq(kelas.id)
                & Kokurikuler::siswa_id.eq(siswa_id)
                & Kokurikuler::semester.eq(semester),
        )
        .first()
        .await?;
    Ok(ok(json!({
        "siswa_id": siswa_id,
        "deskripsi_html": row.as_ref().and_then(|r| r.deskripsi_html.clone()),
        "deskripsi_plain": row.and_then(|r| r.deskripsi_plain),
    })))
}

#[laravel::input]
pub struct KokurikulerBody {
    pub deskripsi_html: Option<String>,
}

pub async fn kokurikuler_put(
    Authenticated(user): Authenticated<User>,
    Params((id, siswa_id)): Params<(u64, u64)>,
    request: Request,
) -> Hasil {
    let kelas = match pastikan_wali_siswa(&user, id, siswa_id).await? {
        Ok(k) => k,
        Err(e) => return Ok(e),
    };
    let semester = match semester_dari(&request) {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };
    let body: KokurikulerBody = request.json()?;
    let html = sanitasi_html(body.deskripsi_html.as_deref().unwrap_or_default());
    let plain = teks_polosan(&html);
    let ada = Kokurikuler::query()
        .filter(
            Kokurikuler::kelas_id.eq(kelas.id)
                & Kokurikuler::siswa_id.eq(siswa_id)
                & Kokurikuler::semester.eq(semester.clone()),
        )
        .first()
        .await?;
    match ada {
        Some(mut row) => {
            update!(row {
                deskripsi_html: Some(html),
                deskripsi_plain: Some(plain),
            })
            .await?;
        }
        None => {
            create!(Kokurikuler {
                kelas_id: kelas.id,
                siswa_id,
                semester,
                deskripsi_html: Some(html),
                deskripsi_plain: Some(plain),
            })
            .await?;
        }
    }
    Ok(pesan(StatusCode::OK, "Kokurikuler disimpan."))
}

pub async fn pkl_get(
    Authenticated(user): Authenticated<User>,
    Params((id, siswa_id)): Params<(u64, u64)>,
    request: Request,
) -> Hasil {
    let kelas = match pastikan_wali_siswa(&user, id, siswa_id).await? {
        Ok(k) => k,
        Err(e) => return Ok(e),
    };
    let semester = match semester_dari(&request) {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };
    let row = Pkl::query()
        .filter(
            Pkl::kelas_id.eq(kelas.id)
                & Pkl::siswa_id.eq(siswa_id)
                & Pkl::semester.eq(semester),
        )
        .first()
        .await?;
    Ok(ok(json!({ "pkl": row.map(|p| json!({
        "nama_perusahaan": p.nama_perusahaan,
        "alamat": p.alamat,
        "tanggal_mulai": p.tanggal_mulai,
        "tanggal_selesai": p.tanggal_selesai,
        "nilai": p.nilai,
        "keterangan": p.keterangan,
    })) })))
}

#[laravel::input]
pub struct PklBody {
    pub nama_perusahaan: Option<String>,
    pub alamat: Option<String>,
    pub tanggal_mulai: Option<laravel::time::civil::Date>,
    pub tanggal_selesai: Option<laravel::time::civil::Date>,
    pub nilai: Option<f64>,
    pub keterangan: Option<String>,
}

pub async fn pkl_put(
    Authenticated(user): Authenticated<User>,
    Params((id, siswa_id)): Params<(u64, u64)>,
    request: Request,
) -> Hasil {
    let kelas = match pastikan_wali_siswa(&user, id, siswa_id).await? {
        Ok(k) => k,
        Err(e) => return Ok(e),
    };
    let semester = match semester_dari(&request) {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };
    let body: PklBody = request.json()?;
    let Some(nama) = body.nama_perusahaan.clone().filter(|s| !s.trim().is_empty()) else {
        return Ok(err_field_wali("nama_perusahaan", "Nama perusahaan/tempat PKL wajib diisi."));
    };
    if let Some(n) = body.nilai {
        if !(0.0..=100.0).contains(&n) {
            return Ok(err_field_wali("nilai", "Nilai PKL harus antara 0 sampai 100."));
        }
    }
    let ada = Pkl::query()
        .filter(
            Pkl::kelas_id.eq(kelas.id)
                & Pkl::siswa_id.eq(siswa_id)
                & Pkl::semester.eq(semester.clone()),
        )
        .first()
        .await?;
    match ada {
        Some(mut row) => {
            update!(row {
                nama_perusahaan: nama,
                alamat: body.alamat.clone(),
                tanggal_mulai: body.tanggal_mulai,
                tanggal_selesai: body.tanggal_selesai,
                nilai: body.nilai,
                keterangan: body.keterangan.clone(),
            })
            .await?;
        }
        None => {
            create!(Pkl {
                kelas_id: kelas.id,
                siswa_id,
                semester,
                nama_perusahaan: nama,
                alamat: body.alamat.clone(),
                tanggal_mulai: body.tanggal_mulai,
                tanggal_selesai: body.tanggal_selesai,
                nilai: body.nilai,
                keterangan: body.keterangan.clone(),
            })
            .await?;
        }
    }
    Ok(pesan(StatusCode::OK, "Data PKL disimpan."))
}

pub async fn pkl_delete(
    Authenticated(user): Authenticated<User>,
    Params((id, siswa_id)): Params<(u64, u64)>,
    request: Request,
) -> Hasil {
    let kelas = match pastikan_wali_siswa(&user, id, siswa_id).await? {
        Ok(k) => k,
        Err(e) => return Ok(e),
    };
    let semester = match semester_dari(&request) {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };
    if let Some(row) = Pkl::query()
        .filter(
            Pkl::kelas_id.eq(kelas.id)
                & Pkl::siswa_id.eq(siswa_id)
                & Pkl::semester.eq(semester),
        )
        .first()
        .await?
    {
        row.delete().await?;
    }
    Ok(pesan(StatusCode::OK, "Data PKL dihapus."))
}

fn err_field_wali(field: &str, teks: &str) -> (StatusCode, Json<Value>) {
    tidak_valid(json!({ field: [teks] }))
}

pub async fn keputusan_index(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    _request: Request,
) -> Hasil {
    let Some(kelas) = kelas_walian(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Kelas tidak ditemukan atau Anda bukan wali kelasnya."));
    };
    let mut daftar = Vec::new();
    for siswa in siswa_aktif(kelas.id).await? {
        let row = KeputusanKenaikan::query()
            .filter(
                KeputusanKenaikan::kelas_id.eq(kelas.id)
                    & KeputusanKenaikan::siswa_id.eq(siswa.id),
            )
            .first()
            .await?;
        daftar.push(json!({
            "siswa_id": siswa.id,
            "nama": siswa.nama,
            "keputusan": row.as_ref().map(|r| r.keputusan.clone()),
            "keterangan": row.and_then(|r| r.keterangan),
        }));
    }
    Ok(ok(json!({
        "kelas_id": kelas.id,
        "tingkat": kelas.tingkat,
        "siswa": daftar,
    })))
}

#[laravel::input]
pub struct KeputusanBody {
    pub keputusan: Option<String>,
    pub keterangan: Option<String>,
}

pub async fn keputusan_put(
    Authenticated(user): Authenticated<User>,
    Params((id, siswa_id)): Params<(u64, u64)>,
    request: Request,
) -> Hasil {
    let kelas = match pastikan_wali_siswa(&user, id, siswa_id).await? {
        Ok(k) => k,
        Err(e) => return Ok(e),
    };
    let body: KeputusanBody = request.json()?;
    let keputusan = body.keputusan.clone().unwrap_or_default();
    let sah: &[&str] = if kelas.tingkat >= 12 {
        &["lulus", "tidak_lulus"]
    } else {
        &["naik", "tidak_naik"]
    };
    if !sah.contains(&keputusan.as_str()) {
        return Ok(err_field_wali(
            "keputusan",
            if kelas.tingkat >= 12 {
                "Keputusan untuk kelas XII: lulus atau tidak_lulus."
            } else {
                "Keputusan: naik atau tidak_naik."
            },
        ));
    }
    let ada = KeputusanKenaikan::query()
        .filter(
            KeputusanKenaikan::kelas_id.eq(kelas.id)
                & KeputusanKenaikan::siswa_id.eq(siswa_id),
        )
        .first()
        .await?;
    match ada {
        Some(mut row) => {
            update!(row {
                keputusan: keputusan.clone(),
                keterangan: body.keterangan.clone(),
            })
            .await?;
        }
        None => {
            create!(KeputusanKenaikan {
                kelas_id: kelas.id,
                siswa_id,
                tahun_ajaran_id: kelas.tahun_ajaran_id,
                keputusan,
                keterangan: body.keterangan.clone(),
            })
            .await?;
        }
    }
    Ok(pesan(StatusCode::OK, "Keputusan kenaikan disimpan."))
}

// ---------- Riwayat rapor (tahun ajaran/semester lain) ----------

pub async fn riwayat(
    Authenticated(user): Authenticated<User>,
    Params((siswa_id, ta_id, semester)): Params<(u64, u64, String)>,
) -> Hasil {
    let semester = if semester == "genap" { "genap" } else { "ganjil" };
    if Siswa::find(siswa_id).await?.is_none() {
        return Ok(pesan(StatusCode::NOT_FOUND, "Siswa tidak ditemukan."));
    }
    let saya = guru_dari(&user).await?;
    let adalah_admin = crate::http::handlers::cek_admin(&user).await?;
    let mut kelas_tujuan: Option<Kelas> = None;
    for ks in KelasSiswa::query()
        .filter(KelasSiswa::siswa_id.eq(siswa_id))
        .get()
        .await?
    {
        if let Some(k) = Kelas::find(ks.kelas_id).await? {
            if k.tahun_ajaran_id == ta_id {
                kelas_tujuan = Some(k);
                break;
            }
        }
    }
    let Some(kelas) = kelas_tujuan else {
        return Ok(pesan(
            StatusCode::NOT_FOUND,
            "Siswa tidak terdaftar di kelas mana pun pada tahun ajaran tersebut.",
        ));
    };
    let wali_sah = saya.map(|g| g.id) == kelas.wali_kelas_id && kelas.wali_kelas_id.is_some();
    if !adalah_admin && !wali_sah {
        return Ok(pesan(
            StatusCode::NOT_FOUND,
            "Anda bukan wali kelas siswa ini pada tahun ajaran tersebut.",
        ));
    }
    match susun_inti(&kelas, siswa_id, semester).await? {
        Some(data) => Ok(ok(data)),
        None => Ok(pesan(StatusCode::NOT_FOUND, "Siswa tidak ditemukan.")),
    }
}

// ---------- Daftar satu kelas (tabel inline ala RDM) ----------

fn siswa_json(siswa: &Siswa) -> Value {
    json!({
        "siswa_id": siswa.id,
        "nis": siswa.nis,
        "nisn": siswa.nisn,
        "nama": siswa.nama,
        "jenis_kelamin": siswa.jenis_kelamin,
        "tempat_lahir": siswa.tempat_lahir,
        "tanggal_lahir": siswa.tanggal_lahir.map(|t| t.to_string()),
        "agama": siswa.agama,
        "alamat": siswa.alamat,
        "nama_ayah": siswa.nama_ayah,
        "pekerjaan_ayah": siswa.pekerjaan_ayah,
        "nama_ibu": siswa.nama_ibu,
        "pekerjaan_ibu": siswa.pekerjaan_ibu,
        "nama_wali": siswa.nama_wali,
        "pekerjaan_wali": siswa.pekerjaan_wali,
        "telepon_ortu": siswa.telepon_ortu,
        "status_dalam_keluarga": siswa.status_dalam_keluarga,
        "anak_ke": siswa.anak_ke,
        "sekolah_asal": siswa.sekolah_asal,
        "diterima_kelas": siswa.diterima_kelas,
        "diterima_tanggal": siswa.diterima_tanggal.map(|t| t.to_string()),
        "alamat_ortu": siswa.alamat_ortu,
        "alamat_wali": siswa.alamat_wali,
    })
}

pub async fn siswa_index(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> Hasil {
    let Some(kelas) = kelas_walian(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Kelas tidak ditemukan atau Anda bukan wali kelasnya."));
    };
    let mut daftar = Vec::new();
    for siswa in siswa_aktif(kelas.id).await? {
        daftar.push(siswa_json(&siswa));
    }
    Ok(ok(json!({ "siswa": daftar })))
}

/// Isian form Edit Siswa wali kelas. Tanpa `status` dan tanpa kelas:
/// memindah kelas, mengubah status aktif, dan menghapus tetap urusan admin.
#[laravel::input]
pub struct SiswaWaliBody {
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
}

/// Teks form: spasi pinggir dibuang, kosong berarti dikosongkan (null).
fn teks_form(nilai: &Option<String>) -> Option<String> {
    nilai
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
}

fn err_siswa(field: &str, teks: &str) -> (StatusCode, Json<Value>) {
    tidak_valid(json!({ field: [teks] }))
}

/// Wali kelas mengedit data siswa kelasnya sendiri (menu Data Siswa).
/// Kelas lain / bukan wali / siswa di luar kelas ini -> 404.
pub async fn siswa_update(
    Authenticated(user): Authenticated<User>,
    Params((id, siswa_id)): Params<(u64, u64)>,
    request: Request,
) -> Hasil {
    let kelas = match pastikan_wali_siswa(&user, id, siswa_id).await? {
        Ok(k) => k,
        Err(e) => return Ok(e),
    };
    let body: SiswaWaliBody = request.json()?;
    let Some(nama) = teks_form(&body.nama) else {
        return Ok(err_siswa("nama", "Nama siswa wajib diisi."));
    };
    let Some(nis) = teks_form(&body.nis) else {
        return Ok(err_siswa("nis", "NIS siswa wajib diisi."));
    };
    if let Some(lain) = Siswa::first_where(Siswa::nis.eq(nis.clone())).await? {
        if lain.id != siswa_id {
            return Ok(err_siswa("nis", "NIS sudah terdaftar."));
        }
    }
    let nisn = teks_form(&body.nisn);
    if let Some(nisn) = &nisn {
        if let Some(lain) = Siswa::first_where(Siswa::nisn.eq(nisn.clone())).await? {
            if lain.id != siswa_id {
                return Ok(err_siswa("nisn", "NISN sudah terdaftar."));
            }
        }
    }
    let jenis_kelamin = match teks_form(&body.jenis_kelamin).as_deref() {
        None => None,
        Some("L") | Some("Laki-laki") => Some("L".to_string()),
        Some("P") | Some("Perempuan") => Some("P".to_string()),
        Some(_) => {
            return Ok(err_siswa(
                "jenis_kelamin",
                "Jenis kelamin: Laki-laki atau Perempuan.",
            ));
        }
    };
    if let Some(anak_ke) = body.anak_ke {
        if anak_ke < 1 {
            return Ok(err_siswa("anak_ke", "Anak ke minimal 1."));
        }
    }
    let Some(mut siswa) = Siswa::find(siswa_id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Siswa tidak ditemukan di kelas ini."));
    };
    update!(siswa {
        nama: nama.clone(),
        nis,
        nisn,
        jenis_kelamin,
        tempat_lahir: teks_form(&body.tempat_lahir),
        tanggal_lahir: body.tanggal_lahir,
        agama: teks_form(&body.agama),
        alamat: teks_form(&body.alamat),
        nama_ayah: teks_form(&body.nama_ayah),
        pekerjaan_ayah: teks_form(&body.pekerjaan_ayah),
        nama_ibu: teks_form(&body.nama_ibu),
        pekerjaan_ibu: teks_form(&body.pekerjaan_ibu),
        nama_wali: teks_form(&body.nama_wali),
        pekerjaan_wali: teks_form(&body.pekerjaan_wali),
        telepon_ortu: teks_form(&body.telepon_ortu),
        status_dalam_keluarga: teks_form(&body.status_dalam_keluarga),
        anak_ke: body.anak_ke,
        sekolah_asal: teks_form(&body.sekolah_asal),
        diterima_kelas: teks_form(&body.diterima_kelas),
        diterima_tanggal: body.diterima_tanggal,
        alamat_ortu: teks_form(&body.alamat_ortu),
        alamat_wali: teks_form(&body.alamat_wali),
    })
    .await?;
    create!(crate::models::AuditLog {
        user_id: Some(user.id),
        username: user.username.clone().unwrap_or_default(),
        aksi: "siswa.ubah_wali",
        keterangan: Some(format!(
            "kelas_id={}; siswa_id={siswa_id}; nama={nama}",
            kelas.id
        )),
    })
    .await?;
    let siswa = Siswa::find(siswa_id).await?;
    Ok(ok(json!({ "siswa": siswa.as_ref().map(siswa_json) })))
}

pub async fn catatan_index(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> Hasil {
    let Some(kelas) = kelas_walian(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Kelas tidak ditemukan atau Anda bukan wali kelasnya."));
    };
    let semester = match semester_dari(&request) {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };
    let mut daftar = Vec::new();
    for siswa in siswa_aktif(kelas.id).await? {
        let row = CatatanWaliKelas::query()
            .filter(
                CatatanWaliKelas::kelas_id.eq(kelas.id)
                    & CatatanWaliKelas::siswa_id.eq(siswa.id)
                    & CatatanWaliKelas::semester.eq(semester.clone()),
            )
            .first()
            .await?;
        daftar.push(json!({
            "siswa_id": siswa.id,
            "nisn": siswa.nisn,
            "nama": siswa.nama,
            "jenis_kelamin": siswa.jenis_kelamin,
            "catatan_plain": row.and_then(|r| r.catatan_plain),
        }));
    }
    Ok(ok(json!({ "siswa": daftar })))
}

pub async fn kokurikuler_index(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> Hasil {
    let Some(kelas) = kelas_walian(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Kelas tidak ditemukan atau Anda bukan wali kelasnya."));
    };
    let semester = match semester_dari(&request) {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };
    let mut daftar = Vec::new();
    for siswa in siswa_aktif(kelas.id).await? {
        let row = Kokurikuler::query()
            .filter(
                Kokurikuler::kelas_id.eq(kelas.id)
                    & Kokurikuler::siswa_id.eq(siswa.id)
                    & Kokurikuler::semester.eq(semester.clone()),
            )
            .first()
            .await?;
        daftar.push(json!({
            "siswa_id": siswa.id,
            "nisn": siswa.nisn,
            "nama": siswa.nama,
            "jenis_kelamin": siswa.jenis_kelamin,
            "deskripsi_plain": row.and_then(|r| r.deskripsi_plain),
        }));
    }
    Ok(ok(json!({ "siswa": daftar })))
}

pub async fn prestasi_index(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> Hasil {
    let Some(kelas) = kelas_walian(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Kelas tidak ditemukan atau Anda bukan wali kelasnya."));
    };
    let semester = match semester_dari(&request) {
        Ok(s) => s,
        Err(e) => return Ok(e),
    };
    let mut daftar = Vec::new();
    for siswa in siswa_aktif(kelas.id).await? {
        let rows = Prestasi::query()
            .filter(
                Prestasi::kelas_id.eq(kelas.id)
                    & Prestasi::siswa_id.eq(siswa.id)
                    & Prestasi::semester.eq(semester.clone()),
            )
            .get()
            .await?;
        daftar.push(json!({
            "siswa_id": siswa.id,
            "nisn": siswa.nisn,
            "nama": siswa.nama,
            "jenis_kelamin": siswa.jenis_kelamin,
            "items": rows.iter().map(|p| json!({
                "id": p.id,
                "nama_prestasi": p.nama_prestasi,
                "tingkat": p.tingkat,
                "keterangan": p.keterangan,
            })).collect::<Vec<_>>(),
        }));
    }
    Ok(ok(json!({ "siswa": daftar })))
}
