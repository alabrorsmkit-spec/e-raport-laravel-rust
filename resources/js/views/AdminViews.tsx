import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { api, unduh, unggah } from '../lib/api';
import {
    CrudPage,
    Ikon,
    InputSandi,
    KartuStatistik,
    Modal,
    PanelDatar,
    PesanGalat,
    aksiAbu,
    aksiBiru,
    aksiHapus,
    aksiHijau,
    aksiUbah,
    kelasInput,
    kelasTombol,
    kelasTombolKedua,
    usePopupKonfirmasi,
    type KolomForm,
} from '../components/ui';

interface Baris {
    id: number;
    [kunci: string]: unknown;
}

function LencanaStatus({ status }: { status: string }) {
    return status === 'terkirim' ? (
        <span className="rounded bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white">Terkirim</span>
    ) : (
        <span className="rounded bg-amber-500 px-2 py-0.5 text-xs font-semibold text-white">Belum Upload</span>
    );
}

interface StatistikKelas {
    kelas_id: number;
    label: string;
    jumlah_siswa: number;
    rata_nilai: number | null;
}

function waktuRelatif(iso: string): string {
    const selisih = Date.now() - new Date(iso).getTime();
    const menit = Math.floor(selisih / 60000);
    if (menit < 1) return 'baru saja';
    if (menit < 60) return `${menit} menit yang lalu`;
    const jam = Math.floor(menit / 60);
    if (jam < 24) return `${jam} jam yang lalu`;
    return `${Math.floor(jam / 24)} hari yang lalu`;
}

