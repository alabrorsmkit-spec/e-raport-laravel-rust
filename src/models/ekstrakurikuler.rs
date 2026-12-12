use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "ekstrakurikuler")]
pub struct Ekstrakurikuler {
    pub id: u64,
    pub kelas_id: u64,
    pub siswa_id: u64,
    pub semester: String,
    pub kegiatan: String,
    pub predikat: Option<String>,
    pub keterangan: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
