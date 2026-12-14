use laravel::auth::Authenticate;
use laravel::http::middleware::LimitUploads;
use laravel::prelude::*;
use serde_json::json;

use crate::http::guards::ApiTokens;
use crate::http::handlers::{admin, auth, backup, ekspor, guru, tahun_ajaran, wali};

pub fn routes(route: &mut Router) {
    route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));

    route.get("/tahun-ajaran", tahun_ajaran::index);
    route.get("/sekolah", tahun_ajaran::sekolah);
    route.post("/auth/login", auth::login);

    route.middleware(Authenticate::via::<ApiTokens>()).group(|route| {
        route.post("/auth/logout", auth::logout);
        route.get("/auth/me", auth::me);
        route.get("/auth/profil", auth::profil_get);
        route.put("/auth/profil", auth::profil_put);
        route.put("/auth/password", auth::sandi_put);

        // Ekspor/impor siswa didaftarkan sebelum /admin/siswa/{siswa} agar tidak tertukar.
        route.get("/admin/siswa/template", ekspor::admin_siswa_template);
        route.post("/admin/siswa/impor", ekspor::admin_siswa_impor);
        route.get("/admin/siswa/ekspor", ekspor::admin_siswa_ekspor);

        route.post("/admin/tahun-ajaran", admin::tahun_ajaran_store);
        route.put("/admin/tahun-ajaran/{tahun_ajaran}", admin::tahun_ajaran_update);
        route.delete("/admin/tahun-ajaran/{tahun_ajaran}", admin::tahun_ajaran_destroy);
        route.put("/admin/tahun-ajaran/{tahun_ajaran}/aktifkan", admin::tahun_ajaran_aktifkan);

        route.get("/admin/jurusan", admin::jurusan_index);
        route.post("/admin/jurusan", admin::jurusan_store);
        route.put("/admin/jurusan/{jurusan}", admin::jurusan_update);
        route.delete("/admin/jurusan/{jurusan}", admin::jurusan_destroy);

        route.get("/admin/mapel", admin::mapel_index);
        route.post("/admin/mapel", admin::mapel_store);
        route.put("/admin/mapel/{mapel}", admin::mapel_update);
        route.delete("/admin/mapel/{mapel}", admin::mapel_destroy);

        route.get("/admin/guru", admin::guru_index);
        route.post("/admin/guru", admin::guru_store);
        route.put("/admin/guru/{guru}", admin::guru_update);
        route.delete("/admin/guru/{guru}", admin::guru_destroy);
        route.post("/admin/guru/{guru}/reset-password", admin::guru_reset_password);
        route.post("/admin/guru/{guru}/status-akun", admin::guru_status_akun);
        route.get("/admin/akun-admin", admin::akun_admin_index);
        route.post("/admin/akun-admin", admin::akun_admin_store);
        route.put("/admin/akun-admin/{id}", admin::akun_admin_update);
        route.post("/admin/akun-admin/{id}/reset-password", admin::akun_admin_reset);
        route.delete("/admin/akun-admin/{id}", admin::akun_admin_destroy);
        route.get("/admin/aktivitas", admin::aktivitas_index);
        route.get("/admin/jadwal", admin::jadwal_index);
        route.post("/admin/jadwal", admin::jadwal_store);
        route.put("/admin/jadwal/{id}", admin::jadwal_update);
        route.delete("/admin/jadwal/{id}", admin::jadwal_destroy);
        route.post("/admin/kenaikan-kelas", admin::kenaikan_kelas);

        route.get("/admin/siswa", admin::siswa_index);
        route.post("/admin/siswa", admin::siswa_store);
        route.put("/admin/siswa/{siswa}", admin::siswa_update);
        route.delete("/admin/siswa/{siswa}", admin::siswa_destroy);

        route.get("/admin/kelas", admin::kelas_index);
        route.post("/admin/kelas", admin::kelas_store);
        route.put("/admin/kelas/{kelas}", admin::kelas_update);
        route.delete("/admin/kelas/{kelas}", admin::kelas_destroy);
        route.get("/admin/kelas/{kelas}/siswa", admin::kelas_siswa_index);
        route.put("/admin/kelas/{kelas}/siswa", admin::kelas_siswa_sync);

        route.get("/admin/pengampu", admin::pengampu_index);
        route.post("/admin/pengampu", admin::pengampu_store);
        route.put("/admin/pengampu/{id}", admin::pengampu_update);
        route.delete("/admin/pengampu/{id}", admin::pengampu_destroy);

        route.get("/guru/beranda", guru::beranda);
        route.get("/guru/kelas-anda", guru::kelas_anda);
        route.get("/guru/kelas-saya", guru::kelas_saya);
        route.get("/guru/kelas/{kelas}/siswa", guru::kelas_siswa);
        route.get("/guru/guru-mapel-kelas/{id}/tp", guru::tp_index);
        route.post("/guru/guru-mapel-kelas/{id}/tp", guru::tp_store);
        route.put("/guru/guru-mapel-kelas/{id}/tp/{tp}", guru::tp_update);
        route.delete("/guru/guru-mapel-kelas/{id}/tp/{tp}", guru::tp_destroy);
        route.get("/guru/guru-mapel-kelas/{id}/materi", guru::materi_index);
        route.post("/guru/guru-mapel-kelas/{id}/materi", guru::materi_store);
        route.put("/guru/guru-mapel-kelas/{id}/materi/{materi}", guru::materi_update);
        route.delete("/guru/guru-mapel-kelas/{id}/materi/{materi}", guru::materi_destroy);
        route.get("/guru/guru-mapel-kelas/{id}/bobot", guru::bobot_get);
        route.put("/guru/guru-mapel-kelas/{id}/bobot", guru::bobot_put);
        route.get("/guru/guru-mapel-kelas/{id}/predikat", guru::predikat_get);
        route.put("/guru/guru-mapel-kelas/{id}/predikat", guru::predikat_put);
        route.get("/guru/guru-mapel-kelas/{id}/sumatif/{tp}", guru::sumatif_get);
        route.put("/guru/guru-mapel-kelas/{id}/sumatif/{tp}", guru::sumatif_put);
        route.get("/guru/guru-mapel-kelas/{id}/sas", guru::sas_get);
        route.put("/guru/guru-mapel-kelas/{id}/sas", guru::sas_put);
        route.get("/guru/guru-mapel-kelas/{id}/absensi/{tanggal}", guru::absensi_get);
        route.put("/guru/guru-mapel-kelas/{id}/absensi/{tanggal}", guru::absensi_put);
        route.get("/guru/guru-mapel-kelas/{id}/absensi-rekap/{bulan}", guru::absensi_rekap);
        route.get("/guru/guru-mapel-kelas/{id}/penilaian", guru::penilaian_get);
        route.put("/guru/guru-mapel-kelas/{id}/capaian/{siswa}", guru::capaian_put);
        route.post("/guru/guru-mapel-kelas/{id}/capaian/regenerasi", guru::capaian_regenerasi);
        route.post("/guru/guru-mapel-kelas/{id}/kirim", guru::kirim);
        route.post("/guru/guru-mapel-kelas/{id}/batal-kirim", guru::batal_kirim);
        route.get("/guru/guru-mapel-kelas/{id}/template-nilai", ekspor::guru_template);
        route.post("/guru/guru-mapel-kelas/{id}/impor-nilai", ekspor::guru_impor);
        route.get("/guru/guru-mapel-kelas/{id}/template-sumatif", ekspor::guru_template_sumatif);
        route.post("/guru/guru-mapel-kelas/{id}/impor-sumatif", ekspor::guru_impor_sumatif);
        route.get("/guru/guru-mapel-kelas/{id}/template-sas", ekspor::guru_template_sas);
        route.post("/guru/guru-mapel-kelas/{id}/impor-sas", ekspor::guru_impor_sas);
        route.get("/guru/guru-mapel-kelas/{id}/ekspor-nilai", ekspor::guru_ekspor);
        route.get("/guru/guru-mapel-kelas/{id}/daftar-nilai.pdf", ekspor::guru_daftar_nilai_pdf);
        route.get("/guru/guru-mapel-kelas/{id}/siswa.xlsx", ekspor::guru_siswa_xlsx);

        route.get("/admin/monitoring", admin::monitoring_index);
        route.get("/admin/statistik", admin::statistik_index);
        route.post("/admin/guru-mapel-kelas/{id}/reopen", admin::pengampu_reopen);
        route.post("/admin/guru-mapel-kelas/{id}/validasi", admin::pengampu_validasi);
        route.get("/admin/kunci-nilai", admin::kunci_nilai_index);
        route.post("/admin/kelas/{id}/buka-kunci-nilai", admin::kelas_buka_kunci_nilai);
        route.get("/admin/audit-log", admin::audit_log_index);
        route.get("/admin/pengaturan", admin::pengaturan_get);
        route.put("/admin/pengaturan", admin::pengaturan_put);
        route.post("/admin/pengaturan/kkm-terapkan", admin::kkm_terapkan);
        route.get("/admin/backup", backup::backup_unduh);
        route
            .post("/admin/backup/pulihkan", backup::backup_pulihkan)
            .middleware(LimitUploads::megabytes(64));
        route.get("/admin/kelas/{id}/leger.pdf", ekspor::admin_leger_pdf);
        route.get("/admin/kelas/{id}/leger.xlsx", ekspor::admin_leger_xlsx);
        route.get("/admin/kelas/{id}/rekap", wali::rekap_admin);
        route.get("/admin/kelas/{id}/rapor-massal.pdf", ekspor::admin_rapor_massal_pdf);
        route.get("/admin/laporan.xlsx", ekspor::admin_laporan_xlsx);

        route.get("/wali-kelas/kelas-saya", wali::kelas_saya);
        route.get("/wali-kelas/kelas/{id}/monitoring", wali::monitoring);
        route.post("/wali-kelas/kelas/{id}/kunci-nilai", wali::kunci_nilai);
        route.get("/wali-kelas/kelas/{id}/rekap", wali::rekap);
        route.get("/wali-kelas/kelas/{id}/catatan/{siswa}", wali::catatan_get);
        route.put("/wali-kelas/kelas/{id}/catatan/{siswa}", wali::catatan_put);
        route.put("/wali-kelas/kelas/{id}/karakter/{siswa}", wali::karakter_put);
        route.get("/wali-kelas/kelas/{id}/kehadiran", wali::kehadiran_get);
        route.put("/wali-kelas/kelas/{id}/kehadiran/{siswa}", wali::kehadiran_put);
        route.get("/wali-kelas/kelas/{id}/rapor/{siswa}", wali::rapor);
        route.get("/wali-kelas/kelas/{id}/ekstrakurikuler/{siswa}", wali::ekstrakurikuler_get);
        route.put("/wali-kelas/kelas/{id}/ekstrakurikuler/{siswa}", wali::ekstrakurikuler_put);
        route.get("/wali-kelas/kelas/{id}/prestasi/{siswa}", wali::prestasi_get);
        route.put("/wali-kelas/kelas/{id}/prestasi/{siswa}", wali::prestasi_put);
        route.get("/wali-kelas/kelas/{id}/kokurikuler/{siswa}", wali::kokurikuler_get);
        route.put("/wali-kelas/kelas/{id}/kokurikuler/{siswa}", wali::kokurikuler_put);
        route.get("/wali-kelas/kelas/{id}/pkl/{siswa}", wali::pkl_get);
        route.put("/wali-kelas/kelas/{id}/pkl/{siswa}", wali::pkl_put);
        route.delete("/wali-kelas/kelas/{id}/pkl/{siswa}", wali::pkl_delete);
        route.get("/wali-kelas/kelas/{id}/keputusan", wali::keputusan_index);
        route.put("/wali-kelas/kelas/{id}/keputusan/{siswa}", wali::keputusan_put);
        route.get("/wali-kelas/riwayat/{siswa}/{ta}/{semester}", wali::riwayat);
        route.get("/wali-kelas/kelas/{id}/leger.pdf", ekspor::wali_leger_pdf);
        route.get("/wali-kelas/kelas/{id}/rapor-massal.pdf", ekspor::wali_rapor_massal_pdf);
        route.get("/wali-kelas/kelas/{id}/rapor/{siswa}/pdf", ekspor::wali_rapor_pdf);
        route.get("/wali-kelas/kelas/{id}/rapor/{siswa}/docx", ekspor::wali_rapor_docx);
        route.get("/wali-kelas/kelas/{id}/siswa", wali::siswa_index);
        route.put("/wali-kelas/kelas/{id}/siswa/{siswa}", wali::siswa_update);
        route.get("/wali-kelas/kelas/{id}/catatan", wali::catatan_index);
        route.get("/wali-kelas/kelas/{id}/kokurikuler", wali::kokurikuler_index);
        route.get("/wali-kelas/kelas/{id}/prestasi", wali::prestasi_index);
        route.get("/wali-kelas/kelas/{id}/leger.xlsx", ekspor::wali_leger_xlsx);
        route.get("/wali-kelas/kelas/{id}/nilai-massal.pdf", ekspor::wali_nilai_massal_pdf);
        route.get("/wali-kelas/kelas/{id}/sampul.pdf", ekspor::wali_sampul_pdf);
        route.get("/wali-kelas/kelas/{id}/identitas.pdf", ekspor::wali_identitas_pdf);
    });

    route.fallback(async || laravel::abort(404));
}
