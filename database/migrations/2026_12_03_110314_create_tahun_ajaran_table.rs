use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("tahun_ajaran", |table| {
            table.id();
            table.string("nama").unique();
            table.boolean("is_active").default(false);
            table.timestamps();
        })
        .await
}
