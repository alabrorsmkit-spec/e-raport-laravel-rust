use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("guru_mapel_kelas", |table| {
            table.integer("bobot_tugas").default(1);
            table.integer("bobot_uh").default(1);
            table.integer("bobot_uts").default(1);
            table.integer("bobot_uas").default(1);
        })
        .await?;
    tx.schema()
        .alter("nilai_rapor", |table| {
            table.double("pengetahuan").nullable();
            table.double("keterampilan").nullable();
        })
        .await?;
    tx.schema()
        .create("nilai_komponen", |table| {
            table.id();
            table
                .foreign_id("guru_mapel_kelas_id")
                .references("guru_mapel_kelas")
                .cascade_on_delete();
            table.foreign_id("siswa_id").references("siswa").cascade_on_delete();
            table.double("tugas").nullable();
            table.double("uh").nullable();
            table.double("uts").nullable();
            table.double("uas").nullable();
            table.double("keterampilan").nullable();
            table.string("sikap_predikat").nullable();
            table.text("sikap_deskripsi").nullable();
            table.timestamps();
            table.unique(&["guru_mapel_kelas_id", "siswa_id"]);
        })
        .await?;
    tx.schema()
        .create("absensi", |table| {
            table.id();
            table
                .foreign_id("guru_mapel_kelas_id")
                .references("guru_mapel_kelas")
                .cascade_on_delete();
            table.foreign_id("siswa_id").references("siswa").cascade_on_delete();
            table.date("tanggal");
            table.string("status");
            table.timestamps();
            table.unique(&["guru_mapel_kelas_id", "siswa_id", "tanggal"]);
        })
        .await
}
