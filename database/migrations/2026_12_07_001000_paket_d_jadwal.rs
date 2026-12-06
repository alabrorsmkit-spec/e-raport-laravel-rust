use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("jadwal_mengajar", |table| {
            table.id();
            table
                .foreign_id("guru_mapel_kelas_id")
                .references("guru_mapel_kelas")
                .cascade_on_delete();
            table.string("hari");
            table.string("jam_mulai");
            table.string("jam_selesai");
            table.string("ruang").nullable();
            table.timestamps();
        })
        .await
}
