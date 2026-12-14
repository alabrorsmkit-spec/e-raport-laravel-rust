#!/bin/bash
# Uji paket Wali Kelas ala RDM: sidebar 7 menu (endpoint daftar siswa/catatan/
# kokurikuler/prestasi), absen inline, Status Nilai, dan ekspor Rapor Siswa
# (Leger Excel, Semua Nilai, Sampul, Identitas).
B=http://127.0.0.1:8000/api
J='Content-Type: application/json'
H1='X-Tahun-Ajaran-Id: 1'
H2='X-Semester: ganjil'
LULUS=0; GAGAL=0
cek() { # label, harap, aktual
  if [ "$2" = "$3" ]; then echo "  LULUS: $1"; LULUS=$((LULUS+1)); else echo "  GAGAL: $1 (harap=$2 aktual=$3)"; GAGAL=$((GAGAL+1)); fi
}
ambil() { python3 -c "import sys,json;d=json.load(sys.stdin);print(eval(sys.argv[1]))" "$1"; }
unduhcek() { # label, url, harap-header
  local kode header
  kode=$(curl -s -o /tmp/uji-wali.bin -w "%{http_code}" "$2" -H "$G" -H "$H1" -H "$H2")
  header=$(head -c "${#3}" /tmp/uji-wali.bin)
  cek "$1 HTTP 200" "200" "$kode"
  cek "$1 header $3" "$3" "$header"
}

AT=$(curl -s -X POST $B/auth/login -H "$J" -d '{"username":"admin","password":"admin12345","tahun_ajaran_id":1,"semester":"ganjil"}' | ambil "d['data']['token']")
A="Authorization: Bearer $AT"
echo "== login admin ok =="

JID=$(curl -s $B/admin/jurusan -H "$A" | ambil "d['data'][0]['id'] if d['data'] else ''")
if [ -z "$JID" ]; then
  JID=$(curl -s -X POST $B/admin/jurusan -H "$J" -H "$A" -d '{"nama":"TKJ"}' | ambil "d['data']['id']")
fi
MID=$(curl -s -X POST $B/admin/mapel -H "$J" -H "$A" -d '{"nama":"Mapel Uji Wali","kelompok":"Kejuruan","urutan_rapor":94}' | ambil "d['data']['id']")
GID=$(curl -s -X POST $B/admin/guru -H "$J" -H "$A" -d '{"nama":"Guru Uji Wali","nik":"3201234567890021"}' | ambil "d['data']['id']")
S1ID=$(curl -s -X POST $B/admin/siswa -H "$J" -H "$A" -d '{"nama":"Siswa Wali Satu","nis":"9301","nisn":"0093001","jenis_kelamin":"L","tempat_lahir":"Bandung","tanggal_lahir":"2009-05-17","agama":"Islam"}' | ambil "d['data']['id']")
S2ID=$(curl -s -X POST $B/admin/siswa -H "$J" -H "$A" -d '{"nama":"Siswa Wali Dua","nis":"9302","nisn":"0093002","jenis_kelamin":"P","tempat_lahir":"Jakarta","tanggal_lahir":"2009-08-03"}' | ambil "d['data']['id']")
KID=$(curl -s -X POST $B/admin/kelas -H "$J" -H "$A" -d "{\"tahun_ajaran_id\":1,\"jurusan_id\":$JID,\"tingkat\":10,\"kurikulum\":\"Merdeka\",\"wali_kelas_id\":$GID}" | ambil "d['data']['id']")
curl -s -X PUT $B/admin/kelas/$KID/siswa -H "$J" -H "$A" -d "{\"siswa_ids\":[$S1ID,$S2ID]}" > /dev/null
GMK=$(curl -s -X POST $B/admin/pengampu -H "$J" -H "$A" -d "{\"guru_id\":$GID,\"mapel_id\":$MID,\"kelas_id\":$KID,\"semester\":\"ganjil\"}" | ambil "d['data']['id']")
echo "kelas=$KID pengampu=$GMK"

GT=$(curl -s -X POST $B/auth/login -H "$J" -d '{"username":"3201234567890021","password":"3201234567890021","tahun_ajaran_id":1,"semester":"ganjil"}' | ambil "d['data']['token']")
G="Authorization: Bearer $GT"

echo "-- dashboard wali: kelas saya --"
KS=$(curl -s $B/wali-kelas/kelas-saya -H "$G" -H "$H1" -H "$H2")
cek "satu kelas walian" "1" "$(echo "$KS" | ambil "len(d['data'])")"
cek "jumlah siswa 2" "2" "$(echo "$KS" | ambil "d['data'][0]['jumlah_siswa']")"

