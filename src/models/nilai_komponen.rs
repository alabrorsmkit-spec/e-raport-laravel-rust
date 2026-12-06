use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "nilai_komponen")]
pub struct NilaiKomponen {
    pub id: u64,
    pub guru_mapel_kelas_id: u64,
    pub siswa_id: u64,
    pub tugas: Option<f64>,
    pub uh: Option<f64>,
    pub uts: Option<f64>,
    pub uas: Option<f64>,
    pub keterampilan: Option<f64>,
    pub sikap_predikat: Option<String>,
    pub sikap_deskripsi: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
