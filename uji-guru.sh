#!/bin/bash
# Uji end-to-end penilaian guru (Laravel Rust, lokal)
B=http://127.0.0.1:8000/api
J='Content-Type: application/json'
H1='X-Tahun-Ajaran-Id: 2'
H2='X-Semester: ganjil'

GT=$(curl -s -X POST $B/auth/login -H "$J" -d '{"username":"1234567890123456","password":"1234567890123456","tahun_ajaran_id":2,"semester":"ganjil"}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["data"]["token"])')
G="Authorization: Bearer $GT"
echo "== login guru ok =="

echo "-- beranda --"
curl -s $B/guru/beranda -H "$G"; echo
echo "-- kelas-anda (status awal) --"
curl -s $B/guru/kelas-anda -H "$G" -H "$H1" -H "$H2"; echo
echo "-- atur bobot 1:1 --"
curl -s -X PUT $B/guru/guru-mapel-kelas/1/bobot -H "$J" -H "$G" -d '{"bobot_sumatif":1,"bobot_sas":1}'; echo
echo "-- buat TP 1 (dengan script untuk uji sanitasi) --"
curl -s -X POST $B/guru/guru-mapel-kelas/1/tp -H "$J" -H "$G" -d '{"judul":"Memahami jaringan dasar","ringkasan_html":"<p>Dasar <b>jaringan</b></p><script>alert(1)</script>"}'; echo
echo "-- buat TP 2 --"
curl -s -X POST $B/guru/guru-mapel-kelas/1/tp -H "$J" -H "$G" -d '{"judul":"Konfigurasi IP address"}'; echo
echo "-- isi nilai sumatif: TP1=90, TP2=60 --"
curl -s -X PUT $B/guru/guru-mapel-kelas/1/nilai-sumatif -H "$J" -H "$G" -d '{"entri":[{"siswa_id":1,"tp_id":1,"nilai":90},{"siswa_id":1,"tp_id":2,"nilai":60}]}'; echo
echo "-- kirim sebelum SAS diisi (harus 422 SAS kosong) --"
curl -s -X POST $B/guru/guru-mapel-kelas/1/kirim -H "$G"; echo
echo "-- isi SAS=80 --"
curl -s -X PUT $B/guru/guru-mapel-kelas/1/nilai-sas -H "$J" -H "$G" -d '{"entri":[{"siswa_id":1,"nilai":80}]}'; echo
echo "-- penilaian (rerata 75, rapor 77.5, predikat Cukup) --"
curl -s $B/guru/guru-mapel-kelas/1/penilaian -H "$G"; echo
echo "-- kirim (harus sukses) --"
curl -s -X POST $B/guru/guru-mapel-kelas/1/kirim -H "$G"; echo
echo "-- ubah nilai setelah kirim (harus 423) --"
curl -s -o /dev/null -w "%{http_code}\n" -X PUT $B/guru/guru-mapel-kelas/1/nilai-sas -H "$J" -H "$G" -d '{"entri":[{"siswa_id":1,"nilai":85}]}'
echo "-- kelas-anda setelah kirim (status terkirim) --"
curl -s $B/guru/kelas-anda -H "$G" -H "$H1" -H "$H2"; echo
echo "-- admin membuka bobot guru (harus 404, bukan pemilik) --"
AT=$(curl -s -X POST $B/auth/login -H "$J" -d '{"username":"admin","password":"admin12345","tahun_ajaran_id":2,"semester":"ganjil"}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["data"]["token"])')
curl -s -o /dev/null -w "%{http_code}\n" $B/guru/guru-mapel-kelas/1/bobot -H "Authorization: Bearer $AT"