echo "-- Data Siswa: endpoint daftar biodata --"
SW=$(curl -s $B/wali-kelas/kelas/$KID/siswa -H "$G" -H "$H1" -H "$H2")
cek "daftar siswa 2" "2" "$(echo "$SW" | ambil "len(d['data']['siswa'])")"
cek "nisn siswa pertama" "0093001" "$(echo "$SW" | ambil "[s for s in d['data']['siswa'] if s['nis']=='9301'][0]['nisn']")"
cek "tanggal lahir terbawa" "2009-05-17" "$(echo "$SW" | ambil "[s for s in d['data']['siswa'] if s['nis']=='9301'][0]['tanggal_lahir']")"

echo "-- Data Siswa: wali edit siswa kelasnya --"
ED=$(curl -s -X PUT $B/wali-kelas/kelas/$KID/siswa/$S1ID -H "$J" -H "$G" -H "$H1" -H "$H2" -d '{"nama":"Siswa Wali Satu","nis":"9301","nisn":"0093001","jenis_kelamin":"L","tempat_lahir":"Tasikmalaya","tanggal_lahir":"2009-05-17","agama":"Islam","status_dalam_keluarga":"Anak Kandung","anak_ke":2,"alamat":"Kp. Bojong","sekolah_asal":"SDN Uji","diterima_kelas":"X","diterima_tanggal":"2026-07-13","nama_ayah":"Ayah Uji","pekerjaan_ayah":"Petani","nama_ibu":"Ibu Uji","pekerjaan_ibu":"Tidak Bekerja","alamat_ortu":"Kp. Bojong","telepon_ortu":"0812000000","status":"pindah"}')
cek "tempat lahir terkunci tetap Bandung" "Bandung" "$(echo "$ED" | ambil "d['data']['siswa']['tempat_lahir']")"
cek "edit tersimpan anak ke" "2" "$(echo "$ED" | ambil "d['data']['siswa']['anak_ke']")"
SW=$(curl -s $B/wali-kelas/kelas/$KID/siswa -H "$G" -H "$H1" -H "$H2")
cek "daftar memuat hasil edit" "SDN Uji" "$(echo "$SW" | ambil "[s for s in d['data']['siswa'] if s['nis']=='9301'][0]['sekolah_asal']")"
cek "status tidak diubah wali (tetap 2 siswa aktif)" "2" "$(echo "$SW" | ambil "len(d['data']['siswa'])")"
ED2=$(curl -s -X PUT $B/wali-kelas/kelas/$KID/siswa/$S1ID -H "$J" -H "$G" -H "$H1" -H "$H2" -d '{"nama":"Nama Diubah Wali","nis":"9999","nisn":"9999999","jenis_kelamin":"P","tempat_lahir":"Kota Lain","tanggal_lahir":"2010-01-01","agama":"Islam"}')
cek "nama terkunci tidak berubah" "Siswa Wali Satu" "$(echo "$ED2" | ambil "d['data']['siswa']['nama']")"
cek "NIS terkunci tidak berubah" "9301" "$(echo "$ED2" | ambil "d['data']['siswa']['nis']")"
cek "tanggal lahir terkunci tidak berubah" "2009-05-17" "$(echo "$ED2" | ambil "d['data']['siswa']['tanggal_lahir']")"
S3ID=$(curl -s -X POST $B/admin/siswa -H "$J" -H "$A" -d '{"nama":"Siswa Kelas Lain","nis":"9303"}' | ambil "d['data']['id']")
KID2=$(curl -s -X POST $B/admin/kelas -H "$J" -H "$A" -d "{\"tahun_ajaran_id\":1,\"jurusan_id\":$JID,\"tingkat\":11,\"kurikulum\":\"Merdeka\"}" | ambil "d['data']['id']")
curl -s -X PUT $B/admin/kelas/$KID2/siswa -H "$J" -H "$A" -d "{\"siswa_ids\":[$S3ID]}" > /dev/null
KODELAIN=$(curl -s -o /dev/null -w "%{http_code}" -X PUT $B/wali-kelas/kelas/$KID/siswa/$S3ID -H "$J" -H "$G" -H "$H1" -H "$H2" -d '{"nama":"Diubah Wali Lain","nis":"9303"}')
cek "edit siswa kelas lain ditolak (404)" "404" "$KODELAIN"
GID2=$(curl -s -X POST $B/admin/guru -H "$J" -H "$A" -d '{"nama":"Guru Bukan Wali","nik":"3201234567890022"}' | ambil "d['data']['id']")
GT2=$(curl -s -X POST $B/auth/login -H "$J" -d '{"username":"3201234567890022","password":"3201234567890022","tahun_ajaran_id":1,"semester":"ganjil"}' | ambil "d['data']['token']")
KODEBW=$(curl -s -o /dev/null -w "%{http_code}" -X PUT $B/wali-kelas/kelas/$KID/siswa/$S1ID -H "$J" -H "Authorization: Bearer $GT2" -H "$H1" -H "$H2" -d '{"nama":"Diubah Bukan Wali","nis":"9301"}')
cek "bukan wali ditolak (404)" "404" "$KODEBW"

