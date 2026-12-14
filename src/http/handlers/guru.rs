use laravel::auth::Authenticated;
use laravel::model::{create, update};
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::http::handlers::{Hasil, dibuat, ok, pesan, tidak_valid};
use crate::models::{
    Absensi, AuditLog, Guru, GuruMapelKelas, JadwalMengajar, Jurusan, Kelas, KelasSiswa, Mapel,
    MateriPembelajaran, NilaiRapor, NilaiSas, NilaiSumatif, Siswa, TahunAjaran, TpLingkupMateri,
    User,
};

// ---------- Pembantu ----------

async fn profil_guru(user: &User) -> laravel::Result<Option<Guru>> {
    Guru::first_where(Guru::user_id.eq(user.id)).await
}

async fn milik_guru(user: &User, gmk_id: u64) -> laravel::Result<Option<GuruMapelKelas>> {
    let Some(guru) = profil_guru(user).await? else {
        return Ok(None);
    };
    let Some(gmk) = GuruMapelKelas::find(gmk_id).await? else {
        return Ok(None);
    };
    if gmk.guru_id != guru.id {
        return Ok(None);
    }
    Ok(Some(gmk))
}

fn tolak_terkirim(gmk: &GuruMapelKelas) -> Option<(StatusCode, Json<Value>)> {
    if gmk.dikirim_pada.is_some() {
        Some(pesan(
            StatusCode::LOCKED,
            "Nilai sudah dikirim dan terkunci. Batalkan kirim bila perlu diubah.",
        ))
    } else {
        None
    }
}

