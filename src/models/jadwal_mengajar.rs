use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "jadwal_mengajar")]
pub struct JadwalMengajar {
    pub id: u64,
    pub guru_mapel_kelas_id: u64,
    pub hari: String,
    pub jam_mulai: String,
    pub jam_selesai: String,
    pub ruang: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
