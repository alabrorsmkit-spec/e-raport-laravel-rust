use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "nilai_sumatif")]
pub struct NilaiSumatif {
    pub id: u64,
    pub guru_mapel_kelas_id: u64,
    pub siswa_id: u64,
    pub tp_id: u64,
    pub nilai: f64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