echo "-- Catatan: daftar + simpan inline --"
CT=$(curl -s $B/wali-kelas/kelas/$KID/catatan -H "$G" -H "$H1" -H "$H2")
cek "daftar catatan 2 baris" "2" "$(echo "$CT" | ambil "len(d['data']['siswa'])")"
curl -s -X PUT $B/wali-kelas/kelas/$KID/catatan/$S1ID -H "$J" -H "$G" -H "$H1" -H "$H2" -d '{"catatan_html":"Siswa rajin dan disiplin."}' > /dev/null
CT1=$(curl -s $B/wali-kelas/kelas/$KID/catatan/$S1ID -H "$G" -H "$H1" -H "$H2")
cek "catatan tersimpan" "Siswa rajin dan disiplin." "$(echo "$CT1" | ambil "d['data']['catatan_plain']")"
CT=$(curl -s $B/wali-kelas/kelas/$KID/catatan -H "$G" -H "$H1" -H "$H2")
cek "daftar catatan memuat teks" "Siswa rajin dan disiplin." "$(echo "$CT" | ambil "[s for s in d['data']['siswa'] if s['siswa_id']==$S1ID][0]['catatan_plain']")"

echo "-- Kokurikuler: daftar + simpan inline --"
curl -s -X PUT $B/wali-kelas/kelas/$KID/kokurikuler/$S1ID -H "$J" -H "$G" -H "$H1" -H "$H2" -d '{"deskripsi_html":"Aktif dalam projek kokurikuler."}' > /dev/null
KK=$(curl -s $B/wali-kelas/kelas/$KID/kokurikuler -H "$G" -H "$H1" -H "$H2")
cek "daftar kokurikuler memuat teks" "Aktif dalam projek kokurikuler." "$(echo "$KK" | ambil "[s for s in d['data']['siswa'] if s['siswa_id']==$S1ID][0]['deskripsi_plain']")"

echo "-- Prestasi: daftar + tambah lewat PUT per siswa --"
PR=$(curl -s $B/wali-kelas/kelas/$KID/prestasi -H "$G" -H "$H1" -H "$H2")
cek "prestasi awal kosong" "0" "$(echo "$PR" | ambil "len([s for s in d['data']['siswa'] if s['siswa_id']==$S1ID][0]['items'])")"
curl -s -X PUT $B/wali-kelas/kelas/$KID/prestasi/$S1ID -H "$J" -H "$G" -H "$H1" -H "$H2" -d '{"items":[{"nama_prestasi":"Juara 1 Lomba Jaringan","tingkat":"Kabupaten","keterangan":""}]}' > /dev/null
PR=$(curl -s $B/wali-kelas/kelas/$KID/prestasi -H "$G" -H "$H1" -H "$H2")
cek "prestasi bertambah 1" "1" "$(echo "$PR" | ambil "len([s for s in d['data']['siswa'] if s['siswa_id']==$S1ID][0]['items'])")"
cek "nama prestasi benar" "Juara 1 Lomba Jaringan" "$(echo "$PR" | ambil "[s for s in d['data']['siswa'] if s['siswa_id']==$S1ID][0]['items'][0]['nama_prestasi']")"

echo "-- Absen: simpan inline --"
curl -s -X PUT $B/wali-kelas/kelas/$KID/kehadiran/$S1ID -H "$J" -H "$G" -H "$H1" -H "$H2" -d '{"sakit":1,"izin":2,"alpa":0}' > /dev/null
HD=$(curl -s $B/wali-kelas/kelas/$KID/kehadiran -H "$G" -H "$H1" -H "$H2")
cek "sakit tersimpan 1" "1" "$(echo "$HD" | ambil "[s for s in d['data']['siswa'] if s['siswa_id']==$S1ID][0]['sakit']")"
cek "izin tersimpan 2" "2" "$(echo "$HD" | ambil "[s for s in d['data']['siswa'] if s['siswa_id']==$S1ID][0]['izin']")"

