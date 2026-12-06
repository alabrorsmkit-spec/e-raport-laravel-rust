use laravel::auth::Authenticate;
use laravel::prelude::*;
use serde_json::json;

use crate::http::guards::ApiTokens;
use crate::http::handlers::{admin, auth, ekspor, guru, tahun_ajaran, wali};

pub fn routes(route: &mut Router) {
    route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));

    route.get("/tahun-ajaran", tahun_ajaran::index);
    route.post("/auth/login", auth::login);

    route.middleware(Authenticate::via::<ApiTokens>()).group(|route| {
        route.post("/auth/logout", auth::logout);
        route.get("/auth/me", auth::me);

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
        route.get("/guru/guru-mapel-kelas/{id}/bobot", guru::bobot_get);
        route.put("/guru/guru-mapel-kelas/{id}/bobot", guru::bobot_put);
        route.get("/guru/guru-mapel-kelas/{id}/predikat", guru::predikat_get);
        route.put("/guru/guru-mapel-kelas/{id}/predikat", guru::predikat_put);
        route.get("/guru/guru-mapel-kelas/{id}/tp", guru::tp_index);
        route.post("/guru/guru-mapel-kelas/{id}/tp", guru::tp_store);
        route.put("/guru/guru-mapel-kelas/{id}/tp/{tp}", guru::tp_update);
        route.delete("/guru/guru-mapel-kelas/{id}/tp/{tp}", guru::tp_destroy);
        route.get("/guru/guru-mapel-kelas/{id}/nilai-sumatif", guru::nilai_sumatif_get);
        route.put("/guru/guru-mapel-kelas/{id}/nilai-sumatif", guru::nilai_sumatif_put);
        route.get("/guru/guru-mapel-kelas/{id}/nilai-sas", guru::nilai_sas_get);
        route.put("/guru/guru-mapel-kelas/{id}/nilai-sas", guru::nilai_sas_put);
        route.get("/guru/guru-mapel-kelas/{id}/penilaian", guru::penilaian_get);
        route.put("/guru/guru-mapel-kelas/{id}/capaian/{siswa}", guru::capaian_put);
        route.post("/guru/guru-mapel-kelas/{id}/capaian/regenerasi", guru::capaian_regenerasi);
        route.post("/guru/guru-mapel-kelas/{id}/kirim", guru::kirim);
        route.get("/guru/guru-mapel-kelas/{id}/template-nilai", ekspor::guru_template);
        route.post("/guru/guru-mapel-kelas/{id}/impor-nilai", ekspor::guru_impor);
        route.get("/guru/guru-mapel-kelas/{id}/ekspor-nilai", ekspor::guru_ekspor);
        route.get("/guru/guru-mapel-kelas/{id}/daftar-nilai.pdf", ekspor::guru_daftar_nilai_pdf);

        route.get("/admin/monitoring", admin::monitoring_index);
        route.post("/admin/guru-mapel-kelas/{id}/reopen", admin::pengampu_reopen);
        route.get("/admin/audit-log", admin::audit_log_index);
        route.get("/admin/pengaturan", admin::pengaturan_get);
        route.put("/admin/pengaturan", admin::pengaturan_put);

        route.get("/wali-kelas/kelas-saya", wali::kelas_saya);
        route.get("/wali-kelas/kelas/{id}/monitoring", wali::monitoring);
        route.get("/wali-kelas/kelas/{id}/rekap", wali::rekap);
        route.get("/wali-kelas/kelas/{id}/catatan/{siswa}", wali::catatan_get);
        route.put("/wali-kelas/kelas/{id}/catatan/{siswa}", wali::catatan_put);
        route.get("/wali-kelas/kelas/{id}/kehadiran", wali::kehadiran_get);
        route.put("/wali-kelas/kelas/{id}/kehadiran/{siswa}", wali::kehadiran_put);
        route.get("/wali-kelas/kelas/{id}/rapor/{siswa}", wali::rapor);
        route.get("/wali-kelas/kelas/{id}/leger.pdf", ekspor::wali_leger_pdf);
        route.get("/wali-kelas/kelas/{id}/rapor/{siswa}/pdf", ekspor::wali_rapor_pdf);
        route.get("/wali-kelas/kelas/{id}/rapor/{siswa}/docx", ekspor::wali_rapor_docx);
    });

    route.fallback(async || laravel::abort(404));
}
