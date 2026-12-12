#!/bin/bash
# ARSIP — model komponen Tugas/UH/UTS/UAS sudah diganti model Sumatif + SAS ala RDM (2026-12-08).
# Skrip ini TIDAK berlaku lagi; gunakan uji-rdm.sh.
# Uji model penilaian baru (komponen Tugas/UH/UTS/UAS + Keterampilan + Sikap),
# absensi harian guru, dan fitur admin ala mockup (Pengaturan Penilaian,
# Pengelolaan Rapor, Export Laporan).
B=http://127.0.0.1:8000/api
J='Content-Type: application/json'
H1='X-Tahun-Ajaran-Id: 1'
H2='X-Semester: ganjil'
LULUS=0; GAGAL=0
cek() { # label, harap, aktual
  if [ "$2" = "$3" ]; then echo "  LULUS: $1"; LULUS=$((LULUS+1)); else echo "  GAGAL: $1 (harap=$2 aktual=$3)"; GAGAL=$((GAGAL+1)); fi
}
ambil() { python3 -c "import sys,json;d=json.load(sys.stdin);print(eval(sys.argv[1]))" "$1"; }

AT=$(curl -s -X POST $B/auth/login -H "$J" -d '{"username":"admin","password":"admin12345","tahun_ajaran_id":1,"semester":"ganjil"}' | ambil "d['data']['token']")
A="Authorization: Bearer $AT"
echo "== login admin ok =="

JID=$(curl -s $B/admin/jurusan -H "$A" | ambil "d['data'][0]['id'] if d['data'] else ''")
if [ -z "$JID" ]; then
  JID=$(curl -s -X POST $B/admin/jurusan -H "$J" -H "$A" -d '{"nama":"TKJ"}' | ambil "d['data']['id']")
fi
MID=$(curl -s -X POST $B/admin/mapel -H "$J" -H "$A" -d '{"nama":"Mapel Uji Model","kelompok":"Kejuruan","urutan_rapor":98}' | ambil "d['data']['id']")
MID2=$(curl -s -X POST $B/admin/mapel -H "$J" -H "$A" -d '{"nama":"Mapel Uji Model Dua","kelompok":"Umum","urutan_rapor":97}' | ambil "d['data']['id']")
GID=$(curl -s -X POST $B/admin/guru -H "$J" -H "$A" -d '{"nama":"Guru Uji Model","nik":"3201234567890007"}' | ambil "d['data']['id']")
S1ID=$(curl -s -X POST $B/admin/siswa -H "$J" -H "$A" -d '{"nama":"Siswa Model Satu","nis":"9101","jenis_kelamin":"L"}' | ambil "d['data']['id']")
S2ID=$(curl -s -X POST $B/admin/siswa -H "$J" -H "$A" -d '{"nama":"Siswa Model Dua","nis":"9102","jenis_kelamin":"P"}' | ambil "d['data']['id']")
S3ID=$(curl -s -X POST $B/admin/siswa -H "$J" -H "$A" -d '{"nama":"Siswa Model Tiga","nis":"9103","jenis_kelamin":"L"}' | ambil "d['data']['id']")
KID=$(curl -s -X POST $B/admin/kelas -H "$J" -H "$A" -d "{\"tahun_ajaran_id\":1,\"jurusan_id\":$JID,\"tingkat\":10,\"nomor_rombel\":\"MDL\",\"kurikulum\":\"Merdeka\",\"wali_kelas_id\":$GID}" | ambil "d['data']['id']")
curl -s -X PUT $B/admin/kelas/$KID/siswa -H "$J" -H "$A" -d "{\"siswa_ids\":[$S1ID,$S2ID,$S3ID]}" > /dev/null
GMK=$(curl -s -X POST $B/admin/pengampu -H "$J" -H "$A" -d "{\"guru_id\":$GID,\"mapel_id\":$MID,\"kelas_id\":$KID,\"semester\":\"ganjil\"}" | ambil "d['data']['id']")
echo "kelas=$KID pengampu=$GMK"

