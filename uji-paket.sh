#!/bin/bash
# Uji end-to-end Paket A-D (wali pelengkap, penerbitan, master lengkap, jadwal/kenaikan/riwayat)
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
echo "jurusan=$JID"

echo "-- Paket C: mapel berkode + jam --"
MAPEL=$(curl -s -X POST $B/admin/mapel -H "$J" -H "$A" -d '{"nama":"Mapel Uji Paket","kode":"UJI-01","alokasi_jam":4,"kelompok":"Kejuruan","urutan_rapor":99}')
MID=$(echo "$MAPEL" | ambil "d['data']['id']")
cek "mapel kode tersimpan" "UJI-01" "$(echo "$MAPEL" | ambil "d['data']['kode']")"
cek "mapel alokasi jam" "4" "$(echo "$MAPEL" | ambil "d['data']['alokasi_jam']")"

echo "-- Paket C: guru dengan telepon + kepegawaian --"
GURU=$(curl -s -X POST $B/admin/guru -H "$J" -H "$A" -d '{"nama":"Guru Uji Paket","nik":"3201234567890002","telepon":"0812000111","status_kepegawaian":"Honorer"}')
GID=$(echo "$GURU" | ambil "d['data']['id']")
cek "guru telepon" "0812000111" "$(echo "$GURU" | ambil "d['data']['telepon']")"
AKUNAKTIF=$(curl -s $B/admin/guru -H "$A" | ambil "[g['akun_aktif'] for g in d['data'] if g['id']==$GID][0]")
cek "akun guru aktif" "True" "$AKUNAKTIF"

echo "-- Paket C: siswa dengan data orang tua + status --"
S1=$(curl -s -X POST $B/admin/siswa -H "$J" -H "$A" -d '{"nama":"Siswa Uji Satu","nis":"9001","jenis_kelamin":"L","nama_ayah":"Ayah Satu","pekerjaan_ayah":"Petani","nama_ibu":"Ibu Satu","telepon_ortu":"0813000222","status":"aktif"}')
S1ID=$(echo "$S1" | ambil "d['data']['id']")
cek "siswa nama ayah" "Ayah Satu" "$(echo "$S1" | ambil "d['data']['nama_ayah']")"
cek "siswa status aktif" "aktif" "$(echo "$S1" | ambil "d['data']['status']")"
S2ID=$(curl -s -X POST $B/admin/siswa -H "$J" -H "$A" -d '{"nama":"Siswa Uji Dua","nis":"9002","jenis_kelamin":"P"}' | ambil "d['data']['id']")

KID=$(curl -s -X POST $B/admin/kelas -H "$J" -H "$A" -d "{\"tahun_ajaran_id\":1,\"jurusan_id\":$JID,\"tingkat\":10,\"nomor_rombel\":\"UJI\",\"kurikulum\":\"Merdeka\",\"wali_kelas_id\":$GID}" | ambil "d['data']['id']")
curl -s -X PUT $B/admin/kelas/$KID/siswa -H "$J" -H "$A" -d "{\"siswa_ids\":[$S1ID,$S2ID]}" > /dev/null
GMK=$(curl -s -X POST $B/admin/pengampu -H "$J" -H "$A" -d "{\"guru_id\":$GID,\"mapel_id\":$MID,\"kelas_id\":$KID,\"semester\":\"ganjil\"}" | ambil "d['data']['id']")
echo "kelas=$KID pengampu=$GMK"

GT=$(curl -s -X POST $B/auth/login -H "$J" -d '{"username":"3201234567890002","password":"3201234567890002","tahun_ajaran_id":1,"semester":"ganjil"}' | ambil "d['data']['token']")
G="Authorization: Bearer $GT"
echo "== login guru uji ok =="

echo "-- Paket D: jadwal mengajar --"
KODEJ=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/admin/jadwal -H "$J" -H "$A" -d "{\"guru_mapel_kelas_id\":$GMK,\"hari\":\"Senin\",\"jam_mulai\":\"07:00\",\"jam_selesai\":\"08:30\",\"ruang\":\"Lab 1\"}")
cek "jadwal dibuat (201)" "201" "$KODEJ"
BERANDA=$(curl -s $B/guru/beranda -H "$G")
cek "beranda guru jumlah siswa" "2" "$(echo "$BERANDA" | ambil "d['data']['jumlah_siswa']")"
cek "beranda guru ada jadwal" "True" "$(echo "$BERANDA" | ambil "len(d['data']['jadwal'])>=1")"