echo "-- Status Nilai: monitoring sebelum kirim --"
MON=$(curl -s $B/wali-kelas/kelas/$KID/monitoring -H "$G" -H "$H1" -H "$H2")
cek "total mapel 1" "1" "$(echo "$MON" | ambil "d['data']['total_mapel']")"
cek "terkirim 0" "0" "$(echo "$MON" | ambil "d['data']['mapel_terkirim']")"

echo "-- Rapor Siswa: ekspor sebelum kunci terbuka --"
unduhcek "Leger Excel" "$B/wali-kelas/kelas/$KID/leger.xlsx" "PK"
unduhcek "Leger PDF" "$B/wali-kelas/kelas/$KID/leger.pdf" "%PDF"
unduhcek "Sampul PDF" "$B/wali-kelas/kelas/$KID/sampul.pdf" "%PDF"
unduhcek "Identitas PDF" "$B/wali-kelas/kelas/$KID/identitas.pdf" "%PDF"
KODEM=$(curl -s -o /dev/null -w "%{http_code}" $B/wali-kelas/kelas/$KID/nilai-massal.pdf -H "$G" -H "$H1" -H "$H2")
cek "Semua Nilai terkunci sebelum lengkap (423)" "423" "$KODEM"

echo "-- lengkapi nilai: TP, sumatif, SAS, kirim --"
TPID=$(curl -s -X POST $B/guru/guru-mapel-kelas/$GMK/tp -H "$J" -H "$G" -d '{"judul":"TP Uji Wali","batas_ketercapaian":70}' | ambil "d['data']['id']")
curl -s -X PUT $B/guru/guru-mapel-kelas/$GMK/sumatif/$TPID -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$S1ID,\"nilai\":90},{\"siswa_id\":$S2ID,\"nilai\":70}]}" > /dev/null
curl -s -X PUT $B/guru/guru-mapel-kelas/$GMK/sas -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$S1ID,\"nilai\":80},{\"siswa_id\":$S2ID,\"nilai\":70}]}" > /dev/null
KODEK=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/guru/guru-mapel-kelas/$GMK/kirim -H "$G")
cek "kirim nilai (200)" "200" "$KODEK"
MON=$(curl -s $B/wali-kelas/kelas/$KID/monitoring -H "$G" -H "$H1" -H "$H2")
cek "monitoring terkirim 1" "1" "$(echo "$MON" | ambil "d['data']['mapel_terkirim']")"

echo "-- penerbitan saja belum cukup; kunci wali + penerbitan membuka cetak (tanpa validasi admin) --"
curl -s -X PUT $B/admin/pengaturan -H "$J" -H "$A" -d '{"penerbitan_dibuka":"1"}' > /dev/null
KODEM2=$(curl -s -o /dev/null -w "%{http_code}" $B/wali-kelas/kelas/$KID/nilai-massal.pdf -H "$G" -H "$H1" -H "$H2")
cek "Semua Nilai tetap terkunci sebelum kunci wali (423)" "423" "$KODEM2"
KODEKN=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/wali-kelas/kelas/$KID/kunci-nilai -H "$G" -H "$H1" -H "$H2")
cek "wali kunci nilai (200)" "200" "$KODEKN"
unduhcek "Semua Nilai" "$B/wali-kelas/kelas/$KID/nilai-massal.pdf" "%PDF"
unduhcek "Semua Rapor" "$B/wali-kelas/kelas/$KID/rapor-massal.pdf" "%PDF"
MON=$(curl -s $B/wali-kelas/kelas/$KID/monitoring -H "$G" -H "$H1" -H "$H2")
cek "rapor tidak terkunci lagi" "False" "$(echo "$MON" | ambil "d['data']['rapor_cetak_terkunci']")"
cek "monitoring penerbitan dibuka" "True" "$(echo "$MON" | ambil "d['data']['penerbitan_dibuka']")"
curl -s -X PUT $B/admin/pengaturan -H "$J" -H "$A" -d '{"penerbitan_dibuka":""}' > /dev/null
MON=$(curl -s $B/wali-kelas/kelas/$KID/monitoring -H "$G" -H "$H1" -H "$H2")
cek "monitoring penerbitan ditutup lagi" "False" "$(echo "$MON" | ambil "d['data']['penerbitan_dibuka']")"

echo ""
echo "HASIL: $LULUS lulus, $GAGAL gagal"
