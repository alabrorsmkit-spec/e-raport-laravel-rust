use laravel::model::model;
use laravel::time::civil::Date;
use laravel::time::Timestamp;

#[model(table = "siswa")]
pub struct Siswa {
    pub id: u64,
    pub nama: String,
    pub nis: String,
    pub nisn: Option<String>,
    pub jenis_kelamin: Option<String>,
    pub tempat_lahir: Option<String>,
    pub tanggal_lahir: Option<Date>,
    pub agama: Option<String>,
    pub alamat: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
