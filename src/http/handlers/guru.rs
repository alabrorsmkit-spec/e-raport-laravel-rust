use laravel::auth::Authenticated;
use laravel::model::{create, update};
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::http::handlers::{Hasil, ok, pesan, tidak_valid};
use crate::models::{
    Guru, GuruMapelKelas, JadwalMengajar, Kelas, KelasSiswa, Mapel, NilaiRapor, NilaiSas,
    NilaiSumatif, Siswa, TpLingkupMateri, User,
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

async fn daftar_tp(gmk_id: u64) -> laravel::Result<Vec<TpLingkupMateri>> {
    let mut rows = TpLingkupMateri::query()
        .filter(TpLingkupMateri::guru_mapel_kelas_id.eq(gmk_id))
        .get()
        .await?;
    rows.sort_by_key(|t| t.urutan);
    Ok(rows)
}

async fn nilai_sumatif_siswa(gmk_id: u64, siswa_id: u64) -> laravel::Result<Vec<NilaiSumatif>> {
    Ok(NilaiSumatif::query()
        .filter(
            NilaiSumatif::guru_mapel_kelas_id.eq(gmk_id) & NilaiSumatif::siswa_id.eq(siswa_id),
        )
        .get()
        .await?)
}

async fn nilai_sas_siswa(gmk_id: u64, siswa_id: u64) -> laravel::Result<Option<f64>> {
    let row = NilaiSas::query()
        .filter(NilaiSas::guru_mapel_kelas_id.eq(gmk_id) & NilaiSas::siswa_id.eq(siswa_id))
        .first()
        .await?;
    Ok(row.map(|r| r.nilai))
}

fn bulat2(x: f64) -> f64 {
    (x * 100.0).round() / 100.0
}

fn hitung_rapor(
    gmk: &GuruMapelKelas,
    sumatif: &[NilaiSumatif],
    sas: Option<f64>,
) -> (Option<f64>, Option<f64>) {
    let rerata = if sumatif.is_empty() {
        None
    } else {
        Some(bulat2(
            sumatif.iter().map(|n| n.nilai).sum::<f64>() / sumatif.len() as f64,
        ))
    };
    let rapor = if gmk.bobot_sas == 0 {
        rerata
    } else if gmk.bobot_sumatif == 0 {
        sas
    } else {
        match (rerata, sas) {
            (Some(r), Some(s)) => Some(bulat2(
                (r * gmk.bobot_sumatif as f64 + s * gmk.bobot_sas as f64)
                    / (gmk.bobot_sumatif + gmk.bobot_sas) as f64,
            )),
            _ => None,
        }
    };
    (rerata, rapor)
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

fn capaian_otomatis(tps: &[TpLingkupMateri], sumatif: &[NilaiSumatif]) -> (String, String) {
    if tps.is_empty() || sumatif.is_empty() {
        return (String::new(), String::new());
    }
    let mut terbaik: Option<(&TpLingkupMateri, f64)> = None;
    let mut terendah: Option<(&TpLingkupMateri, f64)> = None;
    for tp in tps {
        if let Some(n) = sumatif.iter().find(|n| n.tp_id == tp.id) {
            if terbaik.is_none() || n.nilai > terbaik.unwrap().1 {
                terbaik = Some((tp, n.nilai));
            }
            if terendah.is_none() || n.nilai < terendah.unwrap().1 {
                terendah = Some((tp, n.nilai));
            }
        }
    }
    let Some((tp_baik, _)) = terbaik else {
        return (String::new(), String::new());
    };
    let mut kalimat = vec![format!(
        "Menunjukkan penguasaan yang sangat baik pada materi {}.",
        tp_baik.judul
    )];
    if let Some((tp_rendah, nilai_rendah)) = terendah {
        if tp_rendah.id != tp_baik.id && nilai_rendah < tp_rendah.batas_ketercapaian {
            kalimat.push(format!(
                "Perlu bimbingan lebih lanjut pada materi {}.",
                tp_rendah.judul
            ));
        }
    }
    let plain = kalimat.join(" ");
    (format!("<p>{plain}</p>"), plain)
}

async fn alasan_belum_lengkap(
    gmk: &GuruMapelKelas,
    siswa_id: u64,
    tps: &[TpLingkupMateri],
) -> laravel::Result<Option<String>> {
    if tps.is_empty() {
        return Ok(Some("Belum ada TP/Lingkup Materi".to_string()));
    }
    let sumatif = nilai_sumatif_siswa(gmk.id, siswa_id).await?;
    for tp in tps {
        if !sumatif.iter().any(|n| n.tp_id == tp.id) {
            return Ok(Some(format!("TP Ke-{} kosong", tp.urutan)));
        }
    }
    if nilai_sas_siswa(gmk.id, siswa_id).await?.is_none() {
        return Ok(Some("SAS kosong".to_string()));
    }
    Ok(None)
}

async fn status_gmk(gmk: &GuruMapelKelas) -> laravel::Result<String> {
    if gmk.dikirim_pada.is_some() {
        return Ok("terkirim".to_string());
    }
    let tps = daftar_tp(gmk.id).await?;
    for siswa in siswa_aktif(gmk.kelas_id).await? {
        if alasan_belum_lengkap(gmk, siswa.id, &tps).await?.is_some() {
            return Ok("belum_upload".to_string());
        }
    }
    Ok("lengkap_belum_dikirim".to_string())
}

async fn simpan_rapor(gmk: &GuruMapelKelas, siswa_id: u64) -> laravel::Result<NilaiRapor> {
    let sumatif = nilai_sumatif_siswa(gmk.id, siswa_id).await?;
    let sas = nilai_sas_siswa(gmk.id, siswa_id).await?;
    let (rerata, rapor) = hitung_rapor(gmk, &sumatif, sas);
    let tps = daftar_tp(gmk.id).await?;
    let (auto_html, auto_plain) = capaian_otomatis(&tps, &sumatif);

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
                rerata_sumatif: rerata,
                nilai_sas_snapshot: sas,
                nilai_rapor: rapor,
                capaian_html: html,
                capaian_plain: plain,
            })
            .await?;
            Ok(NilaiRapor::find_or_fail(row.id).await?)
        }
        None => Ok(create!(NilaiRapor {
            guru_mapel_kelas_id: gmk.id,
            siswa_id,
            rerata_sumatif: rerata,
            nilai_sas_snapshot: sas,
            nilai_rapor: rapor,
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
            jadwal.push(json!({
                "id": j.id,
                "hari": j.hari,
                "jam_mulai": j.jam_mulai,
                "jam_selesai": j.jam_selesai,
                "ruang": j.ruang,
                "mapel_nama": mapel.map(|m| m.nama),
                "kelas_label": kelas.map(|k| format!("{} {}", k.tingkat, k.nomor_rombel)),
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
        let entri_kelas = json!({
            "id": gmk.id,
            "kelas_id": kelas.id,
            "kelas_label": format!("{} {}", kelas.tingkat, kelas.nomor_rombel),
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
    pub bobot_sumatif: Option<i64>,
    pub bobot_sas: Option<i64>,
}

fn bobot_json(gmk: &GuruMapelKelas) -> Value {
    let total = gmk.bobot_sumatif + gmk.bobot_sas;
    let (ps, pa) = if total > 0 {
        (
            bulat2(gmk.bobot_sumatif as f64 / total as f64 * 100.0),
            bulat2(gmk.bobot_sas as f64 / total as f64 * 100.0),
        )
    } else {
        (0.0, 0.0)
    };
    json!({
        "bobot_sumatif": gmk.bobot_sumatif,
        "bobot_sas": gmk.bobot_sas,
        "persentase_sumatif": ps,
        "persentase_sas": pa,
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
    let bs = body.bobot_sumatif.unwrap_or(gmk.bobot_sumatif);
    let ba = body.bobot_sas.unwrap_or(gmk.bobot_sas);
    if bs < 0 || ba < 0 || bs + ba == 0 {
        return Ok(tidak_valid(json!({
            "bobot": ["Bobot tidak boleh negatif dan total bobot harus lebih dari 0."]
        })));
    }
    update!(gmk { bobot_sumatif: bs, bobot_sas: ba }).await?;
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

// ---------- TP / Lingkup Materi ----------

#[laravel::input]
pub struct TpBody {
    pub judul: Option<String>,
    pub ringkasan_html: Option<String>,
    pub batas_ketercapaian: Option<f64>,
}

fn tp_json(tp: &TpLingkupMateri) -> Value {
    json!({
        "id": tp.id,
        "urutan": tp.urutan,
        "judul": tp.judul,
        "ringkasan_html": tp.ringkasan_html,
        "ringkasan_plain": tp.ringkasan_plain,
        "batas_ketercapaian": tp.batas_ketercapaian,
    })
}

pub async fn tp_index(Authenticated(user): Authenticated<User>, Params(id): Params<u64>) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    let rows = daftar_tp(gmk.id).await?;
    Ok(ok(json!(rows.iter().map(tp_json).collect::<Vec<_>>())))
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
    let Some(judul) = body.judul.clone().filter(|s| !s.trim().is_empty()) else {
        return Ok(tidak_valid(json!({ "judul": ["Judul TP wajib diisi."] })));
    };
    let urutan = daftar_tp(gmk.id)
        .await?
        .iter()
        .map(|t| t.urutan)
        .max()
        .unwrap_or(0)
        + 1;
    let html = body.ringkasan_html.clone().map(|h| sanitasi_html(&h));
    let plain = html.as_deref().map(teks_polosan);
    let tp = create!(TpLingkupMateri {
        guru_mapel_kelas_id: gmk.id,
        urutan,
        judul,
        ringkasan_html: html,
        ringkasan_plain: plain,
        batas_ketercapaian: body.batas_ketercapaian.unwrap_or(75.0),
    })
    .await?;
    Ok((StatusCode::CREATED, Json(json!({ "data": tp_json(&tp) }))))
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
        return Ok(pesan(StatusCode::NOT_FOUND, "TP tidak ditemukan."));
    };
    if tp.guru_mapel_kelas_id != gmk.id {
        return Ok(pesan(StatusCode::NOT_FOUND, "TP tidak ditemukan."));
    }
    let body: TpBody = request.json()?;
    let html = match &body.ringkasan_html {
        Some(h) => Some(sanitasi_html(h)),
        None => tp.ringkasan_html.clone(),
    };
    let plain = html.as_deref().map(teks_polosan);
    update!(tp {
        judul: body.judul.clone().unwrap_or_else(|| tp.judul.clone()),
        ringkasan_html: html,
        ringkasan_plain: plain,
        batas_ketercapaian: body.batas_ketercapaian.unwrap_or(tp.batas_ketercapaian),
    })
    .await?;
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
    if let Some(tolak) = crate::http::handlers::tolak_bila_periode_ditutup().await? {
        return Ok(tolak);
    }
    let Some(tp) = TpLingkupMateri::find(tp_id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "TP tidak ditemukan."));
    };
    if tp.guru_mapel_kelas_id != gmk.id {
        return Ok(pesan(StatusCode::NOT_FOUND, "TP tidak ditemukan."));
    }
    tp.delete().await?;
    Ok(pesan(StatusCode::OK, "TP dihapus."))
}

// ---------- Nilai sumatif & SAS ----------

#[laravel::input]
pub struct EntriSumatif {
    pub siswa_id: Option<u64>,
    pub tp_id: Option<u64>,
    pub nilai: Option<f64>,
}

#[laravel::input]
pub struct SumatifBody {
    pub entri: Vec<EntriSumatif>,
}

#[laravel::input]
pub struct EntriSas {
    pub siswa_id: Option<u64>,
    pub nilai: Option<f64>,
}

#[laravel::input]
pub struct SasBody {
    pub entri: Vec<EntriSas>,
}

pub async fn nilai_sumatif_get(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    let tps = daftar_tp(gmk.id).await?;
    let mut daftar_siswa = Vec::new();
    for siswa in siswa_aktif(gmk.kelas_id).await? {
        let rows = nilai_sumatif_siswa(gmk.id, siswa.id).await?;
        let mut peta = serde_json::Map::new();
        for n in rows {
            peta.insert(n.tp_id.to_string(), json!(n.nilai));
        }
        daftar_siswa.push(json!({
            "siswa_id": siswa.id,
            "nama": siswa.nama,
            "nis": siswa.nis,
            "nilai": peta,
        }));
    }
    Ok(ok(json!({
        "tp": tps.iter().map(tp_json).collect::<Vec<_>>(),
        "siswa": daftar_siswa,
    })))
}

pub async fn nilai_sumatif_put(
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
    let body: SumatifBody = request.json()?;
    let tps = daftar_tp(gmk.id).await?;
    let siswa_sah: Vec<u64> = siswa_aktif(gmk.kelas_id)
        .await?
        .into_iter()
        .map(|s| s.id)
        .collect();
    for e in &body.entri {
        let (Some(siswa_id), Some(tp_id)) = (e.siswa_id, e.tp_id) else {
            return Ok(tidak_valid(json!({ "entri": ["siswa_id dan tp_id wajib diisi."] })));
        };
        if !siswa_sah.contains(&siswa_id) || !tps.iter().any(|t| t.id == tp_id) {
            return Ok(tidak_valid(json!({ "entri": ["Siswa atau TP tidak termasuk pengampu ini."] })));
        }
        if let Some(n) = e.nilai {
            if !(0.0..=100.0).contains(&n) {
                return Ok(tidak_valid(json!({ "nilai": ["Nilai harus antara 0 dan 100."] })));
            }
        }
        let ada = NilaiSumatif::query()
            .filter(
                NilaiSumatif::guru_mapel_kelas_id.eq(gmk.id)
                    & NilaiSumatif::siswa_id.eq(siswa_id)
                    & NilaiSumatif::tp_id.eq(tp_id),
            )
            .first()
            .await?;
        match (ada, e.nilai) {
            (Some(row), Some(n)) => {
                let mut row = row;
                update!(row { nilai: n }).await?;
            }
            (Some(row), None) => {
                row.delete().await?;
            }
            (None, Some(n)) => {
                create!(NilaiSumatif {
                    guru_mapel_kelas_id: gmk.id,
                    siswa_id,
                    tp_id,
                    nilai: n,
                })
                .await?;
            }
            (None, None) => {}
        }
    }
    Ok(pesan(StatusCode::OK, "Nilai sumatif disimpan."))
}

pub async fn nilai_sas_get(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    let mut daftar_siswa = Vec::new();
    for siswa in siswa_aktif(gmk.kelas_id).await? {
        daftar_siswa.push(json!({
            "siswa_id": siswa.id,
            "nama": siswa.nama,
            "nis": siswa.nis,
            "nilai": nilai_sas_siswa(gmk.id, siswa.id).await?,
        }));
    }
    Ok(ok(json!({ "siswa": daftar_siswa })))
}

pub async fn nilai_sas_put(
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
    let body: SasBody = request.json()?;
    let siswa_sah: Vec<u64> = siswa_aktif(gmk.kelas_id)
        .await?
        .into_iter()
        .map(|s| s.id)
        .collect();
    for e in &body.entri {
        let Some(siswa_id) = e.siswa_id else {
            return Ok(tidak_valid(json!({ "entri": ["siswa_id wajib diisi."] })));
        };
        if !siswa_sah.contains(&siswa_id) {
            return Ok(tidak_valid(json!({ "entri": ["Siswa tidak termasuk kelas ini."] })));
        }
        if let Some(n) = e.nilai {
            if !(0.0..=100.0).contains(&n) {
                return Ok(tidak_valid(json!({ "nilai": ["Nilai harus antara 0 dan 100."] })));
            }
        }
        let ada = NilaiSas::query()
            .filter(NilaiSas::guru_mapel_kelas_id.eq(gmk.id) & NilaiSas::siswa_id.eq(siswa_id))
            .first()
            .await?;
        match (ada, e.nilai) {
            (Some(row), Some(n)) => {
                let mut row = row;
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

// ---------- Penilaian, capaian, kirim ----------

pub async fn penilaian_get(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    let tps = daftar_tp(gmk.id).await?;
    let mut daftar = Vec::new();
    for siswa in siswa_aktif(gmk.kelas_id).await? {
        let sumatif = nilai_sumatif_siswa(gmk.id, siswa.id).await?;
        let sas = nilai_sas_siswa(gmk.id, siswa.id).await?;
        let (rerata, rapor) = hitung_rapor(&gmk, &sumatif, sas);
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
                let (h, p) = capaian_otomatis(&tps, &sumatif);
                (Some(h), Some(p), false)
            }
        };
        let alasan = alasan_belum_lengkap(&gmk, siswa.id, &tps).await?;
        daftar.push(json!({
            "siswa_id": siswa.id,
            "nama": siswa.nama,
            "nis": siswa.nis,
            "rerata_sumatif": rerata,
            "nilai_sas": sas,
            "nilai_rapor": rapor,
            "predikat": label_predikat(&gmk, rapor),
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
    let sumatif = nilai_sumatif_siswa(gmk.id, siswa_id).await?;
    let tps = daftar_tp(gmk.id).await?;
    let (html, plain) = capaian_otomatis(&tps, &sumatif);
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
    let tps = daftar_tp(gmk.id).await?;
    let siswa_list = siswa_aktif(gmk.kelas_id).await?;
    let mut belum: Vec<Value> = Vec::new();
    for siswa in &siswa_list {
        if let Some(alasan) = alasan_belum_lengkap(&gmk, siswa.id, &tps).await? {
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
