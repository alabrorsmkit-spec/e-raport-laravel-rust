//! Dekode logo sekolah (data URL dari Pengaturan Sekolah) menjadi gambar
//! yang bisa disematkan penulis PDF: PNG didekode sendiri (flate2 untuk
//! zlib), dipangkas tepi transparannya, dikomposit ke latar putih, dan
//! diperkecil; JPEG disematkan apa adanya (DCTDecode). Format lain atau
//! berkas rusak menghasilkan None — pemanggil mencetak tanpa logo.

use std::io::{Read, Write};

use base64::Engine;

use crate::pdf::GambarPdf;

/// Sisi terpanjang gambar hasil dekode PNG (px) — cukup tajam untuk
/// tampilan ±40 mm di sampul tanpa membuat PDF membengkak.
const SISI_MAKS: u32 = 480;

pub fn dari_data_url(data_url: &str) -> Option<GambarPdf> {
    let (kepala, isi) = data_url.split_once(',')?;
    if !kepala.starts_with("data:image/") || !kepala.ends_with(";base64") {
        return None;
    }
    let mentah = base64::engine::general_purpose::STANDARD.decode(isi.trim()).ok()?;
    if mentah.starts_with(&[0x89, b'P', b'N', b'G']) {
        dari_png(&mentah)
    } else if mentah.starts_with(&[0xFF, 0xD8]) {
        dari_jpeg(mentah)
    } else {
        None
    }
}

fn dari_jpeg(mentah: Vec<u8>) -> Option<GambarPdf> {
    let mut i = 2usize;
    while i + 4 <= mentah.len() {
        if mentah[i] != 0xFF {
            return None;
        }
        let penanda = mentah[i + 1];
        if penanda == 0xD9 || penanda == 0xDA {
            break;
        }
        let panjang = u16::from_be_bytes([mentah[i + 2], mentah[i + 3]]) as usize;
        if panjang < 2 || i + 2 + panjang > mentah.len() {
            return None;
        }
        // SOF0/SOF1/SOF2 memuat dimensi dan jumlah komponen warna.
        if matches!(penanda, 0xC0 | 0xC1 | 0xC2) {
            let seg = &mentah[i + 4..i + 2 + panjang];
            if seg.len() < 6 {
                return None;
            }
            let tinggi = u16::from_be_bytes([seg[1], seg[2]]) as u32;
            let lebar = u16::from_be_bytes([seg[3], seg[4]]) as u32;
            let ruang = match seg[5] {
                1 => "DeviceGray",
                3 => "DeviceRGB",
                _ => return None,
            };
            if lebar == 0 || tinggi == 0 {
                return None;
            }
            return Some(GambarPdf {
                lebar,
                tinggi,
                aliran: mentah,
                filter: "DCTDecode",
                ruang_warna: ruang,
            });
        }
        i += 2 + panjang;
    }
    None
}

struct Png {
    lebar: u32,
    tinggi: u32,
    kedalaman: u8,
    tipe_warna: u8,
    palet: Vec<[u8; 3]>,
    transparan: Vec<u8>,
    idat: Vec<u8>,
}

fn baca_png(mentah: &[u8]) -> Option<Png> {
    let mut png = Png {
        lebar: 0,
        tinggi: 0,
        kedalaman: 0,
        tipe_warna: 0,
        palet: Vec::new(),
        transparan: Vec::new(),
        idat: Vec::new(),
    };
    let mut i = 8usize;
    while i + 8 <= mentah.len() {
        let panjang = u32::from_be_bytes(mentah[i..i + 4].try_into().ok()?) as usize;
        let jenis = &mentah[i + 4..i + 8];
        let isi = mentah.get(i + 8..i + 8 + panjang)?;
        match jenis {
            b"IHDR" => {
                png.lebar = u32::from_be_bytes(isi[0..4].try_into().ok()?);
                png.tinggi = u32::from_be_bytes(isi[4..8].try_into().ok()?);
                png.kedalaman = isi[8];
                png.tipe_warna = isi[9];
                // Interlace Adam7 tidak didukung; sampul tercetak tanpa logo.
                if isi[12] != 0 || png.lebar == 0 || png.tinggi == 0 {
                    return None;
                }
            }
            b"PLTE" => {
                png.palet = isi.chunks_exact(3).map(|c| [c[0], c[1], c[2]]).collect();
            }
            b"tRNS" => png.transparan = isi.to_vec(),
            b"IDAT" => png.idat.extend_from_slice(isi),
            b"IEND" => break,
            _ => {}
        }
        i += 12 + panjang;
    }
    if png.lebar == 0 || png.idat.is_empty() {
        return None;
    }
    Some(png)
}

