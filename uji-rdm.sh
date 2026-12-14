#!/bin/bash
# Uji model penilaian ala RDM: Sumatif (per TP) + SAS, bobot Sumatif/SAS,
# dashboard/kelas-anda guru, Excel template per TP, dan gerbang Kirim.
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
MID=$(curl -s -X POST $B/admin/mapel -H "$J" -H "$A" -d '{"nama":"Mapel Uji RDM","kelompok":"Kejuruan","urutan_rapor":96}' | ambil "d['data']['id']")
MID2=$(curl -s -X POST $B/admin/mapel -H "$J" -H "$A" -d '{"nama":"Mapel Uji RDM Dua","kelompok":"Umum","urutan_rapor":95}' | ambil "d['data']['id']")
GID=$(curl -s -X POST $B/admin/guru -H "$J" -H "$A" -d '{"nama":"Guru Uji RDM","nik":"3201234567890011"}' | ambil "d['data']['id']")
S1ID=$(curl -s -X POST $B/admin/siswa -H "$J" -H "$A" -d '{"nama":"Siswa RDM Satu","nis":"9201","nisn":"0092001","jenis_kelamin":"L"}' | ambil "d['data']['id']")
S2ID=$(curl -s -X POST $B/admin/siswa -H "$J" -H "$A" -d '{"nama":"Siswa RDM Dua","nis":"9202","nisn":"0092002","jenis_kelamin":"P"}' | ambil "d['data']['id']")
S3ID=$(curl -s -X POST $B/admin/siswa -H "$J" -H "$A" -d '{"nama":"Siswa RDM Tiga","nis":"9203","nisn":"0092003","jenis_kelamin":"L"}' | ambil "d['data']['id']")
KID=$(curl -s -X POST $B/admin/kelas -H "$J" -H "$A" -d "{\"tahun_ajaran_id\":1,\"jurusan_id\":$JID,\"tingkat\":10,\"kurikulum\":\"Merdeka\",\"wali_kelas_id\":$GID}" | ambil "d['data']['id']")
curl -s -X PUT $B/admin/kelas/$KID/siswa -H "$J" -H "$A" -d "{\"siswa_ids\":[$S1ID,$S2ID,$S3ID]}" > /dev/null
GMK=$(curl -s -X POST $B/admin/pengampu -H "$J" -H "$A" -d "{\"guru_id\":$GID,\"mapel_id\":$MID,\"kelas_id\":$KID,\"semester\":\"ganjil\"}" | ambil "d['data']['id']")
echo "kelas=$KID pengampu=$GMK"

GT=$(curl -s -X POST $B/auth/login -H "$J" -d '{"username":"3201234567890011","password":"3201234567890011","tahun_ajaran_id":1,"semester":"ganjil"}' | ambil "d['data']['token']")
G="Authorization: Bearer $GT"

echo "-- bobot bawaan + Pengaturan Penilaian --"
BOBOT=$(curl -s $B/guru/guru-mapel-kelas/$GMK/bobot -H "$G")
cek "bobot sumatif bawaan 1" "1" "$(echo "$BOBOT" | ambil "d['data']['bobot_sumatif']")"
cek "bobot sas bawaan 1" "1" "$(echo "$BOBOT" | ambil "d['data']['bobot_sas']")"
cek "persentase sumatif bawaan 50" "50.0" "$(echo "$BOBOT" | ambil "d['data']['persentase_sumatif']")"
PENG=$(curl -s $B/admin/pengaturan -H "$A")
cek "pengaturan memuat bobot_default_sumatif" "True" "$(echo "$PENG" | ambil "'bobot_default_sumatif' in d['data']")"
cek "pengaturan tidak lagi memuat bobot_default_tugas" "True" "$(echo "$PENG" | ambil "'bobot_default_tugas' not in d['data']")"
curl -s -X PUT $B/admin/pengaturan -H "$J" -H "$A" -d '{"bobot_default_sas":"3"}' > /dev/null
GMK2=$(curl -s -X POST $B/admin/pengampu -H "$J" -H "$A" -d "{\"guru_id\":$GID,\"mapel_id\":$MID2,\"kelas_id\":$KID,\"semester\":\"ganjil\"}" | ambil "d['data']['id']")
BOBOT2=$(curl -s $B/guru/guru-mapel-kelas/$GMK2/bobot -H "$G")
cek "bobot sas pengampu kedua mengikuti bawaan admin (3)" "3" "$(echo "$BOBOT2" | ambil "d['data']['bobot_sas']")"
curl -s -X PUT $B/admin/pengaturan -H "$J" -H "$A" -d '{"bobot_default_sas":""}' > /dev/null