echo "-- Paket B: periode pengisian ditutup --"
KMRN=$(date -d "3 days ago" +%F)
curl -s -X PUT $B/admin/pengaturan -H "$J" -H "$A" -d "{\"periode_selesai\":\"$KMRN\"}" > /dev/null
KODEP=$(curl -s -o /dev/null -w "%{http_code}" -X PUT $B/guru/guru-mapel-kelas/$GMK/bobot -H "$J" -H "$G" -d '{"bobot_sumatif":1,"bobot_sas":1}')
cek "bobot ditolak saat periode tutup (423)" "423" "$KODEP"
curl -s -X PUT $B/admin/pengaturan -H "$J" -H "$A" -d '{"periode_selesai":""}' > /dev/null
KODEP2=$(curl -s -o /dev/null -w "%{http_code}" -X PUT $B/guru/guru-mapel-kelas/$GMK/bobot -H "$J" -H "$G" -d '{"bobot_sumatif":1,"bobot_sas":1}')
cek "bobot diterima setelah periode dibuka (200)" "200" "$KODEP2"

TPID=$(curl -s -X POST $B/guru/guru-mapel-kelas/$GMK/tp -H "$J" -H "$G" -d '{"judul":"TP Uji Paket","batas_ketercapaian":70}' | ambil "d['data']['id']")
curl -s -X PUT $B/guru/guru-mapel-kelas/$GMK/sumatif/$TPID -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$S1ID,\"nilai\":90},{\"siswa_id\":$S2ID,\"nilai\":70}]}" > /dev/null
curl -s -X PUT $B/guru/guru-mapel-kelas/$GMK/sas -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$S1ID,\"nilai\":80},{\"siswa_id\":$S2ID,\"nilai\":70}]}" > /dev/null
KODEK=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/guru/guru-mapel-kelas/$GMK/kirim -H "$G")
cek "guru kirim nilai (200)" "200" "$KODEK"

echo "-- Paket B: gerbang cetak = kunci wali + penerbitan (tanpa validasi admin) --"
KODER=$(curl -s -o /dev/null -w "%{http_code}" $B/wali-kelas/kelas/$KID/rapor/$S1ID -H "$G" -H "$H1" -H "$H2")
cek "rapor terkunci sebelum kunci wali + penerbitan (423)" "423" "$KODER"
curl -s -X PUT $B/admin/pengaturan -H "$J" -H "$A" -d '{"penerbitan_dibuka":"1"}' > /dev/null
KODER2=$(curl -s -o /dev/null -w "%{http_code}" $B/wali-kelas/kelas/$KID/rapor/$S1ID -H "$G" -H "$H1" -H "$H2")
cek "rapor tetap terkunci sebelum kunci wali walau penerbitan dibuka (423)" "423" "$KODER2"
KODEKN=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/wali-kelas/kelas/$KID/kunci-nilai -H "$G" -H "$H1" -H "$H2")
cek "wali kunci nilai (200)" "200" "$KODEKN"
RAPOR=$(curl -s $B/wali-kelas/kelas/$KID/rapor/$S1ID -H "$G" -H "$H1" -H "$H2")
cek "rapor terbuka setelah kunci wali + penerbitan, tanpa validasi (nilai 85)" "85.0" "$(echo "$RAPOR" | ambil "d['data']['nilai'][0]['nilai_rapor']")"

