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

TPID=$(curl -s -X POST $B/guru/guru-mapel-kelas/$GMK/tp -H "$J" -H "$G" -d '{"judul":"TP Uji Paket"}' | ambil "d['data']['id']")
curl -s -X PUT $B/guru/guru-mapel-kelas/$GMK/nilai-sumatif -H "$J" -H "$G" -d "{\"entri\":[{\"siswa_id\":$S1ID,\"tp_id\":$TPID,\"nilai\":90},{\"siswa_id\":$S2ID,\"tp_id\":$TPID,\"nilai\":70}]}" > /dev/null
curl -s -X PUT $B/guru/guru-mapel-kelas/$GMK/nilai-sas -H "$J" -H "$G" -d "{\"entri\":[{\"siswa_id\":$S1ID,\"nilai\":80},{\"siswa_id\":$S2ID,\"nilai\":60}]}" > /dev/null
KODEK=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/guru/guru-mapel-kelas/$GMK/kirim -H "$G")
cek "guru kirim nilai (200)" "200" "$KODEK"

echo "-- Paket B: alur validasi + penerbitan --"
KODER=$(curl -s -o /dev/null -w "%{http_code}" $B/wali-kelas/kelas/$KID/rapor/$S1ID -H "$G" -H "$H1" -H "$H2")
cek "rapor terkunci sebelum validasi (423)" "423" "$KODER"
KODEV0=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/admin/guru-mapel-kelas/$GMK/validasi -H "$J" -H "$A" -d '{"keputusan":"kembalikan"}')
cek "kembalikan tanpa catatan (422)" "422" "$KODEV0"
curl -s -X POST $B/admin/guru-mapel-kelas/$GMK/validasi -H "$J" -H "$A" -d '{"keputusan":"kembalikan","catatan":"Perbaiki nilai SAS"}' > /dev/null
KA=$(curl -s $B/guru/kelas-anda -H "$G" -H "$H1" -H "$H2")
cek "status guru: dikembalikan" "dikembalikan" "$(echo "$KA" | ambil "d['data'][0]['kelas'][0]['status_validasi']")"
KODEK2=$(curl -s -o /dev/null -w "%{http_code}" -X POST $B/guru/guru-mapel-kelas/$GMK/kirim -H "$G")
cek "guru kirim ulang (200)" "200" "$KODEK2"
curl -s -X POST $B/admin/guru-mapel-kelas/$GMK/validasi -H "$J" -H "$A" -d '{"keputusan":"terima"}' > /dev/null
KODER2=$(curl -s -o /dev/null -w "%{http_code}" $B/wali-kelas/kelas/$KID/rapor/$S1ID -H "$G" -H "$H1" -H "$H2")
cek "rapor tetap terkunci sebelum penerbitan dibuka (423)" "423" "$KODER2"
curl -s -X PUT $B/admin/pengaturan -H "$J" -H "$A" -d '{"penerbitan_dibuka":"1"}' > /dev/null
RAPOR=$(curl -s $B/wali-kelas/kelas/$KID/rapor/$S1ID -H "$G" -H "$H1" -H "$H2")
cek "rapor terbuka setelah penerbitan (nilai 85)" "85.0" "$(echo "$RAPOR" | ambil "d['data']['nilai'][0]['nilai_rapor']")"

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

echo ""
echo "== RINGKASAN: $LULUS lulus, $GAGAL gagal =="
