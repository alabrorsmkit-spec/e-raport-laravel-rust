use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    // Model penilaian kembali ke ala RDM: Sumatif (per TP) + SAS.
    // guru_mapel_kelas mendapat kolom jam per minggu per pengampu (halaman Bobot RDM).
    tx.schema()
        .alter("guru_mapel_kelas", |table| {
            table.integer("jam_per_minggu").nullable();
        })
        .await?;
    Ok(())
}
