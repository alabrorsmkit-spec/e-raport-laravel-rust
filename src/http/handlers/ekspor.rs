use calamine::{Data, DataType, Reader, Xlsx, open_workbook_from_rs};
use laravel::auth::Authenticated;
use laravel::http::{Download, UploadedFile};
use laravel::model::{create, update};
use laravel::prelude::*;
use rust_xlsxwriter::{Format, Workbook};
use serde_json::{Value, json};
use std::io::Cursor;

use crate::docx::DokumenWord;
use crate::http::handlers::wali::{RaporHasil, rekap_json, susun_rapor};
use crate::http::handlers::{Hasil, ok, pesan};
use crate::models::{
    Guru, GuruMapelKelas, Kelas, KelasSiswa, Mapel, NilaiRapor, NilaiSas, NilaiSumatif, Siswa, User,
    UserRole,
};
use crate::pdf::DokumenPdf;

// ---------- Pembantu umum ----------

fn bulat2(x: f64) -> f64 {
    (x * 100.0).round() / 100.0
}

fn fmt(n: Option<f64>) -> String {
    match n {
        None => "-".to_string(),
        Some(v) => {
            let b = bulat2(v);
            if b.fract() == 0.0 {
                format!("{}", b as i64)
            } else {
                format!("{b}")
            }
        }
    }
}

fn label_predikat(gmk: &GuruMapelKelas, nilai: Option<f64>) -> String {
    let Some(nilai) = nilai else {
        return "-".to_string();
    };
    let sb = gmk.predikat_sangat_baik.unwrap_or(90.0);
    let b = gmk.predikat_baik.unwrap_or(80.0);
    let c = gmk.predikat_cukup.unwrap_or(70.0);
    if nilai >= sb {
        "Sangat Baik"
    } else if nilai >= b {
        "Baik"
    } else if nilai >= c {
        "Cukup"
    } else {
        "Perlu Bimbingan"
    }
    .to_string()
}

fn semester_dari(request: &Request) -> String {
    let s = request.header("x-semester").unwrap_or_default().to_string();
    if s == "genap" {
        "genap".to_string()
    } else {
        "ganjil".to_string()
    }
}

