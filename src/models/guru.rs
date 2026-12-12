use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "guru")]
pub struct Guru {
    pub id: u64,
    pub user_id: Option<u64>,
    pub nama: String,
    pub nik: String,
    pub nip: Option<String>,
    pub telepon: Option<String>,
    pub status_kepegawaian: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
