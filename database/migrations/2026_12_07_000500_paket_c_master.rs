use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("mapel", |table| {
            table.string("kode").nullable();
            table.integer("alokasi_jam").nullable();
        })
        .await?;

    tx.schema()
        .alter("siswa", |table| {
            table.string("nama_ayah").nullable();
            table.string("pekerjaan_ayah").nullable();
            table.string("nama_ibu").nullable();
            table.string("pekerjaan_ibu").nullable();
            table.string("nama_wali").nullable();
            table.string("pekerjaan_wali").nullable();
            table.string("telepon_ortu").nullable();
            table.string("status").default("aktif");
        })
        .await?;

    tx.schema()
        .alter("guru", |table| {
            table.string("telepon").nullable();
            table.string("status_kepegawaian").nullable();
        })
        .await?;

    tx.schema()
        .create("log_aktivitas", |table| {
            table.id();
            table.foreign_id("user_id").nullable().references("users").null_on_delete();
            table.string("username");
            table.string("aksi");
            table.string("ip").nullable();
            table.timestamps();
        })
        .await
}