async fn milik_guru(user: &User, gmk_id: u64) -> laravel::Result<Option<GuruMapelKelas>> {
    let Some(guru) = Guru::first_where(Guru::user_id.eq(user.id)).await? else {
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

async fn apakah_admin(user: &User) -> laravel::Result<bool> {
    let peran = UserRole::query()
        .filter(UserRole::user_id.eq(user.id) & UserRole::role.eq("admin".to_string()))
        .first()
        .await?;
    Ok(peran.is_some())
}

async fn siswa_kelas(kelas_id: u64) -> laravel::Result<Vec<Siswa>> {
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

async fn daftar_tp(gmk_id: u64) -> laravel::Result<Vec<crate::models::TpLingkupMateri>> {
    let mut rows = crate::models::TpLingkupMateri::query()
        .filter(crate::models::TpLingkupMateri::guru_mapel_kelas_id.eq(gmk_id))
        .get()
        .await?;
    rows.sort_by_key(|t| t.urutan);
    Ok(rows)
}

async fn sumatif_dari(gmk_id: u64, siswa_id: u64, tp_id: u64) -> laravel::Result<Option<f64>> {
    let row = NilaiSumatif::query()
        .filter(
            NilaiSumatif::guru_mapel_kelas_id.eq(gmk_id)
                & NilaiSumatif::siswa_id.eq(siswa_id)
                & NilaiSumatif::tp_id.eq(tp_id),
        )
        .first()
        .await?;
    Ok(row.map(|r| r.nilai))
}

async fn sas_dari(gmk_id: u64, siswa_id: u64) -> laravel::Result<Option<f64>> {
    let row = NilaiSas::query()
        .filter(NilaiSas::guru_mapel_kelas_id.eq(gmk_id) & NilaiSas::siswa_id.eq(siswa_id))
        .first()
        .await?;
    Ok(row.map(|r| r.nilai))
}

/// (rerata sumatif, SAS, nilai rapor) seorang siswa — cermin mesin penilaian guru.
async fn hitung_siswa(
    gmk: &GuruMapelKelas,
    siswa_id: u64,
) -> laravel::Result<(Option<f64>, Option<f64>, Option<f64>)> {
    let semua = NilaiSumatif::query()
        .filter(
            NilaiSumatif::guru_mapel_kelas_id.eq(gmk.id) & NilaiSumatif::siswa_id.eq(siswa_id),
        )
        .get()
        .await?;
    let rerata = if semua.is_empty() {
        None
    } else {
        Some(bulat2(
            semua.iter().map(|n| n.nilai).sum::<f64>() / semua.len() as f64,
        ))
    };
    let sas = sas_dari(gmk.id, siswa_id).await?;
    let akhir = match rerata {
        None => None,
        Some(r) => {
            if gmk.bobot_sas <= 0 {
                Some(r)
            } else if gmk.bobot_sumatif <= 0 {
                sas
            } else {
                sas.map(|s| {
                    bulat2(
                        (r * gmk.bobot_sumatif as f64 + s * gmk.bobot_sas as f64)
                            / (gmk.bobot_sumatif + gmk.bobot_sas) as f64,
                    )
                })
            }
        }
    };
    Ok((rerata, sas, akhir))
}
async fn label_kelas(kelas_id: u64) -> laravel::Result<String> {
    let Some(kelas) = Kelas::find(kelas_id).await? else {
        return Ok("-".to_string());
    };
    let jurusan = crate::models::Jurusan::find(kelas.jurusan_id).await?;
    Ok(match jurusan {
        Some(j) => format!("{} {}", kelas.tingkat, j.nama),
        None => format!("{}", kelas.tingkat),
    })
}

// ---------- Pembantu Excel ----------

enum Sel {
    Teks(String),
    Angka(f64),
    Kosong,
}

fn buat_xlsx(lembar: &[(&str, Vec<&str>, Vec<Vec<Sel>>)]) -> laravel::Result<Vec<u8>> {
    let mut wb = Workbook::new();
    let tebal = Format::new().set_bold();
    for (nama, header, baris) in lembar {
        let ws = wb.add_worksheet();
        ws.set_name(*nama)
            .map_err(|e| laravel::abort_with(500, format!("Excel: {e}")))?;
        for (j, h) in header.iter().enumerate() {
            ws.write_string(0, j as u16, *h, &tebal)
                .map_err(|e| laravel::abort_with(500, format!("Excel: {e}")))?;
        }
        for (i, b) in baris.iter().enumerate() {
            for (j, sel) in b.iter().enumerate() {
                match sel {
                    Sel::Teks(s) => {
                        ws.write_string((i + 1) as u32, j as u16, s, &Format::default())
                            .map_err(|e| laravel::abort_with(500, format!("Excel: {e}")))?;
                    }
                    Sel::Angka(n) => {
                        ws.write_number((i + 1) as u32, j as u16, *n, &Format::default())
                            .map_err(|e| laravel::abort_with(500, format!("Excel: {e}")))?;
                    }
                    Sel::Kosong => {}
                }
            }
        }
    }
    wb.save_to_buffer()
        .map_err(|e| laravel::abort_with(500, format!("Excel: {e}")))
}

fn sel_teks(sel: &Data) -> String {
    if let Some(s) = sel.get_string() {
        return s.trim().to_string();
    }
    if let Some(i) = sel.get_int() {
        return i.to_string();
    }
    if let Some(f) = sel.get_float() {
        if f.fract() == 0.0 {
            return format!("{}", f as i64);
        }
        return format!("{f}");
    }
    String::new()
}

fn sel_angka(sel: &Data) -> Option<f64> {
    if let Some(f) = sel.get_float() {
        return Some(f);
    }
    if let Some(i) = sel.get_int() {
        return Some(i as f64);
    }
    sel.get_string()
        .and_then(|s| s.trim().replace(',', ".").parse::<f64>().ok())
}

fn tanggal_dari_serial(serial: f64) -> String {
    let z = serial.floor() as i64 + 719_468 - 25_567;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y2 = if m <= 2 { y + 1 } else { y };
    format!("{y2:04}-{m:02}-{d:02}")
}

fn sel_tanggal(sel: &Data) -> Option<String> {
    if let Data::DateTime(dt) = sel {
        return Some(tanggal_dari_serial(dt.as_f64()));
    }
    let teks = sel_teks(sel);
    if teks.len() == 10 && teks.as_bytes().get(4) == Some(&b'-') {
        return Some(teks);
    }
    None
}

#[laravel::input]
#[validate(authenticated)]
pub struct ImporForm {
    pub file: UploadedFile,
}

fn buka_buku(bytes: Vec<u8>) -> laravel::Result<Xlsx<Cursor<Vec<u8>>>> {
    open_workbook_from_rs(Cursor::new(bytes))
        .map_err(|_| laravel::abort_with(422, "Berkas tidak dapat dibaca sebagai Excel."))
}

// ---------- Guru: template, impor, ekspor, daftar nilai PDF ----------

pub async fn guru_template(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
) -> laravel::Result<Download> {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Err(laravel::abort_with(404, "Pengampu tidak ditemukan."));
    };
    let siswa = siswa_kelas(gmk.kelas_id).await?;
    let tps = daftar_tp(gmk.id).await?;
    let mut headers: Vec<String> = vec!["NIS".into(), "Nama".into()];
    for tp in &tps {
        headers.push(format!("TP {}", tp.urutan));
    }
    headers.push("SAS".into());
    let header_refs: Vec<&str> = headers.iter().map(|s| s.as_str()).collect();
    let sel = |v: Option<f64>| match v {
        Some(n) => Sel::Angka(n),
        None => Sel::Kosong,
    };
    let mut baris: Vec<Vec<Sel>> = Vec::new();
    for s in &siswa {
        let mut b = vec![Sel::Teks(s.nis.clone()), Sel::Teks(s.nama.clone())];
        for tp in &tps {
            b.push(sel(sumatif_dari(gmk.id, s.id, tp.id).await?));
        }
        b.push(sel(sas_dari(gmk.id, s.id).await?));
        baris.push(b);
    }
    let bytes = buat_xlsx(&[("Nilai", header_refs, baris)])?;
    Ok(Download::new(format!("template-nilai-{id}.xlsx"), bytes))
}

pub async fn guru_impor(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    Valid(form): Valid<ImporForm>,
) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    if gmk.dikirim_pada.is_some() {
        return Ok(pesan(StatusCode::LOCKED, "Nilai sudah dikirim dan terkunci."));
    }
    if let Some(tolak) =
        crate::http::handlers::tolak_bila_kelas_terkunci(gmk.kelas_id, &gmk.semester).await?
    {
        return Ok(tolak);
    }
    if let Some(tolak) = crate::http::handlers::tolak_bila_periode_ditutup().await? {
        return Ok(tolak);
    }
    let bytes = form.file.bytes().await?;
    let mut buku = match buka_buku(bytes) {
        Ok(b) => b,
        Err(_) => {
            return Ok(pesan(
                StatusCode::UNPROCESSABLE_ENTITY,
                "Berkas tidak dapat dibaca sebagai Excel.",
            ));
        }
    };
    let siswa = siswa_kelas(gmk.kelas_id).await?;
    let tps = daftar_tp(gmk.id).await?;
    let mut terisi = 0usize;
    let mut kesalahan: Vec<String> = Vec::new();

    if let Ok(range) = buku.worksheet_range("Nilai") {
        let semua: Vec<Vec<Data>> = range.rows().map(|r| r.to_vec()).collect();
        for (i, baris) in semua.iter().enumerate().skip(1) {
            let nis = sel_teks(baris.first().unwrap_or(&Data::Empty));
            let Some(s) = siswa.iter().find(|s| s.nis == nis) else {
                if !nis.is_empty() {
                    kesalahan.push(format!("Baris {}: NIS {nis} tidak dikenal.", i + 1));
                }
                continue;
            };
            let ambil = |j: usize| -> Option<f64> { baris.get(j).and_then(sel_angka) };
            let mut nilai_tp: Vec<Option<f64>> = Vec::new();
            let mut sah = true;
            for j in 0..tps.len() {
                let v = ambil(2 + j);
                if let Some(x) = v {
                    if !(0.0..=100.0).contains(&x) {
                        kesalahan.push(format!("Baris {}: nilai di luar 0-100.", i + 1));
                        sah = false;
                    }
                }
                nilai_tp.push(v);
            }
            let v_sas = ambil(2 + tps.len());
            if let Some(x) = v_sas {
                if !(0.0..=100.0).contains(&x) {
                    kesalahan.push(format!("Baris {}: nilai di luar 0-100.", i + 1));
                    sah = false;
                }
            }
            if !sah {
                continue;
            }
            if nilai_tp.iter().all(|v| v.is_none()) && v_sas.is_none() {
                continue;
            }
            for (tp, v) in tps.iter().zip(nilai_tp.iter()) {
                let ada = NilaiSumatif::query()
                    .filter(
                        NilaiSumatif::guru_mapel_kelas_id.eq(gmk.id)
                            & NilaiSumatif::siswa_id.eq(s.id)
                            & NilaiSumatif::tp_id.eq(tp.id),
                    )
                    .first()
                    .await?;
                match (ada, v) {
                    (Some(mut row), Some(n)) => {
                        update!(row { nilai: *n }).await?;
                    }
                    (Some(row), None) => {
                        row.delete().await?;
                    }
                    (None, Some(n)) => {
                        create!(NilaiSumatif {
                            guru_mapel_kelas_id: gmk.id,
                            siswa_id: s.id,
                            tp_id: tp.id,
                            nilai: *n,
                        })
                        .await?;
                    }
                    (None, None) => {}
                }
            }
            let ada_sas = NilaiSas::query()
                .filter(NilaiSas::guru_mapel_kelas_id.eq(gmk.id) & NilaiSas::siswa_id.eq(s.id))
                .first()
                .await?;
            match (ada_sas, v_sas) {
                (Some(mut row), Some(n)) => {
                    update!(row { nilai: n }).await?;
                }
                (Some(row), None) => {
                    row.delete().await?;
                }
                (None, Some(n)) => {
                    create!(NilaiSas {
                        guru_mapel_kelas_id: gmk.id,
                        siswa_id: s.id,
                        nilai: n,
                    })
                    .await?;
                }
                (None, None) => {}
            }
            terisi += 1;
        }
    } else {
        kesalahan.push("Lembar 'Nilai' tidak ditemukan di berkas.".to_string());
    }

    Ok(ok(json!({ "terisi": terisi, "kesalahan": kesalahan })))
}

pub async fn guru_ekspor(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
) -> laravel::Result<Download> {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Err(laravel::abort_with(404, "Pengampu tidak ditemukan."));
    };
    let siswa = siswa_kelas(gmk.kelas_id).await?;
    let tps = daftar_tp(gmk.id).await?;
    let mut headers: Vec<String> = vec!["NIS".into(), "Nama".into()];
    for tp in &tps {
        headers.push(format!("TP {}", tp.urutan));
    }
    headers.extend([
        "Rerata Sumatif".into(),
        "SAS".into(),
        "Nilai Rapor".into(),
        "Predikat".into(),
        "Capaian".into(),
    ]);
    let header_refs: Vec<&str> = headers.iter().map(|s| s.as_str()).collect();
    let sel = |v: Option<f64>| match v {
        Some(n) => Sel::Angka(n),
        None => Sel::Kosong,
    };
    let mut baris: Vec<Vec<Sel>> = Vec::new();
    for s in &siswa {
        let (rerata, sas, rapor) = hitung_siswa(&gmk, s.id).await?;
        let rapor_row = NilaiRapor::query()
            .filter(NilaiRapor::guru_mapel_kelas_id.eq(gmk.id) & NilaiRapor::siswa_id.eq(s.id))
            .first()
            .await?;
        let mut b = vec![Sel::Teks(s.nis.clone()), Sel::Teks(s.nama.clone())];
        for tp in &tps {
            b.push(sel(sumatif_dari(gmk.id, s.id, tp.id).await?));
        }
        b.push(sel(rerata));
        b.push(sel(sas));
        b.push(sel(rapor));
        b.push(Sel::Teks(label_predikat(&gmk, rapor)));
        b.push(Sel::Teks(
            rapor_row.and_then(|r| r.capaian_plain).unwrap_or_default(),
        ));
        baris.push(b);
    }
    let bytes = buat_xlsx(&[("Nilai", header_refs, baris)])?;
    Ok(Download::new(format!("nilai-{id}.xlsx"), bytes))
}

