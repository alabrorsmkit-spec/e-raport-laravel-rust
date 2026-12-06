use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "audit_log")]
pub struct AuditLog {
    pub id: u64,
    pub user_id: Option<u64>,
    pub username: String,
    pub aksi: String,
    pub keterangan: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
