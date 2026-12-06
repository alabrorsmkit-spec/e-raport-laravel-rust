use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "kokurikuler")]
pub struct Kokurikuler {
    pub id: u64,
    pub kelas_id: u64,
    pub siswa_id: u64,
    pub semester: String,
    pub deskripsi_html: Option<String>,
    pub deskripsi_plain: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
