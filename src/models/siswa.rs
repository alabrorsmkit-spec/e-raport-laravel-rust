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
    pub nama_ayah: Option<String>,
    pub pekerjaan_ayah: Option<String>,
    pub nama_ibu: Option<String>,
    pub pekerjaan_ibu: Option<String>,
    pub nama_wali: Option<String>,
    pub pekerjaan_wali: Option<String>,
    pub telepon_ortu: Option<String>,
    pub status_dalam_keluarga: Option<String>,
    pub anak_ke: Option<i64>,
    pub sekolah_asal: Option<String>,
    pub diterima_kelas: Option<String>,
    pub diterima_tanggal: Option<Date>,
    pub alamat_ortu: Option<String>,
    pub alamat_wali: Option<String>,
    #[default]
    pub status: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
