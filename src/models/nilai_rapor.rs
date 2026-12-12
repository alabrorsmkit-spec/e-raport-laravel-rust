use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "nilai_rapor")]
pub struct NilaiRapor {
    pub id: u64,
    pub guru_mapel_kelas_id: u64,
    pub siswa_id: u64,
    pub pengetahuan: Option<f64>,
    pub keterampilan: Option<f64>,
    pub rerata_sumatif: Option<f64>,
    pub nilai_sas_snapshot: Option<f64>,
    pub nilai_rapor: Option<f64>,
    pub capaian_html: Option<String>,
    pub capaian_plain: Option<String>,
    #[default]
    pub capaian_manual: bool,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
