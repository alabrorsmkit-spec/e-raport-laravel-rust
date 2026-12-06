use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "catatan_wali_kelas")]
pub struct CatatanWaliKelas {
    pub id: u64,
    pub kelas_id: u64,
    pub siswa_id: u64,
    pub semester: String,
    pub catatan_html: Option<String>,
    pub catatan_plain: Option<String>,
    pub karakter_html: Option<String>,
    pub karakter_plain: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