async fn tolak_terkunci_kelas(
    gmk: &GuruMapelKelas,
) -> laravel::Result<Option<(StatusCode, Json<Value>)>> {
    crate::http::handlers::tolak_bila_kelas_terkunci(gmk.kelas_id, &gmk.semester).await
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

async fn nilai_sumatif_siswa(gmk_id: u64, siswa_id: u64) -> laravel::Result<Vec<NilaiSumatif>> {
    Ok(NilaiSumatif::query()
        .filter(
            NilaiSumatif::guru_mapel_kelas_id.eq(gmk_id) & NilaiSumatif::siswa_id.eq(siswa_id),
        )
        .get()
        .await?)
}

async fn sas_siswa(gmk_id: u64, siswa_id: u64) -> laravel::Result<Option<f64>> {
    let row = NilaiSas::query()
        .filter(NilaiSas::guru_mapel_kelas_id.eq(gmk_id) & NilaiSas::siswa_id.eq(siswa_id))
        .first()
        .await?;
    Ok(row.map(|r| r.nilai))
}

fn bulat2(x: f64) -> f64 {
    (x * 100.0).round() / 100.0
}

/// Nilai tampil bulat tanpa koma: dibulatkan ke bilangan bulat terdekat
/// di sumber perhitungan, supaya UI/cetak/ekspor selalu sama.
fn bulat(x: f64) -> f64 {
    x.round()
}

struct HasilHitung {
    rerata_sumatif: Option<f64>,
    sas: Option<f64>,
    nilai_akhir: Option<f64>,
}

/// Rerata Sumatif = rata-rata nilai sumatif dari semua TP yang terisi.
/// Nilai Rapor = gabungan Rerata Sumatif dan SAS sesuai bobot pengampu;
/// bobot SAS 0 berarti Nilai Rapor = Rerata Sumatif (madrasah tanpa SAS).
async fn hitung(gmk: &GuruMapelKelas, siswa_id: u64) -> laravel::Result<HasilHitung> {
    let daftar = nilai_sumatif_siswa(gmk.id, siswa_id).await?;
    let rerata = if daftar.is_empty() {
        None
    } else {
        Some(bulat(
            daftar.iter().map(|n| n.nilai).sum::<f64>() / daftar.len() as f64,
        ))
    };
    let sas = sas_siswa(gmk.id, siswa_id).await?;
    let nilai_akhir = match rerata {
        None => None,
        Some(r) => {
            if gmk.bobot_sas <= 0 {
                Some(r)
            } else if gmk.bobot_sumatif <= 0 {
                sas.map(bulat)
            } else {
                sas.map(|s| {
                    bulat(
                        (r * gmk.bobot_sumatif as f64 + s * gmk.bobot_sas as f64)
                            / (gmk.bobot_sumatif + gmk.bobot_sas) as f64,
                    )
                })
            }
        }
    };
    Ok(HasilHitung {
        rerata_sumatif: rerata,
        sas,
        nilai_akhir,
    })
}

/// Label ketercapaian ala RDM dari nilai terhadap batas ketercapaian TP:
/// di bawah batas = Belum Tercapai; di atasnya terbagi tiga (Cukup, Baik, Sangat Baik).
fn label_ketercapaian(nilai: f64, batas: f64) -> String {
    if nilai < batas {
        return "Belum Tercapai".to_string();
    }
    let sisa = (100.0 - batas) / 3.0;
    if nilai >= batas + 2.0 * sisa {
        "Sangat Baik".to_string()
    } else if nilai >= batas + sisa {
        "Baik".to_string()
    } else {
        "Cukup".to_string()
    }
}

fn ambang(gmk: &GuruMapelKelas) -> (f64, f64, f64) {
    (
        gmk.predikat_sangat_baik.unwrap_or(90.0),
        gmk.predikat_baik.unwrap_or(80.0),
        gmk.predikat_cukup.unwrap_or(70.0),
    )
}

fn label_predikat(gmk: &GuruMapelKelas, nilai: Option<f64>) -> Option<String> {
    let nilai = bulat(nilai?);
    let (sb, b, c) = ambang(gmk);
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
    bersih = bersih.replace("javascript:", "");
    bersih
}

fn frasa_aspek(gmk: &GuruMapelKelas, nilai: f64, aspek: &str) -> String {
    let (sb, b, c) = ambang(gmk);
    if nilai >= sb {
        format!("Menunjukkan penguasaan yang sangat baik pada aspek {aspek}.")
    } else if nilai >= b {
        format!("Menunjukkan penguasaan yang baik pada aspek {aspek}.")
    } else if nilai >= c {
        format!("Menunjukkan penguasaan yang cukup pada aspek {aspek}.")
    } else {
        format!("Perlu bimbingan lebih lanjut pada aspek {aspek}.")
    }
}

fn capaian_otomatis(gmk: &GuruMapelKelas, hasil: &HasilHitung) -> (String, String) {
    let Some(n) = hasil.nilai_akhir else {
        return (String::new(), String::new());
    };
    let plain = frasa_aspek(gmk, n, "pengetahuan");
    (format!("<p>{plain}</p>"), plain)
}

async fn alasan_belum_lengkap(
    gmk: &GuruMapelKelas,
    siswa_id: u64,
) -> laravel::Result<Option<String>> {
    let hasil = hitung(gmk, siswa_id).await?;
    if hasil.rerata_sumatif.is_none() {
        return Ok(Some(
            "Nilai Sumatif belum terisi — isi TP lalu nilai sumatifnya".to_string(),
        ));
    }
    if gmk.bobot_sas > 0 && hasil.sas.is_none() {
        return Ok(Some("Nilai SAS kosong".to_string()));
    }
    Ok(None)
}

async fn status_gmk(gmk: &GuruMapelKelas) -> laravel::Result<String> {
    if gmk.dikirim_pada.is_some() {
        return Ok("terkirim".to_string());
    }
    for siswa in siswa_aktif(gmk.kelas_id).await? {
        if alasan_belum_lengkap(gmk, siswa.id).await?.is_some() {
            return Ok("belum_upload".to_string());
        }
    }
    Ok("lengkap_belum_dikirim".to_string())
}

async fn simpan_rapor(gmk: &GuruMapelKelas, siswa_id: u64) -> laravel::Result<NilaiRapor> {
    let hasil = hitung(gmk, siswa_id).await?;
    let (auto_html, auto_plain) = capaian_otomatis(gmk, &hasil);

    let ada = NilaiRapor::query()
        .filter(NilaiRapor::guru_mapel_kelas_id.eq(gmk.id) & NilaiRapor::siswa_id.eq(siswa_id))
        .first()
        .await?;

    match ada {
        Some(mut row) => {
            let (html, plain) = if row.capaian_manual {
                (row.capaian_html.clone(), row.capaian_plain.clone())
            } else {
                (Some(auto_html), Some(auto_plain))
            };
            update!(row {
                pengetahuan: hasil.nilai_akhir,
                keterampilan: None,
                rerata_sumatif: hasil.rerata_sumatif,
                nilai_sas_snapshot: hasil.sas,
                nilai_rapor: hasil.nilai_akhir,
                capaian_html: html,
                capaian_plain: plain,
            })
            .await?;
            Ok(NilaiRapor::find_or_fail(row.id).await?)
        }
        None => Ok(create!(NilaiRapor {
            guru_mapel_kelas_id: gmk.id,
            siswa_id,
            pengetahuan: hasil.nilai_akhir,
            keterampilan: None,
            rerata_sumatif: hasil.rerata_sumatif,
            nilai_sas_snapshot: hasil.sas,
            nilai_rapor: hasil.nilai_akhir,
            capaian_html: Some(auto_html),
            capaian_plain: Some(auto_plain),
            capaian_manual: false,
        })
        .await?),
    }
}

fn gmk_json(gmk: &GuruMapelKelas) -> Value {
    json!({
        "id": gmk.id,
        "guru_id": gmk.guru_id,
        "mapel_id": gmk.mapel_id,
        "kelas_id": gmk.kelas_id,
        "semester": gmk.semester,
        "bobot_sumatif": gmk.bobot_sumatif,
        "bobot_sas": gmk.bobot_sas,
        "bobot_tugas": gmk.bobot_tugas,
        "bobot_uh": gmk.bobot_uh,
        "bobot_uts": gmk.bobot_uts,
        "bobot_uas": gmk.bobot_uas,
        "jam_per_minggu": gmk.jam_per_minggu,
        "dikirim_pada": gmk.dikirim_pada,
        "status_validasi": gmk.status_validasi,
        "catatan_validasi": gmk.catatan_validasi,
    })
}

// ---------- Beranda & kelas-anda ----------

pub async fn beranda(Authenticated(user): Authenticated<User>) -> Hasil {
    let Some(guru) = profil_guru(&user).await? else {
        return Ok(pesan(StatusCode::FORBIDDEN, "Akun ini tidak terhubung ke data guru."));
    };
    let semua = GuruMapelKelas::query()
        .filter(GuruMapelKelas::guru_id.eq(guru.id))
        .get()
        .await?;
    let terkirim = semua.iter().filter(|g| g.dikirim_pada.is_some()).count();
    let tervalidasi = semua.iter().filter(|g| g.status_validasi == "diterima").count();

    let mut mapel_ids: Vec<u64> = semua.iter().map(|g| g.mapel_id).collect();
    mapel_ids.sort_unstable();
    mapel_ids.dedup();
    let mut kelas_ids: Vec<u64> = semua.iter().map(|g| g.kelas_id).collect();
    kelas_ids.sort_unstable();
    kelas_ids.dedup();
    let mut total_siswa = 0usize;
    for kelas_id in &kelas_ids {
        total_siswa += siswa_aktif(*kelas_id).await?.len();
    }

    let hari_urutan = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    let mut jadwal: Vec<Value> = Vec::new();
    for gmk in &semua {
        for j in JadwalMengajar::query()
            .filter(JadwalMengajar::guru_mapel_kelas_id.eq(gmk.id))
            .get()
            .await?
        {
            let mapel = Mapel::find(gmk.mapel_id).await?;
            let kelas = Kelas::find(gmk.kelas_id).await?;
            let kelas_label = match &kelas {
                Some(k) => match Jurusan::find(k.jurusan_id).await? {
                    Some(j) => Some(format!("{} {}", k.tingkat, j.nama)),
                    None => Some(format!("{}", k.tingkat)),
                },
                None => None,
            };
            jadwal.push(json!({
                "id": j.id,
                "hari": j.hari,
                "jam_mulai": j.jam_mulai,
                "jam_selesai": j.jam_selesai,
                "ruang": j.ruang,
                "mapel_nama": mapel.map(|m| m.nama),
                "kelas_label": kelas_label,
                "semester": gmk.semester,
            }));
        }
    }
    jadwal.sort_by(|a, b| {
        let urutan = |v: &Value| {
            hari_urutan
                .iter()
                .position(|h| *h == v["hari"].as_str().unwrap_or(""))
                .unwrap_or(9)
        };
        urutan(a)
            .cmp(&urutan(b))
            .then_with(|| a["jam_mulai"].as_str().unwrap_or("").cmp(b["jam_mulai"].as_str().unwrap_or("")))
    });

    Ok(ok(json!({
        "guru": { "id": guru.id, "nama": guru.nama, "nik": guru.nik, "nip": guru.nip, "telepon": guru.telepon, "status_kepegawaian": guru.status_kepegawaian },
        "jumlah_pengampu": semua.len(),
        "jumlah_mapel": mapel_ids.len(),
        "jumlah_kelas": kelas_ids.len(),
        "jumlah_siswa": total_siswa,
        "jumlah_terkirim": terkirim,
        "jumlah_tervalidasi": tervalidasi,
        "jadwal": jadwal,
    })))
}

pub async fn kelas_anda(Authenticated(user): Authenticated<User>, request: Request) -> Hasil {
    let Some(guru) = profil_guru(&user).await? else {
        return Ok(pesan(StatusCode::FORBIDDEN, "Akun ini tidak terhubung ke data guru."));
    };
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

    let mut grup: Vec<Value> = Vec::new();
    for gmk in GuruMapelKelas::query()
        .filter(
            GuruMapelKelas::guru_id.eq(guru.id)
                & GuruMapelKelas::semester.eq(semester.clone()),
        )
        .get()
        .await?
    {
        let Some(kelas) = Kelas::find(gmk.kelas_id).await? else {
            continue;
        };
        if kelas.tahun_ajaran_id != ta_id {
            continue;
        }
        let Some(mapel) = Mapel::find(gmk.mapel_id).await? else {
            continue;
        };
        let status = status_gmk(&gmk).await?;
        let label_status = match status.as_str() {
            "terkirim" => "Terkirim",
            "lengkap_belum_dikirim" => "Lengkap — Belum Dikirim",
            _ => "Belum Upload",
        };
        let kelas_label = match Jurusan::find(kelas.jurusan_id).await? {
            Some(j) => format!("{} {}", kelas.tingkat, j.nama),
            None => format!("{}", kelas.tingkat),
        };
        let jumlah_siswa = siswa_aktif(kelas.id).await?.len();
        let wali_nama = match kelas.wali_kelas_id {
            Some(wid) => Guru::find(wid).await?.map(|g| g.nama),
            None => None,
        };
        let entri_kelas = json!({
            "id": gmk.id,
            "kelas_id": kelas.id,
            "kelas_label": kelas_label,
            "status": status,
            "status_label": label_status,
            "status_validasi": gmk.status_validasi,
            "catatan_validasi": gmk.catatan_validasi,
            "jumlah_siswa": jumlah_siswa,
            "wali_kelas_nama": wali_nama,
            "kurikulum": kelas.kurikulum,
        });
        if let Some(g) = grup.iter_mut().find(|g| g["mapel_id"] == json!(mapel.id)) {
            g["kelas"].as_array_mut().unwrap().push(entri_kelas);
        } else {
            grup.push(json!({
                "mapel_id": mapel.id,
                "mapel_nama": mapel.nama,
                "kelas": [entri_kelas],
            }));
        }
    }
    Ok(ok(json!(grup)))
}

// ---------- Bobot & predikat ----------

#[laravel::input]
pub struct BobotBody {
    pub bobot_sumatif: Option<i64>,
    pub bobot_sas: Option<i64>,
    pub jam_per_minggu: Option<i64>,
}

fn bobot_json(gmk: &GuruMapelKelas) -> Value {
    let total = gmk.bobot_sumatif + gmk.bobot_sas;
    let persen = |b: i64| {
        if total > 0 {
            bulat2(b as f64 / total as f64 * 100.0)
        } else {
            0.0
        }
    };
    json!({
        "bobot_sumatif": gmk.bobot_sumatif,
        "bobot_sas": gmk.bobot_sas,
        "persentase_sumatif": persen(gmk.bobot_sumatif),
        "persentase_sas": persen(gmk.bobot_sas),
        "jam_per_minggu": gmk.jam_per_minggu,
    })
}

pub async fn bobot_get(Authenticated(user): Authenticated<User>, Params(id): Params<u64>) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    Ok(ok(bobot_json(&gmk)))
}