echo "-- Paket A: pelengkap wali kelas --"
curl -s -X PUT $B/wali-kelas/kelas/$KID/ekstrakurikuler/$S1ID -H "$J" -H "$G" -H "$H1" -H "$H2" -d '{"items":[{"kegiatan":"Pramuka","predikat":"Baik","keterangan":"Aktif"}]}' > /dev/null
curl -s -X PUT $B/wali-kelas/kelas/$KID/prestasi/$S1ID -H "$J" -H "$G" -H "$H1" -H "$H2" -d '{"items":[{"nama_prestasi":"Juara 1 Lomba Jaringan","tingkat":"Kabupaten","keterangan":""}]}' > /dev/null
curl -s -X PUT $B/wali-kelas/kelas/$KID/kokurikuler/$S1ID -H "$J" -H "$G" -H "$H1" -H "$H2" -d '{"deskripsi_html":"<p>Projek profil pelajar Pancasila</p>"}' > /dev/null
curl -s -X PUT $B/wali-kelas/kelas/$KID/pkl/$S1ID -H "$J" -H "$G" -H "$H1" -H "$H2" -d '{"nama_perusahaan":"PT Uji Sejahtera","nilai":88}' > /dev/null
KODEKEP=$(curl -s -o /dev/null -w "%{http_code}" -X PUT $B/wali-kelas/kelas/$KID/keputusan/$S1ID -H "$J" -H "$G" -H "$H1" -H "$H2" -d '{"keputusan":"lulus"}')
cek "keputusan lulus di kelas X ditolak (422)" "422" "$KODEKEP"
curl -s -X PUT $B/wali-kelas/kelas/$KID/keputusan/$S1ID -H "$J" -H "$G" -H "$H1" -H "$H2" -d '{"keputusan":"naik"}' > /dev/null
RAPOR2=$(curl -s $B/wali-kelas/kelas/$KID/rapor/$S1ID -H "$G" -H "$H1" -H "$H2")
cek "rapor berisi ekstrakurikuler" "Pramuka" "$(echo "$RAPOR2" | ambil "d['data']['ekstrakurikuler'][0]['kegiatan']")"
cek "rapor berisi prestasi" "Juara 1 Lomba Jaringan" "$(echo "$RAPOR2" | ambil "d['data']['prestasi'][0]['nama_prestasi']")"
cek "rapor berisi kokurikuler" "True" "$(echo "$RAPOR2" | ambil "'Pancasila' in (d['data']['kokurikuler_plain'] or '')")"
cek "rapor berisi PKL nilai 88" "88.0" "$(echo "$RAPOR2" | ambil "d['data']['pkl']['nilai']")"
cek "rapor berisi keputusan Naik Kelas" "Naik Kelas" "$(echo "$RAPOR2" | ambil "d['data']['keputusan']['label']")"
KODEM=$(curl -s -o /tmp/rapor-massal.pdf -w "%{http_code}" $B/wali-kelas/kelas/$KID/rapor-massal.pdf -H "$G" -H "$H1" -H "$H2")
cek "cetak rapor massal (200)" "200" "$KODEM"
cek "berkas massal adalah PDF" "%PDF" "$(head -c 4 /tmp/rapor-massal.pdf)"

echo "-- Paket C: pengaturan NPSN + logo, akun admin, aktivitas, profil --"
curl -s -X PUT $B/admin/pengaturan -H "$J" -H "$A" -d '{"npsn_sekolah":"20104567","logo_sekolah":"data:image/png;base64,iVBORw0KGgo="}' > /dev/null
SEKOLAH=$(curl -s $B/sekolah)
cek "endpoint publik /sekolah NPSN" "20104567" "$(echo "$SEKOLAH" | ambil "d['data']['npsn_sekolah']")"
KODEADM=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/admin/akun-admin -H "$J" -H "$A" -d '{"name":"Admin Dua","username":"admin2","sandi":"rahasia2"}')
cek "akun admin dibuat (201)" "201" "$KODEADM"
AT2=$(curl -s -X POST $B/auth/login -H "$J" -d '{"username":"admin2","password":"rahasia2","tahun_ajaran_id":1,"semester":"ganjil"}' | ambil "d['data']['token'] if 'data' in d else ''")
cek "admin2 bisa login" "True" "$([ -n "$AT2" ] && echo True || echo False)"
AKT=$(curl -s $B/admin/aktivitas -H "$A")
cek "log aktivitas mencatat login" "True" "$(echo "$AKT" | ambil "any(a['aksi']=='login' for a in d['data'])")"
PROFIL=$(curl -s $B/auth/profil -H "$G")
cek "profil guru berisi NIK" "3201234567890002" "$(echo "$PROFIL" | ambil "d['data']['guru']['nik']")"
KODEPW=$(curl -s -o /dev/null -w "%{http_code}" -X PUT $B/auth/password -H "$J" -H "$G" -d '{"sandi_lama":"3201234567890002","sandi_baru":"baru12345"}')
cek "ganti sandi guru (200)" "200" "$KODEPW"
GT2=$(curl -s -X POST $B/auth/login -H "$J" -d '{"username":"3201234567890002","password":"baru12345","tahun_ajaran_id":1,"semester":"ganjil"}' | ambil "d['data']['token'] if 'data' in d else ''")
cek "login dengan sandi baru" "True" "$([ -n "$GT2" ] && echo True || echo False)"
curl -s -X PUT $B/auth/password -H "$J" -H "Authorization: Bearer $GT2" -d '{"sandi_lama":"baru12345","sandi_baru":"3201234567890002"}' > /dev/null

