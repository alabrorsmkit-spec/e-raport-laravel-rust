use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "materi_pembelajaran")]
pub struct MateriPembelajaran {
    pub id: u64,
    pub guru_mapel_kelas_id: u64,
    pub judul: String,
    pub deskripsi: Option<String>,
    pub tautan: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
