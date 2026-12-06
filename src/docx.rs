//! Pembuat DOCX minimal tanpa dependensi: ZIP tersimpan (stored, CRC-32
//! sendiri) berisi document.xml — paragraf + tabel berbingkai.
//! Fitur pembeda E-raport: ekspor rapor ke Word selain PDF.

fn crc32(data: &[u8]) -> u32 {
    let mut tabel = [0u32; 256];
    for (i, slot) in tabel.iter_mut().enumerate() {
        let mut c = i as u32;
        for _ in 0..8 {
            c = if c & 1 != 0 { 0xEDB88320 ^ (c >> 1) } else { c >> 1 };
        }
        *slot = c;
    }
    let mut crc = 0xFFFF_FFFFu32;
    for &b in data {
        crc = tabel[((crc ^ b as u32) & 0xFF) as usize] ^ (crc >> 8);
    }
    crc ^ 0xFFFF_FFFF
}

fn zip_simpan(berkas: &[(&str, &[u8])]) -> Vec<u8> {
    let mut keluar: Vec<u8> = Vec::new();
    let mut direktori: Vec<u8> = Vec::new();
    for (nama, isi) in berkas {
        let offset = keluar.len() as u32;
        let crc = crc32(isi);
        let ukuran = isi.len() as u32;
        // Local file header (stored)
        keluar.extend_from_slice(&0x04034b50u32.to_le_bytes());
        keluar.extend_from_slice(&20u16.to_le_bytes()); // versi
        keluar.extend_from_slice(&0x0800u16.to_le_bytes()); // flag UTF-8
        keluar.extend_from_slice(&0u16.to_le_bytes()); // metode stored
        keluar.extend_from_slice(&0u16.to_le_bytes()); // waktu
        keluar.extend_from_slice(&0x21u16.to_le_bytes()); // tanggal (1980-01-01-ish)
        keluar.extend_from_slice(&crc.to_le_bytes());
        keluar.extend_from_slice(&ukuran.to_le_bytes());
        keluar.extend_from_slice(&ukuran.to_le_bytes());
        keluar.extend_from_slice(&(nama.len() as u16).to_le_bytes());
        keluar.extend_from_slice(&0u16.to_le_bytes()); // extra
        keluar.extend_from_slice(nama.as_bytes());
        keluar.extend_from_slice(isi);
        // Central directory entry
        direktori.extend_from_slice(&0x02014b50u32.to_le_bytes());
        direktori.extend_from_slice(&20u16.to_le_bytes());
        direktori.extend_from_slice(&20u16.to_le_bytes());
        direktori.extend_from_slice(&0x0800u16.to_le_bytes());
        direktori.extend_from_slice(&0u16.to_le_bytes());
        direktori.extend_from_slice(&0u16.to_le_bytes());
        direktori.extend_from_slice(&0x21u16.to_le_bytes());
        direktori.extend_from_slice(&crc.to_le_bytes());
        direktori.extend_from_slice(&ukuran.to_le_bytes());
        direktori.extend_from_slice(&ukuran.to_le_bytes());
        direktori.extend_from_slice(&(nama.len() as u16).to_le_bytes());
        direktori.extend_from_slice(&0u16.to_le_bytes());
        direktori.extend_from_slice(&0u16.to_le_bytes());
        direktori.extend_from_slice(&0u16.to_le_bytes());
        direktori.extend_from_slice(&0u16.to_le_bytes());
        direktori.extend_from_slice(&0u32.to_le_bytes());
        direktori.extend_from_slice(&offset.to_le_bytes());
        direktori.extend_from_slice(nama.as_bytes());
    }
    let awal_direktori = keluar.len() as u32;
    let ukuran_direktori = direktori.len() as u32;
    keluar.extend_from_slice(&direktori);
    keluar.extend_from_slice(&0x06054b50u32.to_le_bytes());
    keluar.extend_from_slice(&0u16.to_le_bytes());
    keluar.extend_from_slice(&0u16.to_le_bytes());
    keluar.extend_from_slice(&(berkas.len() as u16).to_le_bytes());
    keluar.extend_from_slice(&(berkas.len() as u16).to_le_bytes());
    keluar.extend_from_slice(&ukuran_direktori.to_le_bytes());
    keluar.extend_from_slice(&awal_direktori.to_le_bytes());
    keluar.extend_from_slice(&0u16.to_le_bytes());
    keluar
}