echo "-- bobot: ubah + jam per minggu --"
curl -s -X PUT $B/guru/guru-mapel-kelas/$GMK/bobot -H "$J" -H "$G" -d '{"bobot_sumatif":2,"bobot_sas":1,"jam_per_minggu":4}' > /dev/null
BOBOT=$(curl -s $B/guru/guru-mapel-kelas/$GMK/bobot -H "$G")
cek "persentase sumatif 66.67" "66.67" "$(echo "$BOBOT" | ambil "d['data']['persentase_sumatif']")"
cek "jam per minggu tersimpan 4" "4" "$(echo "$BOBOT" | ambil "d['data']['jam_per_minggu']")"
KODEB=$(curl -s -o /dev/null -w "%{http_code}" -X PUT $B/guru/guru-mapel-kelas/$GMK/bobot -H "$J" -H "$G" -d '{"bobot_sumatif":0,"bobot_sas":0}')
cek "bobot total 0 ditolak (422)" "422" "$KODEB"

echo "-- TP: buat dengan ringkasan + batas --"
KODET=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/guru/guru-mapel-kelas/$GMK/tp -H "$J" -H "$G" -d '{"judul":"","batas_ketercapaian":70}')
cek "TP tanpa judul ditolak (422)" "422" "$KODET"
TP1=$(curl -s -X POST $B/guru/guru-mapel-kelas/$GMK/tp -H "$J" -H "$G" -d '{"judul":"Memahami konsep jaringan","ringkasan_html":"<p>Menjelaskan topologi jaringan</p>","batas_ketercapaian":70}')
TP1ID=$(echo "$TP1" | ambil "d['data']['id']")
cek "TP1 batas 70" "70.0" "$(echo "$TP1" | ambil "d['data']['batas_ketercapaian']")"
cek "TP1 ringkasan polos" "Menjelaskan topologi jaringan" "$(echo "$TP1" | ambil "d['data']['ringkasan_plain']")"
TP2ID=$(curl -s -X POST $B/guru/guru-mapel-kelas/$GMK/tp -H "$J" -H "$G" -d '{"judul":"Praktik konfigurasi","batas_ketercapaian":75}' | ambil "d['data']['id']")

echo "-- sumatif: isi per TP + ketercapaian --"
KODEV=$(curl -s -o /dev/null -w "%{http_code}" -X PUT $B/guru/guru-mapel-kelas/$GMK/sumatif/$TP1ID -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$S1ID,\"nilai\":101}]}")
cek "nilai 101 ditolak (422)" "422" "$KODEV"
curl -s -X PUT $B/guru/guru-mapel-kelas/$GMK/sumatif/$TP1ID -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$S1ID,\"nilai\":80},{\"siswa_id\":$S2ID,\"nilai\":60}]}" > /dev/null
SUM1=$(curl -s $B/guru/guru-mapel-kelas/$GMK/sumatif/$TP1ID -H "$G")
cek "ketercapaian 80/batas70 = Baik" "Baik" "$(echo "$SUM1" | ambil "next(s for s in d['data']['siswa'] if s['nama']=='Siswa RDM Satu')['ketercapaian']")"
cek "ketercapaian 60/batas70 = Belum Tercapai" "Belum Tercapai" "$(echo "$SUM1" | ambil "next(s for s in d['data']['siswa'] if s['nama']=='Siswa RDM Dua')['ketercapaian']")"
curl -s -X PUT $B/guru/guru-mapel-kelas/$GMK/sumatif/$TP2ID -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$S1ID,\"nilai\":90},{\"siswa_id\":$S2ID,\"nilai\":80}]}" > /dev/null