export function AdminBeranda({ onKeAktivitas }: { onKeAktivitas?: () => void }) {
    const [statistik, setStatistik] = useState<StatistikKelas[]>([]);
    const [aktivitas, setAktivitas] = useState<Aktivitas[]>([]);
    const [galat, setGalat] = useState<string | null>(null);
    const [hitung, setHitung] = useState({ guru: 0, siswa: 0, kelas: 0, mapel: 0 });

    const muat = useCallback(async () => {
        try {
            const [guru, siswa, kelas, mapel] = await Promise.all([
                api.get<Baris[]>('/admin/guru'),
                api.get<Baris[]>('/admin/siswa'),
                api.get<Baris[]>('/admin/kelas'),
                api.get<Baris[]>('/admin/mapel'),
            ]);
            setHitung({ guru: guru.length, siswa: siswa.length, kelas: kelas.length, mapel: mapel.length });
        } catch {
            // kartu statistik bersifat pelengkap; abaikan bila gagal
        }
        try {
            const s = await api.get<{ per_kelas: StatistikKelas[] }>('/admin/statistik');
            setStatistik(s.per_kelas);
        } catch {
            // grafik bersifat pelengkap; abaikan bila gagal
        }
        try {
            const a = await api.get<Aktivitas[]>('/admin/aktivitas');
            setAktivitas(a.slice(0, 5));
        } catch {
            // panel aktivitas bersifat pelengkap; abaikan bila gagal
        }
    }, []);

    useEffect(() => {
        void muat();
    }, [muat]);

    const [kenaikan, setKenaikan] = useState(false);
    const [daftarTa, setDaftarTa] = useState<Baris[]>([]);
    const [taAsal, setTaAsal] = useState('');
    const [taTujuan, setTaTujuan] = useState('');
    const [hasilKenaikan, setHasilKenaikan] = useState<string | null>(null);

    useEffect(() => {
        api.get<Baris[]>('/tahun-ajaran')
            .then(setDaftarTa)
            .catch(() => undefined);
    }, []);

    const [prosesKenaikanBerjalan, setProsesKenaikanBerjalan] = useState(false);

    async function prosesKenaikan() {
        if (prosesKenaikanBerjalan) return;
        setProsesKenaikanBerjalan(true);
        try {
            const h = await api.post<{ kelas_dibuat: number; siswa_dipindah: number; siswa_lulus: number }>(
                '/admin/kenaikan-kelas',
                { tahun_ajaran_asal_id: Number(taAsal), tahun_ajaran_tujuan_id: Number(taTujuan) },
            );
            setHasilKenaikan(
                `Selesai: ${h.kelas_dibuat} kelas dibuat di tahun ajaran tujuan, ${h.siswa_dipindah} siswa dipindahkan, ${h.siswa_lulus} siswa dinyatakan lulus.`,
            );
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Proses kenaikan kelas gagal.');
        } finally {
            setProsesKenaikanBerjalan(false);
        }
    }

    return (
        <div>
            <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
                <KartuStatistik label="Total Guru" nilai={hitung.guru} warna="bg-blue-600 text-white" ikon={<Ikon.Pengguna className="h-6 w-6" />} />
                <KartuStatistik
                    label="Total Siswa"
                    nilai={hitung.siswa}
                    warna="bg-emerald-600 text-white"
                    ikon={<Ikon.ParaPengguna className="h-6 w-6" />}
                />
                <KartuStatistik label="Total Kelas" nilai={hitung.kelas} warna="bg-amber-500 text-white" ikon={<Ikon.Kotak className="h-6 w-6" />} />
                <KartuStatistik
                    label="Mata Pelajaran"
                    nilai={hitung.mapel}
                    warna="bg-violet-600 text-white"
                    ikon={<Ikon.Buku className="h-6 w-6" />}
                />
            </div>
            <PesanGalat teks={galat} />
            <div className="mb-5 grid items-start gap-4 lg:grid-cols-3">
                <PanelDatar
                    className="lg:col-span-2"
                    judul="Statistik Akademik"
                    kanan={
                        <div className="flex flex-wrap items-center gap-4">
                            <div className="flex items-center gap-4 text-xs text-slate-500">
                                <span className="flex items-center gap-1.5">
                                    <span className="inline-block h-3 w-3 rounded-sm bg-sky-500" /> Jumlah Siswa
                                </span>
                                <span className="flex items-center gap-1.5">
                                    <span className="inline-block h-3 w-3 rounded-sm bg-amber-500" /> Rata-rata Nilai Rapor
                                </span>
                            </div>
                            <button
                                className={kelasTombolKedua}
                                onClick={() => void unduh('/admin/laporan.xlsx', 'laporan-statistik.xlsx')}
                            >
                                Export Laporan (Excel)
                            </button>
                        </div>
                    }
                >
                    {statistik.length === 0 || statistik.every((s) => s.jumlah_siswa === 0 && s.rata_nilai === null) ? (
                        <p className="py-8 text-center text-sm text-slate-400">
                            Belum ada data siswa/nilai untuk digambarkan pada semester ini.
                        </p>
                    ) : (
                        <svg viewBox="0 0 640 230" className="w-full" role="img" aria-label="Grafik statistik per kelas">
                            {(() => {
                                const maksSiswa = Math.max(1, ...statistik.map((s) => s.jumlah_siswa));
                                const lebarGrup = 640 / statistik.length;
                                const alas = 195;
                                const tinggiMaks = 160;
                                return statistik.map((s, i) => {
                                    const xGrup = i * lebarGrup + lebarGrup / 2;
                                    const hSiswa = (s.jumlah_siswa / maksSiswa) * tinggiMaks;
                                    const hRata = s.rata_nilai !== null ? (s.rata_nilai / 100) * tinggiMaks : 0;
                                    return (
                                        <g key={s.kelas_id}>
                                            <rect x={xGrup - 30} y={alas - hSiswa} width={26} height={hSiswa} rx={3} className="fill-sky-500" />
                                            <rect x={xGrup + 4} y={alas - hRata} width={26} height={hRata} rx={3} className="fill-amber-500" />
                                            <text x={xGrup - 17} y={alas - hSiswa - 6} textAnchor="middle" className="fill-slate-700 text-[13px] font-semibold">
                                                {s.jumlah_siswa}
                                            </text>
                                            <text x={xGrup + 17} y={alas - hRata - 6} textAnchor="middle" className="fill-slate-700 text-[13px] font-semibold">
                                                {s.rata_nilai !== null ? s.rata_nilai.toLocaleString('id-ID') : '-'}
                                            </text>
                                            <text x={xGrup} y={alas + 20} textAnchor="middle" className="fill-slate-500 text-[12px]">
                                                {s.label}
                                            </text>
                                        </g>
                                    );
                                });
                            })()}
                            <line x1={10} y1={195} x2={630} y2={195} className="stroke-slate-200" strokeWidth={1} />
                        </svg>
                    )}
                </PanelDatar>
                <PanelDatar
                    judul="Aktivitas Terbaru"
                    kanan={
                        onKeAktivitas ? (
                            <button className="text-xs font-medium text-blue-600 hover:underline" onClick={onKeAktivitas}>
                                Lihat Semua
                            </button>
                        ) : undefined
                    }
                >
                    <ul className="space-y-3">
                        {aktivitas.map((a) => (
                            <li key={a.id} className="flex items-start gap-2.5 text-sm">
                                <span
                                    className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                                        a.aksi === 'login' ? 'bg-emerald-500' : a.aksi === 'login_gagal' ? 'bg-red-500' : 'bg-slate-400'
                                    }`}
                                />
                                <span>
                                    <span className="font-medium text-slate-700">{a.username}</span>{' '}
                                    <span className="text-slate-500">
                                        {a.aksi === 'login' ? 'masuk ke aplikasi' : a.aksi === 'login_gagal' ? 'gagal masuk' : 'keluar dari aplikasi'}
                                    </span>
                                    <span className="block text-xs text-slate-400">{waktuRelatif(a.created_at)}</span>
                                </span>
                            </li>
                        ))}
                        {aktivitas.length === 0 && <li className="text-sm text-slate-400">Belum ada aktivitas tercatat.</li>}
                    </ul>
                </PanelDatar>
            </div>
            <PanelDatar className="mt-5" judul="Kenaikan Kelas Massal">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="max-w-2xl text-sm text-slate-500">
                        Pindahkan seluruh siswa ke tahun ajaran berikutnya mengikuti keputusan kenaikan/kelulusan wali
                        kelas. Kelas tujuan dibuat otomatis dan proses ini aman dijalankan ulang.
                    </p>
                    <button className={kelasTombol} onClick={() => setKenaikan(true)}>
                        Proses Kenaikan Kelas
                    </button>
                </div>
            </PanelDatar>


            {kenaikan && (
                <Modal judul="Kenaikan Kelas Massal" onTutup={() => setKenaikan(false)}>
                    <div className="space-y-3">
                        <label className="block">
                            <span className="mb-1 block text-sm font-medium text-slate-600">Tahun Ajaran Asal</span>
                            <select className={kelasInput} value={taAsal} onChange={(e) => setTaAsal(e.target.value)}>
                                <option value="">— Pilih —</option>
                                {daftarTa.map((t) => (
                                    <option key={t.id} value={t.id}>
                                        {String(t.nama)}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className="block">
                            <span className="mb-1 block text-sm font-medium text-slate-600">Tahun Ajaran Tujuan</span>
                            <select className={kelasInput} value={taTujuan} onChange={(e) => setTaTujuan(e.target.value)}>
                                <option value="">— Pilih —</option>
                                {daftarTa.map((t) => (
                                    <option key={t.id} value={t.id}>
                                        {String(t.nama)}
                                    </option>
                                ))}
                            </select>
                        </label>
                        {hasilKenaikan && (
                            <div className="rounded-md border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm text-emerald-700">{hasilKenaikan}</div>
                        )}
                        <div className="flex justify-end gap-2">
                            <button className={kelasTombolKedua} onClick={() => setKenaikan(false)}>
                                Tutup
                            </button>
                            <button
                                className={kelasTombol}
                                disabled={!taAsal || !taTujuan || taAsal === taTujuan || prosesKenaikanBerjalan}
                                onClick={() => void prosesKenaikan()}
                            >
                                {prosesKenaikanBerjalan ? 'Memproses…' : 'Jalankan Proses'}
                            </button>
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}

export function HalamanMaster({ halaman }: { halaman: string }) {
    const [opsi, setOpsi] = useState<Record<string, { nilai: number; label: string }[]>>({});
    const [anggota, setAnggota] = useState<Baris | null>(null);
    const [resetGuru, setResetGuru] = useState<Baris | null>(null);
    const [sinyalSiswa, setSinyalSiswa] = useState(0);
    const [sibukAktifkan, setSibukAktifkan] = useState<number | null>(null);
    const [sibukAkun, setSibukAkun] = useState<number | null>(null);
    const [tambalanKelas, setTambalanKelas] = useState<{ id: number; data: Record<string, unknown> } | null>(null);
    const berkasImporSiswa = useRef<HTMLInputElement>(null);

    async function imporSiswa(file: File) {
        try {
            const hasil = await unggah<{ terisi: number; kesalahan: string[] }>('/admin/siswa/impor', file);
            window.alert(
                `Impor siswa selesai: ${hasil.terisi} siswa ditambahkan.` +
                    (hasil.kesalahan.length ? `\n${hasil.kesalahan.join('\n')}` : ''),
            );
            setSinyalSiswa((n) => n + 1);
        } catch (e) {
            window.alert(e instanceof Error ? e.message : 'Impor siswa gagal.');
        }
    }

    useEffect(() => {
        (async () => {
            const [ta, jurusan, guru, mapel, kelas, pengampu] = await Promise.all([
                api.get<Baris[]>('/tahun-ajaran').catch(() => []),
                api.get<Baris[]>('/admin/jurusan').catch(() => []),
                api.get<Baris[]>('/admin/guru').catch(() => []),
                api.get<Baris[]>('/admin/mapel').catch(() => []),
                api.get<Baris[]>('/admin/kelas').catch(() => []),
                api.get<Baris[]>('/admin/pengampu').catch(() => []),
            ]);
            setOpsi({
                ta: ta.map((t) => ({ nilai: t.id, label: String(t.nama) })),
                jurusan: jurusan.map((j) => ({ nilai: j.id, label: String(j.nama) })),
                guru: guru.map((g) => ({ nilai: g.id, label: String(g.nama) })),
                mapel: mapel.map((m) => ({ nilai: m.id, label: String(m.nama) })),
                kelas: kelas.map((k) => ({
                    nilai: k.id,
                    label: `${String(k.tingkat)} ${String(k.jurusan_nama ?? '')}`,
                })),
                pengampu: pengampu.map((p) => ({
                    nilai: p.id,
                    label: `${String(p.guru_nama ?? '-')} — ${String(p.mapel_nama ?? '-')} — Kelas ${String(p.kelas_label ?? '-')} (${String(p.semester)})`,
                })),
            });
        })();
    }, [halaman]);

    if (halaman === 'tahun-ajaran') {
        return (
            <CrudPage<Baris>
                judul="Tahun Ajaran"
                muat={() => api.get<Baris[]>('/tahun-ajaran')}
                kolom={[
                    { label: 'Nama', isi: (b) => String(b.nama) },
                    {
                        label: 'Status',
                        isi: (b) =>
                            b.is_active ? (
                                <span className="rounded bg-emerald-600 px-2 py-0.5 text-xs font-medium text-white">Aktif</span>
                            ) : (
                                <span className="text-slate-400">-</span>
                            ),
                    },
                ]}
                kolomForm={[{ kunci: 'nama', label: 'Nama (mis. 2026/2027)', wajib: true }]}
                simpan={async (id, data) =>
                    // endpoint admin khusus tahun ajaran
                    id ? api.put(`/admin/tahun-ajaran/${id}`, data) : api.post('/admin/tahun-ajaran', data)
                }
                hapus={async (id) => api.del(`/admin/tahun-ajaran/${id}`)}
                aksiBaris={(b, alat) =>
                    !b.is_active ? (
                        <button
                            className={aksiHijau}
                            disabled={sibukAktifkan === b.id}
                            onClick={async () => {
                                setSibukAktifkan(b.id);
                                try {
                                    const segar = await api.put<Baris>(`/admin/tahun-ajaran/${b.id}/aktifkan`, {});
                                    // Server menonaktifkan tahun ajaran lain: cerminkan setempat.
                                    alat.gantiSemua((lama) =>
                                        lama.map((x) =>
                                            x.id === b.id ? { ...x, ...segar } : { ...x, is_active: false },
                                        ),
                                    );
                                } finally {
                                    setSibukAktifkan(null);
                                }
                            }}
                        >
                            <Ikon.Centang className="h-3.5 w-3.5" />
                            Aktifkan
                        </button>
                    ) : null
                }
            />
        );
    }

    if (halaman === 'jurusan') {
        return (
            <CrudPage<Baris>
                judul="Jurusan"
                muat={() => api.get<Baris[]>('/admin/jurusan')}
                kolom={[{ label: 'Nama', isi: (b) => String(b.nama) }]}
                kolomForm={[{ kunci: 'nama', label: 'Nama Jurusan', wajib: true }]}
                simpan={async (id, data) => (id ? api.put(`/admin/jurusan/${id}`, data) : api.post('/admin/jurusan', data))}
                hapus={async (id) => api.del(`/admin/jurusan/${id}`)}
            />
        );
    }

    if (halaman === 'mapel') {
        return (
            <CrudPage<Baris>
                judul="Mata Pelajaran"
                muat={() => api.get<Baris[]>('/admin/mapel')}
                kolom={[
                    { label: 'Nama', isi: (b) => String(b.nama) },
                    { label: 'Kode', isi: (b) => String(b.kode ?? '-') },
                    { label: 'Kelompok', isi: (b) => String(b.kelompok ?? '-') },
                    { label: 'Jam/Minggu', isi: (b) => String(b.alokasi_jam ?? '-') },
                    { label: 'Urutan Rapor', isi: (b) => String(b.urutan_rapor ?? '-') },
                ]}
                kolomForm={[
                    { kunci: 'nama', label: 'Nama Mapel', wajib: true },
                    { kunci: 'kode', label: 'Kode Mapel' },
                    {
                        kunci: 'kelompok',
                        label: 'Kelompok',
                        tipe: 'select',
                        opsi: [
                            { nilai: 'Umum', label: 'Umum' },
                            { nilai: 'Kejuruan', label: 'Kejuruan' },
                            { nilai: 'Pilihan', label: 'Pilihan' },
                        ],
                    },
                    { kunci: 'alokasi_jam', label: 'Alokasi Jam per Minggu', tipe: 'number' },
                    { kunci: 'urutan_rapor', label: 'Urutan di Rapor', tipe: 'number' },
                ]}
                simpan={async (id, data) => (id ? api.put(`/admin/mapel/${id}`, data) : api.post('/admin/mapel', data))}
                hapus={async (id) => api.del(`/admin/mapel/${id}`)}
            />
        );
    }

    if (halaman === 'guru') {
        return (
            <>
            <CrudPage<Baris>
                judul="Data Guru"
                muat={() => api.get<Baris[]>('/admin/guru')}
                kolom={[
                    { label: 'Nama', isi: (b) => String(b.nama) },
                    { label: 'NIK (username)', isi: (b) => String(b.nik) },
                    { label: 'NIP', isi: (b) => String(b.nip ?? '-') },
                    { label: 'Telepon', isi: (b) => String(b.telepon ?? '-') },
                    { label: 'Kepegawaian', isi: (b) => String(b.status_kepegawaian ?? '-') },
                    {
                        label: 'Akun',
                        isi: (b) =>
                            b.akun_aktif === null || b.akun_aktif === undefined ? (
                                <span className="text-slate-400">Tanpa akun</span>
                            ) : b.akun_aktif ? (
                                <span className="rounded bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white">Aktif</span>
                            ) : (
                                <span className="rounded bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">Nonaktif</span>
                            ),
                    },
                ]}
                kolomForm={[
                    { kunci: 'nama', label: 'Nama Guru', wajib: true },
                    { kunci: 'nik', label: 'NIK', wajib: true },
                    { kunci: 'password', label: 'Kata Sandi', tipe: 'password', wajib: true, bawaan: 'Smk@2026', hanyaTambah: true },
                    { kunci: 'nip', label: 'NIP (opsional)' },
                    { kunci: 'telepon', label: 'Telepon/WA' },
                    {
                        kunci: 'status_kepegawaian',
                        label: 'Status Kepegawaian',
                        tipe: 'select',
                        opsi: [
                            { nilai: 'PNS', label: 'PNS' },
                            { nilai: 'PPPK', label: 'PPPK' },
                            { nilai: 'Honorer', label: 'Honorer' },
                            { nilai: 'Guru Tetap Yayasan', label: 'Guru Tetap Yayasan' },
                            { nilai: 'Lainnya', label: 'Lainnya' },
                        ],
                    },
                ]}
                simpan={async (id, data) => (id ? api.put(`/admin/guru/${id}`, data) : api.post('/admin/guru', data))}
                hapus={async (id) => api.del(`/admin/guru/${id}`)}
                aksiBaris={(b, alat) => (
                    <>
                        <button className={aksiAbu} onClick={() => setResetGuru(b)}>
                            <Ikon.PutarUlang className="h-3.5 w-3.5" />
                            Reset Sandi
                        </button>
                        {b.akun_aktif !== null && b.akun_aktif !== undefined && (
                            <button
                                className={b.akun_aktif ? aksiUbah : aksiHijau}
                                disabled={sibukAkun === b.id}
                                onClick={async () => {
                                    setSibukAkun(b.id);
                                    try {
                                        await api.post(`/admin/guru/${b.id}/status-akun`, { aktif: !b.akun_aktif });
                                        alat.perbarui(b.id, { akun_aktif: !b.akun_aktif });
                                    } finally {
                                        setSibukAkun(null);
                                    }
                                }}
                            >
                                <Ikon.Perisai className="h-3.5 w-3.5" />
                                {b.akun_aktif ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                        )}
                    </>
                )}
            />
            {resetGuru && <ModalResetSandiGuru guru={resetGuru} onTutup={() => setResetGuru(null)} />}
            </>
        );
    }

    if (halaman === 'siswa') {
        return (
            <>
                <div className="mb-3 flex flex-wrap gap-2">
                    <button className={kelasTombolKedua} onClick={() => void unduh('/admin/siswa/template', 'template-siswa.xlsx')}>
                        Template Excel
                    </button>
                    <button className={kelasTombolKedua} onClick={() => berkasImporSiswa.current?.click()}>
                        Impor Siswa
                    </button>
                    <input
                        ref={berkasImporSiswa}
                        type="file"
                        accept=".xlsx"
                        className="hidden"
                        onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void imporSiswa(f);
                            e.target.value = '';
                        }}
                    />
                    <button className={kelasTombolKedua} onClick={() => void unduh('/admin/siswa/ekspor', 'data-siswa.xlsx')}>
                        Ekspor Siswa
                    </button>
                </div>
                <CrudPage<Baris>
                judul="Data Siswa"
                muatUlangSinyal={sinyalSiswa}
                muat={() => api.get<Baris[]>('/admin/siswa')}
                kolom={[
                    { label: 'Nama', isi: (b) => String(b.nama) },
                    { label: 'NIS', isi: (b) => String(b.nis) },
                    { label: 'NISN', isi: (b) => String(b.nisn ?? '-') },
                    { label: 'JK', isi: (b) => String(b.jenis_kelamin ?? '-') },
                    { label: 'Agama', isi: (b) => String(b.agama ?? '-') },
                    { label: 'Telepon Ortu', isi: (b) => String(b.telepon_ortu ?? '-') },
                    {
                        label: 'Status',
                        isi: (b) =>
                            b.status === 'aktif' || !b.status ? (
                                <span className="rounded bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white">Aktif</span>
                            ) : (
                                <span className="rounded bg-slate-500 px-2 py-0.5 text-xs font-semibold text-white">
                                    {String(b.status)}
                                </span>
                            ),
                    },
                ]}
                kolomForm={[
                    { kunci: 'nama', label: 'Nama Siswa', wajib: true },
                    { kunci: 'nis', label: 'NIS', wajib: true },
                    { kunci: 'nisn', label: 'NISN' },
                    {
                        kunci: 'jenis_kelamin',
                        label: 'Jenis Kelamin',
                        tipe: 'select',
                        opsi: [
                            { nilai: 'L', label: 'Laki-laki' },
                            { nilai: 'P', label: 'Perempuan' },
                        ],
                    },
                    { kunci: 'tempat_lahir', label: 'Tempat Lahir' },
                    { kunci: 'tanggal_lahir', label: 'Tanggal Lahir', tipe: 'date' },
                    { kunci: 'agama', label: 'Agama' },
                    { kunci: 'status_dalam_keluarga', label: 'Status dalam Keluarga' },
                    { kunci: 'anak_ke', label: 'Anak ke', tipe: 'number' },
                    { kunci: 'alamat', label: 'Alamat', tipe: 'textarea' },
                    { kunci: 'sekolah_asal', label: 'Sekolah Asal' },
                    { kunci: 'diterima_kelas', label: 'Diterima di Kelas' },
                    { kunci: 'diterima_tanggal', label: 'Tanggal Diterima', tipe: 'date' },
                    { kunci: 'nama_ayah', label: 'Nama Ayah' },
                    { kunci: 'pekerjaan_ayah', label: 'Pekerjaan Ayah' },
                    { kunci: 'nama_ibu', label: 'Nama Ibu' },
                    { kunci: 'pekerjaan_ibu', label: 'Pekerjaan Ibu' },
                    { kunci: 'alamat_ortu', label: 'Alamat Orang Tua', tipe: 'textarea' },
                    { kunci: 'nama_wali', label: 'Nama Wali (bila bukan orang tua)' },
                    { kunci: 'pekerjaan_wali', label: 'Pekerjaan Wali' },
                    { kunci: 'alamat_wali', label: 'Alamat Wali', tipe: 'textarea' },
                    { kunci: 'telepon_ortu', label: 'Telepon Orang Tua/Wali' },
                    {
                        kunci: 'status',
                        label: 'Status Siswa',
                        tipe: 'select',
                        opsi: [
                            { nilai: 'aktif', label: 'Aktif' },
                            { nilai: 'pindah', label: 'Pindah' },
                            { nilai: 'keluar', label: 'Keluar' },
                            { nilai: 'lulus', label: 'Lulus' },
                        ],
                    },
                ]}
                simpan={async (id, data) => (id ? api.put(`/admin/siswa/${id}`, data) : api.post('/admin/siswa', data))}
                hapus={async (id) => api.del(`/admin/siswa/${id}`)}
                />
            </>
        );
    }

    if (halaman === 'kelas') {
        const kolomForm: KolomForm[] = [
            { kunci: 'tahun_ajaran_id', label: 'Tahun Ajaran', tipe: 'select', opsi: opsi.ta ?? [], wajib: true },
            { kunci: 'jurusan_id', label: 'Jurusan', tipe: 'select', opsi: opsi.jurusan ?? [], wajib: true },
            { kunci: 'tingkat', label: 'Tingkat', tipe: 'number', wajib: true },
            { kunci: 'kurikulum', label: 'Kurikulum' },
            { kunci: 'wali_kelas_id', label: 'Wali Kelas', tipe: 'select', opsi: opsi.guru ?? [] },
        ];
        return (
            <>
                <CrudPage<Baris>
                    judul="Data Kelas"
                    tambalan={tambalanKelas}
                    muat={() => api.get<Baris[]>('/admin/kelas')}
                    kolom={[
                        { label: 'Kelas', isi: (b) => `${String(b.tingkat)} ${String(b.jurusan_nama ?? '')}` },
                        { label: 'Tahun Ajaran', isi: (b) => String(b.tahun_ajaran_nama ?? '-') },
                        { label: 'Wali Kelas', isi: (b) => String(b.wali_kelas_nama ?? '-') },
                        { label: 'Jumlah Siswa', isi: (b) => String(b.jumlah_siswa ?? 0) },
                    ]}
                    kolomForm={kolomForm}
                    simpan={async (id, data) => (id ? api.put(`/admin/kelas/${id}`, data) : api.post('/admin/kelas', data))}
                    hapus={async (id) => api.del(`/admin/kelas/${id}`)}
                    aksiBaris={(b) => (
                        <button className={aksiBiru} onClick={() => setAnggota(b)}>
                            <Ikon.ParaPengguna className="h-3.5 w-3.5" />
                            Anggota
                        </button>
                    )}
                />
                {anggota && (
                    <ModalAnggota
                        kelas={anggota}
                        onTutup={() => setAnggota(null)}
                        onTersimpan={(jumlah) =>
                            setTambalanKelas({ id: anggota.id, data: { jumlah_siswa: jumlah } })
                        }
                    />
                )}
            </>
        );
    }

    // pengampu
    const kolomForm: KolomForm[] = [
        { kunci: 'guru_id', label: 'Guru', tipe: 'select', opsi: opsi.guru ?? [], wajib: true },
        { kunci: 'mapel_id', label: 'Mata Pelajaran', tipe: 'select', opsi: opsi.mapel ?? [], wajib: true },
        { kunci: 'kelas_id', label: 'Kelas', tipe: 'select', opsi: opsi.kelas ?? [], wajib: true },
        {
            kunci: 'semester',
            label: 'Semester',
            tipe: 'select',
            opsi: [
                { nilai: 'ganjil', label: 'Ganjil' },
                { nilai: 'genap', label: 'Genap' },
            ],
            wajib: true,
        },
    ];
    return (
        <CrudPage<Baris>
            judul="Pengampu"
            muat={() => api.get<Baris[]>('/admin/pengampu')}
            kolom={[
                { label: 'Guru', isi: (b) => String(b.guru_nama ?? '-') },
                { label: 'Mapel', isi: (b) => String(b.mapel_nama ?? '-') },
                { label: 'Kelas', isi: (b) => String(b.kelas_label ?? '-') },
                { label: 'Semester', isi: (b) => String(b.semester) },
            ]}
            kolomForm={kolomForm}
            simpan={async (id, data) => (id ? api.put(`/admin/pengampu/${id}`, data) : api.post('/admin/pengampu', data))}
            hapus={async (id) => api.del(`/admin/pengampu/${id}`)}
        />
    );
}

function ModalResetSandiGuru({ guru, onTutup }: { guru: Baris; onTutup: () => void }) {
    const [sandi, setSandi] = useState('Smk@2026');
    const [galat, setGalat] = useState<string | null>(null);
    const [proses, setProses] = useState(false);

    async function kirim() {
        setProses(true);
        setGalat(null);
        try {
            const bebas = sandi.trim();
            // Field kosong dikirim tanpa sandi: backend mengatur sandi ke NIK guru.
            await api.post(`/admin/guru/${guru.id}/reset-password`, bebas ? { sandi: bebas } : {});
            onTutup();
            window.alert(
                bebas
                    ? `Kata sandi ${String(guru.nama)} diatur ulang.`
                    : `Kata sandi ${String(guru.nama)} diatur ulang ke NIK.`,
            );
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal mengatur ulang sandi.');
            setProses(false);
        }
    }

    return (
        <Modal judul={`Reset Sandi ${String(guru.nama)}`} onTutup={onTutup} lebar="max-w-md">
            <PesanGalat teks={galat} />
            <label className="mb-1 block text-sm font-medium text-slate-700">Kata Sandi Baru</label>
            <InputSandi
                className="mb-2"
                value={sandi}
                onChange={(e) => setSandi(e.target.value)}
                placeholder="Min. 6 karakter"
                autoFocus
            />
            <p className="mb-4 text-xs text-slate-500">Kosongkan bila sandi ingin diatur ke NIK guru ini.</p>
            <div className="flex justify-end gap-2">
                <button className={kelasTombolKedua} onClick={onTutup} disabled={proses}>
                    Batal
                </button>
                <button className={kelasTombol} onClick={() => void kirim()} disabled={proses}>
                    Reset Sandi
                </button>
            </div>
        </Modal>
    );
}

function ModalAnggota({
    kelas,
    onTutup,
    onTersimpan,
}: {
    kelas: Baris;
    onTutup: () => void;
    onTersimpan?: (jumlah: number) => void;
}) {
    const [semua, setSemua] = useState<Baris[]>([]);
    const [terpilih, setTerpilih] = useState<Set<number>>(new Set());
    const [galat, setGalat] = useState<string | null>(null);
    const [menyimpan, setMenyimpan] = useState(false);
    const { tanya, elemen } = usePopupKonfirmasi();

    useEffect(() => {
        (async () => {
            try {
                const [s, anggota] = await Promise.all([
                    api.get<Baris[]>('/admin/siswa'),
                    api.get<Baris[]>(`/admin/kelas/${kelas.id}/siswa`),
                ]);
                setSemua(s);
                setTerpilih(new Set(anggota.map((a) => a.id)));
            } catch (e) {
                setGalat(e instanceof Error ? e.message : 'Gagal memuat anggota.');
            }
        })();
    }, [kelas.id]);

    async function simpan() {
        if (menyimpan) return;
        setMenyimpan(true);
        try {
            await api.put(`/admin/kelas/${kelas.id}/siswa`, { siswa_ids: [...terpilih] });
            // Jumlah anggota pasti = banyaknya siswa terpilih (server menyelaraskan
            // persis daftar ini): tambal baris kelas tanpa memuat ulang tabel.
            onTersimpan?.(terpilih.size);
            onTutup();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan anggota.');
            setMenyimpan(false);
        }
    }

    return (
        <Modal judul={`Anggota Kelas ${String(kelas.tingkat)} ${String(kelas.jurusan_nama ?? '')}`} onTutup={onTutup}>
            <PesanGalat teks={galat} />
            <div className="mb-4 max-h-72 space-y-1 overflow-y-auto">
                {semua.map((s) => (
                    <label key={s.id} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-slate-50">
                        <input
                            type="checkbox"
                            checked={terpilih.has(s.id)}
                            onChange={(e) => {
                                const baru = new Set(terpilih);
                                if (e.target.checked) baru.add(s.id);
                                else baru.delete(s.id);
                                setTerpilih(baru);
                            }}
                        />
                        <span className="text-sm text-slate-700">
                            {String(s.nama)} <span className="text-slate-400">({String(s.nis)})</span>
                        </span>
                    </label>
                ))}
                {semua.length === 0 && <p className="text-sm text-slate-400">Belum ada data siswa.</p>}
            </div>
            <div className="flex justify-end gap-2">
                <button className={kelasTombolKedua} onClick={onTutup}>
                    Batal
                </button>
                <button
                    className={kelasTombol}
                    disabled={menyimpan}
                    onClick={() => tanya('Simpan Data', 'Simpan anggota kelas ini?', 'Simpan', () => void simpan())}
                >
                    {menyimpan ? 'Menyimpan…' : 'Simpan Anggota'}
                </button>
            </div>
            {elemen}
        </Modal>
    );
}

export function AdminPengaturan() {
    const [data, setData] = useState<Record<string, string>>({});
    const { tanya, elemen } = usePopupKonfirmasi();
    const [galat, setGalat] = useState<string | null>(null);
    const [info, setInfo] = useState<string | null>(null);
    const [menyimpan, setMenyimpan] = useState(false);
    const [dimuat, setDimuat] = useState(false);

    useEffect(() => {
        api.get<Record<string, string | null>>('/admin/pengaturan')
            .then((p) => {
                const bersih: Record<string, string> = {};
                for (const [k, v] of Object.entries(p)) bersih[k] = v ?? '';
                setData(bersih);
                setDimuat(true);
            })
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat pengaturan.'));
    }, []);

    async function simpan() {
        if (menyimpan || !dimuat) return;
        setMenyimpan(true);
        setGalat(null);
        try {
            // Sinkronkan formulir dari respons server agar yang tampil persis
            // yang tersimpan (mis. status penerbitan rapor).
            const p = await api.put<Record<string, string | null>>('/admin/pengaturan', data);
            const bersih: Record<string, string> = {};
            for (const [k, v] of Object.entries(p)) bersih[k] = v ?? '';
            setData(bersih);
            setInfo('Pengaturan tersimpan.');
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan.');
        } finally {
            setMenyimpan(false);
        }
    }

    const label: Record<string, string> = {
        nama_sekolah: 'Nama Sekolah',
        npsn_sekolah: 'NPSN',
        alamat_sekolah: 'Alamat Sekolah',
        kontak_sekolah: 'Kontak Sekolah (telepon/email)',
        nama_kepala_sekolah: 'Nama Kepala Sekolah',
        nip_kepala_sekolah: 'NIP Kepala Sekolah',
        tempat_rapor: 'Tempat Rapor',
        tanggal_rapor: 'Tanggal Rapor',
        periode_mulai: 'Periode Pengisian Nilai — Mulai',
        periode_selesai: 'Periode Pengisian Nilai — Selesai (batas akhir guru mengisi)',
    };

    return (
        <div className="max-w-xl">
            <h2 className="mb-4 border-l-4 border-hijau-rdm pl-3 text-xl font-bold text-slate-800">Pengaturan Sekolah</h2>
            <PesanGalat teks={galat} />
            {info && <div className="mb-3 rounded-md border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm text-emerald-700">{info}</div>}
            <div className="space-y-3 rounded-md border border-slate-300 bg-white p-5">
                {Object.keys(label).map((k) => (
                    <label key={k} className="block">
                        <span className="mb-1 block text-sm font-medium text-slate-600">{label[k]}</span>
                        <input
                            type={k.startsWith('periode_') ? 'date' : 'text'}
                            className={kelasInput}
                            value={data[k] ?? ''}
                            onChange={(e) => setData({ ...data, [k]: e.target.value })}
                        />
                    </label>
                ))}
                <label className="block">
                    <span className="mb-1 block text-sm font-medium text-slate-600">Logo Sekolah</span>
                    {data.logo_sekolah ? (
                        <div className="mb-2 flex items-center gap-3">
                            <img src={data.logo_sekolah} alt="Logo sekolah" className="h-16 w-16 rounded-lg border border-slate-200 object-contain" />
                            <button className={kelasTombolKedua} onClick={() => setData({ ...data, logo_sekolah: '' })}>
                                Hapus Logo
                            </button>
                        </div>
                    ) : null}
                    <input
                        type="file"
                        accept="image/*"
                        className={kelasInput}
                        onChange={(e) => {
                            const berkas = e.target.files?.[0];
                            if (!berkas) return;
                            const pembaca = new FileReader();
                            pembaca.onload = () => setData((d) => ({ ...d, logo_sekolah: String(pembaca.result ?? '') }));
                            pembaca.readAsDataURL(berkas);
                        }}
                    />
                </label>
                <label className="block">
                    <span className="mb-1 block text-sm font-medium text-slate-600">Penerbitan Rapor (izin cetak untuk wali kelas)</span>
                    <select
                        className={kelasInput}
                        value={data.penerbitan_dibuka === '1' ? '1' : '0'}
                        onChange={(e) => setData({ ...data, penerbitan_dibuka: e.target.value })}
                    >
                        <option value="0">Ditutup — wali kelas belum boleh mencetak rapor</option>
                        <option value="1">Dibuka — wali kelas boleh mencetak rapor yang sudah tervalidasi</option>
                    </select>
                </label>
                <button
                    className={kelasTombol}
                    disabled={menyimpan || !dimuat}
                    onClick={() => tanya('Simpan Data', 'Simpan pengaturan ini?', 'Simpan', () => void simpan())}
                >
                    {menyimpan ? 'Menyimpan…' : 'Simpan Pengaturan'}
                </button>
            </div>
            {elemen}
        </div>
    );
}

export function AdminAudit() {
    const [baris, setBaris] = useState<Baris[]>([]);
    useEffect(() => {
        api.get<Baris[]>('/admin/audit-log')
            .then(setBaris)
            .catch(() => setBaris([]));
    }, []);
    return (
        <div>
            <h2 className="mb-4 border-l-4 border-hijau-rdm pl-3 text-xl font-bold text-slate-800">Audit Log</h2>
            <div className="overflow-x-auto rounded-md border border-slate-300 bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Waktu</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Pengguna</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Aksi</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Keterangan</th>
                        </tr>
                    </thead>
                    <tbody>
                        {baris.map((b) => (
                            <tr key={b.id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 hover:bg-slate-100 last:border-0">
                                <td className="px-4 py-3 whitespace-nowrap">
                                    {new Date(String(b.created_at)).toLocaleString('id-ID')}
                                </td>
                                <td className="px-4 py-3">{String(b.username)}</td>
                                <td className="px-4 py-3">{String(b.aksi)}</td>
                                <td className="px-4 py-3">{String(b.keterangan ?? '-')}</td>
                            </tr>
                        ))}
                        {baris.length === 0 && (
                            <tr>
                                <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                                    Belum ada catatan audit.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

interface AkunAdmin {
    id: number;
    name: string;
    username: string | null;
    email: string;
    is_active: boolean;
}

export function AdminAkun() {
    const [daftar, setDaftar] = useState<AkunAdmin[]>([]);
    const [galat, setGalat] = useState<string | null>(null);
    const [form, setForm] = useState({ name: '', username: '', sandi: '' });
    const [detail, setDetail] = useState<AkunAdmin | null>(null);
    const [sibukTambah, setSibukTambah] = useState(false);
    const { tanya, elemen } = usePopupKonfirmasi();

    const muat = useCallback(async () => {
        try {
            setDaftar(await api.get<AkunAdmin[]>('/admin/akun-admin'));
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat akun admin.');
        }
    }, []);

    useEffect(() => {
        void muat();
    }, [muat]);

    async function tambah() {
        if (sibukTambah) return;
        setSibukTambah(true);
        try {
            const baru = await api.post<AkunAdmin>('/admin/akun-admin', form);
            setForm({ name: '', username: '', sandi: '' });
            setDaftar((lama) => [...lama, baru]);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menambah akun admin.');
        } finally {
            setSibukTambah(false);
        }
    }

    async function resetSandi(a: AkunAdmin) {
        const sandi = window.prompt(`Kata sandi baru untuk admin ${a.name} (min. 6 karakter):`);
        if (!sandi) return;
        try {
            await api.post(`/admin/akun-admin/${a.id}/reset-password`, { sandi });
            window.alert('Kata sandi admin diatur ulang.');
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal mengatur ulang sandi.');
        }
    }

    async function alihAktif(a: AkunAdmin) {
        try {
            const segar = await api.put<AkunAdmin>(`/admin/akun-admin/${a.id}`, { is_active: !a.is_active });
            setDaftar((lama) => lama.map((x) => (x.id === a.id ? { ...x, ...segar } : x)));
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal mengubah status akun.');
        }
    }

    function hapus(a: AkunAdmin) {
        tanya('Hapus Akun', `Hapus akun admin ${a.name}? Tindakan ini tidak dapat dibatalkan.`, 'Hapus', () => void lakukanHapus(a));
    }

    async function lakukanHapus(a: AkunAdmin) {
        try {
            await api.del(`/admin/akun-admin/${a.id}`);
            setDaftar((lama) => lama.filter((x) => x.id !== a.id));
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menghapus akun admin.');
        }
    }

    return (
        <div>
            <h2 className="mb-4 border-l-4 border-hijau-rdm pl-3 text-xl font-bold text-slate-800">Akun Admin</h2>
            <PesanGalat teks={galat} />
            <div className="mb-4 grid gap-3 rounded-md border border-slate-300 bg-white p-4 sm:grid-cols-4">
                <input
                    className={kelasInput}
                    placeholder="Nama admin"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
                <input
                    className={kelasInput}
                    placeholder="Username"
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                />
                <InputSandi
                    placeholder="Kata sandi (min. 6)"
                    value={form.sandi}
                    onChange={(e) => setForm({ ...form, sandi: e.target.value })}
                />
                <button
                    className={kelasTombol}
                    disabled={sibukTambah}
                    onClick={() => tanya('Simpan Data', 'Tambah akun admin ini?', 'Simpan', () => void tambah())}
                >
                    {sibukTambah ? 'Menyimpan…' : '+ Tambah Admin'}
                </button>
            </div>
            <div className="overflow-x-auto rounded-md border border-slate-300 bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">No</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Nama</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Username</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Status</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>
                        {daftar.map((a, i) => (
                            <tr key={a.id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 hover:bg-slate-100 last:border-0">
                                <td className="px-4 py-3 text-slate-400">{i + 1}</td>
                                <td className="px-4 py-3">{a.name}</td>
                                <td className="px-4 py-3">{a.username ?? '-'}</td>
                                <td className="px-4 py-3">
                                    {a.is_active ? (
                                        <span className="rounded bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white">Aktif</span>
                                    ) : (
                                        <span className="rounded bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">Nonaktif</span>
                                    )}
                                </td>
                                <td className="px-4 py-3">
                                    <div className="flex flex-wrap gap-1.5">
                                        <button className={aksiBiru} onClick={() => setDetail(a)}>
                                            <Ikon.Mata className="h-3.5 w-3.5" />
                                            Detail
                                        </button>
                                        <button className={aksiAbu} onClick={() => void resetSandi(a)}>
                                            <Ikon.PutarUlang className="h-3.5 w-3.5" />
                                            Reset Sandi
                                        </button>
                                        <button className={aksiUbah} onClick={() => void alihAktif(a)}>
                                            <Ikon.Perisai className="h-3.5 w-3.5" />
                                            {a.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                                        </button>
                                        <button className={aksiHapus} onClick={() => void hapus(a)}>
                                            <Ikon.Sampah className="h-3.5 w-3.5" />
                                            Hapus
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                        {daftar.length === 0 && (
                            <tr>
                                <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                                    Belum ada akun admin.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
            {detail && (
                <Modal judul="Detail Akun Admin" onTutup={() => setDetail(null)}>
                    <dl>
                        {[
                            { label: 'Nama', nilai: detail.name },
                            { label: 'Username', nilai: detail.username ?? '—' },
                            { label: 'Email', nilai: detail.email },
                            { label: 'Status', nilai: detail.is_active ? 'Aktif' : 'Nonaktif' },
                        ].map((d) => (
                            <div key={d.label} className="flex gap-3 border-b border-slate-100 py-2 last:border-0">
                                <dt className="w-40 shrink-0 text-sm font-medium text-slate-500">{d.label}</dt>
                                <dd className="text-sm text-slate-800">{d.nilai}</dd>
                            </div>
                        ))}
                    </dl>
                    <div className="flex justify-end pt-3">
                        <button className={kelasTombolKedua} onClick={() => setDetail(null)}>
                            Tutup
                        </button>
                    </div>
                </Modal>
            )}
            {elemen}
        </div>
    );
}

interface Aktivitas {
    id: number;
    username: string;
    aksi: string;
    ip: string | null;
    created_at: string;
}

export function AdminAktivitas() {
    const [daftar, setDaftar] = useState<Aktivitas[]>([]);
    const [galat, setGalat] = useState<string | null>(null);

    useEffect(() => {
        api.get<Aktivitas[]>('/admin/aktivitas')
            .then(setDaftar)
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat aktivitas.'));
    }, []);

    const labelAksi: Record<string, string> = {
        login: 'Masuk',
        login_gagal: 'Gagal masuk',
        logout: 'Keluar',
    };

    return (
        <div>
            <h2 className="mb-4 border-l-4 border-hijau-rdm pl-3 text-xl font-bold text-slate-800">Aktivitas Login</h2>
            <PesanGalat teks={galat} />
            <div className="overflow-x-auto rounded-md border border-slate-300 bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">No</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Waktu</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Pengguna</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Aktivitas</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">IP</th>
                        </tr>
                    </thead>
                    <tbody>
                        {daftar.map((a, i) => (
                            <tr key={a.id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 hover:bg-slate-100 last:border-0">
                                <td className="px-4 py-3 text-slate-400">{i + 1}</td>
                                <td className="px-4 py-3 whitespace-nowrap">{new Date(a.created_at).toLocaleString('id-ID')}</td>
                                <td className="px-4 py-3">{a.username}</td>
                                <td className="px-4 py-3">
                                    {a.aksi === 'login' ? (
                                        <span className="rounded bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white">Masuk</span>
                                    ) : a.aksi === 'login_gagal' ? (
                                        <span className="rounded bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">Gagal masuk</span>
                                    ) : (
                                        <span className="rounded bg-slate-500 px-2 py-0.5 text-xs font-semibold text-white">
                                            {labelAksi[a.aksi] ?? a.aksi}
                                        </span>
                                    )}
                                </td>
                                <td className="px-4 py-3">{a.ip ?? '-'}</td>
                            </tr>
                        ))}
                        {daftar.length === 0 && (
                            <tr>
                                <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                                    Belum ada aktivitas tercatat.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

// ---------- Pengaturan Penilaian (komponen & ambang bawaan) ----------

export function AdminPengaturanPenilaian() {
    const [data, setData] = useState<Record<string, string>>({});
    const [galat, setGalat] = useState<string | null>(null);
    const [info, setInfo] = useState<string | null>(null);
    const [menyimpan, setMenyimpan] = useState(false);
    const { tanya, elemen } = usePopupKonfirmasi();

    useEffect(() => {
        api.get<Record<string, string | null>>('/admin/pengaturan')
            .then((p) => {
                const bersih: Record<string, string> = {};
                for (const [k, v] of Object.entries(p)) bersih[k] = v ?? '';
                setData(bersih);
            })
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat pengaturan penilaian.'));
    }, []);

    async function simpan() {
        if (menyimpan) return;
        setMenyimpan(true);
        setGalat(null);
        try {
            await api.put('/admin/pengaturan', {
                bobot_default_sumatif: data.bobot_default_sumatif || '1',
                bobot_default_sas: data.bobot_default_sas || '1',
                predikat_default_sangat_baik: data.predikat_default_sangat_baik || '90',
                predikat_default_baik: data.predikat_default_baik || '80',
                predikat_default_cukup: data.predikat_default_cukup || '70',
            });
            setInfo('Pengaturan penilaian tersimpan.');
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan.');
        } finally {
            setMenyimpan(false);
        }
    }

    const komponen: [string, string, string][] = [
        ['Sumatif', 'Rerata nilai sumatif per TP (Tujuan Pembelajaran)', 'bobot_default_sumatif'],
        ['SAS', 'Nilai Sumatif Akhir Semester; isi 0 bila sekolah tidak menyelenggarakan SAS', 'bobot_default_sas'],
        ['Keterampilan', 'Praktik, proyek, dan unjuk kerja (diisi guru per siswa)', ''],
        ['Sikap', 'Predikat sikap per siswa: Sangat Baik / Baik / Cukup / Kurang', ''],
    ];

    return (
        <div className="max-w-3xl">
            <h2 className="mb-1 border-l-4 border-hijau-rdm pl-3 text-xl font-bold text-slate-800">Pengaturan Penilaian</h2>
            <p className="mb-4 text-sm text-slate-500">
                Model penilaian yang dipakai semua guru (ala RDM). Bobot bawaan di bawah berlaku untuk pengampu yang
                baru dibuat; guru tetap dapat menyesuaikan bobot di kelasnya masing-masing. Nilai Rapor = gabungan
                Rerata Sumatif (per TP) dan SAS sesuai bobot; bobot SAS 0 berarti Nilai Rapor = Rerata Sumatif.
            </p>
            <PesanGalat teks={galat} />
            {info && <div className="mb-3 rounded-md border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm text-emerald-700">{info}</div>}
            <div className="mb-4 overflow-x-auto rounded-md border border-slate-300 bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Komponen</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Keterangan</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Bobot Bawaan</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        {komponen.map(([nama, ket, kunci]) => (
                            <tr key={nama} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 last:border-0">
                                <td className="px-4 py-3 font-medium text-slate-700">{nama}</td>
                                <td className="px-4 py-3 text-slate-500">{ket}</td>
                                <td className="px-4 py-3">
                                    {kunci ? (
                                        <input
                                            type="number"
                                            min={0}
                                            className="w-20 rounded-md border border-slate-300 px-2 py-1.5 text-center shadow-sm focus:border-blue-500 focus:outline-none"
                                            value={data[kunci] ?? ''}
                                            placeholder="1"
                                            onChange={(e) => setData({ ...data, [kunci]: e.target.value })}
                                        />
                                    ) : (
                                        <span className="text-slate-400">—</span>
                                    )}
                                </td>
                                <td className="px-4 py-3">
                                    <span className="rounded bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white">
                                        Aktif
                                    </span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <div className="space-y-3 rounded-md border border-slate-300 bg-white p-5">
                <h3 className="font-semibold text-slate-700">Ambang Predikat Bawaan</h3>
                {(
                    [
                        ['predikat_default_sangat_baik', 'Sangat Baik ≥'],
                        ['predikat_default_baik', 'Baik ≥'],
                        ['predikat_default_cukup', 'Cukup ≥'],
                    ] as const
                ).map(([kunci, label]) => (
                    <label key={kunci} className="block">
                        <span className="mb-1 block text-sm text-slate-600">{label}</span>
                        <input
                            type="number"
                            className={kelasInput}
                            value={data[kunci] ?? ''}
                            placeholder={kunci.endsWith('sangat_baik') ? '90' : kunci.endsWith('_baik') ? '80' : '70'}
                            onChange={(e) => setData({ ...data, [kunci]: e.target.value })}
                        />
                    </label>
                ))}
                <button
                    className={kelasTombol}
                    disabled={menyimpan}
                    onClick={() => tanya('Simpan Data', 'Simpan pengaturan penilaian ini?', 'Simpan', () => void simpan())}
                >
                    {menyimpan ? 'Menyimpan…' : 'Simpan Pengaturan Penilaian'}
                </button>
            </div>
            {elemen}
        </div>
    );
}

// ---------- Pengelolaan Rapor (generate leger & rapor massal per kelas) ----------

interface KelasBaris extends Baris {
    tingkat: number;
    jurusan_nama: string | null;
    nomor_rombel: string;
    wali_kelas_nama?: string | null;
    jumlah_siswa?: number;
}

interface KunciBaris {
    id: number;
    kelas_id: number;
    kelas_label: string;
    semester: string;
    dikunci_oleh_nama: string | null;
    dikunci_pada: string;
}

export function AdminPengelolaanRapor() {
    const [kelas, setKelas] = useState<KelasBaris[]>([]);
    const [monitoring, setMonitoring] = useState<Baris[]>([]);
    const [kunciNilai, setKunciNilai] = useState<KunciBaris[]>([]);
    const [galat, setGalat] = useState<string | null>(null);
    const [bukaKunci, setBukaKunci] = useState<KunciBaris | null>(null);
    const [alasanBuka, setAlasanBuka] = useState('');
    const [proses, setProses] = useState(false);

    const muat = useCallback(async () => {
        try {
            const [k, m, kn] = await Promise.all([
                api.get<KelasBaris[]>('/admin/kelas'),
                api.get<Baris[]>('/admin/monitoring'),
                api.get<KunciBaris[]>('/admin/kunci-nilai'),
            ]);
            setKelas(k);
            setMonitoring(m);
            setKunciNilai(kn);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat data kelas.');
        }
    }, []);

    useEffect(() => {
        void muat();
    }, [muat]);

    async function kirimBukaKunci() {
        if (!bukaKunci || proses) return;
        setProses(true);
        try {
            await api.post(`/admin/kelas/${bukaKunci.kelas_id}/buka-kunci-nilai`, { alasan: alasanBuka });
            const kelasId = bukaKunci.kelas_id;
            setBukaKunci(null);
            setAlasanBuka('');
            // Kunci kelas itu terhapus di server: cerminkan setempat.
            setKunciNilai((lama) => lama.filter((kn) => kn.kelas_id !== kelasId));
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal membuka kunci nilai.');
        } finally {
            setProses(false);
        }
    }

    function kesiapan(kelasId: number) {
        const terkait = monitoring.filter((m) => m.kelas_id === kelasId);
        const terkirim = terkait.filter((m) => m.status === 'terkirim').length;
        const tervalidasi = terkait.filter((m) => m.status_validasi === 'diterima').length;
        return { total: terkait.length, terkirim, tervalidasi };
    }

    const [detailKelasId, setDetailKelasId] = useState<number | null>(null);
    const [validasi, setValidasi] = useState<{ baris: Baris; keputusan: 'terima' | 'kembalikan' } | null>(null);
    const [catatanValidasi, setCatatanValidasi] = useState('');
    const [reopen, setReopen] = useState<Baris | null>(null);
    const [alasanReopen, setAlasanReopen] = useState('');

    async function kirimValidasi() {
        if (!validasi || proses) return;
        setProses(true);
        try {
            const { baris, keputusan } = validasi;
            await api.post(`/admin/guru-mapel-kelas/${baris.id}/validasi`, {
                keputusan,
                catatan: catatanValidasi || null,
            });
            setValidasi(null);
            setCatatanValidasi('');
            // Cerminkan perubahan status persis seperti logika server:
            // terima → status_validasi diterima; kembalikan → nilai terbuka lagi.
            setMonitoring((lama) =>
                lama.map((m) =>
                    m.id === baris.id
                        ? keputusan === 'terima'
                            ? { ...m, status_validasi: 'diterima', catatan_validasi: catatanValidasi || null }
                            : {
                                  ...m,
                                  status: 'belum_upload',
                                  dikirim_pada: null,
                                  status_validasi: 'dikembalikan',
                                  catatan_validasi: catatanValidasi || null,
                              }
                        : m,
                ),
            );
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memvalidasi.');
        } finally {
            setProses(false);
        }
    }

    async function kirimReopen() {
        if (!reopen || proses) return;
        setProses(true);
        try {
            const target = reopen;
            await api.post(`/admin/guru-mapel-kelas/${target.id}/reopen`, { alasan: alasanReopen });
            setReopen(null);
            setAlasanReopen('');
            setMonitoring((lama) =>
                lama.map((m) =>
                    m.id === target.id
                        ? {
                              ...m,
                              status: 'belum_upload',
                              dikirim_pada: null,
                              status_validasi: 'menunggu',
                              catatan_validasi: null,
                              divalidasi_pada: null,
                          }
                        : m,
                ),
            );
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal membuka kembali.');
        } finally {
            setProses(false);
        }
    }

    return (
        <div>
            <h2 className="mb-1 border-l-4 border-hijau-rdm pl-3 text-xl font-bold text-slate-800">Pengelolaan Rapor</h2>
            <p className="mb-4 text-sm text-slate-500">
                Unduh leger nilai dan rapor massal per kelas langsung dari admin, tanpa menunggu wali kelas. Kesiapan
                mengikuti status pengiriman dan validasi nilai pada semester yang sedang aktif.
            </p>
            <PesanGalat teks={galat} />
            <div className="overflow-x-auto rounded-md border border-slate-300 bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">No</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Kelas</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Wali Kelas</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Kesiapan Nilai</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>
                        {kelas.map((k, i) => {
                            const siap = kesiapan(k.id);
                            const kunci = kunciNilai.find((kn) => kn.kelas_id === k.id);
                            const pengampuKelas = monitoring.filter((m) => m.kelas_id === k.id);
                            const detailBuka = detailKelasId === k.id;
                            return (
                                <Fragment key={k.id}>
                                    <tr className="border-b border-slate-100 odd:bg-white even:bg-slate-50">
                                        <td className="px-4 py-3">{i + 1}</td>
                                        <td className="px-4 py-3 font-medium text-slate-700">
                                            {k.tingkat} {k.jurusan_nama ?? ''}
                                        </td>
                                        <td className="px-4 py-3">{k.wali_kelas_nama ?? '—'}</td>
                                        <td className="px-4 py-3">
                                            {siap.total === 0
                                                ? 'Belum ada pengampu'
                                                : `${siap.terkirim}/${siap.total} terkirim · ${siap.tervalidasi}/${siap.total} tervalidasi`}
                                            {kunci && (
                                                <span className="ml-2 rounded bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">
                                                    Nilai Terkunci
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            <div className="flex gap-1.5">
                                                <button
                                                    className={aksiAbu}
                                                    onClick={() => setDetailKelasId(detailBuka ? null : k.id)}
                                                >
                                                    <Ikon.Centang className="h-3.5 w-3.5" />
                                                    Validasi
                                                </button>
                                                <button
                                                    className={aksiBiru}
                                                    onClick={() => void unduh(`/admin/kelas/${k.id}/leger.pdf`, 'leger.pdf')}
                                                >
                                                    <Ikon.Printer className="h-3.5 w-3.5" />
                                                    Leger PDF
                                                </button>
                                                <button
                                                    className={aksiHijau}
                                                    onClick={() =>
                                                        void unduh(`/admin/kelas/${k.id}/rapor-massal.pdf`, 'rapor-massal.pdf')
                                                    }
                                                >
                                                    <Ikon.Berkas className="h-3.5 w-3.5" />
                                                    Rapor Massal PDF
                                                </button>
                                                {kunci && (
                                                    <button className={aksiUbah} onClick={() => setBukaKunci(kunci)}>
                                                        Buka Kunci Nilai
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                    {detailBuka && (
                                        <tr className="border-b border-slate-100 bg-slate-50/70">
                                            <td colSpan={5} className="px-4 py-3">
                                                {pengampuKelas.length === 0 ? (
                                                    <span className="text-slate-400">Belum ada pengampu di kelas ini.</span>
                                                ) : (
                                                    <table className="w-full text-sm">
                                                        <tbody>
                                                            {pengampuKelas.map((b) => (
                                                                <tr key={b.id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 last:border-0">
                                                                    <td className="py-2 pr-3">{String(b.guru_nama ?? '-')}</td>
                                                                    <td className="py-2 pr-3">{String(b.mapel_nama ?? '-')}</td>
                                                                    <td className="py-2 pr-3 capitalize">{String(b.semester)}</td>
                                                                    <td className="py-2 pr-3">
                                                                        <div className="flex flex-wrap gap-1">
                                                                            <LencanaStatus status={String(b.status)} />
                                                                            {b.status === 'terkirim' && b.status_validasi === 'menunggu' && (
                                                                                <span className="rounded bg-amber-500 px-2 py-0.5 text-xs font-semibold text-white">
                                                                                    Menunggu Validasi
                                                                                </span>
                                                                            )}
                                                                            {b.status_validasi === 'diterima' && (
                                                                                <span className="rounded bg-blue-600 px-2 py-0.5 text-xs font-semibold text-white">
                                                                                    Diterima
                                                                                </span>
                                                                            )}
                                                                            {b.status_validasi === 'dikembalikan' && (
                                                                                <span className="rounded bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">
                                                                                    Dikembalikan
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    </td>
                                                                    <td className="py-2 whitespace-nowrap">
                                                                        <div className="flex flex-wrap gap-1.5">
                                                                            {b.status === 'terkirim' && b.status_validasi === 'menunggu' && (
                                                                                <>
                                                                                    <button
                                                                                        className={aksiHijau}
                                                                                        onClick={() =>
                                                                                            setValidasi({ baris: b, keputusan: 'terima' })
                                                                                        }
                                                                                    >
                                                                                        <Ikon.Centang className="h-3.5 w-3.5" />
                                                                                        Terima
                                                                                    </button>
                                                                                    <button
                                                                                        className={aksiUbah}
                                                                                        onClick={() =>
                                                                                            setValidasi({ baris: b, keputusan: 'kembalikan' })
                                                                                        }
                                                                                    >
                                                                                        <Ikon.PutarUlang className="h-3.5 w-3.5" />
                                                                                        Kembalikan
                                                                                    </button>
                                                                                </>
                                                                            )}
                                                                            {b.status === 'terkirim' && b.status_validasi === 'diterima' && (
                                                                                <button className={aksiUbah} onClick={() => setReopen(b)}>
                                                                                    <Ikon.PutarUlang className="h-3.5 w-3.5" />
                                                                                    Buka Kembali
                                                                                </button>
                                                                            )}
                                                                        </div>
                                                                    </td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                )}
                                            </td>
                                        </tr>
                                    )}
                                </Fragment>
                            );
                        })}
                        {kelas.length === 0 && (
                            <tr>
                                <td className="px-4 py-3 text-slate-400" colSpan={5}>
                                    Belum ada kelas.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
            {bukaKunci && (
                <Modal judul="Buka Kunci Nilai" onTutup={() => setBukaKunci(null)}>
                    <div className="space-y-3">
                        <label className="block text-sm">
                            <span className="mb-1 block font-medium text-slate-600">Alasan</span>
                            <input
                                className={kelasInput}
                                value={alasanBuka}
                                onChange={(e) => setAlasanBuka(e.target.value)}
                            />
                        </label>
                        <div className="flex justify-end gap-2">
                            <button className={kelasTombolKedua} onClick={() => setBukaKunci(null)}>
                                Batal
                            </button>
                            <button
                                className={kelasTombol}
                                disabled={!alasanBuka.trim() || proses}
                                onClick={() => void kirimBukaKunci()}
                            >
                                {proses ? 'Memproses…' : 'Buka Kunci'}
                            </button>
                        </div>
                    </div>
                </Modal>
            )}
            {validasi && (
                <Modal
                    judul={validasi.keputusan === 'terima' ? 'Terima Nilai' : 'Kembalikan Nilai ke Guru'}
                    onTutup={() => setValidasi(null)}
                >
                    <p className="mb-3 text-sm text-slate-600">
                        Nilai {String(validasi.baris.mapel_nama)} oleh {String(validasi.baris.guru_nama)}
                        {validasi.keputusan === 'terima'
                            ? ' akan ditandai diterima (tervalidasi).'
                            : ' akan dibuka kembali agar guru dapat memperbaikinya.'}
                    </p>
                    <label className="mb-4 block">
                        <span className="mb-1 block text-sm font-medium text-slate-600">
                            Catatan {validasi.keputusan === 'kembalikan' ? '*' : '(opsional)'}
                        </span>
                        <textarea
                            className={kelasInput}
                            rows={3}
                            value={catatanValidasi}
                            onChange={(e) => setCatatanValidasi(e.target.value)}
                        />
                    </label>
                    <div className="flex justify-end gap-2">
                        <button className={kelasTombolKedua} onClick={() => setValidasi(null)}>
                            Batal
                        </button>
                        <button
                            className={kelasTombol}
                            disabled={(validasi.keputusan === 'kembalikan' && !catatanValidasi.trim()) || proses}
                            onClick={() => void kirimValidasi()}
                        >
                            {proses ? 'Memproses…' : validasi.keputusan === 'terima' ? 'Terima Nilai' : 'Kembalikan Nilai'}
                        </button>
                    </div>
                </Modal>
            )}
            {reopen && (
                <Modal judul="Buka Kembali Nilai" onTutup={() => setReopen(null)}>
                    <p className="mb-3 text-sm text-slate-600">
                        Nilai {String(reopen.mapel_nama)} oleh {String(reopen.guru_nama)} akan dibuka kembali dan tercatat di
                        audit log.
                    </p>
                    <label className="mb-4 block">
                        <span className="mb-1 block text-sm font-medium text-slate-600">Alasan *</span>
                        <textarea
                            className={kelasInput}
                            rows={3}
                            value={alasanReopen}
                            onChange={(e) => setAlasanReopen(e.target.value)}
                        />
                    </label>
                    <div className="flex justify-end gap-2">
                        <button className={kelasTombolKedua} onClick={() => setReopen(null)}>
                            Batal
                        </button>
                        <button
                            className={kelasTombol}
                            disabled={!alasanReopen.trim() || proses}
                            onClick={() => void kirimReopen()}
                        >
                            {proses ? 'Memproses…' : 'Buka Kembali'}
                        </button>
                    </div>
                </Modal>
            )}
        </div>
    );
}