pub async fn bobot_put(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> Hasil {
    let Some(mut gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    if let Some(tolak) = tolak_terkirim(&gmk) {
        return Ok(tolak);
    }
    if let Some(tolak) = tolak_terkunci_kelas(&gmk).await? {
        return Ok(tolak);
    }
    if let Some(tolak) = crate::http::handlers::tolak_bila_periode_ditutup().await? {
        return Ok(tolak);
    }
    let body: BobotBody = request.json()?;
    let bs = body.bobot_sumatif.unwrap_or(gmk.bobot_sumatif);
    let ba = body.bobot_sas.unwrap_or(gmk.bobot_sas);
    if bs < 0 || ba < 0 || bs + ba == 0 {
        return Ok(tidak_valid(json!({
            "bobot": ["Bobot tidak boleh negatif dan total bobot harus lebih dari 0."]
        })));
    }
    let jam = match body.jam_per_minggu {
        Some(j) if j < 0 => {
            return Ok(tidak_valid(json!({
                "jam_per_minggu": ["Jam per minggu tidak boleh negatif."]
            })));
        }
        Some(j) => Some(j),
        None => gmk.jam_per_minggu,
    };
    update!(gmk { bobot_sumatif: bs, bobot_sas: ba, jam_per_minggu: jam }).await?;
    let segar = GuruMapelKelas::find_or_fail(id).await?;
    Ok(ok(bobot_json(&segar)))
}


#[laravel::input]
pub struct PredikatBody {
    pub sangat_baik: Option<f64>,
    pub baik: Option<f64>,
    pub cukup: Option<f64>,
}

fn predikat_json(gmk: &GuruMapelKelas) -> Value {
    let (sb, b, c) = ambang(gmk);
    json!({ "sangat_baik": sb, "baik": b, "cukup": c })
}

pub async fn predikat_get(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    Ok(ok(predikat_json(&gmk)))
}

pub async fn predikat_put(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> Hasil {
    let Some(mut gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    if let Some(tolak) = tolak_terkirim(&gmk) {
        return Ok(tolak);
    }
    if let Some(tolak) = tolak_terkunci_kelas(&gmk).await? {
        return Ok(tolak);
    }
    if let Some(tolak) = crate::http::handlers::tolak_bila_periode_ditutup().await? {
        return Ok(tolak);
    }
    let body: PredikatBody = request.json()?;
    let (sb0, b0, c0) = ambang(&gmk);
    let sb = body.sangat_baik.unwrap_or(sb0);
    let b = body.baik.unwrap_or(b0);
    let c = body.cukup.unwrap_or(c0);
    if !(sb > b && b > c) {
        return Ok(tidak_valid(json!({
            "predikat": ["Ambang predikat harus menurun: Sangat Baik > Baik > Cukup."]
        })));
    }
    update!(gmk {
        predikat_sangat_baik: Some(sb),
        predikat_baik: Some(b),
        predikat_cukup: Some(c),
    })
    .await?;
    let segar = GuruMapelKelas::find_or_fail(id).await?;
    Ok(ok(predikat_json(&segar)))
}

// ---------- Nilai Sumatif (per TP) & SAS ----------

#[laravel::input]
pub struct NilaiBaris {
    pub siswa_id: Option<u64>,
    pub nilai: Option<f64>,
}

#[laravel::input]
pub struct NilaiBody {
    pub baris: Vec<NilaiBaris>,
}

fn nilai_sah(v: Option<f64>) -> bool {
    v.map(|x| (0.0..=100.0).contains(&x)).unwrap_or(true)
}

async fn tp_milik(
    gmk: &GuruMapelKelas,
    tp_id: u64,
) -> laravel::Result<Option<TpLingkupMateri>> {
    let tp = TpLingkupMateri::find(tp_id).await?;
    Ok(tp.filter(|t| t.guru_mapel_kelas_id == gmk.id))
}

fn periksa_baris(
    gmk: &GuruMapelKelas,
    siswa_ids: &[u64],
    body: &NilaiBody,
) -> Option<(StatusCode, Json<Value>)> {
    let _ = gmk;
    for b in &body.baris {
        let Some(siswa_id) = b.siswa_id else {
            return Some(tidak_valid(json!({
                "baris": ["Setiap baris wajib memiliki siswa_id."]
            })));
        };
        if !siswa_ids.contains(&siswa_id) {
            return Some(tidak_valid(json!({
                "baris": ["Ada siswa yang tidak terdaftar di kelas ini."]
            })));
        }
        if !nilai_sah(b.nilai) {
            return Some(tidak_valid(json!({
                "baris": ["Nilai harus berada pada rentang 0-100."]
            })));
        }
    }
    None
}

pub async fn sumatif_get(
    Authenticated(user): Authenticated<User>,
    Params((id, tp_id)): Params<(u64, u64)>,
) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    let Some(tp) = tp_milik(&gmk, tp_id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Tujuan pembelajaran tidak ditemukan."));
    };
    let mut daftar = Vec::new();
    for siswa in siswa_aktif(gmk.kelas_id).await? {
        let row = NilaiSumatif::query()
            .filter(
                NilaiSumatif::guru_mapel_kelas_id.eq(gmk.id)
                    & NilaiSumatif::siswa_id.eq(siswa.id)
                    & NilaiSumatif::tp_id.eq(tp.id),
            )
            .first()
            .await?;
        daftar.push(json!({
            "siswa_id": siswa.id,
            "nis": siswa.nis,
            "nisn": siswa.nisn,
            "nama": siswa.nama,
            "jenis_kelamin": siswa.jenis_kelamin,
            "nilai": row.as_ref().map(|r| r.nilai),
            "ketercapaian": row.as_ref().map(|r| label_ketercapaian(r.nilai, tp.batas_ketercapaian)),
        }));
    }
    Ok(ok(json!({ "tp": tp_json(&tp), "siswa": daftar })))
}

pub async fn sumatif_put(
    Authenticated(user): Authenticated<User>,
    Params((id, tp_id)): Params<(u64, u64)>,
    request: Request,
) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    if let Some(tolak) = tolak_terkirim(&gmk) {
        return Ok(tolak);
    }
    if let Some(tolak) = tolak_terkunci_kelas(&gmk).await? {
        return Ok(tolak);
    }
    if let Some(tolak) = crate::http::handlers::tolak_bila_periode_ditutup().await? {
        return Ok(tolak);
    }
    let Some(tp) = tp_milik(&gmk, tp_id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Tujuan pembelajaran tidak ditemukan."));
    };
    let body: NilaiBody = request.json()?;
    let siswa_ids: Vec<u64> = siswa_aktif(gmk.kelas_id).await?.iter().map(|s| s.id).collect();
    if let Some(tolak) = periksa_baris(&gmk, &siswa_ids, &body) {
        return Ok(tolak);
    }
    for b in &body.baris {
        let siswa_id = b.siswa_id.unwrap_or_default();
        let ada = NilaiSumatif::query()
            .filter(
                NilaiSumatif::guru_mapel_kelas_id.eq(gmk.id)
                    & NilaiSumatif::siswa_id.eq(siswa_id)
                    & NilaiSumatif::tp_id.eq(tp.id),
            )
            .first()
            .await?;
        match (ada, b.nilai) {
            (Some(mut row), Some(n)) => {
                update!(row { nilai: n }).await?;
            }
            (Some(row), None) => {
                row.delete().await?;
            }
            (None, Some(n)) => {
                create!(NilaiSumatif {
                    guru_mapel_kelas_id: gmk.id,
                    siswa_id,
                    tp_id: tp.id,
                    nilai: n,
                })
                .await?;
            }
            (None, None) => {}
        }
    }
    Ok(pesan(StatusCode::OK, "Nilai sumatif disimpan."))
}

pub async fn sas_get(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    let mut daftar = Vec::new();
    for siswa in siswa_aktif(gmk.kelas_id).await? {
        daftar.push(json!({
            "siswa_id": siswa.id,
            "nis": siswa.nis,
            "nisn": siswa.nisn,
            "nama": siswa.nama,
            "jenis_kelamin": siswa.jenis_kelamin,
            "nilai": sas_siswa(gmk.id, siswa.id).await?,
        }));
    }
    Ok(ok(json!({ "siswa": daftar })))
}

pub async fn sas_put(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    if let Some(tolak) = tolak_terkirim(&gmk) {
        return Ok(tolak);
    }
    if let Some(tolak) = tolak_terkunci_kelas(&gmk).await? {
        return Ok(tolak);
    }
    if let Some(tolak) = crate::http::handlers::tolak_bila_periode_ditutup().await? {
        return Ok(tolak);
    }
    let body: NilaiBody = request.json()?;
    let siswa_ids: Vec<u64> = siswa_aktif(gmk.kelas_id).await?.iter().map(|s| s.id).collect();
    if let Some(tolak) = periksa_baris(&gmk, &siswa_ids, &body) {
        return Ok(tolak);
    }
    for b in &body.baris {
        let siswa_id = b.siswa_id.unwrap_or_default();
        let ada = NilaiSas::query()
            .filter(NilaiSas::guru_mapel_kelas_id.eq(gmk.id) & NilaiSas::siswa_id.eq(siswa_id))
            .first()
            .await?;
        match (ada, b.nilai) {
            (Some(mut row), Some(n)) => {
                update!(row { nilai: n }).await?;
            }
            (Some(row), None) => {
                row.delete().await?;
            }
            (None, Some(n)) => {
                create!(NilaiSas {
                    guru_mapel_kelas_id: gmk.id,
                    siswa_id,
                    nilai: n,
                })
                .await?;
            }
            (None, None) => {}
        }
    }
    Ok(pesan(StatusCode::OK, "Nilai SAS disimpan."))
}


// ---------- Absensi harian oleh guru ----------

#[laravel::input]
pub struct AbsensiBaris {
    pub siswa_id: Option<u64>,
    pub status: Option<String>,
}

#[laravel::input]
pub struct AbsensiBody {
    pub baris: Vec<AbsensiBaris>,
}

const ABSENSI_SAH: [&str; 4] = ["hadir", "izin", "sakit", "alpa"];

pub async fn absensi_get(
    Authenticated(user): Authenticated<User>,
    Params((id, tanggal)): Params<(u64, String)>,
) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    let Ok(tgl) = tanggal.parse::<laravel::time::civil::Date>() else {
        return Ok(tidak_valid(json!({
            "tanggal": ["Format tanggal harus YYYY-MM-DD."]
        })));
    };
    let mut daftar = Vec::new();
    for siswa in siswa_aktif(gmk.kelas_id).await? {
        let row = Absensi::query()
            .filter(
                Absensi::guru_mapel_kelas_id.eq(gmk.id)
                    & Absensi::siswa_id.eq(siswa.id)
                    & Absensi::tanggal.eq(tgl),
            )
            .first()
            .await?;
        daftar.push(json!({
            "siswa_id": siswa.id,
            "nama": siswa.nama,
            "nis": siswa.nis,
            "status": row.map(|r| r.status),
        }));
    }
    Ok(ok(json!({ "tanggal": tanggal, "siswa": daftar })))
}

pub async fn absensi_put(
    Authenticated(user): Authenticated<User>,
    Params((id, tanggal)): Params<(u64, String)>,
    request: Request,
) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    if let Some(tolak) = crate::http::handlers::tolak_bila_periode_ditutup().await? {
        return Ok(tolak);
    }
    let Ok(tgl) = tanggal.parse::<laravel::time::civil::Date>() else {
        return Ok(tidak_valid(json!({
            "tanggal": ["Format tanggal harus YYYY-MM-DD."]
        })));
    };
    let body: AbsensiBody = request.json()?;
    let siswa_ids: Vec<u64> = siswa_aktif(gmk.kelas_id).await?.iter().map(|s| s.id).collect();
    for b in &body.baris {
        let (Some(siswa_id), Some(status)) = (b.siswa_id, &b.status) else {
            return Ok(tidak_valid(json!({
                "baris": ["Setiap baris wajib memiliki siswa_id dan status."]
            })));
        };
        if !siswa_ids.contains(&siswa_id) || !ABSENSI_SAH.contains(&status.as_str()) {
            return Ok(tidak_valid(json!({
                "baris": ["Siswa atau status absensi tidak sah."]
            })));
        }
        let ada = Absensi::query()
            .filter(
                Absensi::guru_mapel_kelas_id.eq(gmk.id)
                    & Absensi::siswa_id.eq(siswa_id)
                    & Absensi::tanggal.eq(tgl),
            )
            .first()
            .await?;
        match ada {
            Some(mut row) => {
                update!(row { status: status.clone() }).await?;
            }
            None => {
                create!(Absensi {
                    guru_mapel_kelas_id: gmk.id,
                    siswa_id,
                    tanggal: tgl,
                    status: status.clone(),
                })
                .await?;
            }
        }
    }
    Ok(pesan(StatusCode::OK, "Absensi disimpan."))
}