echo "-- KKM per tingkat + terapkan ke semua pengampu --"
# token guru tercabut saat ganti sandi di Paket C; masuk lagi (sandi kembali ke NIK)
GT=$(curl -s -X POST $B/auth/login -H "$J" -d '{"username":"3201234567890002","password":"3201234567890002","tahun_ajaran_id":1,"semester":"ganjil"}' | ambil "d['data']['token']")
G="Authorization: Bearer $GT"
RAPOR_K=$(curl -s $B/wali-kelas/kelas/$KID/rapor/$S1ID -H "$G" -H "$H1" -H "$H2")
cek "KKM rapor fallback 70 (pengaturan kosong)" "70.0" "$(echo "$RAPOR_K" | ambil "d['data']['kkm']")"
curl -s -X PUT $B/admin/pengaturan -H "$J" -H "$A" -d '{"predikat_default_cukup":"71"}' > /dev/null
RAPOR_K=$(curl -s $B/wali-kelas/kelas/$KID/rapor/$S1ID -H "$G" -H "$H1" -H "$H2")
cek "KKM rapor fallback ke global 71" "71.0" "$(echo "$RAPOR_K" | ambil "d['data']['kkm']")"
curl -s -X PUT $B/admin/pengaturan -H "$J" -H "$A" -d '{"predikat_default_cukup_10":"70","predikat_default_cukup_11":"73","predikat_default_cukup_12":"75"}' > /dev/null
PENG=$(curl -s $B/admin/pengaturan -H "$A")
cek "kunci KKM kelas 11 tersimpan" "73" "$(echo "$PENG" | ambil "d['data']['predikat_default_cukup_11']")"
RAPOR_K=$(curl -s $B/wali-kelas/kelas/$KID/rapor/$S1ID -H "$G" -H "$H1" -H "$H2")
cek "KKM rapor kelas 10 per tingkat (70, bukan global 71)" "70.0" "$(echo "$RAPOR_K" | ambil "d['data']['kkm']")"
cek "skala predikat rapor kelas 10 cukup 70" "70.0" "$(echo "$RAPOR_K" | ambil "d['data']['predikat_ambang']['cukup']")"
buat_rapor_tingkat() { # tingkat nis -> "kelas_id siswa_id pengampu_id"
  local T=$1 NIS=$2 SID K P TP
  SID=$(curl -s -X POST $B/admin/siswa -H "$J" -H "$A" -d "{\"nama\":\"Siswa KKM $T\",\"nis\":\"$NIS\",\"jenis_kelamin\":\"L\"}" | ambil "d['data']['id']")
  K=$(curl -s -X POST $B/admin/kelas -H "$J" -H "$A" -d "{\"tahun_ajaran_id\":1,\"jurusan_id\":$JID,\"tingkat\":$T,\"nomor_rombel\":\"UJI$T\",\"kurikulum\":\"Merdeka\",\"wali_kelas_id\":$GID}" | ambil "d['data']['id']")
  curl -s -X PUT $B/admin/kelas/$K/siswa -H "$J" -H "$A" -d "{\"siswa_ids\":[$SID]}" > /dev/null
  P=$(curl -s -X POST $B/admin/pengampu -H "$J" -H "$A" -d "{\"guru_id\":$GID,\"mapel_id\":$MID,\"kelas_id\":$K,\"semester\":\"ganjil\"}" | ambil "d['data']['id']")
  curl -s -X PUT $B/guru/guru-mapel-kelas/$P/bobot -H "$J" -H "$G" -d '{"bobot_sumatif":1,"bobot_sas":1}' > /dev/null
  TP=$(curl -s -X POST $B/guru/guru-mapel-kelas/$P/tp -H "$J" -H "$G" -d "{\"judul\":\"TP KKM $T\",\"batas_ketercapaian\":70}" | ambil "d['data']['id']")
  curl -s -X PUT $B/guru/guru-mapel-kelas/$P/sumatif/$TP -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$SID,\"nilai\":88}]}" > /dev/null
  curl -s -X PUT $B/guru/guru-mapel-kelas/$P/sas -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$SID,\"nilai\":88}]}" > /dev/null
  curl -s -X POST $B/guru/guru-mapel-kelas/$P/kirim -H "$G" > /dev/null
  curl -s -X POST $B/wali-kelas/kelas/$K/kunci-nilai -H "$G" -H "$H1" -H "$H2" > /dev/null
  echo "$K $SID $P"
}
read K11 S11 P11 <<< "$(buat_rapor_tingkat 11 9011)"
read K12 S12 P12 <<< "$(buat_rapor_tingkat 12 9012)"
RAPOR_11=$(curl -s $B/wali-kelas/kelas/$K11/rapor/$S11 -H "$G" -H "$H1" -H "$H2")
cek "KKM rapor kelas 11 = 73" "73.0" "$(echo "$RAPOR_11" | ambil "d['data']['kkm']")"
RAPOR_12=$(curl -s $B/wali-kelas/kelas/$K12/rapor/$S12 -H "$G" -H "$H1" -H "$H2")
cek "KKM rapor kelas 12 = 75" "75.0" "$(echo "$RAPOR_12" | ambil "d['data']['kkm']")"
cek "skala predikat rapor kelas 12 cukup 75" "75.0" "$(echo "$RAPOR_12" | ambil "d['data']['predikat_ambang']['cukup']")"
KODE_TG=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/admin/pengaturan/kkm-terapkan -H "$J" -H "$G" -H "$H1" -H "$H2" -d '{}')
cek "terapkan KKM oleh guru ditolak (403)" "403" "$KODE_TG"
KODE_TK=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/admin/pengaturan/kkm-terapkan -H "$J" -H "$A" -d '{}')
cek "terapkan KKM tanpa konteks periode (422)" "422" "$KODE_TK"
PGENAP=$(curl -s -X POST $B/admin/pengampu -H "$J" -H "$A" -d "{\"guru_id\":$GID,\"mapel_id\":$MID,\"kelas_id\":$KID,\"semester\":\"genap\"}" | ambil "d['data']['id']")
curl -s -X PUT $B/guru/guru-mapel-kelas/$PGENAP/predikat -H "$J" -H "$G" -d '{"sangat_baik":90,"baik":80,"cukup":65}' > /dev/null
TERAP=$(curl -s -X POST $B/admin/pengaturan/kkm-terapkan -H "$J" -H "$A" -H "$H1" -H "$H2" -d '{}')
cek "terapkan KKM mengubah pengampu kelas 10/11/12" "True" "$(echo "$TERAP" | ambil "d['data']['diubah_per_tingkat'].get('10',0)>=1 and d['data']['diubah_per_tingkat'].get('11',0)>=1 and d['data']['diubah_per_tingkat'].get('12',0)>=1")"
cek "predikat pengampu kelas 10 cukup 70" "70.0" "$(curl -s $B/guru/guru-mapel-kelas/$GMK/predikat -H "$G" | ambil "d['data']['cukup']")"
cek "predikat pengampu kelas 11 cukup 73" "73.0" "$(curl -s $B/guru/guru-mapel-kelas/$P11/predikat -H "$G" | ambil "d['data']['cukup']")"
cek "predikat pengampu kelas 12 cukup 75" "75.0" "$(curl -s $B/guru/guru-mapel-kelas/$P12/predikat -H "$G" | ambil "d['data']['cukup']")"
cek "pengampu semester genap tidak diubah (tetap 65)" "65.0" "$(curl -s $B/guru/guru-mapel-kelas/$PGENAP/predikat -H "$G" | ambil "d['data']['cukup']")"
curl -s -X PUT $B/admin/pengaturan -H "$J" -H "$A" -d '{"predikat_default_cukup_10":"85"}' > /dev/null
TERAP2=$(curl -s -X POST $B/admin/pengaturan/kkm-terapkan -H "$J" -H "$A" -H "$H1" -H "$H2" -d '{}')
cek "KKM 85 menaikkan ambang Baik seperlunya" "True" "$(echo "$TERAP2" | ambil "d['data']['baik_disesuaikan']>=1")"
PRED85=$(curl -s $B/guru/guru-mapel-kelas/$GMK/predikat -H "$G")
cek "urutan ambang valid: 90 > 86 > 85" "90.0/86.0/85.0" "$(echo "$PRED85" | ambil "str(d['data']['sangat_baik'])+'/'+str(d['data']['baik'])+'/'+str(d['data']['cukup'])")"
curl -s -X PUT $B/admin/pengaturan -H "$J" -H "$A" -d '{"predikat_default_cukup":"70","predikat_default_cukup_10":"70"}' > /dev/null
curl -s -X POST $B/admin/pengaturan/kkm-terapkan -H "$J" -H "$A" -H "$H1" -H "$H2" -d '{}' > /dev/null

