use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "tp_lingkup_materi")]
pub struct TpLingkupMateri {
    pub id: u64,
    pub guru_mapel_kelas_id: u64,
    pub urutan: i64,
    pub judul: String,
    pub ringkasan_html: Option<String>,
    pub ringkasan_plain: Option<String>,
    #[default]
    pub batas_ketercapaian: f64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