echo "-- SAS + hitung nilai rapor berbobot 2:1 --"
curl -s -X PUT $B/guru/guru-mapel-kelas/$GMK/sas -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$S1ID,\"nilai\":95},{\"siswa_id\":$S2ID,\"nilai\":70}]}" > /dev/null
NILAI=$(curl -s $B/guru/guru-mapel-kelas/$GMK/penilaian -H "$G")
cek "S1 rerata sumatif 85" "85.0" "$(echo "$NILAI" | ambil "next(s for s in d['data']['siswa'] if s['nama']=='Siswa RDM Satu')['rerata_sumatif']")"
cek "S1 sas 95" "95.0" "$(echo "$NILAI" | ambil "next(s for s in d['data']['siswa'] if s['nama']=='Siswa RDM Satu')['sas']")"
cek "S1 nilai rapor bulat 88 (dari 88.33)" "88.0" "$(echo "$NILAI" | ambil "next(s for s in d['data']['siswa'] if s['nama']=='Siswa RDM Satu')['nilai_rapor']")"
cek "S1 predikat Baik" "Baik" "$(echo "$NILAI" | ambil "next(s for s in d['data']['siswa'] if s['nama']=='Siswa RDM Satu')['predikat']")"
cek "S2 nilai rapor 70" "70.0" "$(echo "$NILAI" | ambil "next(s for s in d['data']['siswa'] if s['nama']=='Siswa RDM Dua')['nilai_rapor']")"
cek "S3 belum lengkap" "False" "$(echo "$NILAI" | ambil "next(s for s in d['data']['siswa'] if s['nama']=='Siswa RDM Tiga')['lengkap']")"

echo "-- gerbang kirim --"
KODEK0=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/guru/guru-mapel-kelas/$GMK/kirim -H "$G")
cek "kirim ditolak selama S3 kosong (422)" "422" "$KODEK0"
curl -s -X PUT $B/guru/guru-mapel-kelas/$GMK/sumatif/$TP1ID -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$S3ID,\"nilai\":75}]}" > /dev/null
curl -s -X PUT $B/guru/guru-mapel-kelas/$GMK/sumatif/$TP2ID -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$S3ID,\"nilai\":85}]}" > /dev/null
curl -s -X PUT $B/guru/guru-mapel-kelas/$GMK/sas -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$S3ID,\"nilai\":80}]}" > /dev/null
KODEK=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/guru/guru-mapel-kelas/$GMK/kirim -H "$G")
cek "kirim setelah lengkap (200)" "200" "$KODEK"
KODEL=$(curl -s -o /dev/null -w "%{http_code}" -X PUT $B/guru/guru-mapel-kelas/$GMK/sas -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$S1ID,\"nilai\":50}]}")
cek "ubah SAS setelah kirim terkunci (423)" "423" "$KODEL"
KODETP=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/guru/guru-mapel-kelas/$GMK/tp -H "$J" -H "$G" -d '{"judul":"TP susulan"}')
cek "tambah TP setelah kirim terkunci (423)" "423" "$KODETP"

echo "-- bobot SAS 0: nilai rapor = rerata sumatif, kirim tanpa SAS --"
curl -s -X PUT $B/guru/guru-mapel-kelas/$GMK2/bobot -H "$J" -H "$G" -d '{"bobot_sumatif":1,"bobot_sas":0}' > /dev/null
TPX=$(curl -s -X POST $B/guru/guru-mapel-kelas/$GMK2/tp -H "$J" -H "$G" -d '{"judul":"TP tanpa SAS","batas_ketercapaian":70}' | ambil "d['data']['id']")
curl -s -X PUT $B/guru/guru-mapel-kelas/$GMK2/sumatif/$TPX -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$S1ID,\"nilai\":88},{\"siswa_id\":$S2ID,\"nilai\":92},{\"siswa_id\":$S3ID,\"nilai\":84}]}" > /dev/null
NILAI2=$(curl -s $B/guru/guru-mapel-kelas/$GMK2/penilaian -H "$G")
cek "tanpa SAS: nilai rapor S1 = rerata 88" "88.0" "$(echo "$NILAI2" | ambil "next(s for s in d['data']['siswa'] if s['nama']=='Siswa RDM Satu')['nilai_rapor']")"
KODET2=$(curl -s -o /tmp/template-rdm.xlsx -w "%{http_code}" $B/guru/guru-mapel-kelas/$GMK/template-nilai -H "$G")
cek "unduh template nilai (200)" "200" "$KODET2"
IMP=$(curl -s -X POST $B/guru/guru-mapel-kelas/$GMK2/impor-nilai -H "$G" -F "file=@/tmp/template-rdm.xlsx")
cek "impor template kembali (terisi >= 1)" "True" "$(echo "$IMP" | ambil "d['data']['terisi']>=1 if 'data' in d else False")"
KODEK2=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/guru/guru-mapel-kelas/$GMK2/kirim -H "$G")
cek "kirim tanpa SAS (200)" "200" "$KODEK2"