echo "-- Batal Kirim guru --"
KODEBK0=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/guru/guru-mapel-kelas/$GMK/batal-kirim -H "$G")
cek "batal kirim ditolak saat kelas dikunci wali (423)" "423" "$KODEBK0"
# kelas baru tingkat 10, wali = guru uji, belum dikunci wali
SBK=$(curl -s -X POST $B/admin/siswa -H "$J" -H "$A" -d '{"nama":"Siswa Batal Kirim","nis":"9020","jenis_kelamin":"L"}' | ambil "d['data']['id']")
KBK=$(curl -s -X POST $B/admin/kelas -H "$J" -H "$A" -d "{\"tahun_ajaran_id\":1,\"jurusan_id\":$JID,\"tingkat\":10,\"nomor_rombel\":\"BK\",\"kurikulum\":\"Merdeka\",\"wali_kelas_id\":$GID}" | ambil "d['data']['id']")
curl -s -X PUT $B/admin/kelas/$KBK/siswa -H "$J" -H "$A" -d "{\"siswa_ids\":[$SBK]}" > /dev/null
PBK=$(curl -s -X POST $B/admin/pengampu -H "$J" -H "$A" -d "{\"guru_id\":$GID,\"mapel_id\":$MID,\"kelas_id\":$KBK,\"semester\":\"ganjil\"}" | ambil "d['data']['id']")
curl -s -X PUT $B/guru/guru-mapel-kelas/$PBK/bobot -H "$J" -H "$G" -d '{"bobot_sumatif":1,"bobot_sas":1}' > /dev/null
TPBK=$(curl -s -X POST $B/guru/guru-mapel-kelas/$PBK/tp -H "$J" -H "$G" -d '{"judul":"TP Batal Kirim","batas_ketercapaian":70}' | ambil "d['data']['id']")
curl -s -X PUT $B/guru/guru-mapel-kelas/$PBK/sumatif/$TPBK -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$SBK,\"nilai\":88}]}" > /dev/null
curl -s -X PUT $B/guru/guru-mapel-kelas/$PBK/sas -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$SBK,\"nilai\":88}]}" > /dev/null
KODEBK1=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/guru/guru-mapel-kelas/$PBK/batal-kirim -H "$G")
cek "batal kirim sebelum kirim ditolak (422)" "422" "$KODEBK1"
curl -s -X POST $B/guru/guru-mapel-kelas/$PBK/kirim -H "$G" > /dev/null
G2ID=$(curl -s -X POST $B/admin/guru -H "$J" -H "$A" -d '{"nama":"Guru Lain","nik":"3201234567890003"}' | ambil "d['data']['id']")
GT2B=$(curl -s -X POST $B/auth/login -H "$J" -d '{"username":"3201234567890003","password":"3201234567890003","tahun_ajaran_id":1,"semester":"ganjil"}' | ambil "d['data']['token']")
KODEBK2=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/guru/guru-mapel-kelas/$PBK/batal-kirim -H "Authorization: Bearer $GT2B")
cek "batal kirim bukan pemilik ditolak (404)" "404" "$KODEBK2"
KODEBK3=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/guru/guru-mapel-kelas/$PBK/batal-kirim -H "$G")
cek "batal kirim berhasil sebelum kunci wali (200)" "200" "$KODEBK3"
PENBK=$(curl -s $B/guru/guru-mapel-kelas/$PBK/penilaian -H "$G")
cek "status kembali belum terkirim" "None" "$(echo "$PENBK" | ambil "d['data']['pengampu']['dikirim_pada']")"
KODEBK4=$(curl -s -o /dev/null -w "%{http_code}" -X PUT $B/guru/guru-mapel-kelas/$PBK/sas -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$SBK,\"nilai\":90}]}")
cek "nilai bisa diedit lagi setelah batal kirim (200)" "200" "$KODEBK4"
curl -s -X POST $B/guru/guru-mapel-kelas/$PBK/kirim -H "$G" > /dev/null
# status_validasi apa pun tidak menahan batal kirim selama belum dikunci wali
curl -s -X POST $B/admin/guru-mapel-kelas/$PBK/validasi -H "$J" -H "$A" -d '{"keputusan":"terima"}' > /dev/null
KODEBK5=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/guru/guru-mapel-kelas/$PBK/batal-kirim -H "$G")
cek "batal kirim berhasil walau status_validasi diterima (200)" "200" "$KODEBK5"
curl -s -X POST $B/guru/guru-mapel-kelas/$PBK/kirim -H "$G" > /dev/null
curl -s -X POST $B/wali-kelas/kelas/$KBK/kunci-nilai -H "$G" -H "$H1" -H "$H2" > /dev/null
KODEBK6=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/guru/guru-mapel-kelas/$PBK/batal-kirim -H "$G")
cek "batal kirim ditolak setelah kunci wali (423)" "423" "$KODEBK6"
curl -s -X POST $B/admin/kelas/$KBK/buka-kunci-nilai -H "$J" -H "$A" -H "$H2" -d '{"alasan":"Uji batal kirim"}' > /dev/null
KODEBK7=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/guru/guru-mapel-kelas/$PBK/batal-kirim -H "$G")
cek "batal kirim berhasil lagi setelah admin buka kunci (200)" "200" "$KODEBK7"
curl -s -X POST $B/guru/guru-mapel-kelas/$PBK/kirim -H "$G" > /dev/null

