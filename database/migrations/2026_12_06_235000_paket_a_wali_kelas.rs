use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("ekstrakurikuler", |table| {
            table.id();
            table.foreign_id("kelas_id").references("kelas").cascade_on_delete();
            table.foreign_id("siswa_id").references("siswa").cascade_on_delete();
            table.string("semester");
            table.string("kegiatan");
            table.string("predikat").nullable();
            table.text("keterangan").nullable();
            table.timestamps();
        })
        .await?;

    tx.schema()
        .create("prestasi", |table| {
            table.id();
            table.foreign_id("kelas_id").references("kelas").cascade_on_delete();
            table.foreign_id("siswa_id").references("siswa").cascade_on_delete();
            table.string("semester");
            table.string("nama_prestasi");
            table.string("tingkat").nullable();
            table.text("keterangan").nullable();
            table.timestamps();
        })
        .await?;

    tx.schema()
        .create("kokurikuler", |table| {
            table.id();
            table.foreign_id("kelas_id").references("kelas").cascade_on_delete();
            table.foreign_id("siswa_id").references("siswa").cascade_on_delete();
            table.string("semester");
            table.text("deskripsi_html").nullable();
            table.text("deskripsi_plain").nullable();
            table.timestamps();
            table.unique(&["kelas_id", "siswa_id", "semester"]);
        })
        .await?;

    tx.schema()
        .create("pkl", |table| {
            table.id();
            table.foreign_id("kelas_id").references("kelas").cascade_on_delete();
            table.foreign_id("siswa_id").references("siswa").cascade_on_delete();
            table.string("semester");
            table.string("nama_perusahaan");
            table.string("alamat").nullable();
            table.date("tanggal_mulai").nullable();
            table.date("tanggal_selesai").nullable();
            table.double("nilai").nullable();
            table.text("keterangan").nullable();
            table.timestamps();
            table.unique(&["kelas_id", "siswa_id", "semester"]);
        })
        .await?;

    tx.schema()
        .create("keputusan_kenaikan", |table| {
            table.id();
            table.foreign_id("kelas_id").references("kelas").cascade_on_delete();
            table.foreign_id("siswa_id").references("siswa").cascade_on_delete();
            table.foreign_id("tahun_ajaran_id").references("tahun_ajaran").cascade_on_delete();
            table.string("keputusan");
            table.text("keterangan").nullable();
            table.timestamps();
            table.unique(&["kelas_id", "siswa_id"]);
        })
        .await
}