pub async fn absensi_rekap(
    Authenticated(user): Authenticated<User>,
    Params((id, bulan)): Params<(u64, String)>,
) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    let semua = Absensi::query()
        .filter(Absensi::guru_mapel_kelas_id.eq(gmk.id))
        .get()
        .await?;
    let mut daftar = Vec::new();
    for siswa in siswa_aktif(gmk.kelas_id).await? {
        let mut hadir = 0u32;
        let mut izin = 0u32;
        let mut sakit = 0u32;
        let mut alpa = 0u32;
        for a in semua
            .iter()
            .filter(|a| a.siswa_id == siswa.id && a.tanggal.to_string().starts_with(&bulan))
        {
            match a.status.as_str() {
                "hadir" => hadir += 1,
                "izin" => izin += 1,
                "sakit" => sakit += 1,
                "alpa" => alpa += 1,
                _ => {}
            }
        }
        daftar.push(json!({
            "siswa_id": siswa.id,
            "nama": siswa.nama,
            "hadir": hadir,
            "izin": izin,
            "sakit": sakit,
            "alpa": alpa,
        }));
    }
    Ok(ok(json!({ "bulan": bulan, "siswa": daftar })))
}

// ---------- Penilaian, capaian, kirim ----------

pub async fn penilaian_get(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    let mut daftar = Vec::new();
    for siswa in siswa_aktif(gmk.kelas_id).await? {
        let hasil = hitung(&gmk, siswa.id).await?;
        let tersimpan = NilaiRapor::query()
            .filter(NilaiRapor::guru_mapel_kelas_id.eq(gmk.id) & NilaiRapor::siswa_id.eq(siswa.id))
            .first()
            .await?;
        let (c_html, c_plain, c_manual) = match &tersimpan {
            Some(r) if r.capaian_manual => (
                r.capaian_html.clone(),
                r.capaian_plain.clone(),
                true,
            ),
            _ => {
                let (h, p) = capaian_otomatis(&gmk, &hasil);
                (Some(h), Some(p), false)
            }
        };
        let alasan = alasan_belum_lengkap(&gmk, siswa.id).await?;
        daftar.push(json!({
            "siswa_id": siswa.id,
            "nama": siswa.nama,
            "nis": siswa.nis,
            "nisn": siswa.nisn,
            "rerata_sumatif": hasil.rerata_sumatif,
            "sas": hasil.sas,
            "nilai_rapor": hasil.nilai_akhir,
            "predikat": label_predikat(&gmk, hasil.nilai_akhir),
            "capaian_html": c_html,
            "capaian_plain": c_plain,
            "capaian_manual": c_manual,
            "lengkap": alasan.is_none(),
            "alasan": alasan,
        }));
    }
    let kelas_terkunci =
        crate::http::handlers::kunci_kelas(gmk.kelas_id, &gmk.semester)
            .await?
            .is_some();
    // Rincian kelas untuk tab Beranda pengampu, langsung dari pengampu ini
    // supaya tidak bergantung pada daftar kelas-anda.
    let kelas = Kelas::find(gmk.kelas_id).await?;
    let mapel = Mapel::find(gmk.mapel_id).await?;
    let (kelas_label, kurikulum, wali_kelas_nama, tahun_ajaran_nama) = match &kelas {
        Some(k) => {
            let label = match Jurusan::find(k.jurusan_id).await? {
                Some(j) => format!("{} {}", k.tingkat, j.nama),
                None => format!("{}", k.tingkat),
            };
            let wali = match k.wali_kelas_id {
                Some(wid) => Guru::find(wid).await?.map(|g| g.nama),
                None => None,
            };
            let ta = TahunAjaran::find(k.tahun_ajaran_id).await?.map(|t| t.nama);
            (Some(label), k.kurikulum.clone(), wali, ta)
        }
        None => (None, None, None, None),
    };
    Ok(ok(json!({
        "pengampu": gmk_json(&gmk),
        "info": {
            "mapel_nama": mapel.map(|m| m.nama),
            "kelas_id": gmk.kelas_id,
            "kelas_label": kelas_label,
            "jumlah_siswa": daftar.len(),
            "wali_kelas_nama": wali_kelas_nama,
            "kurikulum": kurikulum,
            "tahun_ajaran_nama": tahun_ajaran_nama,
            "semester": gmk.semester,
        },
        "kelas_terkunci": kelas_terkunci,
        "bobot": bobot_json(&gmk),
        "predikat_ambang": predikat_json(&gmk),
        "siswa": daftar,
    })))
}