echo "-- Paket D: kenaikan kelas massal + riwayat --"
TA2=$(curl -s $B/tahun-ajaran | ambil "[t['id'] for t in d['data'] if t['nama']=='2027/2028'][0] if any(t['nama']=='2027/2028' for t in d['data']) else ''")
if [ -z "$TA2" ]; then
  TA2=$(curl -s -X POST $B/admin/tahun-ajaran -H "$J" -H "$A" -d '{"nama":"2027/2028"}' | ambil "d['data']['id']")
fi
KENAIKAN=$(curl -s -X POST $B/admin/kenaikan-kelas -H "$J" -H "$A" -d "{\"tahun_ajaran_asal_id\":1,\"tahun_ajaran_tujuan_id\":$TA2}")
echo "  hasil kenaikan: $KENAIKAN"
cek "siswa uji dipindah ke kelas XI" "True" "$(echo "$KENAIKAN" | ambil "d['data']['siswa_dipindah']>=2")"
# token guru lama tercabut saat ganti sandi di uji Paket C; masuk lagi
GT=$(curl -s -X POST $B/auth/login -H "$J" -d '{"username":"3201234567890002","password":"3201234567890002","tahun_ajaran_id":1,"semester":"ganjil"}' | ambil "d['data']['token']")
G="Authorization: Bearer $GT"
RIWAYAT=$(curl -s $B/wali-kelas/riwayat/$S1ID/1/ganjil -H "$G")
cek "riwayat rapor TA lama terbaca" "85.0" "$(echo "$RIWAYAT" | ambil "d['data']['nilai'][0]['nilai_rapor']")"

