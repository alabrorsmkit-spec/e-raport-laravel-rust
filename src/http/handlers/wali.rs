use laravel::auth::Authenticated;
use laravel::model::{create, update};
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::http::handlers::{Hasil, ok, pesan, tidak_valid};
use crate::models::{
    CatatanWaliKelas, Guru, GuruMapelKelas, Jurusan, Kehadiran, Kelas, KelasSiswa, Mapel,
    NilaiRapor, Pengaturan, Siswa, TahunAjaran, User,
};

// ---------- Pembantu ----------

fn bulat2(x: f64) -> f64 {
    (x * 100.0).round() / 100.0
}

fn label_predikat(gmk: &GuruMapelKelas, nilai: Option<f64>) -> Option<String> {
    let nilai = nilai?;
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

async fn ringkasan(kelas_id: u64, semester: &str) -> laravel::Result<(usize, usize, bool)> {
    let gmks = pengampu_kelas(kelas_id, semester).await?;
    let total = gmks.len();
    let terkirim = gmks.iter().filter(|g| g.dikirim_pada.is_some()).count();
    Ok((total, terkirim, total == 0 || terkirim < total))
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
        Some(j) => format!("{} {} {}", kelas.tingkat, j.nama, kelas.nomor_rombel),
        None => format!("{} {}", kelas.tingkat, kelas.nomor_rombel),
    })
}

async fn pengaturan(key: &str) -> laravel::Result<Option<String>> {
    let row = Pengaturan::first_where(Pengaturan::key.eq(key.to_string())).await?;
    Ok(row.and_then(|r| r.value))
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
        let (total, terkirim, kunci) = ringkasan(kelas.id, &semester).await?;
        hasil.push(json!({
            "id": kelas.id,
            "label": label_kelas(&kelas).await?,
            "tingkat": kelas.tingkat,
            "nomor_rombel": kelas.nomor_rombel,
            "jumlah_siswa": siswa_aktif(kelas.id).await?.len(),
            "total_mapel": total,
            "mapel_terkirim": terkirim,
            "rapor_cetak_terkunci": kunci,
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
            "dikirim_pada": gmk.dikirim_pada,
        }));
    }
    let (total, terkirim, kunci) = ringkasan(kelas.id, &semester).await?;
    Ok(ok(json!({
        "kelas_id": kelas.id,
        "kelas_label": label_kelas(&kelas).await?,
        "total_mapel": total,
        "mapel_terkirim": terkirim,
        "rapor_cetak_terkunci": kunci,
        "pengampu": daftar,
    })))
}

// ---------- Rekap & peringkat ----------

struct BarisRekap {
    siswa: Siswa,
    per_mapel: serde_json::Map<String, Value>,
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
            let nilai = row.and_then(|r| r.nilai_rapor);
            per_mapel.insert(gmk.mapel_id.to_string(), json!(nilai));
            if let Some(n) = nilai {
                jumlah += n;
                banyak += 1;
            }
        }
        baris.push(BarisRekap {
            siswa,
            per_mapel,
            rata: if banyak > 0 {
                Some(bulat2(jumlah / banyak as f64))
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

pub async fn rekap_json(user: &User, kelas_id: u64, semester: &str) -> laravel::Result<Option<Value>> {
    let Some(kelas) = kelas_walian(user, kelas_id).await? else {
        return Ok(None);
    };
    let gmks = pengampu_kelas(kelas.id, semester).await?;
    let mut daftar_mapel = Vec::new();
    for gmk in &gmks {
        if let Some(mapel) = Mapel::find(gmk.mapel_id).await? {
            daftar_mapel.push(json!({ "mapel_id": mapel.id, "mapel_nama": mapel.nama }));
        }
    }
    let baris = hitung_rekap(kelas.id, semester).await?;
    Ok(Some(json!({
        "kelas_id": kelas.id,
        "kelas_label": label_kelas(&kelas).await?,
        "mapel": daftar_mapel,
        "siswa": baris.iter().map(|b| json!({
            "siswa_id": b.siswa.id,
            "nama": b.siswa.nama,
            "nis": b.siswa.nis,
            "nilai": b.per_mapel,
            "rata_rata": b.rata,
            "peringkat": b.peringkat,
        })).collect::<Vec<_>>(),
    })))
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
        "catatan_plain": row.and_then(|r| r.catatan_plain),
    })))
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
    let (_, _, kunci) = ringkasan(kelas.id, semester).await?;
    if kunci {
        return Ok(RaporHasil::Terkunci);
    }
    let Some(siswa) = Siswa::find(siswa_id).await? else {
        return Ok(RaporHasil::SiswaTidakAda);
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
        let nilai = row.as_ref().and_then(|r| r.nilai_rapor);
        daftar_nilai.push(json!({
            "mapel_id": mapel.id,
            "mapel_nama": mapel.nama,
            "kelompok": mapel.kelompok,
            "urutan_rapor": mapel.urutan_rapor,
            "nilai_rapor": nilai,
            "predikat": label_predikat(gmk, nilai),
            "capaian_plain": row.and_then(|r| r.capaian_plain),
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

    Ok(RaporHasil::Siap(json!({
        "sekolah": {
            "nama": pengaturan("nama_sekolah").await?.unwrap_or_else(|| "SMK IT AL-ABROR".to_string()),
            "alamat": pengaturan("alamat_sekolah").await?,
            "kepala_sekolah": pengaturan("nama_kepala_sekolah").await?,
            "nip_kepala_sekolah": pengaturan("nip_kepala_sekolah").await?,
        },
        "siswa": {
            "id": siswa.id,
            "nama": siswa.nama,
            "nis": siswa.nis,
            "nisn": siswa.nisn,
        },
        "kelas_label": label_kelas(&kelas).await?,
        "fase": if kelas.tingkat == 10 { "E" } else { "F" },
        "tahun_ajaran": ta.map(|t| t.nama),
        "semester": semester,
        "nilai": daftar_nilai,
        "rata_rata": milik.and_then(|b| b.rata),
        "peringkat": milik.and_then(|b| b.peringkat),
        "catatan_wali_kelas": catatan.and_then(|c| c.catatan_plain),
        "kehadiran": {
            "sakit": hadir.as_ref().map(|h| h.sakit).unwrap_or(0),
            "izin": hadir.as_ref().map(|h| h.izin).unwrap_or(0),
            "alpa": hadir.as_ref().map(|h| h.alpa).unwrap_or(0),
        },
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
            "Rapor belum dapat dicetak: masih ada mata pelajaran yang belum dikirim.",
        )),
        RaporHasil::SiswaTidakAda => Ok(pesan(StatusCode::NOT_FOUND, "Siswa tidak ditemukan.")),
        RaporHasil::BukanWali => Ok(pesan(
            StatusCode::NOT_FOUND,
            "Kelas tidak ditemukan atau Anda bukan wali kelasnya.",
        )),
    }
}
