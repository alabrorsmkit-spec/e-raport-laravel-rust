use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    // Field tambahan untuk lembar Identitas Peserta Didik ala RDM:
    // status dalam keluarga, anak ke, sekolah asal, penerimaan, alamat
    // orang tua, dan alamat wali (nama/pekerjaan wali sudah ada).
    tx.schema()
        .alter("siswa", |table| {
            table.string("status_dalam_keluarga").nullable();
            table.integer("anak_ke").nullable();
            table.string("sekolah_asal").nullable();
            table.string("diterima_kelas").nullable();
            table.date("diterima_tanggal").nullable();
            table.string("alamat_ortu").nullable();
            table.string("alamat_wali").nullable();
        })
        .await
}