fn lolos_xml(teks: &str) -> String {
    teks.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

pub struct DokumenWord {
    isi: String,
}

impl DokumenWord {
    pub fn baru() -> Self {
        Self { isi: String::new() }
    }

    pub fn judul(&mut self, teks: &str) {
        self.isi.push_str(&format!(
            "<w:p><w:pPr><w:jc w:val=\"center\"/><w:spacing w:after=\"120\"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val=\"32\"/></w:rPr><w:t>{}</w:t></w:r></w:p>",
            lolos_xml(teks)
        ));
    }

    pub fn subjudul(&mut self, teks: &str) {
        self.isi.push_str(&format!(
            "<w:p><w:pPr><w:jc w:val=\"center\"/><w:spacing w:after=\"200\"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val=\"24\"/></w:rPr><w:t>{}</w:t></w:r></w:p>",
            lolos_xml(teks)
        ));
    }

    pub fn paragraf(&mut self, teks: &str) {
        self.isi.push_str(&format!(
            "<w:p><w:pPr><w:spacing w:after=\"80\"/></w:pPr><w:r><w:rPr><w:sz w:val=\"22\"/></w:rPr><w:t xml:space=\"preserve\">{}</w:t></w:r></w:p>",
            lolos_xml(teks)
        ));
    }

    pub fn paragraf_tebal(&mut self, teks: &str) {
        self.isi.push_str(&format!(
            "<w:p><w:pPr><w:spacing w:before=\"160\" w:after=\"80\"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val=\"22\"/></w:rPr><w:t xml:space=\"preserve\">{}</w:t></w:r></w:p>",
            lolos_xml(teks)
        ));
    }

    pub fn tabel(&mut self, header: &[&str], baris: &[Vec<String>]) {
        let sel = |teks: &str, tebal: bool| {
            format!(
                "<w:tc><w:tcPr><w:tcW w:w=\"0\" w:type=\"auto\"/></w:tcPr><w:p><w:r><w:rPr>{}<w:sz w:val=\"20\"/></w:rPr><w:t xml:space=\"preserve\">{}</w:t></w:r></w:p></w:tc>",
                if tebal { "<w:b/>" } else { "" },
                lolos_xml(teks)
            )
        };
        let mut xml = String::from(
            "<w:tbl><w:tblPr><w:tblBorders><w:top w:val=\"single\" w:sz=\"6\"/><w:left w:val=\"single\" w:sz=\"6\"/><w:bottom w:val=\"single\" w:sz=\"6\"/><w:right w:val=\"single\" w:sz=\"6\"/><w:insideH w:val=\"single\" w:sz=\"4\"/><w:insideV w:val=\"single\" w:sz=\"4\"/></w:tblBorders></w:tblPr>",
        );
        xml.push_str("<w:tr>");
        for h in header {
            xml.push_str(&sel(h, true));
        }
        xml.push_str("</w:tr>");
        for b in baris {
            xml.push_str("<w:tr>");
            for s in b {
                xml.push_str(&sel(s, false));
            }
            xml.push_str("</w:tr>");
        }
        xml.push_str("</w:tbl>");
        self.isi.push_str(&xml);
        self.paragraf("");
    }

    pub fn selesai(self) -> Vec<u8> {
        let document = format!(
            "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\
             <w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\">\
             <w:body>{}<w:sectPr><w:pgSz w:w=\"11906\" w:h=\"16838\"/><w:pgMar w:top=\"1134\" w:bottom=\"1134\" w:left=\"1134\" w:right=\"1134\"/></w:sectPr></w:body></w:document>",
            self.isi
        );
        let content_types = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\
            <Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\">\
            <Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/>\
            <Default Extension=\"xml\" ContentType=\"application/xml\"/>\
            <Override PartName=\"/word/document.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml\"/></Types>";
        let rels = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\
            <Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">\
            <Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"word/document.xml\"/></Relationships>";
        zip_simpan(&[
            ("[Content_Types].xml", content_types.as_bytes()),
            ("_rels/.rels", rels.as_bytes()),
            ("word/document.xml", document.as_bytes()),
        ])
    }
}
