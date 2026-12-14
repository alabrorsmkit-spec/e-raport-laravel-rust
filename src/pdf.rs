//! Penulis PDF minimal tanpa dependensi: halaman A4, fon Helvetica bawaan
//! PDF (reguler & tebal), teks dan garis — cukup untuk rapor, leger, dan
//! daftar nilai. Koordinat memakai titik (pt) dari KIRI ATAS halaman.

pub const LEBAR: f64 = 595.28; // A4
pub const TINGGI: f64 = 841.89;

/// Gambar siap semat sebagai XObject: aliran sudah terfilter
/// (FlateDecode RGB mentah atau DCTDecode JPEG), lihat `crate::logo`.
pub struct GambarPdf {
    pub lebar: u32,
    pub tinggi: u32,
    pub aliran: Vec<u8>,
    pub filter: &'static str,
    pub ruang_warna: &'static str,
}

pub struct DokumenPdf {
    halaman: Vec<String>,
    kini: String,
    stempel: Vec<(usize, String)>,
    gambar: Vec<GambarPdf>,
    lebar: f64,
    tinggi: f64,
}

/// Perkiraan lebar teks Helvetica (pt) — cukup akurat untuk pembungkusan
/// baris dan perataan tengah/kanan pada ukuran rapor.
pub fn lebar_teks(isi: &str, ukuran: f64, tebal: bool) -> f64 {
    let mut faktor = 0.0;
    for c in isi.chars() {
        faktor += match c {
            ' ' | '.' | ',' | ':' | ';' | '\'' | '!' | '|' => 0.28,
            'i' | 'l' | 'j' => 0.26,
            'f' | 't' => 0.33,
            'm' | 'w' => 0.83,
            'M' | 'W' => 0.92,
            'A'..='Z' => 0.66,
            '0'..='9' => 0.56,
            '-' => 0.36,
            '(' | ')' => 0.36,
            _ => 0.50,
        };
    }
    faktor * ukuran * if tebal { 1.04 } else { 1.0 }
}

/// Bungkus teks menjadi baris-baris yang muat pada lebar (pt) tertentu.
/// Lebar efektif dikurangi 7% sebagai margin aman: perkiraan lebar huruf
/// cenderung sedikit lebih sempit daripada lebar Helvetica sebenarnya.
pub fn bungkus(teks: &str, lebar: f64, ukuran: f64, tebal: bool) -> Vec<String> {
    let lebar = lebar * 0.93;
    let mut baris: Vec<String> = Vec::new();
    for paragraf in teks.split('\n') {
        let mut kini = String::new();
        for kata in paragraf.split_whitespace() {
            // Kata yang lebih panjang dari satu baris penuh: potong paksa.
            let mut sisa = kata;
            while lebar_teks(sisa, ukuran, tebal) > lebar && sisa.chars().count() > 1 {
                let mut ambil = 1usize;
                while ambil < sisa.chars().count()
                    && lebar_teks(&sisa.chars().take(ambil + 1).collect::<String>(), ukuran, tebal) <= lebar
                {
                    ambil += 1;
                }
                if !kini.is_empty() {
                    baris.push(std::mem::take(&mut kini));
                }
                baris.push(sisa.chars().take(ambil).collect());
                sisa = &sisa[sisa.char_indices().nth(ambil).map(|(i, _)| i).unwrap_or(sisa.len())..];
            }
            let calon = if kini.is_empty() { sisa.to_string() } else { format!("{kini} {sisa}") };
            if lebar_teks(&calon, ukuran, tebal) <= lebar || kini.is_empty() {
                kini = calon;
            } else {
                baris.push(std::mem::take(&mut kini));
                kini = sisa.to_string();
            }
        }
        baris.push(kini);
    }
    if baris.is_empty() {
        baris.push(String::new());
    }
    baris
}

fn lolos(teks: &str) -> String {
    let mut hasil = String::new();
    for c in teks.chars() {
        match c {
            '(' => hasil.push_str("\\("),
            ')' => hasil.push_str("\\)"),
            '\\' => hasil.push_str("\\\\"),
            c if (c as u32) < 128 => hasil.push(c),
            // WinAnsi: beberapa aksen umum; sisanya diganti '?'.
            'é' => hasil.push_str("\\351"),
            'è' => hasil.push_str("\\350"),
            '—' => hasil.push_str("\\227"),
            '–' => hasil.push_str("\\226"),
            _ => hasil.push('?'),
        }
    }
    hasil
}

impl DokumenPdf {
    pub fn baru() -> Self {
        Self {
            halaman: Vec::new(),
            kini: String::new(),
            stempel: Vec::new(),
            gambar: Vec::new(),
            lebar: LEBAR,
            tinggi: TINGGI,
        }
    }

