use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("catatan_wali_kelas", |table| {
            table.id();
            table.foreign_id("kelas_id").references("kelas").cascade_on_delete();
            table.foreign_id("siswa_id").references("siswa").cascade_on_delete();
            table.string("semester");
            table.text("catatan_html").nullable();
            table.text("catatan_plain").nullable();
            table.timestamps();
            table.unique(&["kelas_id", "siswa_id", "semester"]);
        })
        .await?;

    tx.schema()
        .create("kehadiran", |table| {
            table.id();
            table.foreign_id("kelas_id").references("kelas").cascade_on_delete();
            table.foreign_id("siswa_id").references("siswa").cascade_on_delete();
            table.string("semester");
            table.integer("sakit").default(0);
            table.integer("izin").default(0);
            table.integer("alpa").default(0);
            table.timestamps();
            table.unique(&["kelas_id", "siswa_id", "semester"]);
        })
        .await?;

    tx.schema()
        .create("pengaturans", |table| {
            table.id();
            table.string("key").unique();
            table.text("value").nullable();
            table.timestamps();
        })
        .await?;

    tx.schema()
        .create("audit_log", |table| {
            table.id();
            table.foreign_id("user_id").nullable().references("users").null_on_delete();
            table.string("username");
            table.string("aksi");
            table.text("keterangan").nullable();
            table.timestamps();
        })
        .await
}