#[laravel::input]
pub struct CapaianBody {
    pub capaian_html: Option<String>,
}

pub async fn capaian_put(
    Authenticated(user): Authenticated<User>,
    Params((id, siswa_id)): Params<(u64, u64)>,
    request: Request,
) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    if let Some(tolak) = tolak_terkirim(&gmk) {
        return Ok(tolak);
    }
    if let Some(tolak) = tolak_terkunci_kelas(&gmk).await? {
        return Ok(tolak);
    }
    if let Some(tolak) = crate::http::handlers::tolak_bila_periode_ditutup().await? {
        return Ok(tolak);
    }
    if !siswa_aktif(gmk.kelas_id).await?.iter().any(|s| s.id == siswa_id) {
        return Ok(pesan(StatusCode::NOT_FOUND, "Siswa tidak ditemukan di kelas ini."));
    }
    let body: CapaianBody = request.json()?;
    let html = sanitasi_html(body.capaian_html.as_deref().unwrap_or_default());
    let plain = teks_polosan(&html);
    let mut row = simpan_rapor(&gmk, siswa_id).await?;
    update!(row {
        capaian_html: Some(html),
        capaian_plain: Some(plain),
        capaian_manual: true,
    })
    .await?;
    let segar = NilaiRapor::find_or_fail(row.id).await?;
    Ok(ok(json!({
        "siswa_id": segar.siswa_id,
        "capaian_html": segar.capaian_html,
        "capaian_plain": segar.capaian_plain,
        "capaian_manual": segar.capaian_manual,
    })))
}

