#!/bin/bash
# Uji end-to-end ekspor/impor (Laravel Rust, lokal)
B=http://127.0.0.1:8000/api
J='Content-Type: application/json'
HS='X-Semester: ganjil'
cd /tmp || exit 1

GT=$(curl -s -X POST $B/auth/login -H "$J" -d '{"username":"1234567890123456","password":"1234567890123456","tahun_ajaran_id":2,"semester":"ganjil"}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["data"]["token"])')
G="Authorization: Bearer $GT"
AT=$(curl -s -X POST $B/auth/login -H "$J" -d '{"username":"admin","password":"admin12345","tahun_ajaran_id":2,"semester":"ganjil"}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["data"]["token"])')
A="Authorization: Bearer $AT"
echo "== login ok =="

echo "-- unduh template nilai guru --"
curl -s $B/guru/guru-mapel-kelas/1/template-nilai -H "$G" -o template.xlsx
python3 -c "
import zipfile
z = zipfile.ZipFile('template.xlsx')
wb = z.read('xl/workbook.xml').decode()
print('sheet Sumatif:', 'Sumatif' in wb, '| sheet SAS:', 'SAS' in wb)
"

echo "-- isi template: TP1=88, SAS=92 untuk NIS 1001 --"
python3 -c "
import openpyxl
wb = openpyxl.load_workbook('template.xlsx')
ws = wb['Sumatif']
for row in ws.iter_rows(min_row=2):
    if str(row[0].value) == '1001':
        row[2].value = 88
ws2 = wb['SAS']
for row in ws2.iter_rows(min_row=2):
    if str(row[0].value) == '1001':
        row[2].value = 92
wb.save('impor-nilai.xlsx')
print('berkas impor dibuat')
"
echo "-- impor nilai --"
curl -s -X POST $B/guru/guru-mapel-kelas/1/impor-nilai -H "$G" -F file=@impor-nilai.xlsx; echo
echo "-- penilaian sekarang (rerata 84, SAS 92, rapor 88) --"
curl -s $B/guru/guru-mapel-kelas/1/penilaian -H "$G" -H "$HS" | python3 -c 'import sys,json; s=json.load(sys.stdin)["data"]["siswa"][0]; print(s["rerata_sumatif"], s["nilai_sas"], s["nilai_rapor"], s["predikat"])'

echo "-- ekspor nilai guru --"
curl -s $B/guru/guru-mapel-kelas/1/ekspor-nilai -H "$G" -o ekspor.xlsx
python3 -c "
import openpyxl
wb = openpyxl.load_workbook('ekspor.xlsx')
ws = wb['Nilai']
baris = list(ws.iter_rows(min_row=2, values_only=True))[0]
print('baris ekspor:', baris)
"
echo "-- daftar nilai PDF --"
curl -s $B/guru/guru-mapel-kelas/1/daftar-nilai.pdf -H "$G" -o daftar.pdf
head -c 4 daftar.pdf; echo " ($(stat -c%s daftar.pdf) byte)"

echo "-- daftar siswa mapel xlsx (Beranda pengampu -> Excel) --"
KODES=$(curl -s -o siswa-mapel.xlsx -w "%{http_code}" $B/guru/guru-mapel-kelas/1/siswa.xlsx -H "$G")
echo "kode guru pemilik: $KODES (harap 200)"
KODES2=$(curl -s -o /dev/null -w "%{http_code}" $B/guru/guru-mapel-kelas/1/siswa.xlsx -H "$A")
echo "kode admin (bukan pengampu): $KODES2 (harap 404)"
python3 -c "
import openpyxl
wb = openpyxl.load_workbook('siswa-mapel.xlsx')
ws = wb['Siswa']
baris = list(ws.iter_rows(values_only=True))
print('header:', baris[0])
print('baris pertama:', baris[1])
print('jumlah baris siswa:', len(baris) - 1)
"

echo "-- template + impor siswa admin --"
curl -s $B/admin/siswa/template -H "$A" -o template-siswa.xlsx
python3 -c "
import openpyxl
wb = openpyxl.load_workbook('template-siswa.xlsx')
ws = wb['Siswa']
ws.append(['2002', '0099887766', 'Siswa Impor', 'L', 'Garut', '2010-05-17', 'Islam', 'Jl. Uji No. 1'])
wb.save('impor-siswa.xlsx')
print('berkas impor siswa dibuat')
"
curl -s -X POST $B/admin/siswa/impor -H "$A" -F file=@impor-siswa.xlsx; echo
echo "-- ekspor siswa (harus ada Siswa Impor) --"
curl -s $B/admin/siswa/ekspor -H "$A" -o siswa.xlsx
python3 -c "
import openpyxl
wb = openpyxl.load_workbook('siswa.xlsx')
nama = [r[2] for r in wb['Siswa'].iter_rows(min_row=2, values_only=True)]
print('nama siswa:', nama)
"

echo "-- leger PDF wali (tetap bisa walau rapor terkunci) --"
curl -s $B/wali-kelas/kelas/1/leger.pdf -H "$G" -H "$HS" -o leger.pdf
head -c 4 leger.pdf; echo " ($(stat -c%s leger.pdf) byte)"
echo "-- rapor PDF saat terkunci (harus 423) --"
curl -s -o /dev/null -w "%{http_code}\n" $B/wali-kelas/kelas/1/rapor/1/pdf -H "$G" -H "$HS"
echo "-- guru kirim ulang, lalu rapor PDF + DOCX --"
curl -s -X POST $B/guru/guru-mapel-kelas/1/kirim -H "$J" -H "$G" -d '{}'; echo
curl -s $B/wali-kelas/kelas/1/rapor/1/pdf -H "$G" -H "$HS" -o rapor.pdf
head -c 4 rapor.pdf; echo " ($(stat -c%s rapor.pdf) byte)"
curl -s $B/wali-kelas/kelas/1/rapor/1/docx -H "$G" -H "$HS" -o rapor.docx
python3 -c "
import zipfile
z = zipfile.ZipFile('rapor.docx')
dok = z.read('word/document.xml').decode()
print('docx berisi sekolah:', 'SMK IT AL-ABROR' in dok, '| siswa:', 'Siswa Uji' in dok, '| nilai 88:', '>88<' in dok)
"
