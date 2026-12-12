#!/bin/bash
# Uji Kunci Nilai wali kelas (ala RDM): wali tidak bisa mengunci sebelum semua
# pengampu Terkirim; setelah dikunci guru tertolak mengubah/mengirim nilai;
# admin dapat membuka kunci lewat Pengelolaan Rapor.
B=http://127.0.0.1:8000/api
J='Content-Type: application/json'
H1='X-Tahun-Ajaran-Id: 1'
H2='X-Semester: ganjil'
LULUS=0; GAGAL=0
cek() { # label, harap, aktual
  if [ "$2" = "$3" ]; then echo "  LULUS: $1"; LULUS=$((LULUS+1)); else echo "  GAGAL: $1 (harap=$2 aktual=$3)"; GAGAL=$((GAGAL+1)); fi
}
ambil() { python3 -c "import sys,json;d=json.load(sys.stdin);print(eval(sys.argv[1]))" "$1"; }
kode() { curl -s -o /dev/null -w "%{http_code}" "$@"; }

AT=$(curl -s -X POST $B/auth/login -H "$J" -d '{"username":"admin","password":"admin12345","tahun_ajaran_id":1,"semester":"ganjil"}' | ambil "d['data']['token']")
A="Authorization: Bearer $AT"
echo "== login admin ok =="

JID=$(curl -s $B/admin/jurusan -H "$A" | ambil "d['data'][0]['id'] if d['data'] else ''")
if [ -z "$JID" ]; then
  JID=$(curl -s -X POST $B/admin/jurusan -H "$J" -H "$A" -d '{"nama":"TKJ"}' | ambil "d['data']['id']")
fi
M1=$(curl -s -X POST $B/admin/mapel -H "$J" -H "$A" -d '{"nama":"Mapel Kunci Satu","kelompok":"Kejuruan","urutan_rapor":95}' | ambil "d['data']['id']")
M2=$(curl -s -X POST $B/admin/mapel -H "$J" -H "$A" -d '{"nama":"Mapel Kunci Dua","kelompok":"Kejuruan","urutan_rapor":96}' | ambil "d['data']['id']")
GA=$(curl -s -X POST $B/admin/guru -H "$J" -H "$A" -d '{"nama":"Guru Wali Kunci","nik":"3201234567890031"}' | ambil "d['data']['id']")
GB=$(curl -s -X POST $B/admin/guru -H "$J" -H "$A" -d '{"nama":"Guru Mapel Kunci","nik":"3201234567890032"}' | ambil "d['data']['id']")
S1=$(curl -s -X POST $B/admin/siswa -H "$J" -H "$A" -d '{"nama":"Siswa Kunci Satu","nis":"9401","nisn":"0094001","jenis_kelamin":"L","tempat_lahir":"Bandung","tanggal_lahir":"2009-05-17","agama":"Islam"}' | ambil "d['data']['id']")
S2=$(curl -s -X POST $B/admin/siswa -H "$J" -H "$A" -d '{"nama":"Siswa Kunci Dua","nis":"9402","nisn":"0094002","jenis_kelamin":"P","tempat_lahir":"Jakarta","tanggal_lahir":"2009-08-03"}' | ambil "d['data']['id']")
KID=$(curl -s -X POST $B/admin/kelas -H "$J" -H "$A" -d "{\"tahun_ajaran_id\":1,\"jurusan_id\":$JID,\"tingkat\":10,\"kurikulum\":\"Merdeka\",\"wali_kelas_id\":$GA}" | ambil "d['data']['id']")
curl -s -X PUT $B/admin/kelas/$KID/siswa -H "$J" -H "$A" -d "{\"siswa_ids\":[$S1,$S2]}" > /dev/null
P1=$(curl -s -X POST $B/admin/pengampu -H "$J" -H "$A" -d "{\"guru_id\":$GA,\"mapel_id\":$M1,\"kelas_id\":$KID,\"semester\":\"ganjil\"}" | ambil "d['data']['id']")
P2=$(curl -s -X POST $B/admin/pengampu -H "$J" -H "$A" -d "{\"guru_id\":$GB,\"mapel_id\":$M2,\"kelas_id\":$KID,\"semester\":\"ganjil\"}" | ambil "d['data']['id']")
echo "kelas=$KID pengampu1=$P1 pengampu2=$P2"

TA=$(curl -s -X POST $B/auth/login -H "$J" -d '{"username":"3201234567890031","password":"3201234567890031","tahun_ajaran_id":1,"semester":"ganjil"}' | ambil "d['data']['token']")
WA="Authorization: Bearer $TA"
TB=$(curl -s -X POST $B/auth/login -H "$J" -d '{"username":"3201234567890032","password":"3201234567890032","tahun_ajaran_id":1,"semester":"ganjil"}' | ambil "d['data']['token']")
GBH="Authorization: Bearer $TB"

echo "-- kunci ditolak sebelum ada yang terkirim --"
cek "wali kunci sebelum terkirim (422)" "422" "$(kode -X POST $B/wali-kelas/kelas/$KID/kunci-nilai -H "$WA" -H "$H1" -H "$H2")"
cek "non-wali kunci (404)" "404" "$(kode -X POST $B/wali-kelas/kelas/$KID/kunci-nilai -H "$GBH" -H "$H1" -H "$H2")"