#[laravel::input]
pub struct RegenerasiBody {
    pub siswa_id: Option<u64>,
}

pub async fn capaian_regenerasi(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    if let Some(tolak) = tolak_terkirim(&gmk) {
        return Ok(tolak);
    }
    if let Some(tolak) = tolak_terkunci_kelas(&gmk).await? {
        return Ok(tolak);
    }
    if let Some(tolak) = crate::http::handlers::tolak_bila_periode_ditutup().await? {
        return Ok(tolak);
    }
    let body: RegenerasiBody = request.json()?;
    let Some(siswa_id) = body.siswa_id else {
        return Ok(tidak_valid(json!({ "siswa_id": ["siswa_id wajib diisi."] })));
    };
    let mut row = simpan_rapor(&gmk, siswa_id).await?;
    let hasil = hitung(&gmk, siswa_id).await?;
    let (html, plain) = capaian_otomatis(&gmk, &hasil);
    update!(row {
        capaian_html: Some(html),
        capaian_plain: Some(plain),
        capaian_manual: false,
    })
    .await?;
    // Kembalikan capaian terbaru (bentuk yang sama dengan capaian_put) agar
    // frontend dapat langsung memperbarui baris siswa tanpa memuat ulang.
    let segar = NilaiRapor::find_or_fail(row.id).await?;
    Ok(ok(json!({
        "siswa_id": segar.siswa_id,
        "capaian_html": segar.capaian_html,
        "capaian_plain": segar.capaian_plain,
        "capaian_manual": segar.capaian_manual,
    })))
}