echo "-- kelas-anda untuk sidebar mapel + dashboard --"
KA=$(curl -s $B/guru/kelas-anda -H "$G" -H "$H1" -H "$H2")
cek "kelas-anda grup mapel pertama" "Mapel Uji RDM" "$(echo "$KA" | ambil "d['data'][0]['mapel_nama']")"
cek "kelas-anda jumlah siswa 3" "3" "$(echo "$KA" | ambil "d['data'][0]['kelas'][0]['jumlah_siswa']")"
cek "kelas-anda status terkirim" "terkirim" "$(echo "$KA" | ambil "d['data'][0]['kelas'][0]['status']")"
BERANDA=$(curl -s $B/guru/beranda -H "$G")
cek "beranda guru memuat nik" "3201234567890011" "$(echo "$BERANDA" | ambil "d['data']['guru']['nik']")"

echo "-- Excel + PDF --"
KODEE=$(curl -s -o /dev/null -w "%{http_code}" $B/guru/guru-mapel-kelas/$GMK/ekspor-nilai -H "$G")
cek "ekspor nilai (200)" "200" "$KODEE"
KODEPDF=$(curl -s -o /tmp/daftar-rdm.pdf -w "%{http_code}" $B/guru/guru-mapel-kelas/$GMK/daftar-nilai.pdf -H "$G")
cek "daftar nilai PDF (200)" "200" "$KODEPDF"
cek "berkas daftar nilai adalah PDF" "%PDF" "$(head -c 4 /tmp/daftar-rdm.pdf)"

echo "-- absensi tetap jalan + admin --"
TGL=$(date +%F)
KODEABS=$(curl -s -o /dev/null -w "%{http_code}" -X PUT $B/guru/guru-mapel-kelas/$GMK/absensi/$TGL -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$S1ID,\"status\":\"hadir\"}]}")
cek "absensi setelah kirim tetap bisa (200)" "200" "$KODEABS"
KODELEG=$(curl -s -o /dev/null -w "%{http_code}" $B/admin/kelas/$KID/leger.pdf -H "$A" -H "$H1" -H "$H2")
cek "leger admin (200)" "200" "$KODELEG"
KODELAP=$(curl -s -o /dev/null -w "%{http_code}" $B/admin/laporan.xlsx -H "$A" -H "$H1" -H "$H2")
cek "laporan admin (200)" "200" "$KODELAP"

