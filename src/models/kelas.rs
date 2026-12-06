use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "kelas")]
pub struct Kelas {
    pub id: u64,
    pub tahun_ajaran_id: u64,
    pub jurusan_id: u64,
    pub tingkat: i64,
    pub nomor_rombel: String,
    pub kurikulum: Option<String>,
    pub wali_kelas_id: Option<u64>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