pub async fn guru_daftar_nilai_pdf(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
) -> laravel::Result<Download> {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Err(laravel::abort_with(404, "Pengampu tidak ditemukan."));
    };
    let mapel = Mapel::find(gmk.mapel_id).await?;
    let siswa = siswa_kelas(gmk.kelas_id).await?;

    let kolom: Vec<(&str, f64)> = vec![
        ("No", 24.0),
        ("Nama", 150.0),
        ("Rerata Sumatif", 84.0),
        ("SAS", 56.0),
        ("Nilai Rapor", 70.0),
        ("Predikat", 84.0),
    ];

    let mut baris: Vec<Vec<String>> = Vec::new();
    for (i, s) in siswa.iter().enumerate() {
        let (rerata, sas, rapor) = hitung_siswa(&gmk, s.id).await?;
        baris.push(vec![
            format!("{}", i + 1),
            s.nama.clone(),
            fmt(rerata),
            fmt(sas),
            fmt(rapor),
            label_predikat(&gmk, rapor),
        ]);
    }

    let mut doc = DokumenPdf::baru();
    doc.teks_tengah(48.0, 15.0, true, "DAFTAR NILAI");
    doc.teks_tengah(
        66.0,
        11.0,
        false,
        &format!(
            "{} — Kelas {} — Semester {}",
            mapel.map(|m| m.nama).unwrap_or_default(),
            label_kelas(gmk.kelas_id).await?,
            gmk.semester
        ),
    );
    crate::pdf::tabel(&mut doc, 84.0, 40.0, &kolom, &baris);
    Ok(Download::new(format!("daftar-nilai-{id}.pdf"), doc.selesai()))
}


// ---------- Admin: template, impor, ekspor siswa ----------

const KOLOM_SISWA: [&str; 12] = [
    "NIS", "NISN", "Nama", "Jenis Kelamin", "Tempat Lahir", "Tanggal Lahir", "Agama", "Alamat",
    "Nama Ayah", "Nama Ibu", "Telepon Ortu", "Status",
];

pub async fn admin_siswa_template(
    Authenticated(user): Authenticated<User>,
) -> laravel::Result<Download> {
    if !apakah_admin(&user).await? {
        return Err(laravel::abort_with(403, "Khusus admin."));
    }
    let bytes = buat_xlsx(&[("Siswa", KOLOM_SISWA.to_vec(), Vec::new())])?;
    Ok(Download::new("template-siswa.xlsx", bytes))
}

pub async fn admin_siswa_ekspor(
    Authenticated(user): Authenticated<User>,
) -> laravel::Result<Download> {
    if !apakah_admin(&user).await? {
        return Err(laravel::abort_with(403, "Khusus admin."));
    }
    let mut semua = Siswa::query().get().await?;
    semua.sort_by(|a, b| a.nama.cmp(&b.nama));
    let baris: Vec<Vec<Sel>> = semua
        .iter()
        .map(|s| {
            vec![
                Sel::Teks(s.nis.clone()),
                Sel::Teks(s.nisn.clone().unwrap_or_default()),
                Sel::Teks(s.nama.clone()),
                Sel::Teks(s.jenis_kelamin.clone().unwrap_or_default()),
                Sel::Teks(s.tempat_lahir.clone().unwrap_or_default()),
                Sel::Teks(s.tanggal_lahir.map(|t| t.to_string()).unwrap_or_default()),
                Sel::Teks(s.agama.clone().unwrap_or_default()),
                Sel::Teks(s.alamat.clone().unwrap_or_default()),
                Sel::Teks(s.nama_ayah.clone().unwrap_or_default()),
                Sel::Teks(s.nama_ibu.clone().unwrap_or_default()),
                Sel::Teks(s.telepon_ortu.clone().unwrap_or_default()),
                Sel::Teks(s.status.clone()),
            ]
        })
        .collect();
    let bytes = buat_xlsx(&[("Siswa", KOLOM_SISWA.to_vec(), baris)])?;
    Ok(Download::new("data-siswa.xlsx", bytes))
}