    /// Dokumen A4 landscape (lebar/tinggi ditukar) — dipakai leger.
    pub fn baru_landscape() -> Self {
        Self {
            halaman: Vec::new(),
            kini: String::new(),
            stempel: Vec::new(),
            gambar: Vec::new(),
            lebar: TINGGI,
            tinggi: LEBAR,
        }
    }

    /// Lebar halaman efektif dokumen ini (pt).
    pub fn lebar(&self) -> f64 {
        self.lebar
    }

    /// Tinggi halaman efektif dokumen ini (pt).
    pub fn tinggi(&self) -> f64 {
        self.tinggi
    }

    /// Indeks halaman yang sedang digambar (0-based, global dalam dokumen).
    pub fn indeks_halaman(&self) -> usize {
        self.halaman.len()
    }

    fn fragmen_teks(x: f64, y: f64, ukuran: f64, tebal: bool, isi: &str, tinggi: f64) -> String {
        let fon = if tebal { "F2" } else { "F1" };
        let yy = tinggi - y;
        format!("BT /{fon} {ukuran:.1} Tf 1 0 0 1 {x:.1} {yy:.1} Tm ({}) Tj ET\n", lolos(isi))
    }

    /// Teks yang ditempel belakangan ke halaman tertentu (untuk footer
    /// bernomor halaman yang baru diketahui setelah dokumen selesai digambar).
    pub fn teks_stempel(&mut self, halaman: usize, x: f64, y: f64, ukuran: f64, tebal: bool, isi: &str) {
        let frag = Self::fragmen_teks(x, y, ukuran, tebal, isi, self.tinggi);
        self.stempel.push((halaman, frag));
    }

    /// Teks rata kanan: ujung kanan teks tepat di x.
    pub fn teks_kanan(&mut self, x: f64, y: f64, ukuran: f64, tebal: bool, isi: &str) {
        let mulai = x - lebar_teks(isi, ukuran, tebal);
        self.teks(mulai.max(0.0), y, ukuran, tebal, isi);
    }

    /// Kotak kosong (garis tepi saja).
    pub fn persegi(&mut self, x: f64, y: f64, lebar: f64, tinggi: f64, tebal_garis: f64) {
        self.kini.push_str(&format!(
            "{tebal_garis:.1} w {:.1} {:.1} {:.1} {:.1} re S\n",
            x,
            self.tinggi - y - tinggi,
            lebar,
            tinggi
        ));
    }

    /// Kotak berisi abu-abu (0.0 hitam .. 1.0 putih) untuk latar header tabel.
    pub fn persegi_isi(&mut self, x: f64, y: f64, lebar: f64, tinggi: f64, abu: f64) {
        self.kini.push_str(&format!(
            "{abu:.2} g {:.1} {:.1} {:.1} {:.1} re f 0 g\n",
            x,
            self.tinggi - y - tinggi,
            lebar,
            tinggi
        ));
    }

    /// Teks pada (x, y) dari kiri atas. `tebal` memakai Helvetica-Bold.
    pub fn teks(&mut self, x: f64, y: f64, ukuran: f64, tebal: bool, isi: &str) {
        let frag = Self::fragmen_teks(x, y, ukuran, tebal, isi, self.tinggi);
        self.kini.push_str(&frag);
    }

    /// Teks rata tengah pada lebar halaman.
    pub fn teks_tengah(&mut self, y: f64, ukuran: f64, tebal: bool, isi: &str) {
        let lebar = lebar_teks(isi, ukuran, tebal);
        let x = ((self.lebar - lebar) / 2.0).max(20.0);
        self.teks(x, y, ukuran, tebal, isi);
    }

    pub fn garis(&mut self, x1: f64, y1: f64, x2: f64, y2: f64, tebal_garis: f64) {
        self.kini.push_str(&format!(
            "{tebal_garis:.1} w {:.1} {:.1} m {:.1} {:.1} l S\n",
            x1,
            self.tinggi - y1,
            x2,
            self.tinggi - y2
        ));
    }

    /// Daftarkan gambar untuk disematkan sekali dan dipakai di banyak
    /// halaman; mengembalikan indeks untuk `gambar`.
    pub fn tambah_gambar(&mut self, gambar: GambarPdf) -> usize {
        self.gambar.push(gambar);
        self.gambar.len() - 1
    }

    /// Gambar pada (x, y) dari kiri atas dengan ukuran pt tertentu.
    pub fn gambar(&mut self, indeks: usize, x: f64, y: f64, lebar: f64, tinggi: f64) {
        self.kini.push_str(&format!(
            "q {lebar:.1} 0 0 {tinggi:.1} {x:.1} {:.1} cm /Im{indeks} Do Q\n",
            self.tinggi - y - tinggi
        ));
    }

    pub fn halaman_baru(&mut self) {
        let selesai = std::mem::take(&mut self.kini);
        self.halaman.push(selesai);
    }