echo "-- daftar siswa mapel xlsx (Beranda pengampu -> Excel) --"
KODESX=$(curl -s -o /tmp/siswa-mapel-uji.xlsx -w "%{http_code}" $B/guru/guru-mapel-kelas/$GMK/siswa.xlsx -H "$G")
cek "siswa.xlsx guru pengampu (200)" "200" "$KODESX"
ISI_SX=$(python3 -c "
import openpyxl
wb = openpyxl.load_workbook('/tmp/siswa-mapel-uji.xlsx')
ws = wb['Siswa']
baris = list(ws.iter_rows(values_only=True))
print(baris[0] == ('No', 'NISN', 'Nama', 'L/P'), len(baris) - 1, any(r[2] == 'Siswa RDM Satu' for r in baris[1:]))
")
cek "siswa.xlsx header + 3 siswa + nama benar" "True 3 True" "$ISI_SX"
KODESX2=$(curl -s -o /dev/null -w "%{http_code}" $B/guru/guru-mapel-kelas/$GMK/siswa.xlsx -H "$A")
cek "siswa.xlsx admin bukan pengampu (404)" "404" "$KODESX2"

echo "-- sandi guru: dari form tambah + reset-password --"
G2ID=$(curl -s -X POST $B/admin/guru -H "$J" -H "$A" -d '{"nama":"Guru Uji Sandi","nik":"3201234567890022","password":"SandiForm123"}' | ambil "d['data']['id']")
cek "guru dibuat dengan sandi form" "True" "$([ -n "$G2ID" ] && echo True || echo False)"
KODELF=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/auth/login -H "$J" -d '{"username":"3201234567890022","password":"SandiForm123","tahun_ajaran_id":1,"semester":"ganjil"}')
cek "login guru baru pakai sandi form (200)" "200" "$KODELF"
KODELN=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/auth/login -H "$J" -d '{"username":"3201234567890022","password":"3201234567890022","tahun_ajaran_id":1,"semester":"ganjil"}')
cek "login guru baru pakai NIK ditolak (401)" "401" "$KODELN"
KODEPD=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/admin/guru -H "$J" -H "$A" -d '{"nama":"Guru Sandi Pendek","nik":"3201234567890033","password":"abc12"}')
cek "sandi form < 6 karakter ditolak (422)" "422" "$KODEPD"
G3ID=$(curl -s -X POST $B/admin/guru -H "$J" -H "$A" -d '{"nama":"Guru Sandi Kosong","nik":"3201234567890044","password":""}' | ambil "d['data']['id']")
cek "sandi kosong dianggap tidak dikirim (guru tetap dibuat)" "True" "$([ -n "$G3ID" ] && echo True || echo False)"
KODEKS=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/auth/login -H "$J" -d '{"username":"3201234567890044","password":"3201234567890044","tahun_ajaran_id":1,"semester":"ganjil"}')
cek "login pakai NIK untuk sandi kosong (200)" "200" "$KODEKS"
curl -s -X POST $B/admin/guru/$G2ID/reset-password -H "$J" -H "$A" -d '{"sandi":"SandiBebas123"}' > /dev/null
KODELB=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/auth/login -H "$J" -d '{"username":"3201234567890022","password":"SandiBebas123","tahun_ajaran_id":1,"semester":"ganjil"}')
cek "login setelah reset sandi bebas (200)" "200" "$KODELB"
KODELF2=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/auth/login -H "$J" -d '{"username":"3201234567890022","password":"SandiForm123","tahun_ajaran_id":1,"semester":"ganjil"}')
cek "sandi lama tidak berlaku setelah reset bebas (401)" "401" "$KODELF2"
curl -s -X POST $B/admin/guru/$G2ID/reset-password -H "$A" > /dev/null
KODELN2=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/auth/login -H "$J" -d '{"username":"3201234567890022","password":"3201234567890022","tahun_ajaran_id":1,"semester":"ganjil"}')
cek "login pakai NIK setelah reset tanpa body (200)" "200" "$KODELN2"
curl -s -X POST $B/admin/guru/$G2ID/reset-password -H "$J" -H "$A" -d '{"sandi":"SandiBebas123"}' > /dev/null
curl -s -X POST $B/admin/guru/$G2ID/reset-password -H "$J" -H "$A" -d '{}' > /dev/null
KODELN3=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/auth/login -H "$J" -d '{"username":"3201234567890022","password":"3201234567890022","tahun_ajaran_id":1,"semester":"ganjil"}')
cek "login pakai NIK setelah reset body {} (200)" "200" "$KODELN3"