pub async fn kirim(Authenticated(user): Authenticated<User>, Params(id): Params<u64>) -> Hasil {
    let Some(mut gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    if gmk.dikirim_pada.is_some() {
        return Ok(pesan(StatusCode::LOCKED, "Nilai sudah dikirim sebelumnya."));
    }
    if let Some(tolak) = tolak_terkunci_kelas(&gmk).await? {
        return Ok(tolak);
    }
    if let Some(tolak) = crate::http::handlers::tolak_bila_periode_ditutup().await? {
        return Ok(tolak);
    }
    let siswa_list = siswa_aktif(gmk.kelas_id).await?;
    let mut belum: Vec<Value> = Vec::new();
    for siswa in &siswa_list {
        if let Some(alasan) = alasan_belum_lengkap(&gmk, siswa.id).await? {
            belum.push(json!({
                "siswa_id": siswa.id,
                "nama": siswa.nama,
                "alasan": alasan,
            }));
        }
    }
    if !belum.is_empty() {
        return Ok(tidak_valid(json!({ "siswa_belum_lengkap": belum })));
    }
    for siswa in &siswa_list {
        simpan_rapor(&gmk, siswa.id).await?;
    }
    update!(gmk {
        dikirim_pada: Some(laravel::now()),
        status_validasi: "menunggu".to_string(),
        catatan_validasi: None,
        divalidasi_pada: None,
    })
    .await?;
    Ok(ok(json!({
        "message": "Nilai berhasil dikirim dan terkunci.",
        "jumlah_siswa": siswa_list.len(),
    })))
}

/// Guru membatalkan kirim pengampunya sendiri. Satu-satunya penahan: kelasnya
/// sudah dikunci wali kelas; sesudah itu pembukaan kembali menjadi
/// kewenangan admin (Buka Kunci).
pub async fn batal_kirim(Authenticated(user): Authenticated<User>, Params(id): Params<u64>) -> Hasil {
    let Some(mut gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    if gmk.dikirim_pada.is_none() {
        return Ok(pesan(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Nilai belum dikirim.",
        ));
    }
    if let Some(tolak) = tolak_terkunci_kelas(&gmk).await? {
        return Ok(tolak);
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
        aksi: "nilai.batal_kirim",
        keterangan: Some(format!("guru_mapel_kelas_id={id}")),
    })
    .await?;
    Ok(ok(json!({
        "message": "Pengiriman nilai dibatalkan. Nilai dapat diubah kembali.",
    })))
}

// ---------- Kelas Saya & Data Siswa (guru) ----------

pub async fn kelas_saya(Authenticated(user): Authenticated<User>, request: Request) -> Hasil {
    let Some(guru) = profil_guru(&user).await? else {
        return Ok(ok(json!([])));
    };
    let ta_id: u64 = request
        .header("x-tahun-ajaran-id")
        .and_then(|v| v.parse().ok())
        .unwrap_or(0);
    let semester = request.header("x-semester").unwrap_or_default().to_string();
    let gmks = GuruMapelKelas::query()
        .filter(GuruMapelKelas::guru_id.eq(guru.id) & GuruMapelKelas::semester.eq(semester))
        .get()
        .await?;
    let mut hasil: Vec<Value> = Vec::new();
    for gmk in &gmks {
        let Some(kelas) = Kelas::find(gmk.kelas_id).await? else {
            continue;
        };
        if kelas.tahun_ajaran_id != ta_id {
            continue;
        }
        let mapel_nama = Mapel::find(gmk.mapel_id).await?.map(|m| m.nama);
        let status = status_gmk(gmk).await?;
        let entri_mapel = json!({
            "gmk_id": gmk.id,
            "mapel_id": gmk.mapel_id,
            "mapel_nama": mapel_nama,
            "status": status,
            "status_validasi": gmk.status_validasi,
        });
        if let Some(pos) = hasil.iter().position(|h| h["kelas_id"].as_u64() == Some(kelas.id)) {
            hasil[pos]["mapel"].as_array_mut().unwrap().push(entri_mapel);
        } else {
            let kelas_label = match Jurusan::find(kelas.jurusan_id).await? {
                Some(j) => format!("{} {}", kelas.tingkat, j.nama),
                None => format!("{}", kelas.tingkat),
            };
            hasil.push(json!({
                "kelas_id": kelas.id,
                "kelas_label": kelas_label,
                "tingkat": kelas.tingkat,
                "jumlah_siswa": siswa_aktif(kelas.id).await?.len(),
                "mapel": [entri_mapel],
            }));
        }
    }
    Ok(ok(json!(hasil)))
}

pub async fn kelas_siswa(
    Authenticated(user): Authenticated<User>,
    Params(kelas_id): Params<u64>,
) -> Hasil {
    let Some(guru) = profil_guru(&user).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Kelas tidak ditemukan."));
    };
    let mengajar = GuruMapelKelas::query()
        .filter(GuruMapelKelas::guru_id.eq(guru.id) & GuruMapelKelas::kelas_id.eq(kelas_id))
        .first()
        .await?;
    if mengajar.is_none() {
        return Ok(pesan(
            StatusCode::NOT_FOUND,
            "Kelas tidak ditemukan atau Anda tidak mengajar di kelas ini.",
        ));
    }
    let siswa = siswa_aktif(kelas_id).await?;
    Ok(ok(json!(
        siswa
            .iter()
            .map(|s| json!({
                "id": s.id,
                "nis": s.nis,
                "nisn": s.nisn,
                "nama": s.nama,
                "jenis_kelamin": s.jenis_kelamin,
                "tempat_lahir": s.tempat_lahir,
                "tanggal_lahir": s.tanggal_lahir.map(|t| t.to_string()),
                "agama": s.agama,
                "alamat": s.alamat,
                "telepon_ortu": s.telepon_ortu,
            }))
            .collect::<Vec<_>>()
    )))
}

// ---------- Tujuan Pembelajaran ----------

fn tp_json(t: &TpLingkupMateri) -> Value {
    json!({
        "id": t.id,
        "judul": t.judul,
        "urutan": t.urutan,
        "ringkasan_html": t.ringkasan_html,
        "ringkasan_plain": t.ringkasan_plain,
        "batas_ketercapaian": t.batas_ketercapaian,
    })
}

pub async fn tp_index(Authenticated(user): Authenticated<User>, Params(id): Params<u64>) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    let mut rows = TpLingkupMateri::query()
        .filter(TpLingkupMateri::guru_mapel_kelas_id.eq(gmk.id))
        .get()
        .await?;
    rows.sort_by_key(|t| t.urutan);
    Ok(ok(json!(rows.iter().map(tp_json).collect::<Vec<_>>())))
}

#[laravel::input]
pub struct TpBody {
    pub judul: Option<String>,
    pub ringkasan_html: Option<String>,
    pub batas_ketercapaian: Option<f64>,
}

pub async fn tp_store(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    if let Some(tolak) = tolak_terkirim(&gmk) {
        return Ok(tolak);
    }
    if let Some(tolak) = tolak_terkunci_kelas(&gmk).await? {
        return Ok(tolak);
    }
    if let Some(tolak) = crate::http::handlers::tolak_bila_periode_ditutup().await? {
        return Ok(tolak);
    }
    let body: TpBody = request.json()?;
    let judul = body.judul.clone().unwrap_or_default();
    if judul.trim().is_empty() {
        return Ok(tidak_valid(json!({ "judul": ["Tujuan pembelajaran wajib diisi."] })));
    }
    let batas = body.batas_ketercapaian.unwrap_or(75.0);
    if !(0.0..=100.0).contains(&batas) {
        return Ok(tidak_valid(json!({
            "batas_ketercapaian": ["Batas ketercapaian harus antara 0 sampai 100."]
        })));
    }
    let (ringkasan_html, ringkasan_plain) = match &body.ringkasan_html {
        Some(h) if !h.trim().is_empty() => {
            let bersih = sanitasi_html(h);
            let polos = teks_polosan(&bersih);
            (Some(bersih), Some(polos))
        }
        _ => (None, None),
    };
    let jumlah = TpLingkupMateri::query()
        .filter(TpLingkupMateri::guru_mapel_kelas_id.eq(gmk.id))
        .get()
        .await?
        .len() as i64;
    let row = create!(TpLingkupMateri {
        guru_mapel_kelas_id: gmk.id,
        urutan: jumlah + 1,
        judul: judul.trim().to_string(),
        ringkasan_html,
        ringkasan_plain,
        batas_ketercapaian: batas,
    })
    .await?;
    Ok(dibuat(tp_json(&row)))
}

