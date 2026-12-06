use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "kelas_siswa")]
pub struct KelasSiswa {
    pub id: u64,
    pub kelas_id: u64,
    pub siswa_id: u64,
    pub status: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
