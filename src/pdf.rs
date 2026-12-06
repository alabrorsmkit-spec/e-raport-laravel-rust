//! Penulis PDF minimal tanpa dependensi: halaman A4, fon Helvetica bawaan
//! PDF (reguler & tebal), teks dan garis — cukup untuk rapor, leger, dan
//! daftar nilai. Koordinat memakai titik (pt) dari KIRI ATAS halaman.

const LEBAR: f64 = 595.28; // A4
const TINGGI: f64 = 841.89;

pub struct DokumenPdf {
    halaman: Vec<String>,
    kini: String,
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
        Self { halaman: Vec::new(), kini: String::new() }
    }

    /// Teks pada (x, y) dari kiri atas. `tebal` memakai Helvetica-Bold.
    pub fn teks(&mut self, x: f64, y: f64, ukuran: f64, tebal: bool, isi: &str) {
        let fon = if tebal { "F2" } else { "F1" };
        let yy = TINGGI - y;
        self.kini.push_str(&format!(
            "BT /{fon} {ukuran:.1} Tf 1 0 0 1 {x:.1} {yy:.1} Tm ({}) Tj ET\n",
            lolos(isi)
        ));
    }

    /// Teks rata tengah pada lebar halaman.
    pub fn teks_tengah(&mut self, y: f64, ukuran: f64, tebal: bool, isi: &str) {
        // Perkiraan lebar Helvetica: ~0.52 * ukuran per karakter.
        let lebar = isi.chars().count() as f64 * ukuran * 0.52;
        let x = ((LEBAR - lebar) / 2.0).max(20.0);
        self.teks(x, y, ukuran, tebal, isi);
    }

    pub fn garis(&mut self, x1: f64, y1: f64, x2: f64, y2: f64, tebal_garis: f64) {
        self.kini.push_str(&format!(
            "{tebal_garis:.1} w {:.1} {:.1} m {:.1} {:.1} l S\n",
            x1,
            TINGGI - y1,
            x2,
            TINGGI - y2
        ));
    }

    pub fn halaman_baru(&mut self) {
        let selesai = std::mem::take(&mut self.kini);
        self.halaman.push(selesai);
    }

    pub fn selesai(mut self) -> Vec<u8> {
        self.halaman_baru();
        let mut objek: Vec<Vec<u8>> = Vec::new();
        // 1: katalog, 2: pages, 3: Helvetica, 4: Helvetica-Bold
        objek.push(b"<< /Type /Catalog /Pages 2 0 R >>".to_vec());
        let anak: Vec<String> = self.halaman.iter().enumerate().map(|(i, _)| format!("{} 0 R", 5 + i * 2)).collect();
        objek.push(format!("<< /Type /Pages /Kids [{}] /Count {} >>", anak.join(" "), self.halaman.len()).into_bytes());
        objek.push(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>".to_vec());
        objek.push(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>".to_vec());
        for (i, isi) in self.halaman.iter().enumerate() {
            let _ = i;
            objek.push(
                format!(
                    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {LEBAR} {TINGGI}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {} 0 R >>",
                    6 + i * 2
                )
                .into_bytes(),
            );
            let mut aliran = format!("<< /Length {} >>\nstream\n", isi.len()).into_bytes();
            aliran.extend_from_slice(isi.as_bytes());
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
        if y > TINGGI - 50.0 {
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