GT=$(curl -s -X POST $B/auth/login -H "$J" -d '{"username":"3201234567890007","password":"3201234567890007","tahun_ajaran_id":1,"semester":"ganjil"}' | ambil "d['data']['token']")
G="Authorization: Bearer $GT"

echo "-- bobot bawaan pengampu baru --"
BOBOT=$(curl -s $B/guru/guru-mapel-kelas/$GMK/bobot -H "$G")
cek "bobot tugas bawaan 1" "1" "$(echo "$BOBOT" | ambil "d['data']['bobot_tugas']")"
cek "persentase uas bawaan 25" "25.0" "$(echo "$BOBOT" | ambil "d['data']['persentase_uas']")"

echo "-- Pengaturan Penilaian admin menjadi bawaan pengampu berikutnya --"
curl -s -X PUT $B/admin/pengaturan -H "$J" -H "$A" -d '{"bobot_default_uas":"5"}' > /dev/null
GMK2=$(curl -s -X POST $B/admin/pengampu -H "$J" -H "$A" -d "{\"guru_id\":$GID,\"mapel_id\":$MID2,\"kelas_id\":$KID,\"semester\":\"ganjil\"}" | ambil "d['data']['id']")
BOBOT2=$(curl -s $B/guru/guru-mapel-kelas/$GMK2/bobot -H "$G")
cek "bobot uas pengampu kedua mengikuti bawaan admin (5)" "5" "$(echo "$BOBOT2" | ambil "d['data']['bobot_uas']")"
curl -s -X PUT $B/admin/pengaturan -H "$J" -H "$A" -d '{"bobot_default_uas":""}' > /dev/null
PENG=$(curl -s $B/admin/pengaturan -H "$A")
cek "pengaturan memuat kunci bobot_default_tugas" "True" "$(echo "$PENG" | ambil "'bobot_default_tugas' in d['data']")"

echo "-- komponen: validasi --"
KODEV=$(curl -s -o /dev/null -w "%{http_code}" -X PUT $B/guru/guru-mapel-kelas/$GMK/komponen -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$S1ID,\"tugas\":101}]}")
cek "nilai 101 ditolak (422)" "422" "$KODEV"
KODES=$(curl -s -o /dev/null -w "%{http_code}" -X PUT $B/guru/guru-mapel-kelas/$GMK/komponen -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$S1ID,\"sikap_predikat\":\"Luar Biasa\"}]}")
cek "sikap tidak dikenal ditolak (422)" "422" "$KODES"

echo "-- komponen: hitung pengetahuan berbobot + nilai akhir --"
curl -s -X PUT $B/guru/guru-mapel-kelas/$GMK/bobot -H "$J" -H "$G" -d '{"bobot_tugas":2,"bobot_uh":1,"bobot_uts":1,"bobot_uas":1}' > /dev/null
curl -s -X PUT $B/guru/guru-mapel-kelas/$GMK/komponen -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$S1ID,\"tugas\":90,\"uh\":80,\"uts\":85,\"uas\":85,\"keterampilan\":85,\"sikap_predikat\":\"Baik\"},{\"siswa_id\":$S2ID,\"tugas\":100,\"uh\":60,\"uts\":60,\"uas\":60,\"keterampilan\":80}]}" > /dev/null
NILAI=$(curl -s $B/guru/guru-mapel-kelas/$GMK/penilaian -H "$G")
cek "S1 pengetahuan (180+80+85+85)/5 = 86" "86.0" "$(echo "$NILAI" | ambil "[s for s in d['data']['siswa'] if s['siswa_id']==$S1ID][0]['pengetahuan']")"
cek "S1 nilai akhir (86+85)/2 = 85.5" "85.5" "$(echo "$NILAI" | ambil "[s for s in d['data']['siswa'] if s['siswa_id']==$S1ID][0]['nilai_rapor']")"
cek "S1 predikat Baik" "Baik" "$(echo "$NILAI" | ambil "[s for s in d['data']['siswa'] if s['siswa_id']==$S1ID][0]['predikat']")"
cek "S1 sikap tersimpan" "Baik" "$(echo "$NILAI" | ambil "[s for s in d['data']['siswa'] if s['siswa_id']==$S1ID][0]['sikap_predikat']")"
cek "S2 pengetahuan (200+60+60+60)/5 = 76" "76.0" "$(echo "$NILAI" | ambil "[s for s in d['data']['siswa'] if s['siswa_id']==$S2ID][0]['pengetahuan']")"
cek "S2 nilai akhir (76+80)/2 = 78" "78.0" "$(echo "$NILAI" | ambil "[s for s in d['data']['siswa'] if s['siswa_id']==$S2ID][0]['nilai_rapor']")"
cek "S1 capaian otomatis menyebut pengetahuan" "True" "$(echo "$NILAI" | ambil "'pengetahuan' in ([s for s in d['data']['siswa'] if s['siswa_id']==$S1ID][0]['capaian_plain'] or '')")"
cek "S3 belum lengkap" "False" "$(echo "$NILAI" | ambil "[s for s in d['data']['siswa'] if s['siswa_id']==$S3ID][0]['lengkap']")"

