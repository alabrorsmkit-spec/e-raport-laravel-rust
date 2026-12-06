use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "keputusan_kenaikan")]
pub struct KeputusanKenaikan {
    pub id: u64,
    pub kelas_id: u64,
    pub siswa_id: u64,
    pub tahun_ajaran_id: u64,
    pub keputusan: String,
    pub keterangan: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
