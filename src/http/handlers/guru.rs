use laravel::auth::Authenticated;
use laravel::model::{create, update};
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::http::handlers::{Hasil, dibuat, ok, pesan, tidak_valid};
use crate::models::{
    Absensi, Guru, GuruMapelKelas, JadwalMengajar, Jurusan, Kelas, KelasSiswa, Mapel,
    MateriPembelajaran, NilaiKomponen, NilaiRapor, Siswa, TpLingkupMateri, User,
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
            "Nilai sudah dikirim dan terkunci. Minta admin membuka kembali bila perlu diubah.",
        ))
    } else {
        None
    }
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

async fn komponen_siswa(gmk_id: u64, siswa_id: u64) -> laravel::Result<Option<NilaiKomponen>> {
    Ok(NilaiKomponen::query()
        .filter(
            NilaiKomponen::guru_mapel_kelas_id.eq(gmk_id)
                & NilaiKomponen::siswa_id.eq(siswa_id),
        )
        .first()
        .await?)
}

fn bulat2(x: f64) -> f64 {
    (x * 100.0).round() / 100.0
}

struct HasilHitung {
    pengetahuan: Option<f64>,
    keterampilan: Option<f64>,
    nilai_akhir: Option<f64>,
}

/// Pengetahuan = rata-rata berbobot Tugas/UH/UTS/UAS dari komponen yang terisi
/// (bobot komponen yang kosong tidak ikut dihitung; bobot 0 = komponen tidak dipakai).
/// Nilai akhir rapor = rata-rata Pengetahuan dan Keterampilan, hanya bila keduanya ada.
fn hitung_komponen(gmk: &GuruMapelKelas, komp: Option<&NilaiKomponen>) -> HasilHitung {
    let Some(k) = komp else {
        return HasilHitung {
            pengetahuan: None,
            keterampilan: None,
            nilai_akhir: None,
        };
    };
    let mut bobot = [gmk.bobot_tugas, gmk.bobot_uh, gmk.bobot_uts, gmk.bobot_uas];
    if bobot.iter().all(|b| *b == 0) {
        bobot = [1, 1, 1, 1];
    }
    let nilai = [k.tugas, k.uh, k.uts, k.uas];
    let mut total_bobot = 0.0f64;
    let mut total_nilai = 0.0f64;
    for (b, n) in bobot.iter().zip(nilai.iter()) {
        if let Some(v) = n {
            if *b > 0 {
                total_bobot += *b as f64;
                total_nilai += *b as f64 * v;
            }
        }
    }
    let pengetahuan = if total_bobot > 0.0 {
        Some(bulat2(total_nilai / total_bobot))
    } else {
        None
    };
    let nilai_akhir = match (pengetahuan, k.keterampilan) {
        (Some(p), Some(ket)) => Some(bulat2((p + ket) / 2.0)),
        _ => None,
    };
    HasilHitung {
        pengetahuan,
        keterampilan: k.keterampilan,
        nilai_akhir,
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
    let nilai = nilai?;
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
    let mut kalimat = Vec::new();
    if let Some(p) = hasil.pengetahuan {
        kalimat.push(frasa_aspek(gmk, p, "pengetahuan"));
    }
    if let Some(k) = hasil.keterampilan {
        kalimat.push(frasa_aspek(gmk, k, "keterampilan"));
    }
    if kalimat.is_empty() {
        return (String::new(), String::new());
    }
    let plain = kalimat.join(" ");
    (format!("<p>{plain}</p>"), plain)
}

async fn alasan_belum_lengkap(
    gmk: &GuruMapelKelas,
    siswa_id: u64,
) -> laravel::Result<Option<String>> {
    let komp = komponen_siswa(gmk.id, siswa_id).await?;
    let hasil = hitung_komponen(gmk, komp.as_ref());
    if hasil.pengetahuan.is_none() {
        return Ok(Some(
            "Nilai Pengetahuan (Tugas/UH/UTS/UAS) belum terisi".to_string(),
        ));
    }
    if hasil.keterampilan.is_none() {
        return Ok(Some("Nilai Keterampilan kosong".to_string()));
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
    let komp = komponen_siswa(gmk.id, siswa_id).await?;
    let hasil = hitung_komponen(gmk, komp.as_ref());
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
                pengetahuan: hasil.pengetahuan,
                keterampilan: hasil.keterampilan,
                rerata_sumatif: hasil.pengetahuan,
                nilai_sas_snapshot: hasil.keterampilan,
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
            pengetahuan: hasil.pengetahuan,
            keterampilan: hasil.keterampilan,
            rerata_sumatif: hasil.pengetahuan,
            nilai_sas_snapshot: hasil.keterampilan,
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
        "guru": { "id": guru.id, "nama": guru.nama, "nik": guru.nik },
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
        let entri_kelas = json!({
            "id": gmk.id,
            "kelas_id": kelas.id,
            "kelas_label": kelas_label,
            "status": status,
            "status_label": label_status,
            "status_validasi": gmk.status_validasi,
            "catatan_validasi": gmk.catatan_validasi,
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
    pub bobot_tugas: Option<i64>,
    pub bobot_uh: Option<i64>,
    pub bobot_uts: Option<i64>,
    pub bobot_uas: Option<i64>,
}

fn bobot_json(gmk: &GuruMapelKelas) -> Value {
    let total = gmk.bobot_tugas + gmk.bobot_uh + gmk.bobot_uts + gmk.bobot_uas;
    let persen = |b: i64| {
        if total > 0 {
            bulat2(b as f64 / total as f64 * 100.0)
        } else {
            0.0
        }
    };
    json!({
        "bobot_tugas": gmk.bobot_tugas,
        "bobot_uh": gmk.bobot_uh,
        "bobot_uts": gmk.bobot_uts,
        "bobot_uas": gmk.bobot_uas,
        "persentase_tugas": persen(gmk.bobot_tugas),
        "persentase_uh": persen(gmk.bobot_uh),
        "persentase_uts": persen(gmk.bobot_uts),
        "persentase_uas": persen(gmk.bobot_uas),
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
    if let Some(tolak) = crate::http::handlers::tolak_bila_periode_ditutup().await? {
        return Ok(tolak);
    }
    let body: BobotBody = request.json()?;
    let bt = body.bobot_tugas.unwrap_or(gmk.bobot_tugas);
    let bu = body.bobot_uh.unwrap_or(gmk.bobot_uh);
    let buts = body.bobot_uts.unwrap_or(gmk.bobot_uts);
    let buas = body.bobot_uas.unwrap_or(gmk.bobot_uas);
    if bt < 0 || bu < 0 || buts < 0 || buas < 0 || bt + bu + buts + buas == 0 {
        return Ok(tidak_valid(json!({
            "bobot": ["Bobot tidak boleh negatif dan total bobot harus lebih dari 0."]
        })));
    }
    update!(gmk { bobot_tugas: bt, bobot_uh: bu, bobot_uts: buts, bobot_uas: buas }).await?;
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

// ---------- Nilai komponen (Tugas, UH, UTS, UAS, Keterampilan, Sikap) ----------

#[laravel::input]
pub struct KomponenBaris {
    pub siswa_id: Option<u64>,
    pub tugas: Option<f64>,
    pub uh: Option<f64>,
    pub uts: Option<f64>,
    pub uas: Option<f64>,
    pub keterampilan: Option<f64>,
    pub sikap_predikat: Option<String>,
}

#[laravel::input]
pub struct KomponenBody {
    pub baris: Vec<KomponenBaris>,
}

const SIKAP_SAH: [&str; 4] = ["Sangat Baik", "Baik", "Cukup", "Kurang"];

fn nilai_sah(v: Option<f64>) -> bool {
    v.map(|x| (0.0..=100.0).contains(&x)).unwrap_or(true)
}

pub async fn komponen_put(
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
    if let Some(tolak) = crate::http::handlers::tolak_bila_periode_ditutup().await? {
        return Ok(tolak);
    }
    let body: KomponenBody = request.json()?;
    let siswa_ids: Vec<u64> = siswa_aktif(gmk.kelas_id).await?.iter().map(|s| s.id).collect();
    for b in &body.baris {
        let Some(siswa_id) = b.siswa_id else {
            return Ok(tidak_valid(json!({
                "baris": ["Setiap baris wajib memiliki siswa_id."]
            })));
        };
        if !siswa_ids.contains(&siswa_id) {
            return Ok(tidak_valid(json!({
                "baris": ["Ada siswa yang tidak terdaftar di kelas ini."]
            })));
        }
        if !nilai_sah(b.tugas)
            || !nilai_sah(b.uh)
            || !nilai_sah(b.uts)
            || !nilai_sah(b.uas)
            || !nilai_sah(b.keterampilan)
        {
            return Ok(tidak_valid(json!({
                "baris": ["Nilai komponen harus berada pada rentang 0-100."]
            })));
        }
        if let Some(s) = &b.sikap_predikat {
            if !SIKAP_SAH.contains(&s.as_str()) {
                return Ok(tidak_valid(json!({
                    "baris": ["Predikat sikap tidak dikenal."]
                })));
            }
        }
        let ada = NilaiKomponen::query()
            .filter(
                NilaiKomponen::guru_mapel_kelas_id.eq(gmk.id)
                    & NilaiKomponen::siswa_id.eq(siswa_id),
            )
            .first()
            .await?;
        match ada {
            Some(mut row) => {
                update!(row {
                    tugas: b.tugas,
                    uh: b.uh,
                    uts: b.uts,
                    uas: b.uas,
                    keterampilan: b.keterampilan,
                    sikap_predikat: b.sikap_predikat.clone(),
                })
                .await?;
            }
            None => {
                create!(NilaiKomponen {
                    guru_mapel_kelas_id: gmk.id,
                    siswa_id,
                    tugas: b.tugas,
                    uh: b.uh,
                    uts: b.uts,
                    uas: b.uas,
                    keterampilan: b.keterampilan,
                    sikap_predikat: b.sikap_predikat.clone(),
                    sikap_deskripsi: None,
                })
                .await?;
            }
        }
    }
    Ok(pesan(StatusCode::OK, "Nilai komponen disimpan."))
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
        let komp = komponen_siswa(gmk.id, siswa.id).await?;
        let hasil = hitung_komponen(&gmk, komp.as_ref());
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
            "tugas": komp.as_ref().and_then(|k| k.tugas),
            "uh": komp.as_ref().and_then(|k| k.uh),
            "uts": komp.as_ref().and_then(|k| k.uts),
            "uas": komp.as_ref().and_then(|k| k.uas),
            "keterampilan": hasil.keterampilan,
            "sikap_predikat": komp.as_ref().and_then(|k| k.sikap_predikat.clone()),
            "pengetahuan": hasil.pengetahuan,
            "nilai_rapor": hasil.nilai_akhir,
            "predikat": label_predikat(&gmk, hasil.nilai_akhir),
            "capaian_html": c_html,
            "capaian_plain": c_plain,
            "capaian_manual": c_manual,
            "lengkap": alasan.is_none(),
            "alasan": alasan,
        }));
    }
    Ok(ok(json!({
        "pengampu": gmk_json(&gmk),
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
    if let Some(tolak) = crate::http::handlers::tolak_bila_periode_ditutup().await? {
        return Ok(tolak);
    }
    let body: RegenerasiBody = request.json()?;
    let Some(siswa_id) = body.siswa_id else {
        return Ok(tidak_valid(json!({ "siswa_id": ["siswa_id wajib diisi."] })));
    };
    let mut row = simpan_rapor(&gmk, siswa_id).await?;
    let komp = komponen_siswa(gmk.id, siswa_id).await?;
    let hasil = hitung_komponen(&gmk, komp.as_ref());
    let (html, plain) = capaian_otomatis(&gmk, &hasil);
    update!(row {
        capaian_html: Some(html),
        capaian_plain: Some(plain),
        capaian_manual: false,
    })
    .await?;
    Ok(pesan(StatusCode::OK, "Capaian dibuat ulang dari nilai."))
}

pub async fn kirim(Authenticated(user): Authenticated<User>, Params(id): Params<u64>) -> Hasil {
    let Some(mut gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    if gmk.dikirim_pada.is_some() {
        return Ok(pesan(StatusCode::LOCKED, "Nilai sudah dikirim sebelumnya."));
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
        "message": "Nilai berhasil dikirim dan terkunci, menunggu validasi admin.",
        "jumlah_siswa": siswa_list.len(),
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
    json!({ "id": t.id, "judul": t.judul, "urutan": t.urutan })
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
    if let Some(tolak) = crate::http::handlers::tolak_bila_periode_ditutup().await? {
        return Ok(tolak);
    }
    let body: TpBody = request.json()?;
    let judul = body.judul.clone().unwrap_or_default();
    if judul.trim().is_empty() {
        return Ok(tidak_valid(json!({ "judul": ["Tujuan pembelajaran wajib diisi."] })));
    }
    let jumlah = TpLingkupMateri::query()
        .filter(TpLingkupMateri::guru_mapel_kelas_id.eq(gmk.id))
        .get()
        .await?
        .len() as i64;
    let row = create!(TpLingkupMateri {
        guru_mapel_kelas_id: gmk.id,
        urutan: jumlah + 1,
        judul: judul.trim().to_string(),
        ringkasan_html: None,
        ringkasan_plain: None,
        batas_ketercapaian: 75.0,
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
    let judul = body.judul.clone().unwrap_or_default();
    if judul.trim().is_empty() {
        return Ok(tidak_valid(json!({ "judul": ["Tujuan pembelajaran wajib diisi."] })));
    }
    update!(tp {
        judul: judul.trim().to_string(),
    })
    .await?;
    Ok(pesan(StatusCode::OK, "Tujuan pembelajaran diperbarui."))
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