echo "-- gerbang kirim --"
KODEK0=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/guru/guru-mapel-kelas/$GMK/kirim -H "$G")
cek "kirim ditolak selama S3 kosong (422)" "422" "$KODEK0"
curl -s -X PUT $B/guru/guru-mapel-kelas/$GMK/komponen -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$S3ID,\"tugas\":80,\"keterampilan\":90}]}" > /dev/null
NILAI3=$(curl -s $B/guru/guru-mapel-kelas/$GMK/penilaian -H "$G")
cek "S3 pengetahuan dari satu komponen = 80" "80.0" "$(echo "$NILAI3" | ambil "[s for s in d['data']['siswa'] if s['siswa_id']==$S3ID][0]['pengetahuan']")"
cek "S3 nilai akhir (80+90)/2 = 85" "85.0" "$(echo "$NILAI3" | ambil "[s for s in d['data']['siswa'] if s['siswa_id']==$S3ID][0]['nilai_rapor']")"
KODEK=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/guru/guru-mapel-kelas/$GMK/kirim -H "$G")
cek "kirim berhasil setelah lengkap (200)" "200" "$KODEK"
KODETP=$(curl -s -o /dev/null -w "%{http_code}" $B/guru/guru-mapel-kelas/$GMK/tp -H "$G")
cek "endpoint TP tersedia lagi sesuai spesifikasi (200)" "200" "$KODETP"
KODETP2=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/guru/guru-mapel-kelas/$GMK/tp -H "$G" -H 'Content-Type: application/json' -d '{"judul":"TP uji"}')
cek "tambah TP setelah kirim terkunci (423)" "423" "$KODETP2"

echo "-- Excel guru model baru (template, impor, ekspor) --"
KODET=$(curl -s -o /tmp/template-model.xlsx -w "%{http_code}" $B/guru/guru-mapel-kelas/$GMK2/template-nilai -H "$G")
cek "template nilai komponen (200)" "200" "$KODET"
python3 - <<PYEOF
import openpyxl
wb = openpyxl.Workbook()
ws = wb.active
ws.title = "Nilai"
ws.append(["NIS", "Nama", "Tugas", "UH", "UTS", "UAS", "Keterampilan"])
ws.append(["9101", "Siswa Model Satu", 88, 88, 88, 88, 92])
wb.save("/tmp/impor-model.xlsx")
PYEOF
IMPOR=$(curl -s -X POST $B/guru/guru-mapel-kelas/$GMK2/impor-nilai -H "$G" -F "file=@/tmp/impor-model.xlsx")
cek "impor Excel terisi 1 baris" "1" "$(echo "$IMPOR" | ambil "d['data']['terisi']")"
NILAI2=$(curl -s $B/guru/guru-mapel-kelas/$GMK2/penilaian -H "$G")
cek "hasil impor: pengetahuan 88" "88.0" "$(echo "$NILAI2" | ambil "[s for s in d['data']['siswa'] if s['siswa_id']==$S1ID][0]['pengetahuan']")"
cek "hasil impor: nilai akhir (88+92)/2 = 90" "90.0" "$(echo "$NILAI2" | ambil "[s for s in d['data']['siswa'] if s['siswa_id']==$S1ID][0]['nilai_rapor']")"
KODEE=$(curl -s -o /tmp/ekspor-model.xlsx -w "%{http_code}" $B/guru/guru-mapel-kelas/$GMK2/ekspor-nilai -H "$G")
cek "ekspor nilai komponen (200)" "200" "$KODEE"
KODEPDF=$(curl -s -o /tmp/daftar-model.pdf -w "%{http_code}" $B/guru/guru-mapel-kelas/$GMK2/daftar-nilai.pdf -H "$G")
cek "daftar nilai PDF komponen (200)" "200" "$KODEPDF"
cek "daftar nilai adalah PDF" "%PDF" "$(head -c 4 /tmp/daftar-model.pdf)"

