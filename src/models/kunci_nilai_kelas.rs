use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "kunci_nilai_kelas")]
pub struct KunciNilaiKelas {
    pub id: u64,
    pub kelas_id: u64,
    pub semester: String,
    pub dikunci_oleh: Option<u64>,
    pub dikunci_pada: Timestamp,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
