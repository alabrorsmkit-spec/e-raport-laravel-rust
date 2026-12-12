use laravel::model::model;
use laravel::time::civil::Date;
use laravel::time::Timestamp;

#[model(table = "pkl")]
pub struct Pkl {
    pub id: u64,
    pub kelas_id: u64,
    pub siswa_id: u64,
    pub semester: String,
    pub nama_perusahaan: String,
    pub alamat: Option<String>,
    pub tanggal_mulai: Option<Date>,
    pub tanggal_selesai: Option<Date>,
    pub nilai: Option<f64>,
    pub keterangan: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