echo "-- template Sumatif & SAS ala RDM (unduh, ubah, impor bolak-balik) --"
MID3=$(curl -s -X POST $B/admin/mapel -H "$J" -H "$A" -d '{"nama":"Mapel Uji Template","kelompok":"Umum","urutan_rapor":94}' | ambil "d['data']['id']")
GMK3=$(curl -s -X POST $B/admin/pengampu -H "$J" -H "$A" -d "{\"guru_id\":$GID,\"mapel_id\":$MID3,\"kelas_id\":$KID,\"semester\":\"ganjil\"}" | ambil "d['data']['id']")
KODETS=$(curl -s -o /tmp/template-sumatif-uji.xlsx -w "%{http_code}" $B/guru/guru-mapel-kelas/$GMK3/template-sumatif -H "$G")
cek "unduh template sumatif (200)" "200" "$KODETS"
ISI_TS=$(python3 -c "
import openpyxl
wb = openpyxl.load_workbook('/tmp/template-sumatif-uji.xlsx')
ws = wb['SUM 1']
print(len(wb.sheetnames), wb.sheetnames[0], wb.sheetnames[-1], ws['A1'].value, tuple(c.value for c in ws[6]))
")
cek "template sumatif 15 lembar SUM + header benar" "15 SUM 1 SUM 15 Template Nilai Sumatif ('No', 'NIS', 'NISN', 'Nama', 'Nilai')" "$ISI_TS"
python3 -c "
import openpyxl
wb = openpyxl.load_workbook('/tmp/template-sumatif-uji.xlsx')
ws = wb['SUM 1']
ws['B2'] = 'TP Impor Satu'; ws['B3'] = 'Materi impor satu'; ws['C5'] = 78
nilai = {'9201': 90, '9202': 80, '9203': 70}
for r in range(7, 10): ws.cell(row=r, column=5, value=nilai[str(ws.cell(row=r, column=2).value)])
ws2 = wb['SUM 2']
ws2['C5'] = 80
nilai2 = {'9201': 85, '9202': 75, '9203': 65}
for r in range(7, 10): ws2.cell(row=r, column=5, value=nilai2[str(ws2.cell(row=r, column=2).value)])
wb.save('/tmp/template-sumatif-uji.xlsx')
"
IMP3=$(curl -s -X POST $B/guru/guru-mapel-kelas/$GMK3/impor-sumatif -H "$G" -F "file=@/tmp/template-sumatif-uji.xlsx")
cek "impor sumatif membuat 2 TP baru" "2" "$(echo "$IMP3" | ambil "d['data']['tp_baru']")"
TP3=$(curl -s $B/guru/guru-mapel-kelas/$GMK3/tp -H "$G")
cek "TP impor judul+materi+KKTP tersimpan" "TP Impor Satu|Materi impor satu|78.0" "$(echo "$TP3" | ambil "d['data'][0]['judul']+'|'+d['data'][0]['ringkasan_plain']+'|'+str(d['data'][0]['batas_ketercapaian'])")"
cek "TP kedua judul bawaan SUM 2" "SUM 2" "$(echo "$TP3" | ambil "d['data'][1]['judul']")"
NILAI3=$(curl -s $B/guru/guru-mapel-kelas/$GMK3/penilaian -H "$G")
cek "rerata sumatif S1 dari impor bulat 88 (dari 87.5)" "88.0" "$(echo "$NILAI3" | ambil "next(s for s in d['data']['siswa'] if s['nama']=='Siswa RDM Satu')['rerata_sumatif']")"
curl -s -o /tmp/template-sumatif-uji2.xlsx $B/guru/guru-mapel-kelas/$GMK3/template-sumatif -H "$G"
ISI_TS2=$(python3 -c "
import openpyxl
wb = openpyxl.load_workbook('/tmp/template-sumatif-uji2.xlsx')
ws = wb['SUM 1']
baris_s1 = next(r for r in range(7, 10) if str(ws.cell(row=r, column=2).value) == '9201')
print(wb.sheetnames, ws['B2'].value, ws['C5'].value, ws.cell(row=baris_s1, column=5).value)
ws.cell(row=baris_s1, column=5, value=100)
wb.save('/tmp/template-sumatif-uji2.xlsx')
")
cek "template sumatif kini 2 lembar terisi nilai" "['SUM 1', 'SUM 2'] TP Impor Satu 78 90" "$ISI_TS2"
IMP4=$(curl -s -X POST $B/guru/guru-mapel-kelas/$GMK3/impor-sumatif -H "$G" -F "file=@/tmp/template-sumatif-uji2.xlsx")
cek "impor ulang sumatif tanpa TP baru" "0" "$(echo "$IMP4" | ambil "d['data']['tp_baru']")"
NILAI4=$(curl -s $B/guru/guru-mapel-kelas/$GMK3/penilaian -H "$G")
cek "rerata sumatif S1 berubah bulat 93 (dari 92.5)" "93.0" "$(echo "$NILAI4" | ambil "next(s for s in d['data']['siswa'] if s['nama']=='Siswa RDM Satu')['rerata_sumatif']")"
KODETA=$(curl -s -o /tmp/template-sas-uji.xlsx -w "%{http_code}" $B/guru/guru-mapel-kelas/$GMK3/template-sas -H "$G")
cek "unduh template SAS (200)" "200" "$KODETA"
ISI_TA=$(python3 -c "
import openpyxl
wb = openpyxl.load_workbook('/tmp/template-sas-uji.xlsx')
ws = wb['SAS']
print(wb.sheetnames, ws['A1'].value, tuple(c.value for c in ws[6]))
nilai = {'9201': 95, '9202': 85, '9203': 75}
for r in range(7, 10): ws.cell(row=r, column=5, value=nilai[str(ws.cell(row=r, column=2).value)])
wb.save('/tmp/template-sas-uji.xlsx')
")
cek "template SAS 1 lembar + header benar" "['SAS'] Template SAS ('No', 'NIS', 'NISN', 'Nama', 'Nilai')" "$ISI_TA"
curl -s -X POST $B/guru/guru-mapel-kelas/$GMK3/impor-sas -H "$G" -F "file=@/tmp/template-sas-uji.xlsx" > /dev/null
NILAI5=$(curl -s $B/guru/guru-mapel-kelas/$GMK3/penilaian -H "$G")
cek "SAS S1 dari impor 95" "95.0" "$(echo "$NILAI5" | ambil "next(s for s in d['data']['siswa'] if s['nama']=='Siswa RDM Satu')['sas']")"

echo ""
echo "HASIL UJI RDM: $LULUS LULUS, $GAGAL GAGAL"