fn kanal(tipe_warna: u8) -> Option<u32> {
    match tipe_warna {
        0 | 3 => Some(1),
        2 => Some(3),
        4 => Some(2),
        6 => Some(4),
        _ => None,
    }
}

/// Buka filter baris PNG (None/Sub/Up/Average/Paeth) di tempat.
fn buka_filter(data: &mut [u8], lebar_baris: usize, bpp: usize) -> Option<()> {
    let tinggi = data.len() / (lebar_baris + 1);
    for y in 0..tinggi {
        let awal = y * (lebar_baris + 1);
        let filter = data[awal];
        for x in 0..lebar_baris {
            let kiri = if x >= bpp { data[awal + 1 + x - bpp] } else { 0 };
            let atas = if y > 0 { data[awal - lebar_baris + x] } else { 0 };
            let kiri_atas = if y > 0 && x >= bpp {
                data[awal - lebar_baris + x - bpp]
            } else {
                0
            };
            let nilai = data[awal + 1 + x];
            data[awal + 1 + x] = match filter {
                0 => nilai,
                1 => nilai.wrapping_add(kiri),
                2 => nilai.wrapping_add(atas),
                3 => nilai.wrapping_add(((kiri as u16 + atas as u16) / 2) as u8),
                4 => nilai.wrapping_add(paeth(kiri, atas, kiri_atas)),
                _ => return None,
            };
        }
    }
    Some(())
}

fn paeth(a: u8, b: u8, c: u8) -> u8 {
    let (a, b, c) = (a as i32, b as i32, c as i32);
    let p = a + b - c;
    let (pa, pb, pc) = ((p - a).abs(), (p - b).abs(), (p - c).abs());
    if pa <= pb && pa <= pc {
        a as u8
    } else if pb <= pc {
        b as u8
    } else {
        c as u8
    }
}

/// Ambil satu sampel (kanal ke-`k` piksel ke-`x`) dari baris yang sudah
/// dibuka filternya, dinormalkan ke 0..255.
fn sampel(baris: &[u8], x: u32, k: u32, kanal: u32, kedalaman: u8) -> u8 {
    let indeks = (x * kanal + k) as usize;
    match kedalaman {
        16 => baris.get(indeks * 2).copied().unwrap_or(0),
        8 => baris.get(indeks).copied().unwrap_or(0),
        1 | 2 | 4 => {
            let per_bita = 8 / kedalaman as usize;
            let bita = baris.get(indeks / per_bita).copied().unwrap_or(0);
            let geser = 8 - kedalaman as usize * (indeks % per_bita + 1);
            let maks = (1u16 << kedalaman) - 1;
            let nilai = ((bita >> geser) as u16) & maks;
            (nilai * 255 / maks) as u8
        }
        _ => 0,
    }
}

