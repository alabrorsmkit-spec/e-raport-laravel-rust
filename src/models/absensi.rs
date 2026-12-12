use laravel::model::model;
use laravel::time::Timestamp;
use laravel::time::civil::Date;

#[model(table = "absensi")]
pub struct Absensi {
    pub id: u64,
    pub guru_mapel_kelas_id: u64,
    pub siswa_id: u64,
    pub tanggal: Date,
    pub status: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
