use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("guru_mapel_kelas", |table| {
            table.integer("bobot_sumatif").default(0);
            table.integer("bobot_sas").default(0);
            table.double("predikat_sangat_baik").nullable();
            table.double("predikat_baik").nullable();
            table.double("predikat_cukup").nullable();
            table.timestamp("dikirim_pada").nullable();
        })
        .await?;

    tx.schema()
        .create("tp_lingkup_materi", |table| {
            table.id();
            table
                .foreign_id("guru_mapel_kelas_id")
                .references("guru_mapel_kelas")
                .cascade_on_delete();
            table.integer("urutan");
            table.string("judul");
            table.text("ringkasan_html").nullable();
            table.text("ringkasan_plain").nullable();
            table.double("batas_ketercapaian").default(75.0);
            table.timestamps();
        })
        .await?;

    tx.schema()
        .create("nilai_sumatif", |table| {
            table.id();
            table
                .foreign_id("guru_mapel_kelas_id")
                .references("guru_mapel_kelas")
                .cascade_on_delete();
            table.foreign_id("siswa_id").references("siswa").cascade_on_delete();
            table
                .foreign_id("tp_id")
                .references("tp_lingkup_materi")
                .cascade_on_delete();
            table.double("nilai");
            table.timestamps();
            table.unique(&["guru_mapel_kelas_id", "siswa_id", "tp_id"]);
        })
        .await?;

    tx.schema()
        .create("nilai_sas", |table| {
            table.id();
            table
                .foreign_id("guru_mapel_kelas_id")
                .references("guru_mapel_kelas")
                .cascade_on_delete();
            table.foreign_id("siswa_id").references("siswa").cascade_on_delete();
            table.double("nilai");
            table.timestamps();
            table.unique(&["guru_mapel_kelas_id", "siswa_id"]);
        })
        .await?;

    tx.schema()
        .create("nilai_rapor", |table| {
            table.id();
            table
                .foreign_id("guru_mapel_kelas_id")
                .references("guru_mapel_kelas")
                .cascade_on_delete();
            table.foreign_id("siswa_id").references("siswa").cascade_on_delete();
            table.double("rerata_sumatif").nullable();
            table.double("nilai_sas_snapshot").nullable();
            table.double("nilai_rapor").nullable();
            table.text("capaian_html").nullable();
            table.text("capaian_plain").nullable();
            table.boolean("capaian_manual").default(false);
            table.timestamps();
            table.unique(&["guru_mapel_kelas_id", "siswa_id"]);
        })
        .await
}