fn dari_png(mentah: &[u8]) -> Option<GambarPdf> {
    let png = baca_png(mentah)?;
    let kanal = kanal(png.tipe_warna)?;
    if !matches!(png.kedalaman, 1 | 2 | 4 | 8 | 16) {
        return None;
    }
    let bit_per_baris = png.lebar * kanal * png.kedalaman as u32;
    let lebar_baris = bit_per_baris.div_ceil(8) as usize;
    let bpp = ((kanal * png.kedalaman as u32).div_ceil(8)).max(1) as usize;

    let mut terbuka = Vec::new();
    flate2::read::ZlibDecoder::new(&png.idat[..])
        .read_to_end(&mut terbuka)
        .ok()?;
    if terbuka.len() < (lebar_baris + 1) * png.tinggi as usize {
        return None;
    }
    terbuka.truncate((lebar_baris + 1) * png.tinggi as usize);
    buka_filter(&mut terbuka, lebar_baris, bpp)?;

    // RGBA per piksel.
    let (w, h) = (png.lebar as usize, png.tinggi as usize);
    let mut rgba = vec![0u8; w * h * 4];
    for y in 0..h {
        let baris = &terbuka[y * (lebar_baris + 1) + 1..(y + 1) * (lebar_baris + 1)];
        for x in 0..w {
            let (r, g, b, a) = match png.tipe_warna {
                0 => {
                    let v = sampel(baris, x as u32, 0, kanal, png.kedalaman);
                    (v, v, v, 255)
                }
                2 => (
                    sampel(baris, x as u32, 0, kanal, png.kedalaman),
                    sampel(baris, x as u32, 1, kanal, png.kedalaman),
                    sampel(baris, x as u32, 2, kanal, png.kedalaman),
                    255,
                ),
                3 => {
                    let indeks = sampel(baris, x as u32, 0, kanal, 8.min(png.kedalaman));
                    // Indeks palet mentah (tanpa normalisasi) untuk kedalaman < 8.
                    let indeks = if png.kedalaman < 8 {
                        let per_bita = 8 / png.kedalaman as usize;
                        let bita = baris.get(x / per_bita).copied().unwrap_or(0);
                        let geser = 8 - png.kedalaman as usize * (x % per_bita + 1);
                        (bita >> geser) & ((1u8 << png.kedalaman) - 1)
                    } else {
                        indeks
                    };
                    let warna = png.palet.get(indeks as usize).copied().unwrap_or([0, 0, 0]);
                    let alfa = png.transparan.get(indeks as usize).copied().unwrap_or(255);
                    (warna[0], warna[1], warna[2], alfa)
                }
                4 => {
                    let v = sampel(baris, x as u32, 0, kanal, png.kedalaman);
                    (v, v, v, sampel(baris, x as u32, 1, kanal, png.kedalaman))
                }
                _ => (
                    sampel(baris, x as u32, 0, kanal, png.kedalaman),
                    sampel(baris, x as u32, 1, kanal, png.kedalaman),
                    sampel(baris, x as u32, 2, kanal, png.kedalaman),
                    sampel(baris, x as u32, 3, kanal, png.kedalaman),
                ),
            };
            let tujuan = (y * w + x) * 4;
            rgba[tujuan..tujuan + 4].copy_from_slice(&[r, g, b, a]);
        }
    }

    // Pangkas tepi yang (hampir) transparan penuh.
    let (mut x0, mut y0, mut x1, mut y1) = (w, h, 0usize, 0usize);
    for y in 0..h {
        for x in 0..w {
            if rgba[(y * w + x) * 4 + 3] > 8 {
                x0 = x0.min(x);
                y0 = y0.min(y);
                x1 = x1.max(x + 1);
                y1 = y1.max(y + 1);
            }
        }
    }
    if x1 <= x0 || y1 <= y0 {
        return None;
    }
    let (pw, ph) = (x1 - x0, y1 - y0);

    // Perkecil (rerata kotak) ke sisi terpanjang SISI_MAKS, komposit ke putih.
    let skala = (SISI_MAKS as f64 / pw.max(ph) as f64).min(1.0);
    let ow = ((pw as f64 * skala).round() as usize).max(1);
    let oh = ((ph as f64 * skala).round() as usize).max(1);
    let mut rgb = vec![0u8; ow * oh * 3];
    for oy in 0..oh {
        let sy0 = y0 + oy * ph / oh;
        let sy1 = (y0 + (oy + 1) * ph / oh).max(sy0 + 1).min(y1);
        for ox in 0..ow {
            let sx0 = x0 + ox * pw / ow;
            let sx1 = (x0 + (ox + 1) * pw / ow).max(sx0 + 1).min(x1);
            let (mut r, mut g, mut b, mut n) = (0u32, 0u32, 0u32, 0u32);
            for sy in sy0..sy1 {
                for sx in sx0..sx1 {
                    let p = (sy * w + sx) * 4;
                    let a = rgba[p + 3] as u32;
                    r += (rgba[p] as u32 * a + 255 * (255 - a)) / 255;
                    g += (rgba[p + 1] as u32 * a + 255 * (255 - a)) / 255;
                    b += (rgba[p + 2] as u32 * a + 255 * (255 - a)) / 255;
                    n += 1;
                }
            }
            let tujuan = (oy * ow + ox) * 3;
            rgb[tujuan] = (r / n.max(1)) as u8;
            rgb[tujuan + 1] = (g / n.max(1)) as u8;
            rgb[tujuan + 2] = (b / n.max(1)) as u8;
        }
    }

    let mut pemampat = flate2::write::ZlibEncoder::new(Vec::new(), flate2::Compression::best());
    pemampat.write_all(&rgb).ok()?;
    let aliran = pemampat.finish().ok()?;
    Some(GambarPdf {
        lebar: ow as u32,
        tinggi: oh as u32,
        aliran,
        filter: "FlateDecode",
        ruang_warna: "DeviceRGB",
    })
}

