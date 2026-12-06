use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "personal_access_tokens")]
pub struct PersonalAccessToken {
    pub id: u64,
    pub user_id: u64,
    pub name: String,
    #[serde(skip)]
    pub token: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