pub async fn admin_siswa_impor(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<ImporForm>,
) -> Hasil {
    if !apakah_admin(&user).await? {
        return Ok(pesan(StatusCode::FORBIDDEN, "Khusus admin."));
    }
    let bytes = form.file.bytes().await?;
    let mut buku = match buka_buku(bytes) {
        Ok(b) => b,
        Err(_) => {
            return Ok(pesan(
                StatusCode::UNPROCESSABLE_ENTITY,
                "Berkas tidak dapat dibaca sebagai Excel.",
            ));
        }
    };
    let range = match buku.worksheet_range("Siswa") {
        Ok(r) => r,
        Err(_) => {
            return Ok(pesan(
                StatusCode::UNPROCESSABLE_ENTITY,
                "Lembar 'Siswa' tidak ditemukan di berkas.",
            ));
        }
    };
    let semua: Vec<Vec<Data>> = range.rows().map(|r| r.to_vec()).collect();
    let mut terisi = 0usize;
    let mut kesalahan: Vec<String> = Vec::new();
    for (i, baris) in semua.iter().enumerate().skip(1) {
        let ambil = |j: usize| sel_teks(baris.get(j).unwrap_or(&Data::Empty));
        let nis = ambil(0);
        let nama = ambil(2);
        if nis.is_empty() && nama.is_empty() {
            continue;
        }
        if nis.is_empty() || nama.is_empty() {
            kesalahan.push(format!("Baris {}: NIS dan Nama wajib diisi.", i + 1));
            continue;
        }
        if Siswa::first_where(Siswa::nis.eq(nis.clone())).await?.is_some() {
            kesalahan.push(format!("Baris {}: NIS {nis} sudah ada, dilewati.", i + 1));
            continue;
        }
        let kosong_none = |s: String| if s.is_empty() { None } else { Some(s) };
        let tanggal = baris.get(5).and_then(sel_tanggal);
        let status_mentah = ambil(11).to_lowercase();
        let status = if ["pindah", "keluar", "lulus"].contains(&status_mentah.as_str()) {
            status_mentah
        } else {
            "aktif".to_string()
        };
        create!(Siswa {
            nama,
            nis,
            nisn: kosong_none(ambil(1)),
            jenis_kelamin: kosong_none(ambil(3)),
            tempat_lahir: kosong_none(ambil(4)),
            tanggal_lahir: tanggal.and_then(|t| t.parse::<laravel::time::civil::Date>().ok()),
            agama: kosong_none(ambil(6)),
            alamat: kosong_none(ambil(7)),
            nama_ayah: kosong_none(ambil(8)),
            pekerjaan_ayah: None,
            nama_ibu: kosong_none(ambil(9)),
            pekerjaan_ibu: None,
            nama_wali: None,
            pekerjaan_wali: None,
            telepon_ortu: kosong_none(ambil(10)),
            status,
        })
        .await?;
        terisi += 1;
    }
    Ok(ok(json!({ "terisi": terisi, "kesalahan": kesalahan })))
}

// ---------- Wali kelas: leger PDF, rapor PDF & DOCX ----------

async fn ambil_rapor(
    user: &User,
    kelas_id: u64,
    siswa_id: u64,
    request: &Request,
) -> laravel::Result<Value> {
    let semester = semester_dari(request);
    match susun_rapor(user, kelas_id, siswa_id, &semester).await? {
        RaporHasil::Siap(data) => Ok(data),
        RaporHasil::Terkunci => Err(laravel::abort_with(
            423,
            "Rapor belum dapat dicetak: nilai belum lengkap, belum divalidasi admin, atau penerbitan belum dibuka.",
        )),
        RaporHasil::SiswaTidakAda => Err(laravel::abort_with(404, "Siswa tidak ditemukan.")),
        RaporHasil::BukanWali => Err(laravel::abort_with(
            404,
            "Kelas tidak ditemukan atau Anda bukan wali kelasnya.",
        )),
    }
}

fn teks_json(v: &Value, kunci: &str) -> String {
    v.get(kunci)
        .map(|x| match x {
            Value::String(s) => s.clone(),
            Value::Null => "-".to_string(),
            lain => lain.to_string(),
        })
        .unwrap_or_else(|| "-".to_string())
}

fn angka_json(v: &Value, kunci: &str) -> Option<f64> {
    v.get(kunci).and_then(|x| x.as_f64())
}