echo "-- Backup & pulihkan (admin) --"
NAMA_SEKOLAH_AWAL=$(curl -s $B/admin/pengaturan -H "$A" | ambil "d['data']['nama_sekolah']")
KODEB=$(curl -s -o /tmp/backup-uji.json -w "%{http_code}" $B/admin/backup -H "$A")
cek "backup admin terunduh (200)" "200" "$KODEB"
cek "manifest format backup" "backup-e-rapor" "$(python3 -c "import json;print(json.load(open('/tmp/backup-uji.json'))['format'])")"
cek "manifest migrasi terakhir terisi" "True" "$(python3 -c "import json;print(bool(json.load(open('/tmp/backup-uji.json'))['migrasi_terakhir']))")"
cek "backup memuat tabel kunci" "True" "$(python3 -c "import json;t=json.load(open('/tmp/backup-uji.json'))['tabel'];print(all(k in t for k in ['users','user_roles','guru','siswa','kelas','mapel','guru_mapel_kelas','tp_lingkup_materi','nilai_sumatif','nilai_sas','pengaturans','tahun_ajaran','kunci_nilai_kelas','audit_log']))")"
cek "backup memuat hash kata sandi akun" "True" "$(python3 -c "import json;u=json.load(open('/tmp/backup-uji.json'))['tabel']['users'];print(len(u)>0 and all(x.get('password') for x in u))")"
cek "jumlah baris manifest cocok isi" "True" "$(python3 -c "import json;d=json.load(open('/tmp/backup-uji.json'));print(all(d['jumlah_baris'][k]==len(v) for k,v in d['tabel'].items()))")"
KODEBG=$(curl -s -o /dev/null -w "%{http_code}" $B/admin/backup -H "$G")
cek "backup ditolak untuk guru (403)" "403" "$KODEBG"
KODEPG=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/admin/backup/pulihkan -H "$G" -F "file=@/tmp/backup-uji.json")
cek "pulihkan ditolak untuk guru (403)" "403" "$KODEPG"
cek "audit log mencatat unduh backup" "True" "$(curl -s $B/admin/audit-log -H "$A" | ambil "any(r['aksi']=='backup.unduh' for r in d['data'])")"
# ubah data sesudah backup: nama sekolah, siswa baru, nilai SAS
curl -s -X PUT $B/admin/pengaturan -H "$J" -H "$A" -d '{"nama_sekolah":"SEKOLAH BERUBAH"}' > /dev/null
curl -s -X POST $B/admin/siswa -H "$J" -H "$A" -d '{"nama":"Siswa Sesudah Backup","nis":"9099","jenis_kelamin":"L"}' > /dev/null
curl -s -X POST $B/guru/guru-mapel-kelas/$PBK/batal-kirim -H "$G" > /dev/null
curl -s -X PUT $B/guru/guru-mapel-kelas/$PBK/sas -H "$J" -H "$G" -d "{\"baris\":[{\"siswa_id\":$SBK,\"nilai\":41}]}" > /dev/null
KODEPUL=$(curl -s -o /tmp/pulih-uji.json -w "%{http_code}" -X POST $B/admin/backup/pulihkan -H "$A" -F "file=@/tmp/backup-uji.json")
cek "pulihkan backup berhasil (200)" "200" "$KODEPUL"
cek "nama sekolah kembali seperti saat backup" "$NAMA_SEKOLAH_AWAL" "$(curl -s $B/admin/pengaturan -H "$A" | ambil "d['data']['nama_sekolah']")"
cek "siswa sesudah backup hilang lagi" "False" "$(curl -s "$B/admin/siswa?per_page=100" -H "$A" | ambil "any(s['nis']=='9099' for s in d['data'])")"
PENPUL=$(curl -s $B/guru/guru-mapel-kelas/$PBK/penilaian -H "$G")
cek "nilai SAS kembali seperti saat backup" "90.0" "$(echo "$PENPUL" | ambil "next(s for s in d['data']['siswa'] if s['nama']=='Siswa Batal Kirim')['sas']")"
cek "status terkirim kembali seperti saat backup" "True" "$(echo "$PENPUL" | ambil "d['data']['pengampu']['dikirim_pada'] is not None")"
KODELOGIN=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/auth/login -H "$J" -d '{"username":"admin","password":"admin12345","tahun_ajaran_id":1,"semester":"ganjil"}')
cek "akun admin bisa masuk lagi sesudah pulihkan (200)" "200" "$KODELOGIN"
echo 'bukan json' > /tmp/backup-rusak.json
KODERUSAK=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/admin/backup/pulihkan -H "$A" -F "file=@/tmp/backup-rusak.json")
cek "berkas rusak ditolak (422)" "422" "$KODERUSAK"
echo '{"format":"lain","versi_format":1,"tabel":{}}' > /tmp/backup-salah.json
KODESALAH=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/admin/backup/pulihkan -H "$A" -F "file=@/tmp/backup-salah.json")
cek "berkas format salah ditolak (422)" "422" "$KODESALAH"
cek "data tidak berubah oleh berkas rusak" "$NAMA_SEKOLAH_AWAL" "$(curl -s $B/admin/pengaturan -H "$A" | ambil "d['data']['nama_sekolah']")"
KODEBARU=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/admin/siswa -H "$J" -H "$A" -d '{"nama":"Siswa Pasca Pulih","nis":"9098","jenis_kelamin":"P"}')
cek "tambah data sesudah pulihkan tidak bentrok id (201)" "201" "$KODEBARU"
cek "audit log mencatat pulihkan backup" "True" "$(curl -s $B/admin/audit-log -H "$A" | ambil "any(r['aksi']=='backup.pulihkan' for r in d['data'])")"

echo ""
echo "== RINGKASAN: $LULUS lulus, $GAGAL gagal =="
