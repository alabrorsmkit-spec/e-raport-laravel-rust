use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("materi_pembelajaran", |table| {
            table.id();
            table
                .foreign_id("guru_mapel_kelas_id")
                .references("guru_mapel_kelas")
                .cascade_on_delete();
            table.string("judul");
            table.text("deskripsi").nullable();
            table.string("tautan").nullable();
            table.timestamps();
        })
        .await?;
    tx.schema()
        .alter("catatan_wali_kelas", |table| {
            table.text("karakter_html").nullable();
            table.text("karakter_plain").nullable();
        })
        .await
}
