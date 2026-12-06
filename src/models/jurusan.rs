use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "jurusan")]
pub struct Jurusan {
    pub id: u64,
    pub nama: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
