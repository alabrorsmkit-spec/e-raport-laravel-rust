use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "prestasi")]
pub struct Prestasi {
    pub id: u64,
    pub kelas_id: u64,
    pub siswa_id: u64,
    pub semester: String,
    pub nama_prestasi: String,
    pub tingkat: Option<String>,
    pub keterangan: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
