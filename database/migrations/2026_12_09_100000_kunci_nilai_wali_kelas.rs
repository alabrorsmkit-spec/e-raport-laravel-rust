use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    // Kunci nilai tingkat kelas oleh wali kelas (ala RDM): satu baris per
    // kelas per semester; adanya baris berarti nilai kelas itu terkunci.
    tx.schema()
        .create("kunci_nilai_kelas", |table| {
            table.id();
            table
                .foreign_id("kelas_id")
                .references("kelas")
                .cascade_on_delete();
            table.string("semester");
            table
                .foreign_id("dikunci_oleh")
                .nullable()
                .references("guru")
                .null_on_delete();
            table.timestamp("dikunci_pada");
            table.unique(&["kelas_id", "semester"]);
            table.timestamps();
        })
        .await
}