isi_dan_kirim() { # token, pengampu
  local tp
  tp=$(curl -s -X POST $B/guru/guru-mapel-kelas/$2/tp -H "$J" -H "Authorization: Bearer $1" -d '{"judul":"TP Uji Kunci","batas_ketercapaian":70}' | ambil "d['data']['id']")
  curl -s -X PUT $B/guru/guru-mapel-kelas/$2/sumatif/$tp -H "$J" -H "Authorization: Bearer $1" -d "{\"baris\":[{\"siswa_id\":$S1,\"nilai\":90},{\"siswa_id\":$S2,\"nilai\":75}]}" > /dev/null
  curl -s -X PUT $B/guru/guru-mapel-kelas/$2/sas -H "$J" -H "Authorization: Bearer $1" -d "{\"baris\":[{\"siswa_id\":$S1,\"nilai\":85},{\"siswa_id\":$S2,\"nilai\":75}]}" > /dev/null
  kode -X POST $B/guru/guru-mapel-kelas/$2/kirim -H "Authorization: Bearer $1"
}

echo "-- satu pengampu terkirim, kunci masih ditolak --"
cek "guru A kirim (200)" "200" "$(isi_dan_kirim "$TA" "$P1")"
cek "wali kunci saat 1/2 terkirim (422)" "422" "$(kode -X POST $B/wali-kelas/kelas/$KID/kunci-nilai -H "$WA" -H "$H1" -H "$H2")"
MON=$(curl -s $B/wali-kelas/kelas/$KID/monitoring -H "$WA" -H "$H1" -H "$H2")
cek "semua_terkirim masih false" "False" "$(echo "$MON" | ambil "d['data']['semua_terkirim']")"

echo "-- semua terkirim, wali mengunci --"
cek "guru B kirim (200)" "200" "$(isi_dan_kirim "$TB" "$P2")"
MON=$(curl -s $B/wali-kelas/kelas/$KID/monitoring -H "$WA" -H "$H1" -H "$H2")
cek "semua_terkirim true" "True" "$(echo "$MON" | ambil "d['data']['semua_terkirim']")"
cek "nilai_terkunci masih false" "False" "$(echo "$MON" | ambil "d['data']['nilai_terkunci']")"
cek "wali kunci nilai (200)" "200" "$(kode -X POST $B/wali-kelas/kelas/$KID/kunci-nilai -H "$WA" -H "$H1" -H "$H2")"
MON=$(curl -s $B/wali-kelas/kelas/$KID/monitoring -H "$WA" -H "$H1" -H "$H2")
cek "nilai_terkunci true" "True" "$(echo "$MON" | ambil "d['data']['nilai_terkunci']")"
cek "dikunci_pada terisi" "True" "$(echo "$MON" | ambil "d['data']['dikunci_pada'] is not None")"
cek "wali kunci dua kali (422)" "422" "$(kode -X POST $B/wali-kelas/kelas/$KID/kunci-nilai -H "$WA" -H "$H1" -H "$H2")"
KN=$(curl -s $B/admin/kunci-nilai -H "$A" -H "$H1" -H "$H2")
cek "admin melihat 1 kunci kelas ini" "1" "$(echo "$KN" | ambil "len([k for k in d['data'] if k['kelas_id']==$KID])")"
cek "nama pengunci tercatat" "Guru Wali Kunci" "$(echo "$KN" | ambil "[k for k in d['data'] if k['kelas_id']==$KID][0]['dikunci_oleh_nama']")"

echo "-- kelas terkunci: guru tertolak walau pengampu dibuka admin --"
curl -s -X POST $B/admin/guru-mapel-kelas/$P1/reopen -H "$J" -H "$A" -d '{"alasan":"Uji kunci kelas"}' > /dev/null
TP1=$(curl -s $B/guru/guru-mapel-kelas/$P1/tp -H "$WA" | ambil "d['data'][0]['id']")
cek "guru ubah sumatif saat kelas terkunci (423)" "423" "$(kode -X PUT $B/guru/guru-mapel-kelas/$P1/sumatif/$TP1 -H "$J" -H "$WA" -d "{\"baris\":[{\"siswa_id\":$S1,\"nilai\":50}]}")"
cek "guru kirim ulang saat kelas terkunci (423)" "423" "$(kode -X POST $B/guru/guru-mapel-kelas/$P1/kirim -H "$WA")"
cek "guru tambah TP saat kelas terkunci (423)" "423" "$(kode -X POST $B/guru/guru-mapel-kelas/$P1/tp -H "$J" -H "$WA" -d '{"judul":"TP Baru","batas_ketercapaian":70}')"

echo "-- admin membuka kunci --"
cek "buka kunci tanpa alasan (422)" "422" "$(kode -X POST $B/admin/kelas/$KID/buka-kunci-nilai -H "$J" -H "$A" -H "$H2" -d '{}')"
cek "buka kunci dengan alasan (200)" "200" "$(kode -X POST $B/admin/kelas/$KID/buka-kunci-nilai -H "$J" -H "$A" -H "$H2" -d '{"alasan":"Perbaikan nilai"}')"
MON=$(curl -s $B/wali-kelas/kelas/$KID/monitoring -H "$WA" -H "$H1" -H "$H2")
cek "nilai_terkunci false lagi" "False" "$(echo "$MON" | ambil "d['data']['nilai_terkunci']")"
cek "buka kunci saat tidak terkunci (422)" "422" "$(kode -X POST $B/admin/kelas/$KID/buka-kunci-nilai -H "$J" -H "$A" -H "$H2" -d '{"alasan":"Lagi"}')"

echo "-- setelah dibuka: guru bisa mengubah dan mengirim lagi --"
cek "guru ubah sumatif setelah dibuka (200)" "200" "$(kode -X PUT $B/guru/guru-mapel-kelas/$P1/sumatif/$TP1 -H "$J" -H "$WA" -d "{\"baris\":[{\"siswa_id\":$S1,\"nilai\":95}]}")"
cek "guru kirim lagi (200)" "200" "$(kode -X POST $B/guru/guru-mapel-kelas/$P1/kirim -H "$WA")"

echo ""
echo "HASIL: $LULUS lulus, $GAGAL gagal"
