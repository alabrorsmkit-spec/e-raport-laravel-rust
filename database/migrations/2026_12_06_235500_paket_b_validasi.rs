use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("guru_mapel_kelas", |table| {
            table.string("status_validasi").default("menunggu");
            table.text("catatan_validasi").nullable();
            table.timestamp("divalidasi_pada").nullable();
        })
        .await
}
