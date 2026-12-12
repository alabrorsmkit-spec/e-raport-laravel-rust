use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "log_aktivitas")]
pub struct LogAktivitas {
    pub id: u64,
    pub user_id: Option<u64>,
    pub username: String,
    pub aksi: String,
    pub ip: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