#[cfg(test)]
mod uji {
    use super::*;

    fn potongan(jenis: &[u8; 4], isi: &[u8]) -> Vec<u8> {
        let mut keluar = (isi.len() as u32).to_be_bytes().to_vec();
        keluar.extend_from_slice(jenis);
        keluar.extend_from_slice(isi);
        keluar.extend_from_slice(&[0, 0, 0, 0]); // CRC tidak diperiksa dekoder
        keluar
    }

    fn png_rgba(lebar: u32, tinggi: u32, piksel: &dyn Fn(u32, u32) -> [u8; 4]) -> String {
        let mut mentah = vec![0x89, b'P', b'N', b'G', 13, 10, 26, 10];
        let mut ihdr = lebar.to_be_bytes().to_vec();
        ihdr.extend_from_slice(&tinggi.to_be_bytes());
        ihdr.extend_from_slice(&[8, 6, 0, 0, 0]);
        mentah.extend(potongan(b"IHDR", &ihdr));
        let mut baris = Vec::new();
        for y in 0..tinggi {
            baris.push(0u8);
            for x in 0..lebar {
                baris.extend_from_slice(&piksel(x, y));
            }
        }
        let mut pemampat = flate2::write::ZlibEncoder::new(Vec::new(), flate2::Compression::fast());
        pemampat.write_all(&baris).unwrap();
        mentah.extend(potongan(b"IDAT", &pemampat.finish().unwrap()));
        mentah.extend(potongan(b"IEND", &[]));
        format!(
            "data:image/png;base64,{}",
            base64::engine::general_purpose::STANDARD.encode(mentah)
        )
    }

    #[test]
    fn png_transparan_dipangkas_dan_didekode() {
        // 6x4, isi opak hanya di tengah 2x2.
        let url = png_rgba(6, 4, &|x, y| {
            if (2..4).contains(&x) && (1..3).contains(&y) {
                [0, 200, 0, 255]
            } else {
                [0, 0, 0, 0]
            }
        });
        let gambar = dari_data_url(&url).expect("PNG harus terdekode");
        assert_eq!((gambar.lebar, gambar.tinggi), (2, 2));
        assert_eq!(gambar.filter, "FlateDecode");
    }

    #[test]
    fn jpeg_dikenali_dari_sof() {
        // SOI + APP0 + SOF0 (lebar 10, tinggi 5, 3 komponen).
        let mut jpeg = vec![0xFF, 0xD8, 0xFF, 0xE0, 0, 4, 0, 0, 0xFF, 0xC0, 0, 11, 8, 0, 5, 0, 10, 3, 1, 0x22, 0];
        jpeg.extend_from_slice(&[0xFF, 0xD9]);
        let url = format!(
            "data:image/jpeg;base64,{}",
            base64::engine::general_purpose::STANDARD.encode(jpeg)
        );
        let gambar = dari_data_url(&url).expect("JPEG harus dikenali");
        assert_eq!((gambar.lebar, gambar.tinggi), (10, 5));
        assert_eq!(gambar.filter, "DCTDecode");
    }

    #[test]
    fn format_lain_dan_rusak_menghasilkan_none() {
        assert!(dari_data_url("data:image/webp;base64,UklGRg==").is_none());
        assert!(dari_data_url("data:image/png;base64,bukan-base64!!").is_none());
        assert!(dari_data_url("").is_none());
    }
}
