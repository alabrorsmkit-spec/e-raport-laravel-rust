#!/bin/bash
# Uji end-to-end wali kelas + pelengkap admin (Laravel Rust, lokal)
B=http://127.0.0.1:8000/api
J='Content-Type: application/json'
HS='X-Semester: ganjil'
HT='X-Tahun-Ajaran-Id: 2'

GT=$(curl -s -X POST $B/auth/login -H "$J" -d '{"username":"1234567890123456","password":"1234567890123456","tahun_ajaran_id":2,"semester":"ganjil"}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["data"]["token"])')
G="Authorization: Bearer $GT"
AT=$(curl -s -X POST $B/auth/login -H "$J" -d '{"username":"admin","password":"admin12345","tahun_ajaran_id":2,"semester":"ganjil"}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["data"]["token"])')
A="Authorization: Bearer $AT"
echo "== login guru (wali) + admin ok =="

echo "-- kelas-saya (kunci harus false, 1/1 terkirim) --"
curl -s $B/wali-kelas/kelas-saya -H "$G" -H "$HT" -H "$HS"; echo
echo "-- monitoring kelas 1 --"
curl -s $B/wali-kelas/kelas/1/monitoring -H "$G" -H "$HS"; echo
echo "-- rekap (rata 77.5, peringkat 1) --"
curl -s $B/wali-kelas/kelas/1/rekap -H "$G" -H "$HS"; echo
echo "-- simpan catatan --"
curl -s -X PUT $B/wali-kelas/kelas/1/catatan/1 -H "$J" -H "$G" -H "$HS" -d '{"catatan_html":"<p>Siswa <b>rajin</b> dan aktif.</p>"}'; echo
echo "-- baca catatan --"
curl -s $B/wali-kelas/kelas/1/catatan/1 -H "$G" -H "$HS"; echo
echo "-- simpan kehadiran S1 I2 A0 --"
curl -s -X PUT $B/wali-kelas/kelas/1/kehadiran/1 -H "$J" -H "$G" -H "$HS" -d '{"sakit":1,"izin":2,"alpa":0}'; echo
echo "-- rapor siswa 1 (harus 200, fase E, peringkat 1) --"
curl -s $B/wali-kelas/kelas/1/rapor/1 -H "$G" -H "$HS"; echo

echo "-- admin: tambah mapel + pengampu baru (belum kirim) --"
curl -s -X POST $B/admin/mapel -H "$J" -H "$A" -d '{"nama":"Informatika","kelompok":"Umum","urutan_rapor":2}' > /dev/null
curl -s -X POST $B/admin/pengampu -H "$J" -H "$A" -d '{"guru_id":1,"mapel_id":2,"kelas_id":1,"semester":"ganjil"}'; echo
echo "-- rapor sekarang (harus 423 terkunci) --"
curl -s -o /dev/null -w "%{http_code}\n" $B/wali-kelas/kelas/1/rapor/1 -H "$G" -H "$HS"
echo "-- admin monitoring (2 pengampu) --"
curl -s $B/admin/monitoring -H "$A"; echo
echo "-- admin hapus pengampu 2, rapor lagi (harus 200) --"
curl -s -X DELETE $B/admin/pengampu/2 -H "$A"; echo
curl -s -o /dev/null -w "%{http_code}\n" $B/wali-kelas/kelas/1/rapor/1 -H "$G" -H "$HS"

echo "-- admin atur nama sekolah --"
curl -s -X PUT $B/admin/pengaturan -H "$J" -H "$A" -d '{"nama_sekolah":"SMK IT AL-ABROR","nama_kepala_sekolah":"Kepala Sekolah Uji"}'; echo
echo "-- admin reopen pengampu 1 tanpa alasan (harus 422) --"
curl -s -o /dev/null -w "%{http_code}\n" -X POST $B/admin/guru-mapel-kelas/1/reopen -H "$J" -H "$A" -d '{}'
echo "-- admin reopen pengampu 1 dengan alasan --"
curl -s -X POST $B/admin/guru-mapel-kelas/1/reopen -H "$J" -H "$A" -d '{"alasan":"Uji buka kembali"}'; echo
echo "-- audit log --"
curl -s $B/admin/audit-log -H "$A"; echo
echo "-- monitoring wali setelah reopen (belum_upload) --"
curl -s $B/wali-kelas/kelas/1/monitoring -H "$G" -H "$HS"; echo