echo "-- absensi harian guru --"
TGL=$(date +%F)
BLN=$(date +%Y-%m)
KODEA0=$(curl -s -o /dev/null -w "%{http_code}" -X PUT $B/guru/guru-mapel-kelas/$GMK/absensi/$TGL -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$S1ID,\"status\":\"ngantuk\"}]}")
cek "status absensi aneh ditolak (422)" "422" "$KODEA0"
curl -s -X PUT $B/guru/guru-mapel-kelas/$GMK/absensi/$TGL -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$S1ID,\"status\":\"hadir\"},{\"siswa_id\":$S2ID,\"status\":\"sakit\"}]}" > /dev/null
ABS=$(curl -s $B/guru/guru-mapel-kelas/$GMK/absensi/$TGL -H "$G")
cek "absensi S1 hadir" "hadir" "$(echo "$ABS" | ambil "[s for s in d['data']['siswa'] if s['siswa_id']==$S1ID][0]['status']")"
REKAPABS=$(curl -s $B/guru/guru-mapel-kelas/$GMK/absensi-rekap/$BLN -H "$G")
cek "rekap S1 hadir 1" "1" "$(echo "$REKAPABS" | ambil "[s for s in d['data']['siswa'] if s['siswa_id']==$S1ID][0]['hadir']")"
cek "rekap S2 sakit 1" "1" "$(echo "$REKAPABS" | ambil "[s for s in d['data']['siswa'] if s['siswa_id']==$S2ID][0]['sakit']")"

echo "-- Pengelolaan Rapor admin --"
KODEL=$(curl -s -o /tmp/leger-admin.pdf -w "%{http_code}" $B/admin/kelas/$KID/leger.pdf -H "$A" -H "$H1" -H "$H2")
cek "leger admin (200)" "200" "$KODEL"
cek "leger admin adalah PDF" "%PDF" "$(head -c 4 /tmp/leger-admin.pdf)"
KODELG=$(curl -s -o /dev/null -w "%{http_code}" $B/admin/kelas/$KID/leger.pdf -H "$G" -H "$H1" -H "$H2")
cek "leger admin ditolak untuk guru (403)" "403" "$KODELG"
KODEM=$(curl -s -o /tmp/rapor-admin.pdf -w "%{http_code}" $B/admin/kelas/$KID/rapor-massal.pdf -H "$A" -H "$H1" -H "$H2")
cek "rapor massal admin (200)" "200" "$KODEM"
cek "rapor massal admin adalah PDF" "%PDF" "$(head -c 4 /tmp/rapor-admin.pdf)"
KODEX=$(curl -s -o /tmp/laporan.xlsx -w "%{http_code}" $B/admin/laporan.xlsx -H "$A" -H "$H1" -H "$H2")
cek "export laporan Excel (200)" "200" "$KODEX"
cek "laporan adalah berkas xlsx (PK)" "PK" "$(head -c 2 /tmp/laporan.xlsx)"

echo ""
echo "== RINGKASAN: $LULUS lulus, $GAGAL gagal =="