    pub fn selesai(mut self) -> Vec<u8> {
        self.halaman_baru();
        let stempel = std::mem::take(&mut self.stempel);
        for (halaman, frag) in stempel {
            if let Some(isi) = self.halaman.get_mut(halaman) {
                isi.push_str(&frag);
            }
        }
        let mut objek: Vec<Vec<u8>> = Vec::new();
        // 1: katalog, 2: pages, 3: Helvetica, 4: Helvetica-Bold
        objek.push(b"<< /Type /Catalog /Pages 2 0 R >>".to_vec());
        let anak: Vec<String> = self.halaman.iter().enumerate().map(|(i, _)| format!("{} 0 R", 5 + i * 2)).collect();
        objek.push(format!("<< /Type /Pages /Kids [{}] /Count {} >>", anak.join(" "), self.halaman.len()).into_bytes());
        objek.push(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>".to_vec());
        objek.push(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>".to_vec());
        // Objek gambar menyusul sesudah semua halaman + alirannya.
        let objek_gambar_awal = 5 + self.halaman.len() * 2;
        let xobject = if self.gambar.is_empty() {
            String::new()
        } else {
            let daftar: Vec<String> = self
                .gambar
                .iter()
                .enumerate()
                .map(|(i, _)| format!("/Im{i} {} 0 R", objek_gambar_awal + i))
                .collect();
            format!(" /XObject << {} >>", daftar.join(" "))
        };
        for (i, isi) in self.halaman.iter().enumerate() {
            objek.push(
                format!(
                    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {} {}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>{xobject} >> /Contents {} 0 R >>",
                    self.lebar,
                    self.tinggi,
                    6 + i * 2
                )
                .into_bytes(),
            );
            let mut aliran = format!("<< /Length {} >>\nstream\n", isi.len()).into_bytes();
            aliran.extend_from_slice(isi.as_bytes());
            aliran.extend_from_slice(b"\nendstream");
            objek.push(aliran);
        }
        for gambar in &self.gambar {
            let mut aliran = format!(
                "<< /Type /XObject /Subtype /Image /Width {} /Height {} /ColorSpace /{} /BitsPerComponent 8 /Filter /{} /Length {} >>\nstream\n",
                gambar.lebar,
                gambar.tinggi,
                gambar.ruang_warna,
                gambar.filter,
                gambar.aliran.len()
            )
            .into_bytes();
            aliran.extend_from_slice(&gambar.aliran);
            aliran.extend_from_slice(b"\nendstream");
            objek.push(aliran);
        }

        let mut keluar: Vec<u8> = Vec::new();
        keluar.extend_from_slice(b"%PDF-1.4\n");
        let mut offset: Vec<usize> = Vec::new();
        for (i, obj) in objek.iter().enumerate() {
            offset.push(keluar.len());
            keluar.extend_from_slice(format!("{} 0 obj\n", i + 1).as_bytes());
            keluar.extend_from_slice(obj);
            keluar.extend_from_slice(b"\nendobj\n");
        }
        let xref = keluar.len();
        keluar.extend_from_slice(format!("xref\n0 {}\n", objek.len() + 1).as_bytes());
        keluar.extend_from_slice(b"0000000000 65535 f \n");
        for off in &offset {
            keluar.extend_from_slice(format!("{off:010} 00000 n \n").as_bytes());
        }
        keluar.extend_from_slice(
            format!("trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF", objek.len() + 1).as_bytes(),
        );
        keluar
    }
}

/// Gambar tabel sederhana: header tebal + baris; mengembalikan y berikutnya.
/// Kolom: (judul, lebar pt). Sel teks dipotong sesuai lebar.
pub fn tabel(doc: &mut DokumenPdf, mut y: f64, x_awal: f64, kolom: &[(&str, f64)], baris: &[Vec<String>]) -> f64 {
    let tinggi_baris = 15.0;
    // Header
    let mut x = x_awal;
    for (judul, lebar) in kolom {
        doc.teks(x + 2.0, y + 11.0, 9.0, true, judul);
        x += lebar;
    }
    doc.garis(x_awal, y + 14.0, x, y + 14.0, 1.0);
    y += tinggi_baris;
    for b in baris {
        if y > doc.tinggi() - 50.0 {
            doc.halaman_baru();
            y = 40.0;
        }
        let mut x = x_awal;
        for (i, sel) in b.iter().enumerate() {
            let lebar = kolom.get(i).map(|k| k.1).unwrap_or(60.0);
            let maks_karakter = (lebar / 5.2) as usize;
            let tampil: String = if sel.chars().count() > maks_karakter && maks_karakter > 3 {
                sel.chars().take(maks_karakter - 3).collect::<String>() + "..."
            } else {
                sel.clone()
            };
            doc.teks(x + 2.0, y + 11.0, 9.0, false, &tampil);
            x += lebar;
        }
        doc.garis(x_awal, y + 14.0, x, y + 14.0, 0.4);
        y += tinggi_baris;
    }
    y
}