pub async fn tp_update(
    Authenticated(user): Authenticated<User>,
    Params((id, tp_id)): Params<(u64, u64)>,
    request: Request,
) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    if let Some(tolak) = tolak_terkirim(&gmk) {
        return Ok(tolak);
    }
    if let Some(tolak) = tolak_terkunci_kelas(&gmk).await? {
        return Ok(tolak);
    }
    if let Some(tolak) = crate::http::handlers::tolak_bila_periode_ditutup().await? {
        return Ok(tolak);
    }
    let Some(mut tp) = TpLingkupMateri::find(tp_id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Tujuan pembelajaran tidak ditemukan."));
    };
    if tp.guru_mapel_kelas_id != gmk.id {
        return Ok(pesan(StatusCode::NOT_FOUND, "Tujuan pembelajaran tidak ditemukan."));
    }
    let body: TpBody = request.json()?;
    if let Some(judul) = &body.judul {
        if judul.trim().is_empty() {
            return Ok(tidak_valid(json!({ "judul": ["Tujuan pembelajaran wajib diisi."] })));
        }
    }
    if let Some(batas) = body.batas_ketercapaian {
        if !(0.0..=100.0).contains(&batas) {
            return Ok(tidak_valid(json!({
                "batas_ketercapaian": ["Batas ketercapaian harus antara 0 sampai 100."]
            })));
        }
    }
    let judul_baru = body
        .judul
        .as_ref()
        .map(|j| j.trim().to_string())
        .unwrap_or_else(|| tp.judul.clone());
    let (ringkasan_html, ringkasan_plain) = match &body.ringkasan_html {
        Some(h) => {
            let bersih = sanitasi_html(h);
            let polos = teks_polosan(&bersih);
            (Some(bersih), Some(polos))
        }
        None => (tp.ringkasan_html.clone(), tp.ringkasan_plain.clone()),
    };
    let batas_baru = body.batas_ketercapaian.unwrap_or(tp.batas_ketercapaian);
    update!(tp {
        judul: judul_baru,
        ringkasan_html,
        ringkasan_plain,
        batas_ketercapaian: batas_baru,
    })
    .await?;
    // Kembalikan TP terbaru (sama seperti tp_store) agar frontend dapat
    // langsung menyinkronkan state tanpa memuat ulang daftar TP & nilai.
    let segar = TpLingkupMateri::find_or_fail(tp_id).await?;
    Ok(ok(tp_json(&segar)))
}

pub async fn tp_destroy(
    Authenticated(user): Authenticated<User>,
    Params((id, tp_id)): Params<(u64, u64)>,
) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    if let Some(tolak) = tolak_terkirim(&gmk) {
        return Ok(tolak);
    }
    if let Some(tolak) = tolak_terkunci_kelas(&gmk).await? {
        return Ok(tolak);
    }
    if let Some(tolak) = crate::http::handlers::tolak_bila_periode_ditutup().await? {
        return Ok(tolak);
    }
    let Some(tp) = TpLingkupMateri::find(tp_id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Tujuan pembelajaran tidak ditemukan."));
    };
    if tp.guru_mapel_kelas_id != gmk.id {
        return Ok(pesan(StatusCode::NOT_FOUND, "Tujuan pembelajaran tidak ditemukan."));
    }
    tp.delete().await?;
    Ok(pesan(StatusCode::OK, "Tujuan pembelajaran dihapus."))
}


// ---------- Materi Pembelajaran ----------

fn materi_json(m: &MateriPembelajaran) -> Value {
    json!({
        "id": m.id,
        "judul": m.judul,
        "deskripsi": m.deskripsi,
        "tautan": m.tautan,
    })
}

pub async fn materi_index(Authenticated(user): Authenticated<User>, Params(id): Params<u64>) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    let rows = MateriPembelajaran::query()
        .filter(MateriPembelajaran::guru_mapel_kelas_id.eq(gmk.id))
        .get()
        .await?;
    Ok(ok(json!(rows.iter().map(materi_json).collect::<Vec<_>>())))
}

#[laravel::input]
pub struct MateriBody {
    pub judul: Option<String>,
    pub deskripsi: Option<String>,
    pub tautan: Option<String>,
}

pub async fn materi_store(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    if let Some(tolak) = tolak_terkirim(&gmk) {
        return Ok(tolak);
    }
    if let Some(tolak) = tolak_terkunci_kelas(&gmk).await? {
        return Ok(tolak);
    }
    if let Some(tolak) = crate::http::handlers::tolak_bila_periode_ditutup().await? {
        return Ok(tolak);
    }
    let body: MateriBody = request.json()?;
    let judul = body.judul.clone().unwrap_or_default();
    if judul.trim().is_empty() {
        return Ok(tidak_valid(json!({ "judul": ["Judul materi wajib diisi."] })));
    }
    let row = create!(MateriPembelajaran {
        guru_mapel_kelas_id: gmk.id,
        judul: judul.trim().to_string(),
        deskripsi: body.deskripsi.clone().filter(|s| !s.trim().is_empty()),
        tautan: body.tautan.clone().filter(|s| !s.trim().is_empty()),
    })
    .await?;
    Ok(dibuat(materi_json(&row)))
}

pub async fn materi_update(
    Authenticated(user): Authenticated<User>,
    Params((id, materi_id)): Params<(u64, u64)>,
    request: Request,
) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    if let Some(tolak) = tolak_terkirim(&gmk) {
        return Ok(tolak);
    }
    if let Some(tolak) = tolak_terkunci_kelas(&gmk).await? {
        return Ok(tolak);
    }
    if let Some(tolak) = crate::http::handlers::tolak_bila_periode_ditutup().await? {
        return Ok(tolak);
    }
    let Some(mut materi) = MateriPembelajaran::find(materi_id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Materi tidak ditemukan."));
    };
    if materi.guru_mapel_kelas_id != gmk.id {
        return Ok(pesan(StatusCode::NOT_FOUND, "Materi tidak ditemukan."));
    }
    let body: MateriBody = request.json()?;
    let judul = body.judul.clone().unwrap_or_default();
    if judul.trim().is_empty() {
        return Ok(tidak_valid(json!({ "judul": ["Judul materi wajib diisi."] })));
    }
    update!(materi {
        judul: judul.trim().to_string(),
        deskripsi: body.deskripsi.clone().filter(|s| !s.trim().is_empty()),
        tautan: body.tautan.clone().filter(|s| !s.trim().is_empty()),
    })
    .await?;
    Ok(pesan(StatusCode::OK, "Materi diperbarui."))
}

pub async fn materi_destroy(
    Authenticated(user): Authenticated<User>,
    Params((id, materi_id)): Params<(u64, u64)>,
) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    if let Some(tolak) = tolak_terkirim(&gmk) {
        return Ok(tolak);
    }
    if let Some(tolak) = tolak_terkunci_kelas(&gmk).await? {
        return Ok(tolak);
    }
    if let Some(tolak) = crate::http::handlers::tolak_bila_periode_ditutup().await? {
        return Ok(tolak);
    }
    let Some(materi) = MateriPembelajaran::find(materi_id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Materi tidak ditemukan."));
    };
    if materi.guru_mapel_kelas_id != gmk.id {
        return Ok(pesan(StatusCode::NOT_FOUND, "Materi tidak ditemukan."));
    }
    materi.delete().await?;
    Ok(pesan(StatusCode::OK, "Materi dihapus."))
}
