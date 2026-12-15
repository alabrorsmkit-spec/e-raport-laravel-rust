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

/// Nilai tampil bulat tanpa koma (bilangan bulat terdekat), termasuk
/// nilai tersimpan lama yang masih berkoma.
fn bulat(x: f64) -> f64 {
    x.round()
}

fn fmt(n: Option<f64>) -> String {
    match n {
        None => "-".to_string(),
        Some(v) => format!("{}", bulat(v) as i64),
    }
}

fn label_predikat(gmk: &GuruMapelKelas, nilai: Option<f64>) -> String {
    let Some(nilai) = nilai.map(bulat) else {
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

/// Berkas PDF: unduh sebagai attachment; dengan `?pratinjau=1` dikirim
/// inline untuk pratinjau tertanam di halaman view. Isi sama.
fn berkas_pdf(request: &Request, nama: String, bytes: Vec<u8>) -> Download {
    let unduhan = Download::new(nama.clone(), bytes);
    let pratinjau = request
        .uri()
        .query()
        .map(|q| q.split('&').any(|p| p == "pratinjau=1"))
        .unwrap_or(false);
    if pratinjau {
        unduhan.with_header(
            "content-disposition",
            format!("inline; filename=\"{nama}\""),
        )
    } else {
        unduhan
    }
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
        Some(bulat(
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
    buat_xlsx_int(lembar, false)
}

fn buat_xlsx_int(
    lembar: &[(&str, Vec<&str>, Vec<Vec<Sel>>)],
    lanskap: bool,
) -> laravel::Result<Vec<u8>> {
    let mut wb = Workbook::new();
    let tebal = Format::new().set_bold();
    for (nama, header, baris) in lembar {
        let ws = wb.add_worksheet();
        ws.set_name(*nama)
            .map_err(|e| laravel::abort_with(500, format!("Excel: {e}")))?;
        if lanskap {
            ws.set_landscape();
            ws.set_print_fit_to_pages(1, 0);
        }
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

// ---------- Guru: template & impor per panel (Sumatif per TP, SAS) ----------
// Format mengikuti template RDM yang dikirim pengguna: judul, Nama,
// Kelas/Mapel, Materi, KKTP (sumatif), lalu tabel No | NIS | NISN | Nama |
// Nilai. Tanpa kolom ID Siswa token; kunci pencocokan impor adalah NIS.

async fn gerbang_impor(
    gmk: &GuruMapelKelas,
) -> laravel::Result<Option<(StatusCode, laravel::http::Json<Value>)>> {
    if gmk.dikirim_pada.is_some() {
        return Ok(Some(pesan(
            StatusCode::LOCKED,
            "Nilai sudah dikirim dan terkunci.",
        )));
    }
    if let Some(tolak) =
        crate::http::handlers::tolak_bila_kelas_terkunci(gmk.kelas_id, &gmk.semester).await?
    {
        return Ok(Some(tolak));
    }
    if let Some(tolak) = crate::http::handlers::tolak_bila_periode_ditutup().await? {
        return Ok(Some(tolak));
    }
    Ok(None)
}

async fn kelas_mapel_label(gmk: &GuruMapelKelas) -> laravel::Result<String> {
    let mapel = Mapel::find(gmk.mapel_id).await?;
    Ok(format!(
        "{}/{}",
        label_kelas(gmk.kelas_id).await?,
        mapel.map(|m| m.nama).unwrap_or_default()
    ))
}

fn galat_excel(e: rust_xlsxwriter::XlsxError) -> laravel::Error {
    laravel::abort_with(500, format!("Excel: {e}"))
}

/// Satu lembar template: baris 1 judul, baris 2 Nama + Kelas/Mapel,
/// baris 3 Materi, baris 5 KKTP (bila ada), baris 6 header tabel,
/// baris 7+ siswa. (rust_xlsxwriter 0.9 belum punya merge; teks panjang
/// dibiarkan meluber ke sel kosong sebelahnya seperti tampilan contoh.)
fn tulis_lembar_template(
    ws: &mut rust_xlsxwriter::Worksheet,
    judul: &str,
    nama: &str,
    kelas_mapel: &str,
    materi: Option<&str>,
    kktp: Option<Option<f64>>,
    siswa: &[Siswa],
    nilai: &[Option<f64>],
) -> laravel::Result<()> {
    let tebal = Format::new().set_bold();
    let biasa = Format::default();
    for (kolom, lebar) in [(0u16, 10.0), (1, 22.0), (2, 16.0), (3, 34.0), (4, 10.0)] {
        ws.set_column_width(kolom, lebar).map_err(galat_excel)?;
    }
    ws.write_string(0, 0, judul, &tebal).map_err(galat_excel)?;
    ws.write_string(1, 0, "Nama", &biasa).map_err(galat_excel)?;
    ws.write_string(1, 1, nama, &biasa).map_err(galat_excel)?;
    ws.write_string(1, 3, "Kelas/Mapel:", &biasa)
        .map_err(galat_excel)?;
    ws.write_string(1, 4, kelas_mapel, &biasa)
        .map_err(galat_excel)?;
    ws.write_string(2, 0, "Materi", &biasa).map_err(galat_excel)?;
    if let Some(m) = materi.filter(|m| !m.trim().is_empty()) {
        ws.write_string(2, 1, m, &biasa).map_err(galat_excel)?;
    }
    if let Some(k) = kktp {
        ws.write_string(4, 0, "KKTP", &biasa).map_err(galat_excel)?;
        if let Some(k) = k {
            ws.write_number(4, 2, k, &biasa).map_err(galat_excel)?;
        }
    }
    for (j, h) in ["No", "NIS", "NISN", "Nama", "Nilai"].iter().enumerate() {
        ws.write_string(5, j as u16, *h, &tebal)
            .map_err(galat_excel)?;
    }
    for (i, s) in siswa.iter().enumerate() {
        let r = (i + 6) as u32;
        ws.write_number(r, 0, (i + 1) as f64, &biasa)
            .map_err(galat_excel)?;
        ws.write_string(r, 1, &s.nis, &biasa).map_err(galat_excel)?;
        if let Some(nisn) = s.nisn.as_deref().filter(|x| !x.is_empty()) {
            ws.write_string(r, 2, nisn, &biasa).map_err(galat_excel)?;
        }
        ws.write_string(r, 3, &s.nama, &biasa).map_err(galat_excel)?;
        if let Some(n) = nilai.get(i).copied().flatten() {
            ws.write_number(r, 4, n, &biasa).map_err(galat_excel)?;
        }
    }
    Ok(())
}

pub async fn guru_template_sumatif(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
) -> laravel::Result<Download> {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Err(laravel::abort_with(404, "Pengampu tidak ditemukan."));
    };
    let siswa = siswa_kelas(gmk.kelas_id).await?;
    let tps = daftar_tp(gmk.id).await?;
    let kelas_mapel = kelas_mapel_label(&gmk).await?;
    let mut wb = Workbook::new();
    if tps.is_empty() {
        // Belum ada TP: 15 lembar kosong seperti contoh, siap diisi guru.
        let kosong: Vec<Option<f64>> = vec![None; siswa.len()];
        for n in 1..=15 {
            let ws = wb.add_worksheet();
            ws.set_name(&format!("SUM {n}")).map_err(galat_excel)?;
            tulis_lembar_template(
                ws,
                "Template Nilai Sumatif",
                &format!("SUM {n}"),
                &kelas_mapel,
                None,
                Some(None),
                &siswa,
                &kosong,
            )?;
        }
    } else {
        for tp in &tps {
            let ws = wb.add_worksheet();
            ws.set_name(&format!("SUM {}", tp.urutan))
                .map_err(galat_excel)?;
            let mut nilai = Vec::new();
            for s in &siswa {
                nilai.push(sumatif_dari(gmk.id, s.id, tp.id).await?);
            }
            tulis_lembar_template(
                ws,
                "Template Nilai Sumatif",
                &tp.judul,
                &kelas_mapel,
                tp.ringkasan_plain.as_deref(),
                Some(Some(tp.batas_ketercapaian)),
                &siswa,
                &nilai,
            )?;
        }
    }
    let bytes = wb.save_to_buffer().map_err(galat_excel)?;
    Ok(Download::new(format!("template-sumatif-{id}.xlsx"), bytes))
}

pub async fn guru_template_sas(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
) -> laravel::Result<Download> {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Err(laravel::abort_with(404, "Pengampu tidak ditemukan."));
    };
    let siswa = siswa_kelas(gmk.kelas_id).await?;
    let kelas_mapel = kelas_mapel_label(&gmk).await?;
    let mut nilai = Vec::new();
    for s in &siswa {
        nilai.push(sas_dari(gmk.id, s.id).await?);
    }
    let mut wb = Workbook::new();
    let ws = wb.add_worksheet();
    ws.set_name("SAS").map_err(galat_excel)?;
    tulis_lembar_template(
        ws,
        "Template SAS",
        "SAS",
        &kelas_mapel,
        None,
        None,
        &siswa,
        &nilai,
    )?;
    let bytes = wb.save_to_buffer().map_err(galat_excel)?;
    Ok(Download::new(format!("template-sas-{id}.xlsx"), bytes))
}

struct LembarTemplate {
    nama: String,
    materi: String,
    kktp: Option<f64>,
    /// (NIS, nilai) per baris siswa; nilai kosong = tidak ada nilai.
    baris: Vec<(String, Option<f64>)>,
}

/// Baca satu lembar template: cari baris header (memuat NIS dan Nilai),
/// petakan kolom dari nama header-nya (kolom ID Siswa token RDM diabaikan),
/// dan ambil Nama/Materi/KKTP dari baris-baris di atas header.
fn baca_lembar_template(semua: &[Vec<Data>]) -> Option<LembarTemplate> {
    let mut header: Option<(usize, usize, usize)> = None; // (baris, kolom NIS, kolom Nilai)
    for (i, baris) in semua.iter().enumerate().take(12) {
        let teks: Vec<String> = baris.iter().map(|c| sel_teks(c).to_lowercase()).collect();
        if let (Some(nis), Some(nilai)) = (
            teks.iter().position(|t| t == "nis"),
            teks.iter().position(|t| t == "nilai"),
        ) {
            header = Some((i, nis, nilai));
            break;
        }
    }
    let (baris_header, kolom_nis, kolom_nilai) = header?;
    let mut nama = String::new();
    let mut materi = String::new();
    let mut kktp = None;
    for baris in semua.iter().take(baris_header) {
        for (j, sel) in baris.iter().enumerate() {
            match sel_teks(sel).as_str() {
                "Nama" if nama.is_empty() => {
                    nama = baris.get(j + 1).map(sel_teks).unwrap_or_default();
                }
                "Materi" if materi.is_empty() => {
                    materi = baris.get(j + 1).map(sel_teks).unwrap_or_default();
                }
                "KKTP" => {
                    kktp = baris.iter().skip(j + 1).find_map(sel_angka);
                }
                _ => {}
            }
        }
    }
    let mut hasil = Vec::new();
    for baris in semua.iter().skip(baris_header + 1) {
        let nis = baris.get(kolom_nis).map(sel_teks).unwrap_or_default();
        if nis.is_empty() {
            continue;
        }
        hasil.push((nis, baris.get(kolom_nilai).and_then(sel_angka)));
    }
    Some(LembarTemplate {
        nama,
        materi,
        kktp,
        baris: hasil,
    })
}

async fn simpan_nilai_sumatif(
    gmk_id: u64,
    siswa_id: u64,
    tp_id: u64,
    nilai: Option<f64>,
) -> laravel::Result<()> {
    let ada = NilaiSumatif::query()
        .filter(
            NilaiSumatif::guru_mapel_kelas_id.eq(gmk_id)
                & NilaiSumatif::siswa_id.eq(siswa_id)
                & NilaiSumatif::tp_id.eq(tp_id),
        )
        .first()
        .await?;
    match (ada, nilai) {
        (Some(mut row), Some(n)) => {
            update!(row { nilai: n }).await?;
        }
        (Some(row), None) => {
            row.delete().await?;
        }
        (None, Some(n)) => {
            create!(NilaiSumatif {
                guru_mapel_kelas_id: gmk_id,
                siswa_id,
                tp_id,
                nilai: n,
            })
            .await?;
        }
        (None, None) => {}
    }
    Ok(())
}

async fn simpan_nilai_sas(gmk_id: u64, siswa_id: u64, nilai: Option<f64>) -> laravel::Result<()> {
    let ada = NilaiSas::query()
        .filter(NilaiSas::guru_mapel_kelas_id.eq(gmk_id) & NilaiSas::siswa_id.eq(siswa_id))
        .first()
        .await?;
    match (ada, nilai) {
        (Some(mut row), Some(n)) => {
            update!(row { nilai: n }).await?;
        }
        (Some(row), None) => {
            row.delete().await?;
        }
        (None, Some(n)) => {
            create!(NilaiSas {
                guru_mapel_kelas_id: gmk_id,
                siswa_id,
                nilai: n,
            })
            .await?;
        }
        (None, None) => {}
    }
    Ok(())
}

fn html_dari_plain(teks: &str) -> String {
    teks.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('\n', "<br>")
}

pub async fn guru_impor_sumatif(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    Valid(form): Valid<ImporForm>,
) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    if let Some(tolak) = gerbang_impor(&gmk).await? {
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
    // Lembar SUM n diurutkan menurut n; lembar lain diabaikan.
    let mut lembar: Vec<(i64, String)> = buku
        .sheet_names()
        .into_iter()
        .filter_map(|nama| {
            let n: i64 = nama
                .trim()
                .to_uppercase()
                .strip_prefix("SUM")?
                .trim()
                .parse()
                .ok()?;
            Some((n, nama))
        })
        .collect();
    lembar.sort();
    if lembar.is_empty() {
        return Ok(pesan(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Lembar 'SUM 1' dan seterusnya tidak ditemukan di berkas.",
        ));
    }
    let mut terisi = 0usize;
    let mut tp_baru = 0usize;
    let mut kesalahan: Vec<String> = Vec::new();
    for (urutan, nama_lembar) in lembar {
        let Ok(range) = buku.worksheet_range(&nama_lembar) else {
            continue;
        };
        let semua: Vec<Vec<Data>> = range.rows().map(|r| r.to_vec()).collect();
        let Some(isi) = baca_lembar_template(&semua) else {
            kesalahan.push(format!("Lembar {nama_lembar}: header NIS/Nilai tidak ditemukan."));
            continue;
        };
        let ada_nilai = isi.baris.iter().any(|(_, v)| v.is_some());
        let nama_bawaan = format!("SUM {urutan}");
        let nama_terisi = !isi.nama.trim().is_empty() && isi.nama.trim() != nama_bawaan;
        // Lembar kosong (tanpa nilai dan tanpa isian Nama/Materi/KKTP) dilewati.
        if !ada_nilai && !nama_terisi && isi.materi.trim().is_empty() && isi.kktp.is_none() {
            continue;
        }
        if let Some(k) = isi.kktp {
            if !(0.0..=100.0).contains(&k) {
                kesalahan.push(format!("Lembar {nama_lembar}: KKTP di luar 0-100."));
                continue;
            }
        }
        let judul = if isi.nama.trim().is_empty() {
            nama_bawaan.clone()
        } else {
            isi.nama.trim().to_string()
        };
        let mut tps = daftar_tp(gmk.id).await?;
        let tp_id = match tps.iter_mut().find(|t| t.urutan == urutan) {
            Some(tp) => {
                let ringkasan_html = if isi.materi.trim().is_empty() {
                    tp.ringkasan_html.clone()
                } else {
                    Some(html_dari_plain(isi.materi.trim()))
                };
                let ringkasan_plain = if isi.materi.trim().is_empty() {
                    tp.ringkasan_plain.clone()
                } else {
                    Some(isi.materi.trim().to_string())
                };
                let batas = isi.kktp.unwrap_or(tp.batas_ketercapaian);
                update!(tp {
                    judul: judul.clone(),
                    ringkasan_html,
                    ringkasan_plain,
                    batas_ketercapaian: batas,
                })
                .await?;
                tp.id
            }
            None => {
                let row = create!(crate::models::TpLingkupMateri {
                    guru_mapel_kelas_id: gmk.id,
                    urutan,
                    judul: judul.clone(),
                    ringkasan_html: if isi.materi.trim().is_empty() {
                        None
                    } else {
                        Some(html_dari_plain(isi.materi.trim()))
                    },
                    ringkasan_plain: if isi.materi.trim().is_empty() {
                        None
                    } else {
                        Some(isi.materi.trim().to_string())
                    },
                    batas_ketercapaian: isi.kktp.unwrap_or(75.0),
                })
                .await?;
                tp_baru += 1;
                row.id
            }
        };
        for (nis, nilai) in &isi.baris {
            let Some(s) = siswa.iter().find(|s| &s.nis == nis) else {
                kesalahan.push(format!("Lembar {nama_lembar}: NIS {nis} tidak dikenal."));
                continue;
            };
            if let Some(x) = nilai {
                if !(0.0..=100.0).contains(x) {
                    kesalahan.push(format!(
                        "Lembar {nama_lembar}: nilai NIS {nis} di luar 0-100."
                    ));
                    continue;
                }
            }
            simpan_nilai_sumatif(gmk.id, s.id, tp_id, *nilai).await?;
            terisi += 1;
        }
    }
    Ok(ok(json!({ "terisi": terisi, "tp_baru": tp_baru, "kesalahan": kesalahan })))
}

pub async fn guru_impor_sas(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    Valid(form): Valid<ImporForm>,
) -> Hasil {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Ok(pesan(StatusCode::NOT_FOUND, "Pengampu tidak ditemukan."));
    };
    if let Some(tolak) = gerbang_impor(&gmk).await? {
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
    let nama_lembar = buku
        .sheet_names()
        .into_iter()
        .find(|n| n.trim().to_uppercase().starts_with("SAS"))
        .or_else(|| buku.sheet_names().into_iter().next());
    let Some(nama_lembar) = nama_lembar else {
        return Ok(pesan(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Lembar SAS tidak ditemukan di berkas.",
        ));
    };
    let range = match buku.worksheet_range(&nama_lembar) {
        Ok(r) => r,
        Err(_) => {
            return Ok(pesan(
                StatusCode::UNPROCESSABLE_ENTITY,
                "Lembar SAS tidak dapat dibaca.",
            ));
        }
    };
    let semua: Vec<Vec<Data>> = range.rows().map(|r| r.to_vec()).collect();
    let Some(isi) = baca_lembar_template(&semua) else {
        return Ok(pesan(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Header NIS/Nilai tidak ditemukan di berkas.",
        ));
    };
    let siswa = siswa_kelas(gmk.kelas_id).await?;
    let mut terisi = 0usize;
    let mut kesalahan: Vec<String> = Vec::new();
    for (nis, nilai) in &isi.baris {
        let Some(s) = siswa.iter().find(|s| &s.nis == nis) else {
            kesalahan.push(format!("NIS {nis} tidak dikenal."));
            continue;
        };
        if let Some(x) = nilai {
            if !(0.0..=100.0).contains(x) {
                kesalahan.push(format!("Nilai NIS {nis} di luar 0-100."));
                continue;
            }
        }
        simpan_nilai_sas(gmk.id, s.id, *nilai).await?;
        terisi += 1;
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
        Some(n) => Sel::Angka(bulat(n)),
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

/// Daftar siswa mapel (Beranda pengampu → tombol Excel): hanya guru pengampu.
pub async fn guru_siswa_xlsx(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
) -> laravel::Result<Download> {
    let Some(gmk) = milik_guru(&user, id).await? else {
        return Err(laravel::abort_with(404, "Pengampu tidak ditemukan."));
    };
    let siswa = siswa_kelas(gmk.kelas_id).await?;
    let mut baris: Vec<Vec<Sel>> = Vec::new();
    for (i, s) in siswa.iter().enumerate() {
        baris.push(vec![
            Sel::Angka((i + 1) as f64),
            Sel::Teks(
                s.nisn
                    .clone()
                    .filter(|x| !x.is_empty())
                    .unwrap_or_else(|| s.nis.clone()),
            ),
            Sel::Teks(s.nama.clone()),
            Sel::Teks(s.jenis_kelamin.clone().unwrap_or_default()),
        ]);
    }
    let bytes = buat_xlsx(&[("Siswa", vec!["No", "NISN", "Nama", "L/P"], baris)])?;
    Ok(Download::new(format!("siswa-mapel-{id}.xlsx"), bytes))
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
            status_dalam_keluarga: None,
            anak_ke: None,
            sekolah_asal: None,
            diterima_kelas: None,
            diterima_tanggal: None,
            alamat_ortu: None,
            alamat_wali: None,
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
            "Rapor belum dapat dicetak: nilai belum dikunci wali kelas atau penerbitan belum dibuka.",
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

/// Nilai baris "NIS/NISN": "NIS / NISN"; yang kosong dilewati,
/// dua-duanya kosong menjadi "—".
fn nis_nisn(siswa: &Value) -> String {
    let bagian: Vec<String> = ["nis", "nisn"]
        .iter()
        .map(|k| teks_json(siswa, k))
        .filter(|s| !s.trim().is_empty() && s != "-")
        .collect();
    if bagian.is_empty() {
        "—".to_string()
    } else {
        bagian.join(" / ")
    }
}

fn angka_json(v: &Value, kunci: &str) -> Option<f64> {
    v.get(kunci).and_then(|x| x.as_f64())
}

/// Header kolom mapel pada leger: kode mapel bila terisi; bila kosong,
/// singkatan dari nama — inisial tiap kata dikapitalkan (pola yang sama
/// seperti label kelas pendek). Nama satu kata dipakai apa adanya,
/// dipotong 10 karakter bila lebih panjang.
fn singkatan_mapel(m: &Value) -> String {
    if let Some(kode) = m["mapel_kode"]
        .as_str()
        .map(str::trim)
        .filter(|k| !k.is_empty())
    {
        return kode.to_string();
    }
    let nama = m["mapel_nama"].as_str().unwrap_or("-");
    let kata: Vec<&str> = nama.split_whitespace().collect();
    if kata.len() <= 1 {
        return nama.chars().take(10).collect();
    }
    kata.iter()
        .filter_map(|k| k.chars().next())
        .collect::<String>()
        .to_uppercase()
}

/// Potong header kolom mapel pada leger PDF agar lebar teks tebal 9 pt-nya
/// tidak melebihi lebar kolomnya — mencegah header menimpa kolom sebelah.
fn potong_header_pdf(teks: &str, lebar_kolom: f64) -> String {
    let anggaran = (lebar_kolom - 4.0) * 0.93;
    let mut hasil = teks.to_string();
    while hasil.chars().count() > 1 && crate::pdf::lebar_teks(&hasil, 9.0, true) > anggaran {
        hasil.pop();
    }
    hasil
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
    Ok(berkas_pdf(
        &request,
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
                singkatan_mapel(m),
            )
        })
        .collect();

    // Leger dicetak landscape: lebar isi = lebar A4 landscape dikurangi
    // margin 30 pt di kedua sisi; kolom mapel dibagi rata dari sisa lebar.
    const X_AWAL: f64 = 30.0;
    let lebar_isi = crate::pdf::TINGGI - 2.0 * X_AWAL;
    let lebar_mapel = if mapel.is_empty() {
        0.0
    } else {
        (lebar_isi - 26.0 - 160.0 - 52.0 - 48.0 - 38.0) / mapel.len() as f64
    };
    let mut kolom: Vec<(String, f64)> = vec![
        ("No".to_string(), 26.0),
        ("Nama".to_string(), 160.0),
    ];
    for (_, nama) in &mapel {
        kolom.push((potong_header_pdf(nama, lebar_mapel), lebar_mapel));
    }
    kolom.push(("Jumlah".to_string(), 52.0));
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
            b.push(fmt(angka_json(s, "jumlah")));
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

    let mut doc = DokumenPdf::baru_landscape();
    // Kop leger: logo sekolah di tengah, nama sekolah, alamat, garis,
    // lalu judul + info kelas. Field kosong dilewati.
    let sekolah = &data["sekolah"];
    let mut y = 30.0;
    if let Some(gambar) = sekolah["logo"]
        .as_str()
        .and_then(crate::logo::dari_data_url)
    {
        let (lebar_px, tinggi_px) = (gambar.lebar as f64, gambar.tinggi as f64);
        let skala = (72.0 / lebar_px).min(52.0 / tinggi_px);
        let (lebar_logo, tinggi_logo) = (lebar_px * skala, tinggi_px * skala);
        let indeks = doc.tambah_gambar(gambar);
        doc.gambar(indeks, (doc.lebar() - lebar_logo) / 2.0, y, lebar_logo, tinggi_logo);
        y += tinggi_logo + 16.0;
    }
    let nama_sekolah = teks_json(sekolah, "nama");
    if nama_sekolah != "-" && !nama_sekolah.trim().is_empty() {
        doc.teks_tengah(y, 15.0, true, &nama_sekolah.to_uppercase());
        y += 16.0;
    }
    let alamat = teks_json(sekolah, "alamat");
    if alamat != "-" && !alamat.trim().is_empty() {
        for baris_alamat in crate::pdf::bungkus(&alamat, lebar_isi - 80.0, 10.0, false) {
            doc.teks_tengah(y, 10.0, false, &baris_alamat);
            y += 13.0;
        }
    }
    doc.garis(X_AWAL, y + 2.0, X_AWAL + lebar_isi, y + 2.0, 1.2);
    y += 22.0;
    doc.teks_tengah(y, 14.0, true, "LEGER NILAI");
    y += 17.0;
    let mut info = format!("Kelas {} — Semester {}", teks_json(data, "kelas_label"), semester);
    let ta = teks_json(data, "tahun_ajaran");
    if ta != "-" && !ta.trim().is_empty() {
        info.push_str(&format!(" — Tahun Ajaran {ta}"));
    }
    let wali = teks_json(data, "wali_kelas_nama");
    if wali != "-" && !wali.trim().is_empty() {
        info.push_str(&format!(" — Wali Kelas {wali}"));
    }
    doc.teks_tengah(y, 11.0, false, &info);
    crate::pdf::tabel(&mut doc, y + 14.0, X_AWAL, &kolom_ref, &baris);
    doc.selesai()
}

// ---------- Admin: Pengelolaan Rapor (leger, rapor massal, rapor Excel) ----------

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
    Ok(berkas_pdf(
        &request,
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
    Ok(berkas_pdf(&request, format!("rapor-massal-kelas-{id}.pdf"), doc.selesai()))
}

pub async fn admin_rapor_xlsx(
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
                    total += bulat(v);
                    n += 1;
                }
            }
        }
        baris_statistik.push(vec![
            Sel::Teks(label_kelas(kelas.id).await?),
            Sel::Angka(siswa.len() as f64),
            match if n > 0 { Some(bulat(total / n as f64)) } else { None } {
                Some(v) => Sel::Angka(v),
                None => Sel::Kosong,
            },
        ]);
    }

    let bytes = buat_xlsx(&[
        (
            "Monitoring",
            vec!["Guru", "Mata Pelajaran", "Kelas", "Semester", "Status"],
            baris_monitoring,
        ),
        (
            "Statistik Kelas",
            vec!["Kelas", "Jumlah Siswa", "Rata-rata Nilai Rapor"],
            baris_statistik,
        ),
    ])?;
    Ok(Download::new("rapor-statistik.xlsx".to_string(), bytes))
}

// ---------- Gambar cetakan ala RDM: kop surat, tabel kotak, rapor ----------

const KIRI: f64 = 40.0;
const KANAN: f64 = 555.28;
const LEBAR_ISI: f64 = KANAN - KIRI;
const BATAS_BAWAH: f64 = 786.0;

fn garis_ganda(doc: &mut DokumenPdf, y: f64) {
    doc.garis(KIRI, y, KANAN, y, 1.6);
    doc.garis(KIRI, y + 3.4, KANAN, y + 3.4, 0.6);
}

/// Kop surat: logo sekolah di tengah atas (bila ada), nama sekolah besar
/// di tengah, alamat kecil di bawahnya, garis ganda. Mengembalikan y
/// (baseline) berikutnya. Logo disematkan sekali oleh pemanggil dan
/// dipakai ulang di semua halaman: (indeks gambar, lebar, tinggi).
fn kop_surat(
    doc: &mut DokumenPdf,
    sekolah: &Value,
    logo: Option<(usize, f64, f64)>,
) -> f64 {
    let mut y_nama = 46.0;
    if let Some((indeks, lebar_logo, tinggi_logo)) = logo {
        doc.gambar(indeks, (doc.lebar() - lebar_logo) / 2.0, 26.0, lebar_logo, tinggi_logo);
        y_nama = 26.0 + tinggi_logo + 20.0;
    }
    doc.teks_tengah(y_nama, 15.0, true, &teks_json(sekolah, "nama").to_uppercase());
    let alamat = teks_json(sekolah, "alamat");
    let mut y = y_nama + 17.0;
    if alamat != "-" && !alamat.trim().is_empty() {
        for baris in crate::pdf::bungkus(&alamat, 470.0, 9.5, false) {
            doc.teks_tengah(y, 9.5, false, &baris);
            y += 12.0;
        }
    }
    garis_ganda(doc, y + 1.0);
    y + 15.0
}

/// Gambar teks terbungkus baris; mengembalikan y setelah baris terakhir.
fn teks_bungkus(
    doc: &mut DokumenPdf,
    x: f64,
    mut y: f64,
    lebar: f64,
    ukuran: f64,
    tebal: bool,
    isi: &str,
    jarak: f64,
) -> f64 {
    for baris in crate::pdf::bungkus(isi, lebar, ukuran, tebal) {
        doc.teks(x, y, ukuran, tebal, &baris);
        y += jarak;
    }
    y
}

/// Kotak paragraf berbatas (untuk Kokurikuler & Catatan Pendidik).
fn kotak_teks(doc: &mut DokumenPdf, mut y: f64, isi: &str, tinggi_min: f64) -> f64 {
    let baris = crate::pdf::bungkus(isi, LEBAR_ISI - 10.0, 9.5, false);
    let tinggi = (baris.len() as f64 * 12.0 + 9.0).max(tinggi_min);
    if y + tinggi > BATAS_BAWAH {
        doc.halaman_baru();
        y = 48.0;
    }
    doc.persegi(KIRI, y, LEBAR_ISI, tinggi, 0.6);
    let mut by = y + 13.0;
    for b in &baris {
        doc.teks(KIRI + 5.0, by, 9.5, false, b);
        by += 12.0;
    }
    y + tinggi
}

enum BarisKotak {
    Data(Vec<String>),
    Grup(String),
    Total(Vec<String>),
}

fn header_tabel(doc: &mut DokumenPdf, y: f64, kolom: &[(&str, f64)], tengah: &[bool]) -> f64 {
    let total: f64 = kolom.iter().map(|k| k.1).sum();
    doc.persegi_isi(KIRI, y, total, 16.0, 0.92);
    let mut x = KIRI;
    for (i, (judul, lebar)) in kolom.iter().enumerate() {
        doc.persegi(x, y, *lebar, 16.0, 0.6);
        if tengah.get(i).copied().unwrap_or(false) {
            let tx = x + (lebar - crate::pdf::lebar_teks(judul, 9.0, true)) / 2.0;
            doc.teks(tx, y + 11.5, 9.0, true, judul);
        } else {
            doc.teks(x + 4.0, y + 11.5, 9.0, true, judul);
        }
        x += lebar;
    }
    y + 16.0
}

/// Tabel berbatas penuh dengan sel terbungkus; header berulang di halaman
/// baru. `y` adalah posisi atas tabel; mengembalikan y setelah tabel.
fn tabel_kotak(
    doc: &mut DokumenPdf,
    mut y: f64,
    kolom: &[(&str, f64)],
    tengah: &[bool],
    baris: &[BarisKotak],
) -> f64 {
    let total: f64 = kolom.iter().map(|k| k.1).sum();
    y = header_tabel(doc, y, kolom, tengah);
    for b in baris {
        match b {
            BarisKotak::Grup(teks) => {
                if y + 15.0 > BATAS_BAWAH {
                    doc.halaman_baru();
                    y = header_tabel(doc, 48.0, kolom, tengah);
                }
                doc.persegi_isi(KIRI, y, total, 15.0, 0.95);
                doc.persegi(KIRI, y, total, 15.0, 0.6);
                doc.teks(KIRI + 4.0, y + 10.5, 9.0, true, teks);
                y += 15.0;
            }
            BarisKotak::Data(sel) | BarisKotak::Total(sel) => {
                let tebal = matches!(b, BarisKotak::Total(_));
                let terbungkus: Vec<Vec<String>> = sel
                    .iter()
                    .enumerate()
                    .map(|(i, s)| {
                        let lebar = kolom.get(i).map(|k| k.1).unwrap_or(60.0);
                        crate::pdf::bungkus(s, lebar - 8.0, 9.0, tebal)
                    })
                    .collect();
                let maks = terbungkus.iter().map(|v| v.len()).max().unwrap_or(1).max(1);
                let tinggi = maks as f64 * 11.5 + 5.0;
                if y + tinggi > BATAS_BAWAH {
                    doc.halaman_baru();
                    y = header_tabel(doc, 48.0, kolom, tengah);
                }
                let mut x = KIRI;
                for (i, sel_baris) in terbungkus.iter().enumerate() {
                    let lebar = kolom.get(i).map(|k| k.1).unwrap_or(60.0);
                    doc.persegi(x, y, lebar, tinggi, 0.6);
                    for (j, baris_teks) in sel_baris.iter().enumerate() {
                        let baseline = y + 11.0 + j as f64 * 11.5;
                        if tengah.get(i).copied().unwrap_or(false) {
                            let tx = x + (lebar - crate::pdf::lebar_teks(baris_teks, 9.0, tebal)) / 2.0;
                            doc.teks(tx, baseline, 9.0, tebal, baris_teks);
                        } else {
                            doc.teks(x + 4.0, baseline, 9.0, tebal, baris_teks);
                        }
                    }
                    x += lebar;
                }
                y += tinggi;
            }
        }
    }
    y
}

fn judul_seksi(doc: &mut DokumenPdf, mut y: f64, teks: &str) -> f64 {
    if y + 30.0 > BATAS_BAWAH {
        doc.halaman_baru();
        y = 48.0;
    }
    doc.teks(KIRI, y + 11.0, 11.0, true, teks);
    y + 18.0
}

/// "2011-09-25" -> "25 September 2011"; format lain dikembalikan apa adanya.
fn tanggal_id(iso: &str) -> String {
    let bagian: Vec<&str> = iso.split('-').collect();
    if bagian.len() == 3 {
        const BULAN: [&str; 12] = [
            "Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus",
            "September", "Oktober", "November", "Desember",
        ];
        if let Ok(m) = bagian[1].parse::<usize>() {
            if (1..=12).contains(&m) {
                let hari = bagian[2].trim_start_matches('0');
                let hari = if hari.is_empty() { "0" } else { hari };
                return format!("{hari} {} {}", BULAN[m - 1], bagian[0]);
            }
        }
    }
    iso.to_string()
}

/// "{tempat}, {tanggal}" dari pengaturan; fallback wajar bila kosong.
fn tempat_tanggal(sekolah: &Value) -> String {
    let tempat = teks_json(sekolah, "tempat_rapor");
    let tanggal = teks_json(sekolah, "tanggal_rapor");
    match (tempat == "-", tanggal == "-") {
        (true, true) => "-".to_string(),
        (true, false) => tanggal,
        (false, true) => tempat,
        (false, false) => format!("{tempat}, {tanggal}"),
    }
}

/// Sel tabel rapor: kosong bila null/tidak ada (bukan "-").
fn sel_json(v: &Value, kunci: &str) -> String {
    match v.get(kunci) {
        Some(Value::String(s)) => s.trim().to_string(),
        Some(Value::Null) | None => String::new(),
        Some(lain) => lain.to_string(),
    }
}

/// Predikat kata dari payload -> huruf skala rapor (A/B/C/D).
fn huruf_predikat(predikat: &str) -> String {
    match predikat.trim() {
        "Sangat Baik" => "A".to_string(),
        "Baik" => "B".to_string(),
        "Cukup" => "C".to_string(),
        "Perlu Bimbingan" | "Kurang" => "D".to_string(),
        "" | "-" => "-".to_string(),
        lain => lain.to_string(),
    }
}

/// Nama kelompok sudah berhuruf, mis. "A. Muatan Nasional".
fn kelompok_berhuruf(kelompok: &str) -> bool {
    let mut chars = kelompok.trim().chars();
    matches!(
        (chars.next(), chars.next()),
        (Some(c), Some('.')) if c.is_ascii_uppercase()
    )
}

/// Judul bagian rapor; pindah halaman bila ruang tersisa kurang dari
/// `reservasi` agar judul tidak yatim di dasar halaman.
fn judul_bagian(doc: &mut DokumenPdf, mut y: f64, teks: &str, reservasi: f64) -> f64 {
    if y + reservasi > BATAS_BAWAH {
        doc.halaman_baru();
        y = 48.0;
    }
    judul_seksi(doc, y, teks)
}

/// Nomor hari (days-from-civil) dari tanggal ISO "YYYY-MM-DD".
fn hari_dari_iso(iso: &str) -> Option<i64> {
    let iso = iso.trim();
    let iso = iso.get(..10).unwrap_or(iso);
    let bagian: Vec<&str> = iso.split('-').collect();
    if bagian.len() != 3 {
        return None;
    }
    let tahun: i64 = bagian[0].parse().ok()?;
    let bulan: i64 = bagian[1].parse().ok()?;
    let hari: i64 = bagian[2].parse().ok()?;
    if !(1..=12).contains(&bulan) || !(1..=31).contains(&hari) {
        return None;
    }
    let tahun_adj = if bulan <= 2 { tahun - 1 } else { tahun };
    let era = if tahun_adj >= 0 { tahun_adj } else { tahun_adj - 399 } / 400;
    let yoe = tahun_adj - era * 400;
    let mp = (bulan + 9) % 12;
    let doy = (153 * mp + 2) / 5 + hari - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    Some(era * 146097 + doe)
}

/// Lama PKL dalam bulan: jumlah hari inklusif / 30,4375, dibulatkan,
/// minimal 1; "-" bila tanggal tidak valid atau terbalik.
fn lama_bulan_pkl(mulai: &str, selesai: &str) -> String {
    match (hari_dari_iso(mulai), hari_dari_iso(selesai)) {
        (Some(a), Some(b)) if b >= a => {
            let bulan = (((b - a + 1) as f64) / 30.4375).round().max(1.0);
            format!("{}", bulan as i64)
        }
        _ => "-".to_string(),
    }
}

/// Halaman nilai rapor mengikuti susunan rapor lama SMK IT AL-ABROR
/// (tanpa Sikap, tanpa kolom Keterampilan): judul, blok identitas,
/// B. Nilai Akademik + skala predikat, C. PKL, D. Ekstrakurikuler,
/// [E. Kokurikuler bila ada], Prestasi, Ketidakhadiran, Catatan Wali
/// Kelas, Tanggapan Orang Tua, kotak Keputusan, tanda tangan.
/// Huruf bagian sesudah Ekstrakurikuler bergeser satu bila Kokurikuler
/// tampil; tanpa Kokurikuler hurufnya persis contoh (C..H).
fn gambar_rapor_pdf(doc: &mut DokumenPdf, data: &Value) {
    let sekolah = &data["sekolah"];
    let siswa = &data["siswa"];
    let halaman_awal = doc.indeks_halaman();
    let semester_label = if data["semester"].as_str() == Some("genap") {
        "Genap"
    } else {
        "Ganjil"
    };
    let kkm = angka_json(data, "kkm").unwrap_or(70.0);
    let ambang = &data["predikat_ambang"];
    let ambang_sb = angka_json(ambang, "sangat_baik").unwrap_or(90.0);
    let ambang_b = angka_json(ambang, "baik").unwrap_or(80.0);
    let ambang_c = angka_json(ambang, "cukup").unwrap_or(kkm);
    let kokurikuler = data["kokurikuler_plain"].as_str().unwrap_or("");
    let ada_kokurikuler = !kokurikuler.trim().is_empty();
    let geser: u8 = if ada_kokurikuler { 1 } else { 0 };

    // ----- Judul + blok identitas (tanpa kop surat) -----
    doc.teks_tengah(54.0, 13.0, true, "RAPOR PESERTA DIDIK");
    let mut y = 82.0;
    let identitas_kiri: Vec<(&str, String)> = vec![
        ("Nama Sekolah", teks_json(sekolah, "nama")),
        ("Alamat", teks_json(sekolah, "alamat")),
        ("Nama", teks_json(siswa, "nama")),
        ("NIS/NISN", nis_nisn(siswa)),
    ];
    let identitas_kanan: Vec<(&str, String)> = vec![
        ("Kelas", teks_json(data, "kelas_label")),
        ("Semester", semester_label.to_string()),
        ("Tahun Pelajaran", teks_json(data, "tahun_ajaran")),
    ];
    for i in 0..identitas_kiri.len().max(identitas_kanan.len()) {
        let baris_kiri = identitas_kiri
            .get(i)
            .map(|(_, v)| crate::pdf::bungkus(v, 170.0, 10.0, false))
            .unwrap_or_default();
        let baris_kanan = identitas_kanan
            .get(i)
            .map(|(_, v)| crate::pdf::bungkus(v, 145.0, 10.0, false))
            .unwrap_or_default();
        let jumlah = baris_kiri.len().max(baris_kanan.len()).max(1);
        if let Some((label, _)) = identitas_kiri.get(i) {
            doc.teks(KIRI, y, 10.0, true, label);
            doc.teks(126.0, y, 10.0, false, ":");
            for (j, b) in baris_kiri.iter().enumerate() {
                doc.teks(132.0, y + j as f64 * 12.5, 10.0, false, b);
            }
        }
        if let Some((label, _)) = identitas_kanan.get(i) {
            doc.teks(316.0, y, 10.0, true, label);
            doc.teks(404.0, y, 10.0, false, ":");
            for (j, b) in baris_kanan.iter().enumerate() {
                doc.teks(410.0, y + j as f64 * 12.5, 10.0, false, b);
            }
        }
        y += jumlah as f64 * 12.5 + 2.5;
    }
    y += 6.0;

    // ----- B. Nilai Akademik -----
    y = judul_bagian(doc, y, "B. NILAI AKADEMIK", 90.0);
    y += 4.0;

    let kolom_nilai: Vec<(&str, f64)> = vec![
        ("No", 26.0),
        ("Mata Pelajaran", 132.0),
        ("Nilai Akhir", 58.0),
        ("Predikat", 56.0),
        ("Capaian Kompetensi", 243.28),
    ];
    let tengah_nilai = [true, false, true, true, false];
    let mut baris_nilai: Vec<BarisKotak> = Vec::new();
    let mut kelompok_kini: Option<String> = None;
    let mut huruf = 0u8;
    let mut nomor = 0usize;
    if let Some(daftar) = data["nilai"].as_array() {
        for n in daftar {
            let kelompok = n["kelompok"].as_str().unwrap_or("").trim().to_string();
            if kelompok_kini.as_deref() != Some(kelompok.as_str()) {
                if !kelompok.is_empty() {
                    let judul = if kelompok_berhuruf(&kelompok) {
                        kelompok.clone()
                    } else {
                        format!("{}. {}", (b'A' + huruf) as char, kelompok)
                    };
                    baris_nilai.push(BarisKotak::Grup(judul));
                    huruf += 1;
                }
                kelompok_kini = Some(kelompok);
                nomor = 0;
            }
            nomor += 1;
            baris_nilai.push(BarisKotak::Data(vec![
                nomor.to_string(),
                sel_json(n, "mapel_nama"),
                fmt(angka_json(n, "nilai_rapor")),
                huruf_predikat(&sel_json(n, "predikat")),
                sel_json(n, "capaian_plain"),
            ]));
        }
    }
    y = tabel_kotak(doc, y, &kolom_nilai, &tengah_nilai, &baris_nilai);
    y += 10.0;

    // Skala predikat dari ambang satuan pendidikan.
    if y + 34.0 > BATAS_BAWAH {
        doc.halaman_baru();
        y = 48.0;
    }
    let kolom_skala: Vec<(&str, f64)> = vec![
        ("KKM", 75.0),
        ("Kurang (D)", 110.0),
        ("Cukup (C)", 110.0),
        ("Baik (B)", 110.0),
        ("Sangat Baik (A)", 110.28),
    ];
    let baris_skala = vec![BarisKotak::Data(vec![
        fmt(Some(kkm)),
        format!("< {}", fmt(Some(ambang_c))),
        format!("{}–{}", fmt(Some(ambang_c)), fmt(Some(ambang_b - 1.0))),
        format!("{}–{}", fmt(Some(ambang_b)), fmt(Some(ambang_sb - 1.0))),
        format!("{}–100", fmt(Some(ambang_sb))),
    ])];
    y = tabel_kotak(
        doc,
        y,
        &kolom_skala,
        &[true, true, true, true, true],
        &baris_skala,
    );
    y += 14.0;

    // ----- C. Praktek Kerja Lapangan -----
    y = judul_bagian(doc, y, "C. PRAKTEK KERJA LAPANGAN", 58.0);
    let kolom_pkl: Vec<(&str, f64)> = vec![
        ("No", 26.0),
        ("Mitra DU/DI", 140.0),
        ("Lokasi", 130.0),
        ("Lamanya (bulan)", 84.0),
        ("Keterangan", 135.28),
    ];
    let mut baris_pkl: Vec<BarisKotak> = Vec::new();
    if let Some(pkl) = data["pkl"].as_object() {
        let pklv = Value::Object(pkl.clone());
        let ket = sel_json(&pklv, "keterangan");
        let keterangan = match (angka_json(&pklv, "nilai"), ket.is_empty()) {
            (Some(nilai), false) => format!("Nilai {}. {}", fmt(Some(nilai)), ket),
            (Some(nilai), true) => format!("Nilai {}", fmt(Some(nilai))),
            (None, _) => ket,
        };
        baris_pkl.push(BarisKotak::Data(vec![
            "1".to_string(),
            sel_json(&pklv, "nama_perusahaan"),
            sel_json(&pklv, "alamat"),
            lama_bulan_pkl(
                &sel_json(&pklv, "tanggal_mulai"),
                &sel_json(&pklv, "tanggal_selesai"),
            ),
            keterangan,
        ]));
    }
    if baris_pkl.is_empty() {
        baris_pkl.push(BarisKotak::Data(vec![
            "1".to_string(),
            String::new(),
            String::new(),
            String::new(),
            String::new(),
        ]));
    }
    y = tabel_kotak(doc, y, &kolom_pkl, &[true, false, false, true, false], &baris_pkl);
    y += 14.0;

    // ----- D. Ekstrakurikuler -----
    y = judul_bagian(doc, y, "D. EKSTRAKURIKULER", 58.0);
    let kolom_ekskul: Vec<(&str, f64)> = vec![
        ("No", 26.0),
        ("Kegiatan Ekstrakurikuler", 200.0),
        ("Nilai", 70.0),
        ("Keterangan", 219.28),
    ];
    let mut baris_ekskul: Vec<BarisKotak> = Vec::new();
    if let Some(daftar) = data["ekstrakurikuler"].as_array() {
        for (i, e) in daftar.iter().enumerate() {
            baris_ekskul.push(BarisKotak::Data(vec![
                format!("{}", i + 1),
                sel_json(e, "kegiatan"),
                sel_json(e, "predikat"),
                sel_json(e, "keterangan"),
            ]));
        }
    }
    if baris_ekskul.is_empty() {
        for i in 1..=2 {
            baris_ekskul.push(BarisKotak::Data(vec![
                i.to_string(),
                String::new(),
                String::new(),
                String::new(),
            ]));
        }
    }
    y = tabel_kotak(doc, y, &kolom_ekskul, &[true, false, true, false], &baris_ekskul);
    y += 14.0;

    // ----- Kokurikuler (hanya bila ada; menggeser huruf sesudahnya) -----
    if ada_kokurikuler {
        y = judul_bagian(doc, y, "E. KOKURIKULER", 80.0);
        y = kotak_teks(doc, y, kokurikuler, 36.0);
        y += 14.0;
    }

    // ----- Prestasi -----
    y = judul_bagian(
        doc,
        y,
        &format!("{}. PRESTASI", (b'E' + geser) as char),
        58.0,
    );
    let kolom_prestasi: Vec<(&str, f64)> = vec![
        ("No", 26.0),
        ("Jenis Prestasi", 220.0),
        ("Keterangan", 269.28),
    ];
    let mut baris_prestasi: Vec<BarisKotak> = Vec::new();
    if let Some(daftar) = data["prestasi"].as_array() {
        for (i, p) in daftar.iter().enumerate() {
            let tingkat = sel_json(p, "tingkat");
            let jenis = if tingkat.is_empty() {
                sel_json(p, "nama_prestasi")
            } else {
                format!("{} ({})", sel_json(p, "nama_prestasi"), tingkat)
            };
            baris_prestasi.push(BarisKotak::Data(vec![
                format!("{}", i + 1),
                jenis,
                sel_json(p, "keterangan"),
            ]));
        }
    }
    if baris_prestasi.is_empty() {
        for i in 1..=3 {
            baris_prestasi.push(BarisKotak::Data(vec![
                i.to_string(),
                String::new(),
                String::new(),
            ]));
        }
    }
    y = tabel_kotak(doc, y, &kolom_prestasi, &[true, false, false], &baris_prestasi);
    y += 14.0;

    // ----- Ketidakhadiran -----
    y = judul_bagian(
        doc,
        y,
        &format!("{}. KETIDAKHADIRAN", (b'F' + geser) as char),
        58.0,
    );
    let hadir = &data["kehadiran"];
    let kolom_hadir: Vec<(&str, f64)> = vec![
        ("Ketidakhadiran", 240.0),
        ("Jumlah", 90.0),
        ("Satuan", 185.28),
    ];
    let baris_hadir = vec![
        BarisKotak::Data(vec![
            "Sakit".to_string(),
            hadir["sakit"].as_i64().unwrap_or(0).to_string(),
            "Hari".to_string(),
        ]),
        BarisKotak::Data(vec![
            "Izin".to_string(),
            hadir["izin"].as_i64().unwrap_or(0).to_string(),
            "Hari".to_string(),
        ]),
        BarisKotak::Data(vec![
            "Tanpa Keterangan".to_string(),
            hadir["alpa"].as_i64().unwrap_or(0).to_string(),
            "Hari".to_string(),
        ]),
    ];
    y = tabel_kotak(doc, y, &kolom_hadir, &[false, true, false], &baris_hadir);
    y += 14.0;

    // ----- Catatan Wali Kelas -----
    y = judul_bagian(
        doc,
        y,
        &format!("{}. CATATAN WALI KELAS", (b'G' + geser) as char),
        80.0,
    );
    let catatan = sel_json(data, "catatan_wali_kelas");
    y = kotak_teks(doc, y, &catatan, 48.0);
    y += 14.0;

    // ----- Tanggapan Orang Tua (kotak kosong) -----
    y = judul_bagian(
        doc,
        y,
        &format!("{}. TANGGAPAN ORANG TUA", (b'H' + geser) as char),
        96.0,
    );
    y = kotak_teks(doc, y, "", 64.0);
    y += 16.0;

    // ----- Kotak Keputusan -----
    let (mut kep_label, kep_ket) = match data["keputusan"].as_object() {
        Some(kep) => {
            let kepv = Value::Object(kep.clone());
            (sel_json(&kepv, "label"), sel_json(&kepv, "keterangan"))
        }
        None => (String::new(), String::new()),
    };
    if kep_label == "-" {
        kep_label = String::new();
    }
    let kep_judul = if kep_label.is_empty() {
        "Keputusan:".to_string()
    } else {
        format!("Keputusan: {kep_label}")
    };
    let kep_baris: Vec<String> = if kep_ket.is_empty() {
        Vec::new()
    } else {
        crate::pdf::bungkus(&kep_ket, LEBAR_ISI - 10.0, 9.5, false)
    };
    let kep_tinggi = (30.0 + kep_baris.len() as f64 * 12.0).max(40.0);
    if y + kep_tinggi + 16.0 > BATAS_BAWAH {
        doc.halaman_baru();
        y = 48.0;
    }
    doc.persegi(KIRI, y, LEBAR_ISI, kep_tinggi, 0.6);
    doc.teks(KIRI + 5.0, y + 16.0, 10.5, true, &kep_judul);
    for (j, b) in kep_baris.iter().enumerate() {
        doc.teks(KIRI + 5.0, y + 30.0 + j as f64 * 12.0, 9.5, false, b);
    }
    y += kep_tinggi;
    doc.teks(KIRI, y + 11.0, 8.5, false, "*)Coret yang tidak perlu.");
    y += 26.0;

    // ----- Tanda tangan -----
    if y + 190.0 > BATAS_BAWAH {
        doc.halaman_baru();
        y = 48.0;
    }
    doc.teks(KIRI, y, 10.5, false, "Mengetahui;");
    doc.teks(KIRI, y + 15.0, 10.5, false, "Orang Tua/Wali,");
    let tempat_tanggal = tempat_tanggal(sekolah);
    if tempat_tanggal != "-" {
        doc.teks(388.0, y, 10.5, false, &tempat_tanggal);
    }
    doc.teks(388.0, y + 15.0, 10.5, false, "Wali Kelas");
    let y_nama = y + 75.0;
    doc.teks(KIRI, y_nama, 10.5, false, "............................");
    doc.teks(388.0, y_nama, 10.5, true, &teks_json(&data["wali_kelas"], "nama"));
    doc.teks(
        388.0,
        y_nama + 13.0,
        10.0,
        false,
        &format!("NIP. {}", teks_json(&data["wali_kelas"], "nip")),
    );
    let y_kepala = y + 112.0;
    let judul_kepala = "Mengetahui Kepala Sekolah";
    let x_tengah = |teks: &str, ukuran: f64, tebal: bool| {
        ((KIRI + KANAN - crate::pdf::lebar_teks(teks, ukuran, tebal)) / 2.0).max(KIRI)
    };
    doc.teks(x_tengah(judul_kepala, 10.5, false), y_kepala, 10.5, false, judul_kepala);
    let nama_kepala = teks_json(sekolah, "kepala_sekolah");
    doc.teks(
        x_tengah(&nama_kepala, 10.5, true),
        y_kepala + 60.0,
        10.5,
        true,
        &nama_kepala,
    );
    let nip_kepala = format!("NIP. {}", teks_json(sekolah, "nip_kepala_sekolah"));
    doc.teks(
        x_tengah(&nip_kepala, 10.0, false),
        y_kepala + 73.0,
        10.0,
        false,
        &nip_kepala,
    );

    // ----- Footer setiap halaman rapor siswa ini -----
    let halaman_akhir = doc.indeks_halaman();
    let footer_kiri = teks_json(sekolah, "nama");
    let ekor = format!(
        " | {} | Kelas: {} | Semester: {} | Tahun Pelajaran {}",
        teks_json(siswa, "nis"),
        teks_json(data, "kelas_label"),
        semester_label,
        teks_json(data, "tahun_ajaran")
    );
    let mut nama_footer = teks_json(siswa, "nama");
    let anggaran = (KANAN - KIRI)
        - crate::pdf::lebar_teks(&footer_kiri, 8.0, false)
        - 12.0
        - crate::pdf::lebar_teks(&ekor, 8.0, false);
    while !nama_footer.is_empty() && crate::pdf::lebar_teks(&nama_footer, 8.0, false) > anggaran {
        nama_footer.pop();
    }
    let footer_kanan = format!("{nama_footer}{ekor}").trim_start().to_string();
    let x_kanan = (KANAN - crate::pdf::lebar_teks(&footer_kanan, 8.0, false)).max(KIRI);
    for h in halaman_awal..=halaman_akhir {
        doc.teks_stempel(h, KIRI, 816.0, 8.0, false, &footer_kiri);
        doc.teks_stempel(h, x_kanan, 816.0, 8.0, false, &footer_kanan);
    }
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
    Ok(berkas_pdf(
        &request,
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
                    "Rapor belum dapat dicetak: nilai belum dikunci wali kelas atau penerbitan belum dibuka.",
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
    Ok(berkas_pdf(&request, format!("rapor-massal-kelas-{id}.pdf"), doc.selesai()))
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
    doc.subjudul("RAPOR HASIL BELAJAR");
    doc.paragraf(&format!("Nama Siswa: {}", teks_json(siswa, "nama")));
    doc.paragraf(&format!("NIS/NISN: {}", nis_nisn(siswa)));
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
    Ok(Download::new(
        format!("leger-kelas-{id}.xlsx"),
        render_leger_xlsx(&data, &semester)?,
    ))
}

pub async fn admin_leger_xlsx(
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
        format!("leger-kelas-{id}.xlsx"),
        render_leger_xlsx(&data, &semester)?,
    ))
}

/// Leger Excel landscape berkop nama + alamat sekolah (penulis XLSX
/// yang dipakai belum mendukung semat gambar, jadi logo tidak ikut),
/// judul + info kelas, lalu tabel dengan kolom Jumlah sebelum Rata-rata.
fn render_leger_xlsx(data: &Value, semester: &str) -> laravel::Result<Vec<u8>> {
    let mapel: Vec<(String, String)> = data["mapel"]
        .as_array()
        .cloned()
        .unwrap_or_default()
        .iter()
        .map(|m| {
            (
                m["mapel_id"].as_u64().unwrap_or(0).to_string(),
                singkatan_mapel(m),
            )
        })
        .collect();

    let mut wb = Workbook::new();
    let ws = wb.add_worksheet();
    let galat = |e: rust_xlsxwriter::XlsxError| laravel::abort_with(500, format!("Excel: {e}"));
    ws.set_name("Leger").map_err(galat)?;
    ws.set_landscape();
    ws.set_print_fit_to_pages(1, 0);
    ws.set_column_width(0, 6.0).map_err(galat)?;
    ws.set_column_width(1, 30.0).map_err(galat)?;
    for j in 0..mapel.len() {
        ws.set_column_width((2 + j) as u16, 10.0).map_err(galat)?;
    }
    let kolom_jumlah = (2 + mapel.len()) as u16;
    ws.set_column_width(kolom_jumlah, 11.0).map_err(galat)?;
    ws.set_column_width(kolom_jumlah + 1, 11.0).map_err(galat)?;
    ws.set_column_width(kolom_jumlah + 2, 11.0).map_err(galat)?;

    // Kop: nama sekolah, alamat, judul, info kelas. Field kosong dilewati.
    let sekolah = &data["sekolah"];
    let mut baris_ke = 0u32;
    let nama_sekolah = teks_json(sekolah, "nama");
    if nama_sekolah != "-" && !nama_sekolah.trim().is_empty() {
        let f = Format::new().set_bold().set_font_size(14.0);
        ws.write_string(baris_ke, 0, &nama_sekolah.to_uppercase(), &f)
            .map_err(galat)?;
        baris_ke += 1;
    }
    let alamat = teks_json(sekolah, "alamat");
    if alamat != "-" && !alamat.trim().is_empty() {
        ws.write_string(baris_ke, 0, &alamat, &Format::default())
            .map_err(galat)?;
        baris_ke += 1;
    }
    let f_judul = Format::new().set_bold().set_font_size(12.0);
    ws.write_string(baris_ke, 0, "LEGER NILAI", &f_judul)
        .map_err(galat)?;
    baris_ke += 1;
    let mut info = format!("Kelas {} — Semester {}", teks_json(data, "kelas_label"), semester);
    let ta = teks_json(data, "tahun_ajaran");
    if ta != "-" && !ta.trim().is_empty() {
        info.push_str(&format!(" — Tahun Ajaran {ta}"));
    }
    let wali = teks_json(data, "wali_kelas_nama");
    if wali != "-" && !wali.trim().is_empty() {
        info.push_str(&format!(" — Wali Kelas {wali}"));
    }
    ws.write_string(baris_ke, 0, &info, &Format::default())
        .map_err(galat)?;
    baris_ke += 2;

    let mut judul: Vec<&str> = vec!["No", "Nama"];
    for (_, nama) in &mapel {
        judul.push(nama.as_str());
    }
    judul.push("Jumlah");
    judul.push("Rata-rata");
    judul.push("Peringkat");
    let tebal = Format::new().set_bold();
    for (j, h) in judul.iter().enumerate() {
        ws.write_string(baris_ke, j as u16, *h, &tebal)
            .map_err(galat)?;
    }
    baris_ke += 1;

    if let Some(daftar) = data["siswa"].as_array() {
        for (i, s) in daftar.iter().enumerate() {
            let r = baris_ke + i as u32;
            ws.write_number(r, 0, (i + 1) as f64, &Format::default())
                .map_err(galat)?;
            ws.write_string(r, 1, &teks_json(s, "nama"), &Format::default())
                .map_err(galat)?;
            for (j, (mapel_id, _)) in mapel.iter().enumerate() {
                if let Some(v) = s["nilai"].get(mapel_id).and_then(|x| x.as_f64()) {
                    ws.write_number(r, (2 + j) as u16, bulat(v), &Format::default())
                        .map_err(galat)?;
                }
            }
            if let Some(v) = angka_json(s, "jumlah") {
                ws.write_number(r, kolom_jumlah, bulat(v), &Format::default())
                    .map_err(galat)?;
            }
            if let Some(v) = angka_json(s, "rata_rata") {
                ws.write_number(r, kolom_jumlah + 1, bulat(v), &Format::default())
                    .map_err(galat)?;
            }
            if let Some(p) = s["peringkat"].as_i64() {
                ws.write_number(r, kolom_jumlah + 2, p as f64, &Format::default())
                    .map_err(galat)?;
            }
        }
    }
    wb.save_to_buffer().map_err(galat)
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
                    "Nilai belum dapat dicetak: nilai belum dikunci wali kelas atau penerbitan belum dibuka.",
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
            ("NIS/NISN", nis_nisn(sw)),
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
    Ok(berkas_pdf(&request, format!("nilai-massal-kelas-{id}.pdf"), doc.selesai()))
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
    let sekolah_alamat = teks_json(&data0["sekolah"], "alamat");
    let mut doc = DokumenPdf::baru();
    // Logo sekolah di tengah atas sampul; kosong/gagal dibaca → kop teks saja.
    let logo = data0["sekolah"]["logo"]
        .as_str()
        .and_then(crate::logo::dari_data_url)
        .map(|gambar| {
            let (lebar_px, tinggi_px) = (gambar.lebar as f64, gambar.tinggi as f64);
            let skala = (120.0 / lebar_px).min(110.0 / tinggi_px);
            let ukuran = (lebar_px * skala, tinggi_px * skala);
            (doc.tambah_gambar(gambar), ukuran)
        });
    let mut pertama = true;
    for siswa in &anggota {
        if !pertama {
            doc.halaman_baru();
        }
        pertama = false;
        let y_nama = match logo {
            Some((indeks, (lebar_logo, tinggi_logo))) => {
                doc.gambar(indeks, (doc.lebar() - lebar_logo) / 2.0, 55.0, lebar_logo, tinggi_logo);
                55.0 + tinggi_logo + 30.0
            }
            None => 120.0,
        };
        doc.teks_tengah(y_nama, 15.0, true, &sekolah_nama.to_uppercase());
        doc.teks_tengah(255.0, 23.0, true, "RAPOR HASIL BELAJAR");
        doc.teks_tengah(288.0, 18.0, true, "SEKOLAH MENENGAH KEJURUAN");
        doc.teks_tengah(316.0, 18.0, true, "(SMK)");
        let mut y = 440.0;
        for (label, nilai, tebal) in [
            ("NAMA", siswa.nama.to_uppercase(), true),
            ("NIS", siswa.nis.clone(), false),
            (
                "NISN",
                siswa.nisn.clone().unwrap_or_else(|| "-".to_string()),
                false,
            ),
        ] {
            doc.teks(185.0, y, 12.0, true, label);
            doc.teks(248.0, y, 12.0, false, ":");
            doc.teks(262.0, y, 12.0, tebal, &nilai);
            y += 25.0;
        }
        doc.teks_tengah(648.0, 16.0, true, &sekolah_nama.to_uppercase());
        if sekolah_alamat != "-" && !sekolah_alamat.trim().is_empty() {
            let mut ya = 670.0;
            for baris in crate::pdf::bungkus(&sekolah_alamat, 470.0, 10.5, false) {
                doc.teks_tengah(ya, 10.5, false, &baris);
                ya += 13.0;
            }
        }
    }
    Ok(berkas_pdf(&request, format!("sampul-kelas-{id}.pdf"), doc.selesai()))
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
    let sekolah = data0["sekolah"].clone();
    let kelas_label = teks_json(&data0, "kelas_label");
    let isi = |v: &Option<String>| {
        v.clone()
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| "—".to_string())
    };
    let mut doc = DokumenPdf::baru();
    // Logo sekolah untuk kop identitas; kosong/gagal dibaca → kop teks saja.
    let logo = sekolah["logo"]
        .as_str()
        .and_then(crate::logo::dari_data_url)
        .map(|gambar| {
            let (lebar_px, tinggi_px) = (gambar.lebar as f64, gambar.tinggi as f64);
            let skala = (72.0 / lebar_px).min(52.0 / tinggi_px);
            let ukuran = (lebar_px * skala, tinggi_px * skala);
            (doc.tambah_gambar(gambar), ukuran.0, ukuran.1)
        });
    let mut pertama = true;
    for siswa in &anggota {
        if !pertama {
            doc.halaman_baru();
        }
        pertama = false;
        let mut y = kop_surat(&mut doc, &sekolah, logo);
        doc.teks_tengah(y + 4.0, 13.0, true, "IDENTITAS PESERTA DIDIK");
        y += 26.0;

        let ttl = match (&siswa.tempat_lahir, &siswa.tanggal_lahir) {
            (Some(t), Some(d)) => format!("{t}, {}", tanggal_id(&d.to_string())),
            (Some(t), None) => t.clone(),
            (None, Some(d)) => tanggal_id(&d.to_string()),
            (None, None) => "—".to_string(),
        };
        let jk = match siswa.jenis_kelamin.as_deref() {
            Some("L") => "Laki-laki".to_string(),
            Some("P") => "Perempuan".to_string(),
            lain => lain.unwrap_or("—").to_string(),
        };
        // (label, nilai, menjorok) — nilai None berarti baris induk sub-isian.
        let baris: Vec<(&str, Option<String>, bool)> = vec![
            ("1. Nama Peserta Didik", Some(siswa.nama.clone()), false),
            ("2. NIS", Some(siswa.nis.clone()), false),
            ("3. NISN", Some(isi(&siswa.nisn)), false),
            ("4. Tempat, Tanggal Lahir", Some(ttl), false),
            ("5. Jenis Kelamin", Some(jk), false),
            ("6. Agama", Some(isi(&siswa.agama)), false),
            ("7. Status dalam Keluarga", Some(isi(&siswa.status_dalam_keluarga)), false),
            (
                "8. Anak ke",
                Some(siswa.anak_ke.map(|a| a.to_string()).unwrap_or_else(|| "—".to_string())),
                false,
            ),
            ("9. Alamat Peserta Didik", Some(isi(&siswa.alamat)), false),
            ("10. Nomor Telepon/HP", Some(isi(&siswa.telepon_ortu)), false),
            ("11. Sekolah Asal", Some(isi(&siswa.sekolah_asal)), false),
            ("12. Diterima di sekolah ini", None, false),
            ("a. Di kelas", Some(isi(&siswa.diterima_kelas)), true),
            (
                "b. Pada tanggal",
                Some(
                    siswa
                        .diterima_tanggal
                        .map(|d| tanggal_id(&d.to_string()))
                        .unwrap_or_else(|| "—".to_string()),
                ),
                true,
            ),
            ("13. Nama Orang Tua", None, false),
            ("a. Ayah", Some(isi(&siswa.nama_ayah)), true),
            ("b. Ibu", Some(isi(&siswa.nama_ibu)), true),
            ("14. Alamat Orang Tua", Some(isi(&siswa.alamat_ortu)), false),
            ("15. Pekerjaan Orang Tua", None, false),
            ("a. Ayah", Some(isi(&siswa.pekerjaan_ayah)), true),
            ("b. Ibu", Some(isi(&siswa.pekerjaan_ibu)), true),
            ("16. Nama Wali Siswa", Some(isi(&siswa.nama_wali)), false),
            ("Pekerjaan Wali", Some(isi(&siswa.pekerjaan_wali)), true),
            ("Alamat Wali Siswa", Some(isi(&siswa.alamat_wali)), true),
        ];
        for (label, nilai, menjorok) in &baris {
            let x_label = if *menjorok { 62.0 } else { KIRI };
            doc.teks(x_label, y, 10.5, false, label);
            doc.teks(232.0, y, 10.5, false, ":");
            if let Some(nilai) = nilai {
                let terbungkus = crate::pdf::bungkus(nilai, 312.0, 10.5, false);
                for (j, b) in terbungkus.iter().enumerate() {
                    doc.teks(242.0, y + j as f64 * 12.5, 10.5, false, b);
                }
                y += terbungkus.len().max(1) as f64 * 12.5 + 3.5;
            } else {
                y += 16.0;
            }
        }

        // Kotak foto 3x4 di kiri, tanda tangan kepala sekolah di kanan foto.
        doc.persegi(KIRI, 648.0, 82.0, 110.0, 0.8);
        let label_foto = "Foto 3x4";
        let x_foto = KIRI + (82.0 - crate::pdf::lebar_teks(label_foto, 9.0, false)) / 2.0;
        doc.teks(x_foto, 706.0, 9.0, false, label_foto);
        doc.teks(318.0, 640.0, 10.5, false, &tempat_tanggal(&sekolah));
        doc.teks(318.0, 655.0, 10.5, false, "Kepala Sekolah");
        doc.teks(318.0, 716.0, 10.5, true, &teks_json(&sekolah, "kepala_sekolah"));
        doc.teks(
            318.0,
            730.0,
            10.0,
            false,
            &format!("NIP. {}", teks_json(&sekolah, "nip_kepala_sekolah")),
        );

        // Footer: kiri "{kelas}_{NAMA}_{NISN}", kanan "Halaman".
        doc.teks(
            KIRI,
            816.0,
            8.0,
            false,
            &format!(
                "{} _ {} _ {}",
                kelas_label,
                siswa.nama.to_uppercase(),
                siswa.nisn.clone().unwrap_or_else(|| "-".to_string())
            ),
        );
        doc.teks_kanan(KANAN, 816.0, 8.0, false, "Halaman");
    }
    Ok(berkas_pdf(&request, format!("identitas-kelas-{id}.pdf"), doc.selesai()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn baris_nis_nisn_di_rapor() {
        assert_eq!(
            nis_nisn(&json!({"nis": "2425001", "nisn": "2425001"})),
            "2425001 / 2425001"
        );
        assert_eq!(nis_nisn(&json!({"nis": "2425001", "nisn": null})), "2425001");
        assert_eq!(nis_nisn(&json!({"nis": "", "nisn": "0099"})), "0099");
        assert_eq!(nis_nisn(&json!({"nis": null, "nisn": null})), "—");

        let data = json!({
            "sekolah": {"nama": "SMK IT AL-ABROR", "alamat": "Kp. Bojong"},
            "siswa": {"nama": "Dzikri", "nis": "2425001", "nisn": "2425001"},
            "kelas_label": "12 TKJ 1",
            "semester": "ganjil",
            "tahun_ajaran": "2026/2027",
            "kkm": 75.0,
            "predikat_ambang": {"sangat_baik": 90.0, "baik": 80.0, "cukup": 75.0},
            "nilai": [],
        });
        let mut doc = DokumenPdf::baru();
        gambar_rapor_pdf(&mut doc, &data);
        let pdf = doc.selesai();
        let teks = String::from_utf8_lossy(&pdf);
        assert!(teks.contains("NIS/NISN"), "label NIS/NISN tidak ada");
        assert!(teks.contains("2425001 / 2425001"), "nilai NIS/NISN tidak ada");
        assert!(!teks.contains("Nomor Induk"), "label lama masih ada");
        std::fs::write("/tmp/contoh-rapor-nis.pdf", &pdf).unwrap();
    }
}
