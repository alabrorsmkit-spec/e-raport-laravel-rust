use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "guru_mapel_kelas")]
pub struct GuruMapelKelas {
    pub id: u64,
    pub guru_id: u64,
    pub mapel_id: u64,
    pub kelas_id: u64,
    pub semester: String,
    #[default]
    pub bobot_sumatif: i64,
    #[default]
    pub bobot_sas: i64,
    #[default]
    pub bobot_tugas: i64,
    #[default]
    pub bobot_uh: i64,
    #[default]
    pub bobot_uts: i64,
    #[default]
    pub bobot_uas: i64,
    pub jam_per_minggu: Option<i64>,
    pub predikat_sangat_baik: Option<f64>,
    pub predikat_baik: Option<f64>,
    pub predikat_cukup: Option<f64>,
    pub dikirim_pada: Option<Timestamp>,
    #[default]
    pub status_validasi: String,
    pub catatan_validasi: Option<String>,
    pub divalidasi_pada: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
