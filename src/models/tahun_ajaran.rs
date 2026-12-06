use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "tahun_ajaran")]
pub struct TahunAjaran {
    pub id: u64,
    pub nama: String,
    pub is_active: bool,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