pub async fn wali_leger_pdf(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> laravel::Result<Download> {
    let semester = semester_dari(&request);
    let Some(data) = rekap_json(&user, id, &semester).await? else {
        return Err(laravel::abort_with(
            404,
            "Kelas tidak ditemukan atau Anda bukan wali kelasnya.",
        ));
    };
    Ok(Download::new(
        format!("leger-kelas-{id}.pdf"),
        render_leger(&data, &semester),
    ))
}

fn render_leger(data: &Value, semester: &str) -> Vec<u8> {
    let mapel: Vec<(String, String)> = data["mapel"]
        .as_array()
        .cloned()
        .unwrap_or_default()
        .iter()
        .map(|m| {
            (
                m["mapel_id"].as_u64().unwrap_or(0).to_string(),
                m["mapel_nama"].as_str().unwrap_or("-").to_string(),
            )
        })
        .collect();

    let mut kolom: Vec<(String, f64)> = vec![
        ("No".to_string(), 26.0),
        ("Nama".to_string(), 130.0),
    ];
    for (_, nama) in &mapel {
        kolom.push((nama.clone(), 52.0));
    }
    kolom.push(("Rata2".to_string(), 48.0));
    kolom.push(("Rank".to_string(), 38.0));
    let kolom_ref: Vec<(&str, f64)> = kolom.iter().map(|(j, l)| (j.as_str(), *l)).collect();

    let mut baris: Vec<Vec<String>> = Vec::new();
    if let Some(daftar) = data["siswa"].as_array() {
        for (i, s) in daftar.iter().enumerate() {
            let mut b = vec![format!("{}", i + 1), teks_json(s, "nama")];
            for (mapel_id, _) in &mapel {
                let nilai = s["nilai"].get(mapel_id).and_then(|x| x.as_f64());
                b.push(fmt(nilai));
            }
            b.push(fmt(angka_json(s, "rata_rata")));
            b.push(
                s["peringkat"]
                    .as_i64()
                    .map(|p| p.to_string())
                    .unwrap_or_else(|| "-".to_string()),
            );
            baris.push(b);
        }
    }

    let mut doc = DokumenPdf::baru();
    doc.teks_tengah(48.0, 15.0, true, "LEGER NILAI");
    doc.teks_tengah(
        66.0,
        11.0,
        false,
        &format!("Kelas {} — Semester {}", teks_json(data, "kelas_label"), semester),
    );
    crate::pdf::tabel(&mut doc, 84.0, 30.0, &kolom_ref, &baris);
    doc.selesai()
}

// ---------- Admin: Pengelolaan Rapor (leger, rapor massal, laporan Excel) ----------

pub async fn admin_leger_pdf(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> laravel::Result<Download> {
    if !apakah_admin(&user).await? {
        return Err(laravel::abort_with(403, "Hanya admin."));
    }
    let semester = semester_dari(&request);
    let Some(data) = crate::http::handlers::wali::rekap_json_admin(id, &semester).await? else {
        return Err(laravel::abort_with(404, "Kelas tidak ditemukan."));
    };
    Ok(Download::new(
        format!("leger-kelas-{id}.pdf"),
        render_leger(&data, &semester),
    ))
}

pub async fn admin_rapor_massal_pdf(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> laravel::Result<Download> {
    if !apakah_admin(&user).await? {
        return Err(laravel::abort_with(403, "Hanya admin."));
    }
    let semester = semester_dari(&request);
    let Some(kelas) = Kelas::find(id).await? else {
        return Err(laravel::abort_with(404, "Kelas tidak ditemukan."));
    };
    let anggota = siswa_kelas(id).await?;
    if anggota.is_empty() {
        return Err(laravel::abort_with(404, "Tidak ada siswa aktif di kelas ini."));
    }
    let mut doc = DokumenPdf::baru();
    let mut pertama = true;
    for siswa in &anggota {
        let Some(data) =
            crate::http::handlers::wali::susun_inti(&kelas, siswa.id, &semester).await?
        else {
            continue;
        };
        if !pertama {
            doc.halaman_baru();
        }
        pertama = false;
        gambar_rapor_pdf(&mut doc, &data);
    }
    Ok(Download::new(format!("rapor-massal-kelas-{id}.pdf"), doc.selesai()))
}

pub async fn admin_laporan_xlsx(
    Authenticated(user): Authenticated<User>,
    request: Request,
) -> laravel::Result<Download> {
    if !apakah_admin(&user).await? {
        return Err(laravel::abort_with(403, "Hanya admin."));
    }
    let semester = semester_dari(&request);

    let mut baris_monitoring: Vec<Vec<Sel>> = Vec::new();
    for gmk in GuruMapelKelas::query()
        .order_by(GuruMapelKelas::id.asc())
        .get()
        .await?
    {
        if gmk.semester != semester {
            continue;
        }
        let guru = Guru::find(gmk.guru_id).await?;
        let mapel = Mapel::find(gmk.mapel_id).await?;
        baris_monitoring.push(vec![
            Sel::Teks(guru.map(|g| g.nama).unwrap_or_default()),
            Sel::Teks(mapel.map(|m| m.nama).unwrap_or_default()),
            Sel::Teks(label_kelas(gmk.kelas_id).await?),
            Sel::Teks(gmk.semester.clone()),
            Sel::Teks(
                if gmk.dikirim_pada.is_some() {
                    "Terkirim"
                } else {
                    "Belum Upload"
                }
                .to_string(),
            ),
            Sel::Teks(gmk.status_validasi.clone()),
        ]);
    }

    let mut baris_statistik: Vec<Vec<Sel>> = Vec::new();
    for kelas in Kelas::query()
        .order_by(Kelas::tingkat.asc())
        .order_by(Kelas::id.asc())
        .get()
        .await?
    {
        let siswa = siswa_kelas(kelas.id).await?;
        let mut total = 0.0f64;
        let mut n = 0u32;
        for gmk in GuruMapelKelas::query()
            .filter(
                GuruMapelKelas::kelas_id.eq(kelas.id)
                    & GuruMapelKelas::semester.eq(semester.clone()),
            )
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
        baris_statistik.push(vec![
            Sel::Teks(label_kelas(kelas.id).await?),
            Sel::Angka(siswa.len() as f64),
            match if n > 0 { Some(bulat2(total / n as f64)) } else { None } {
                Some(v) => Sel::Angka(v),
                None => Sel::Kosong,
            },
        ]);
    }

    let bytes = buat_xlsx(&[
        (
            "Monitoring",
            vec!["Guru", "Mata Pelajaran", "Kelas", "Semester", "Status", "Validasi"],
            baris_monitoring,
        ),
        (
            "Statistik Kelas",
            vec!["Kelas", "Jumlah Siswa", "Rata-rata Nilai Rapor"],
            baris_statistik,
        ),
    ])?;
    Ok(Download::new("laporan-statistik.xlsx".to_string(), bytes))
}

fn gambar_rapor_pdf(doc: &mut DokumenPdf, data: &Value) {
    let sekolah = &data["sekolah"];
    let siswa = &data["siswa"];

    doc.teks_tengah(52.0, 16.0, true, &teks_json(sekolah, "nama"));
    doc.teks_tengah(72.0, 13.0, true, "LAPORAN HASIL BELAJAR");
    doc.garis(40.0, 84.0, 555.0, 84.0, 1.2);

    let mut y = 104.0;
    let identitas = [
        ("Nama Siswa", teks_json(siswa, "nama")),
        ("NIS / NISN", format!("{} / {}", teks_json(siswa, "nis"), teks_json(siswa, "nisn"))),
        ("Kelas", teks_json(data, "kelas_label")),
        ("Fase", teks_json(data, "fase")),
        (
            "Tahun Ajaran / Semester",
            format!("{} / {}", teks_json(data, "tahun_ajaran"), teks_json(data, "semester")),
        ),
    ];
    for (label, nilai) in identitas {
        doc.teks(40.0, y, 10.5, true, label);
        doc.teks(190.0, y, 10.5, false, &format!(": {nilai}"));
        y += 16.0;
    }
    y += 6.0;

    let kolom: Vec<(&str, f64)> = vec![
        ("Mata Pelajaran", 130.0),
        ("Nilai", 46.0),
        ("Predikat", 84.0),
        ("Capaian Kompetensi", 255.0),
    ];
    let mut baris: Vec<Vec<String>> = Vec::new();
    if let Some(daftar) = data["nilai"].as_array() {
        for n in daftar {
            baris.push(vec![
                teks_json(n, "mapel_nama"),
                fmt(angka_json(n, "nilai_rapor")),
                teks_json(n, "predikat"),
                teks_json(n, "capaian_plain"),
            ]);
        }
    }
    y = crate::pdf::tabel(doc, y, 40.0, &kolom, &baris);
    y += 10.0;
    doc.teks(
        40.0,
        y,
        10.5,
        false,
        &format!(
            "Rata-rata: {}    Peringkat: {}",
            fmt(angka_json(data, "rata_rata")),
            data["peringkat"].as_i64().map(|p| p.to_string()).unwrap_or_else(|| "-".to_string())
        ),
    );
    y += 22.0;

    // Ekstrakurikuler
    if let Some(daftar) = data["ekstrakurikuler"].as_array() {
        if !daftar.is_empty() {
            doc.teks(40.0, y, 10.5, true, "Ekstrakurikuler");
            y += 6.0;
            let kolom_ekskul: Vec<(&str, f64)> = vec![
                ("Kegiatan", 200.0),
                ("Predikat", 100.0),
                ("Keterangan", 215.0),
            ];
            let baris_ekskul: Vec<Vec<String>> = daftar
                .iter()
                .map(|e| {
                    vec![
                        teks_json(e, "kegiatan"),
                        teks_json(e, "predikat"),
                        teks_json(e, "keterangan"),
                    ]
                })
                .collect();
            y = crate::pdf::tabel(doc, y, 40.0, &kolom_ekskul, &baris_ekskul);
            y += 10.0;
        }
    }

    // Kokurikuler
    let kokurikuler = data["kokurikuler_plain"].as_str().unwrap_or("");
    if !kokurikuler.trim().is_empty() {
        doc.teks(40.0, y, 10.5, true, "Kokurikuler");
        y += 15.0;
        doc.teks(40.0, y, 10.5, false, kokurikuler);
        y += 22.0;
    }

    // Prestasi
    if let Some(daftar) = data["prestasi"].as_array() {
        if !daftar.is_empty() {
            doc.teks(40.0, y, 10.5, true, "Prestasi");
            y += 15.0;
            for p in daftar {
                let tingkat = p["tingkat"].as_str().unwrap_or("");
                let ket = p["keterangan"].as_str().unwrap_or("");
                doc.teks(
                    40.0,
                    y,
                    10.5,
                    false,
                    &format!("- {} {} {}", teks_json(p, "nama_prestasi"), if tingkat.is_empty() { "".into() } else { format!("({tingkat})") }, ket),
                );
                y += 14.0;
            }
            y += 8.0;
        }
    }

    // PKL
    if let Some(pkl) = data["pkl"].as_object() {
        doc.teks(40.0, y, 10.5, true, "Praktik Kerja Lapangan (PKL)");
        y += 15.0;
        doc.teks(
            40.0,
            y,
            10.5,
            false,
            &format!(
                "{} — Nilai: {}",
                teks_json(&Value::Object(pkl.clone()), "nama_perusahaan"),
                fmt(angka_json(&Value::Object(pkl.clone()), "nilai"))
            ),
        );
        y += 22.0;
    }

    doc.teks(40.0, y, 10.5, true, "Catatan Wali Kelas");
    y += 15.0;
    doc.teks(40.0, y, 10.5, false, &teks_json(data, "catatan_wali_kelas"));
    y += 22.0;
    let hadir = &data["kehadiran"];
    doc.teks(
        40.0,
        y,
        10.5,
        false,
        &format!(
            "Ketidakhadiran — Sakit: {} hari, Izin: {} hari, Alpa: {} hari",
            hadir["sakit"].as_i64().unwrap_or(0),
            hadir["izin"].as_i64().unwrap_or(0),
            hadir["alpa"].as_i64().unwrap_or(0)
        ),
    );
    y += 22.0;

    // Keputusan kenaikan / kelulusan
    if let Some(kep) = data["keputusan"].as_object() {
        doc.teks(
            40.0,
            y,
            11.0,
            true,
            &format!("Keputusan: {}", teks_json(&Value::Object(kep.clone()), "label")),
        );
        y += 20.0;
    }

    if y > 700.0 {
        doc.halaman_baru();
        y = 60.0;
    }
    y += 18.0;
    doc.teks(360.0, y, 10.5, false, "Mengetahui,");
    y += 15.0;
    doc.teks(360.0, y, 10.5, false, "Kepala Sekolah");
    y += 55.0;
    doc.teks(360.0, y, 10.5, true, &teks_json(sekolah, "kepala_sekolah"));
    y += 14.0;
    doc.teks(360.0, y, 10.5, false, &format!("NIP. {}", teks_json(sekolah, "nip_kepala_sekolah")));
}

pub async fn wali_rapor_pdf(
    Authenticated(user): Authenticated<User>,
    Params((id, siswa_id)): Params<(u64, u64)>,
    request: Request,
) -> laravel::Result<Download> {
    let data = ambil_rapor(&user, id, siswa_id, &request).await?;
    let siswa = &data["siswa"];
    let mut doc = DokumenPdf::baru();
    gambar_rapor_pdf(&mut doc, &data);
    Ok(Download::new(
        format!("rapor-{}-{}.pdf", teks_json(siswa, "nis"), siswa_id),
        doc.selesai(),
    ))
}

pub async fn wali_rapor_massal_pdf(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> laravel::Result<Download> {
    let semester = semester_dari(&request);
    let mut anggota: Vec<Siswa> = Vec::new();
    for ks in KelasSiswa::query()
        .filter(KelasSiswa::kelas_id.eq(id) & KelasSiswa::status.eq("aktif".to_string()))
        .get()
        .await?
    {
        if let Some(siswa) = Siswa::find(ks.siswa_id).await? {
            anggota.push(siswa);
        }
    }
    anggota.sort_by(|a, b| a.nama.cmp(&b.nama));
    if anggota.is_empty() {
        return Err(laravel::abort_with(404, "Tidak ada siswa aktif di kelas ini."));
    }
    let mut doc = DokumenPdf::baru();
    let mut pertama = true;
    for siswa in &anggota {
        let data = match susun_rapor(&user, id, siswa.id, &semester).await? {
            RaporHasil::Siap(d) => d,
            RaporHasil::Terkunci => {
                return Err(laravel::abort_with(
                    423,
                    "Rapor belum dapat dicetak: nilai belum lengkap, belum divalidasi admin, atau penerbitan belum dibuka.",
                ));
            }
            RaporHasil::SiswaTidakAda => continue,
            RaporHasil::BukanWali => {
                return Err(laravel::abort_with(
                    404,
                    "Kelas tidak ditemukan atau Anda bukan wali kelasnya.",
                ));
            }
        };
        if !pertama {
            doc.halaman_baru();
        }
        pertama = false;
        gambar_rapor_pdf(&mut doc, &data);
    }
    Ok(Download::new(format!("rapor-massal-kelas-{id}.pdf"), doc.selesai()))
}

pub async fn wali_rapor_docx(
    Authenticated(user): Authenticated<User>,
    Params((id, siswa_id)): Params<(u64, u64)>,
    request: Request,
) -> laravel::Result<Download> {
    let data = ambil_rapor(&user, id, siswa_id, &request).await?;
    let sekolah = &data["sekolah"];
    let siswa = &data["siswa"];

    let mut doc = DokumenWord::baru();
    doc.judul(&teks_json(sekolah, "nama"));
    doc.subjudul("LAPORAN HASIL BELAJAR");
    doc.paragraf(&format!("Nama Siswa: {}", teks_json(siswa, "nama")));
    doc.paragraf(&format!(
        "NIS / NISN: {} / {}",
        teks_json(siswa, "nis"),
        teks_json(siswa, "nisn")
    ));
    doc.paragraf(&format!(
        "Kelas: {} — Fase {} — {} / {}",
        teks_json(&data, "kelas_label"),
        teks_json(&data, "fase"),
        teks_json(&data, "tahun_ajaran"),
        teks_json(&data, "semester")
    ));
    let mut baris: Vec<Vec<String>> = Vec::new();
    if let Some(daftar) = data["nilai"].as_array() {
        for n in daftar {
            baris.push(vec![
                teks_json(n, "mapel_nama"),
                fmt(angka_json(n, "nilai_rapor")),
                teks_json(n, "predikat"),
                teks_json(n, "capaian_plain"),
            ]);
        }
    }
    doc.tabel(&["Mata Pelajaran", "Nilai", "Predikat", "Capaian Kompetensi"], &baris);
    doc.paragraf(&format!(
        "Rata-rata: {} — Peringkat: {}",
        fmt(angka_json(&data, "rata_rata")),
        data["peringkat"].as_i64().map(|p| p.to_string()).unwrap_or_else(|| "-".to_string())
    ));
    if let Some(daftar) = data["ekstrakurikuler"].as_array() {
        if !daftar.is_empty() {
            doc.paragraf_tebal("Ekstrakurikuler");
            let baris_ekskul: Vec<Vec<String>> = daftar
                .iter()
                .map(|e| vec![teks_json(e, "kegiatan"), teks_json(e, "predikat"), teks_json(e, "keterangan")])
                .collect();
            doc.tabel(&["Kegiatan", "Predikat", "Keterangan"], &baris_ekskul);
        }
    }
    let kokurikuler = data["kokurikuler_plain"].as_str().unwrap_or("");
    if !kokurikuler.trim().is_empty() {
        doc.paragraf_tebal("Kokurikuler");
        doc.paragraf(kokurikuler);
    }
    if let Some(daftar) = data["prestasi"].as_array() {
        if !daftar.is_empty() {
            doc.paragraf_tebal("Prestasi");
            for p in daftar {
                doc.paragraf(&format!(
                    "- {} ({}) {}",
                    teks_json(p, "nama_prestasi"),
                    teks_json(p, "tingkat"),
                    teks_json(p, "keterangan")
                ));
            }
        }
    }
    if data["pkl"].is_object() {
        doc.paragraf_tebal("Praktik Kerja Lapangan (PKL)");
        doc.paragraf(&format!(
            "{} — Nilai: {}",
            teks_json(&data["pkl"], "nama_perusahaan"),
            fmt(angka_json(&data["pkl"], "nilai"))
        ));
    }
    doc.paragraf_tebal("Catatan Wali Kelas");
    doc.paragraf(&teks_json(&data, "catatan_wali_kelas"));
    let hadir = &data["kehadiran"];
    doc.paragraf(&format!(
        "Ketidakhadiran — Sakit: {} hari, Izin: {} hari, Alpa: {} hari",
        hadir["sakit"].as_i64().unwrap_or(0),
        hadir["izin"].as_i64().unwrap_or(0),
        hadir["alpa"].as_i64().unwrap_or(0)
    ));
    if data["keputusan"].is_object() {
        doc.paragraf_tebal(&format!("Keputusan: {}", teks_json(&data["keputusan"], "label")));
    }
    doc.paragraf("");
    doc.paragraf(&format!(
        "Mengetahui, Kepala Sekolah: {} (NIP. {})",
        teks_json(sekolah, "kepala_sekolah"),
        teks_json(sekolah, "nip_kepala_sekolah")
    ));

    Ok(Download::new(
        format!("rapor-{}-{}.docx", teks_json(siswa, "nis"), siswa_id),
        doc.selesai(),
    ))
}

// ---------- Wali kelas ala RDM: Leger Excel, Semua Nilai, Sampul, Identitas ----------

pub async fn wali_leger_xlsx(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> laravel::Result<Download> {
    let semester = semester_dari(&request);
    let Some(data) = rekap_json(&user, id, &semester).await? else {
        return Err(laravel::abort_with(
            404,
            "Kelas tidak ditemukan atau Anda bukan wali kelasnya.",
        ));
    };
    let mapel: Vec<(String, String)> = data["mapel"]
        .as_array()
        .cloned()
        .unwrap_or_default()
        .iter()
        .map(|m| {
            (
                m["mapel_id"].as_u64().unwrap_or(0).to_string(),
                m["mapel_nama"].as_str().unwrap_or("-").to_string(),
            )
        })
        .collect();
    let mut judul: Vec<&str> = vec!["No", "Nama"];
    for (_, nama) in &mapel {
        judul.push(nama.as_str());
    }
    judul.push("Rata-rata");
    judul.push("Peringkat");

    let mut baris: Vec<Vec<Sel>> = Vec::new();
    if let Some(daftar) = data["siswa"].as_array() {
        for (i, s) in daftar.iter().enumerate() {
            let mut b: Vec<Sel> = vec![
                Sel::Angka((i + 1) as f64),
                Sel::Teks(teks_json(s, "nama")),
            ];
            for (mapel_id, _) in &mapel {
                b.push(match s["nilai"].get(mapel_id).and_then(|x| x.as_f64()) {
                    Some(v) => Sel::Angka(bulat2(v)),
                    None => Sel::Kosong,
                });
            }
            b.push(match angka_json(s, "rata_rata") {
                Some(v) => Sel::Angka(bulat2(v)),
                None => Sel::Kosong,
            });
            b.push(match s["peringkat"].as_i64() {
                Some(p) => Sel::Angka(p as f64),
                None => Sel::Kosong,
            });
            baris.push(b);
        }
    }
    let bytes = buat_xlsx(&[("Leger", judul, baris)])?;
    Ok(Download::new(format!("leger-kelas-{id}.xlsx"), bytes))
}

pub async fn wali_nilai_massal_pdf(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> laravel::Result<Download> {
    let semester = semester_dari(&request);
    let anggota = siswa_kelas(id).await?;
    if anggota.is_empty() {
        return Err(laravel::abort_with(404, "Tidak ada siswa aktif di kelas ini."));
    }
    let mut doc = DokumenPdf::baru();
    let mut pertama = true;
    for siswa in &anggota {
        let data = match susun_rapor(&user, id, siswa.id, &semester).await? {
            RaporHasil::Siap(d) => d,
            RaporHasil::Terkunci => {
                return Err(laravel::abort_with(
                    423,
                    "Nilai belum dapat dicetak: nilai belum lengkap, belum divalidasi admin, atau penerbitan belum dibuka.",
                ));
            }
            RaporHasil::SiswaTidakAda => continue,
            RaporHasil::BukanWali => {
                return Err(laravel::abort_with(
                    404,
                    "Kelas tidak ditemukan atau Anda bukan wali kelasnya.",
                ));
            }
        };
        if !pertama {
            doc.halaman_baru();
        }
        pertama = false;
        let sekolah = &data["sekolah"];
        let sw = &data["siswa"];
        doc.teks_tengah(52.0, 15.0, true, &teks_json(sekolah, "nama"));
        doc.teks_tengah(70.0, 12.5, true, "DAFTAR NILAI PESERTA DIDIK");
        doc.garis(40.0, 82.0, 555.0, 82.0, 1.2);
        let mut y = 102.0;
        let identitas = [
            ("Nama Siswa", teks_json(sw, "nama")),
            ("NIS / NISN", format!("{} / {}", teks_json(sw, "nis"), teks_json(sw, "nisn"))),
            ("Kelas", teks_json(&data, "kelas_label")),
            (
                "Tahun Ajaran / Semester",
                format!("{} / {}", teks_json(&data, "tahun_ajaran"), teks_json(&data, "semester")),
            ),
        ];
        for (label, nilai) in identitas {
            doc.teks(40.0, y, 10.5, true, label);
            doc.teks(190.0, y, 10.5, false, &format!(": {nilai}"));
            y += 16.0;
        }
        y += 6.0;
        let kolom: Vec<(&str, f64)> = vec![
            ("Mata Pelajaran", 300.0),
            ("Nilai", 80.0),
            ("Predikat", 135.0),
        ];
        let mut baris: Vec<Vec<String>> = Vec::new();
        if let Some(daftar) = data["nilai"].as_array() {
            for n in daftar {
                baris.push(vec![
                    teks_json(n, "mapel_nama"),
                    fmt(angka_json(n, "nilai_rapor")),
                    teks_json(n, "predikat"),
                ]);
            }
        }
        y = crate::pdf::tabel(&mut doc, y, 40.0, &kolom, &baris);
        y += 14.0;
        doc.teks(
            40.0,
            y,
            10.5,
            false,
            &format!(
                "Rata-rata: {}    Peringkat: {}",
                fmt(angka_json(&data, "rata_rata")),
                data["peringkat"].as_i64().map(|p| p.to_string()).unwrap_or_else(|| "-".to_string())
            ),
        );
    }
    Ok(Download::new(format!("nilai-massal-kelas-{id}.pdf"), doc.selesai()))
}

async fn pastikan_wali_ekspor(
    user: &User,
    kelas_id: u64,
    semester: &str,
) -> laravel::Result<Kelas> {
    if rekap_json(user, kelas_id, semester).await?.is_none() {
        return Err(laravel::abort_with(
            404,
            "Kelas tidak ditemukan atau Anda bukan wali kelasnya.",
        ));
    }
    Kelas::find(kelas_id)
        .await?
        .ok_or_else(|| laravel::abort_with(404, "Kelas tidak ditemukan."))
}

pub async fn wali_sampul_pdf(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> laravel::Result<Download> {
    let semester = semester_dari(&request);
    let kelas = pastikan_wali_ekspor(&user, id, &semester).await?;
    let anggota = siswa_kelas(id).await?;
    if anggota.is_empty() {
        return Err(laravel::abort_with(404, "Tidak ada siswa aktif di kelas ini."));
    }
    let data0 = crate::http::handlers::wali::susun_inti(&kelas, anggota[0].id, &semester)
        .await?
        .ok_or_else(|| laravel::abort_with(404, "Siswa tidak ditemukan."))?;
    let sekolah_nama = teks_json(&data0["sekolah"], "nama");
    let kelas_label = teks_json(&data0, "kelas_label");
    let tahun_ajaran = teks_json(&data0, "tahun_ajaran");
    let semester_label = if semester == "genap" { "Genap" } else { "Ganjil" };
    let mut doc = DokumenPdf::baru();
    let mut pertama = true;
    for siswa in &anggota {
        if !pertama {
            doc.halaman_baru();
        }
        pertama = false;
        doc.teks_tengah(110.0, 17.0, true, &sekolah_nama);
        doc.teks_tengah(190.0, 24.0, true, "RAPOR");
        doc.teks_tengah(218.0, 13.0, true, "LAPORAN HASIL BELAJAR PESERTA DIDIK");
        doc.garis(120.0, 238.0, 475.0, 238.0, 1.0);
        doc.teks_tengah(330.0, 11.5, false, "Nama Peserta Didik");
        doc.teks_tengah(358.0, 16.0, true, &siswa.nama.to_uppercase());
        doc.teks_tengah(
            402.0,
            11.5,
            false,
            &format!("NIS / NISN : {} / {}", siswa.nis, siswa.nisn.clone().unwrap_or_else(|| "-".to_string())),
        );
        doc.teks_tengah(428.0, 11.5, false, &format!("Kelas : {kelas_label}"));
        doc.teks_tengah(
            690.0,
            11.5,
            false,
            &format!("Tahun Ajaran {tahun_ajaran} — Semester {semester_label}"),
        );
    }
    Ok(Download::new(format!("sampul-kelas-{id}.pdf"), doc.selesai()))
}

pub async fn wali_identitas_pdf(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    request: Request,
) -> laravel::Result<Download> {
    let semester = semester_dari(&request);
    let kelas = pastikan_wali_ekspor(&user, id, &semester).await?;
    let anggota = siswa_kelas(id).await?;
    if anggota.is_empty() {
        return Err(laravel::abort_with(404, "Tidak ada siswa aktif di kelas ini."));
    }
    let data0 = crate::http::handlers::wali::susun_inti(&kelas, anggota[0].id, &semester)
        .await?
        .ok_or_else(|| laravel::abort_with(404, "Siswa tidak ditemukan."))?;
    let sekolah_nama = teks_json(&data0["sekolah"], "nama");
    let kelas_label = teks_json(&data0, "kelas_label");
    let kosong = |v: &Option<String>| v.clone().unwrap_or_else(|| "-".to_string());
    let mut doc = DokumenPdf::baru();
    let mut pertama = true;
    for siswa in &anggota {
        if !pertama {
            doc.halaman_baru();
        }
        pertama = false;
        doc.teks_tengah(52.0, 15.0, true, &sekolah_nama);
        doc.teks_tengah(70.0, 12.5, true, "IDENTITAS PESERTA DIDIK");
        doc.garis(40.0, 82.0, 555.0, 82.0, 1.2);
        let ttl = format!(
            "{}, {}",
            kosong(&siswa.tempat_lahir),
            siswa.tanggal_lahir.map(|t| t.to_string()).unwrap_or_else(|| "-".to_string())
        );
        let jk = match siswa.jenis_kelamin.as_deref() {
            Some("L") => "Laki-laki".to_string(),
            Some("P") => "Perempuan".to_string(),
            lain => lain.unwrap_or("-").to_string(),
        };
        let baris: Vec<(&str, String)> = vec![
            ("Nama Peserta Didik", siswa.nama.clone()),
            ("NIS", siswa.nis.clone()),
            ("NISN", kosong(&siswa.nisn)),
            ("Jenis Kelamin", jk),
            ("Tempat, Tanggal Lahir", ttl),
            ("Agama", kosong(&siswa.agama)),
            ("Alamat", kosong(&siswa.alamat)),
            ("Kelas", kelas_label.clone()),
            ("Nama Ayah", kosong(&siswa.nama_ayah)),
            ("Pekerjaan Ayah", kosong(&siswa.pekerjaan_ayah)),
            ("Nama Ibu", kosong(&siswa.nama_ibu)),
            ("Pekerjaan Ibu", kosong(&siswa.pekerjaan_ibu)),
            ("Nama Wali", kosong(&siswa.nama_wali)),
            ("Pekerjaan Wali", kosong(&siswa.pekerjaan_wali)),
            ("Telepon Orang Tua/Wali", kosong(&siswa.telepon_ortu)),
        ];
        let mut y = 104.0;
        for (label, nilai) in baris {
            doc.teks(40.0, y, 10.5, true, label);
            doc.teks(215.0, y, 10.5, false, &format!(": {nilai}"));
            y += 17.0;
        }
    }
    Ok(Download::new(format!("identitas-kelas-{id}.pdf"), doc.selesai()))
}
