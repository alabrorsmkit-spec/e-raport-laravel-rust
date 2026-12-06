use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "kehadiran")]
pub struct Kehadiran {
    pub id: u64,
    pub kelas_id: u64,
    pub siswa_id: u64,
    pub semester: String,
    #[default]
    pub sakit: i64,
    #[default]
    pub izin: i64,
    #[default]
    pub alpa: i64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
