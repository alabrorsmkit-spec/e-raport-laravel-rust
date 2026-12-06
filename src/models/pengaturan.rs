use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "pengaturans")]
pub struct Pengaturan {
    pub id: u64,
    pub key: String,
    pub value: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
