#!/bin/bash
# Uji end-to-end API Laravel Rust (lokal)
B=http://127.0.0.1:8000/api
J='Content-Type: application/json'

TOKEN=$(curl -s -X POST $B/auth/login -H "$J" -d '{"username":"admin","password":"admin12345","tahun_ajaran_id":2,"semester":"ganjil"}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["data"]["token"])')
A="Authorization: Bearer $TOKEN"
echo "== token admin didapat =="

echo "-- buat jurusan --"
curl -s -X POST $B/admin/jurusan -H "$J" -H "$A" -d '{"nama":"Teknik Komputer dan Jaringan"}'; echo
echo "-- buat mapel --"
curl -s -X POST $B/admin/mapel -H "$J" -H "$A" -d '{"nama":"Dasar-Dasar TKJ","kelompok":"Kejuruan","urutan_rapor":1}'; echo
echo "-- buat guru (akun ikut dibuat, username=sandi=NIK) --"
curl -s -X POST $B/admin/guru -H "$J" -H "$A" -d '{"nama":"Mulyana","nik":"1234567890123456","nip":"198001012005011001"}'; echo
echo "-- buat siswa --"
curl -s -X POST $B/admin/siswa -H "$J" -H "$A" -d '{"nama":"Siswa Uji","nis":"1001","nisn":"0098765432","jenis_kelamin":"L","agama":"Islam"}'; echo
echo "-- buat kelas --"
curl -s -X POST $B/admin/kelas -H "$J" -H "$A" -d '{"tahun_ajaran_id":2,"jurusan_id":1,"tingkat":10,"nomor_rombel":"1","kurikulum":"Merdeka","wali_kelas_id":1}'; echo
echo "-- masukkan siswa ke kelas --"
curl -s -X PUT $B/admin/kelas/1/siswa -H "$J" -H "$A" -d '{"siswa_ids":[1]}'; echo
echo "-- buat pengampu --"
curl -s -X POST $B/admin/pengampu -H "$J" -H "$A" -d '{"guru_id":1,"mapel_id":1,"kelas_id":1,"semester":"ganjil"}'; echo
echo "-- daftar kelas (terkaya) --"
curl -s $B/admin/kelas -H "$A"; echo
echo "-- daftar pengampu --"
curl -s $B/admin/pengampu -H "$A"; echo

echo "== login sebagai guru =="
GT=$(curl -s -X POST $B/auth/login -H "$J" -d '{"username":"1234567890123456","password":"1234567890123456","tahun_ajaran_id":2,"semester":"ganjil"}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["data"]["token"])')
echo "token guru didapat"
echo "-- guru mencoba akses admin (harus 403) --"
curl -s -o /dev/null -w "%{http_code}\n" $B/admin/jurusan -H "Authorization: Bearer $GT"
echo "-- me (guru) --"
curl -s $B/auth/me -H "Authorization: Bearer $GT"; echo
echo "-- logout guru, lalu me lagi (harus 401) --"
curl -s -X POST $B/auth/logout -H "Authorization: Bearer $GT"; echo
curl -s -o /dev/null -w "%{http_code}\n" $B/auth/me -H "Authorization: Bearer $GT"
echo "-- login sandi salah (harus 401) --"
curl -s -o /dev/null -w "%{http_code}\n" -X POST $B/auth/login -H "$J" -d '{"username":"admin","password":"salah","tahun_ajaran_id":2,"semester":"ganjil"}'
echo "-- login semester salah (harus 422) --"
curl -s -o /dev/null -w "%{http_code}\n" -X POST $B/auth/login -H "$J" -d '{"username":"admin","password":"admin12345","tahun_ajaran_id":2,"semester":"tengah"}'
