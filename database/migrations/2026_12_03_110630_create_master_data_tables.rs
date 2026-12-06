use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("jurusan", |table| {
            table.id();
            table.string("nama").unique();
            table.timestamps();
        })
        .await?;

    tx.schema()
        .create("mapel", |table| {
            table.id();
            table.string("nama").unique();
            table.string("kelompok").nullable();
            table.integer("urutan_rapor").nullable();
            table.timestamps();
        })
        .await?;

    tx.schema()
        .create("guru", |table| {
            table.id();
            table.foreign_id("user_id").nullable().references("users").null_on_delete();
            table.string("nama");
            table.string("nik").unique();
            table.string("nip").nullable();
            table.timestamps();
        })
        .await?;

    tx.schema()
        .create("siswa", |table| {
            table.id();
            table.string("nama");
            table.string("nis").unique();
            table.string("nisn").nullable();
            table.string("jenis_kelamin").length(1).nullable();
            table.string("tempat_lahir").nullable();
            table.date("tanggal_lahir").nullable();
            table.string("agama").nullable();
            table.text("alamat").nullable();
            table.timestamps();
        })
        .await?;

    tx.schema()
        .create("kelas", |table| {
            table.id();
            table.foreign_id("tahun_ajaran_id").references("tahun_ajaran").cascade_on_delete();
            table.foreign_id("jurusan_id").references("jurusan").cascade_on_delete();
            table.integer("tingkat");
            table.string("nomor_rombel");
            table.string("kurikulum").nullable();
            table.foreign_id("wali_kelas_id").nullable().references("guru").null_on_delete();
            table.timestamps();
            table.unique(&["tahun_ajaran_id", "jurusan_id", "tingkat", "nomor_rombel"]);
        })
        .await?;

    tx.schema()
        .create("kelas_siswa", |table| {
            table.id();
            table.foreign_id("kelas_id").references("kelas").cascade_on_delete();
            table.foreign_id("siswa_id").references("siswa").cascade_on_delete();
            table.string("status").default("aktif");
            table.timestamps();
            table.unique(&["kelas_id", "siswa_id"]);
        })
        .await?;

    tx.schema()
        .create("guru_mapel_kelas", |table| {
            table.id();
            table.foreign_id("guru_id").references("guru").cascade_on_delete();
            table.foreign_id("mapel_id").references("mapel").cascade_on_delete();
            table.foreign_id("kelas_id").references("kelas").cascade_on_delete();
            table.string("semester");
            table.timestamps();
            table.unique(&["guru_id", "mapel_id", "kelas_id", "semester"]);
        })
        .await
}
