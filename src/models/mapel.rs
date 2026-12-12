use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "mapel")]
pub struct Mapel {
    pub id: u64,
    pub nama: String,
    pub kode: Option<String>,
    pub alokasi_jam: Option<i64>,
    pub kelompok: Option<String>,
    pub urutan_rapor: Option<i64>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
