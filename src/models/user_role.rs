use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "user_roles")]
pub struct UserRole {
    pub id: u64,
    pub user_id: u64,
    pub role: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
