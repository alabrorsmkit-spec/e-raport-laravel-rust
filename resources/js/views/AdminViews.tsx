import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { api, bukaPdfTabBaru, unduh, unggah } from '../lib/api';
import {
    CrudPage,
    Ikon,
    InputSandi,
    KartuStatistik,
    MenuAksi,
    Modal,
    PanelDatar,
    PesanGalat,
    kelasInput,
    kelasTombol,
    kelasTombolKedua,
    kelasTombolMerah,
    romawi,
    usePopupKonfirmasi,
    useSegarSaatFokus,
    type KolomForm,
} from '../components/ui';
import { HalamanLeger } from './WaliViews';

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

    const [kenaikan, setKenaikan] = useState(false);
    const [daftarTa, setDaftarTa] = useState<Baris[]>([]);
    const [taAsal, setTaAsal] = useState('');
    const [taTujuan, setTaTujuan] = useState('');
    const [hasilKenaikan, setHasilKenaikan] = useState<string | null>(null);

    const muatTa = useCallback(async () => {
        try {
            setDaftarTa(await api.get<Baris[]>('/tahun-ajaran'));
        } catch {
            // pilihan tahun ajaran bersifat pelengkap; abaikan bila gagal
        }
    }, []);

    useEffect(() => {
        void muat();
        void muatTa();
    }, [muat, muatTa]);

    // Hanya data tampilan + daftar pilihan TA; pilihan asal/tujuan pengguna tidak disentuh.
    const segarBeranda = useCallback(() => {
        void muat();
        void muatTa();
    }, [muat, muatTa]);
    useSegarSaatFokus(segarBeranda);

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
            <div className="mb-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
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
                                onClick={() => void unduh('/admin/rapor.xlsx', 'rapor-statistik.xlsx')}
                            >
                                <Ikon.Unduh className="h-4 w-4 shrink-0" /> Export Rapor (Excel)
                            </button>
                        </div>
                    }
                >
                    {statistik.length === 0 || statistik.every((s) => s.jumlah_siswa === 0 && s.rata_nilai === null) ? (
                        <p className="py-8 text-center text-sm text-slate-500">
                            Belum ada data.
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
                                                {s.rata_nilai !== null ? Math.round(s.rata_nilai).toLocaleString('id-ID') : '-'}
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
                            <button className="inline-flex items-center gap-0.5 text-xs font-medium text-blue-600 hover:underline" onClick={onKeAktivitas}>
                                <Ikon.PanahKanan className="h-4 w-4 shrink-0" /> Lihat Semua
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
                                    <span className="block text-xs text-slate-500">{waktuRelatif(a.created_at)}</span>
                                </span>
                            </li>
                        ))}
                        {aktivitas.length === 0 && <li className="text-sm text-slate-500">Belum ada aktivitas tercatat.</li>}
                    </ul>
                </PanelDatar>
            </div>
            <PanelDatar className="mt-5" judul="Kenaikan Kelas Massal">
                <div className="flex justify-end">
                    <button className={kelasTombol} onClick={() => setKenaikan(true)}>
                        <Ikon.Naik className="h-4 w-4 shrink-0" /> Proses Kenaikan Kelas
                    </button>
                </div>
            </PanelDatar>


            {kenaikan && (
                <Modal judul="Kenaikan Kelas Massal" onTutup={() => setKenaikan(false)}>
                    <div className="space-y-3">
                        <label className="block">
                            <span className="mb-1 block text-sm font-medium text-slate-700">Tahun Ajaran Asal</span>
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
                            <span className="mb-1 block text-sm font-medium text-slate-700">Tahun Ajaran Tujuan</span>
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
                            <div className="rounded-md border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">{hasilKenaikan}</div>
                        )}
                        <div className="flex justify-end gap-2">
                            <button className={kelasTombolKedua} onClick={() => setKenaikan(false)}>
                                <Ikon.Tutup className="h-4 w-4 shrink-0" /> Tutup
                            </button>
                            <button
                                className={kelasTombol}
                                disabled={!taAsal || !taTujuan || taAsal === taTujuan || prosesKenaikanBerjalan}
                                onClick={() => void prosesKenaikan()}
                            >
                                <Ikon.Putar className="h-4 w-4 shrink-0" /> {prosesKenaikanBerjalan ? 'Memproses…' : 'Jalankan Proses'}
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

    const muatOpsi = useCallback(async () => {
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
                label: romawi(k.tingkat as number),
            })),
            pengampu: pengampu.map((p) => ({
                nilai: p.id,
                label: `${String(p.guru_nama ?? '-')} — ${String(p.mapel_nama ?? '-')} — Kelas ${String(p.kelas_label ?? '-')} (${String(p.semester)})`,
            })),
        });
    }, []);

    useEffect(() => {
        void muatOpsi();
    }, [muatOpsi, halaman]);

    useSegarSaatFokus(muatOpsi);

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
                                <span className="text-slate-500">-</span>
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
                    !b.is_active
                        ? [
                              {
                                  label: 'Aktifkan',
                                  ikon: <Ikon.Terapkan className="h-3.5 w-3.5" />,
                                  warna: 'hijau' as const,
                                  disabled: sibukAktifkan === b.id,
                                  onClick: async () => {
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
                                  },
                              },
                          ]
                        : []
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
                                <span className="text-slate-500">Tanpa akun</span>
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
                aksiBaris={(b, alat) => [
                    {
                        label: 'Reset Sandi',
                        ikon: <Ikon.KunciSandi className="h-3.5 w-3.5" />,
                        warna: 'abu' as const,
                        onClick: () => setResetGuru(b),
                    },
                    ...(b.akun_aktif !== null && b.akun_aktif !== undefined
                        ? [
                              {
                                  label: b.akun_aktif ? 'Nonaktifkan' : 'Aktifkan',
                                  ikon: b.akun_aktif ? (
                                      <Ikon.Larangan className="h-3.5 w-3.5" />
                                  ) : (
                                      <Ikon.Terapkan className="h-3.5 w-3.5" />
                                  ),
                                  warna: (b.akun_aktif ? 'kuning' : 'hijau') as 'kuning' | 'hijau',
                                  disabled: sibukAkun === b.id,
                                  onClick: async () => {
                                      setSibukAkun(b.id);
                                      try {
                                          await api.post(`/admin/guru/${b.id}/status-akun`, { aktif: !b.akun_aktif });
                                          alat.perbarui(b.id, { akun_aktif: !b.akun_aktif });
                                      } finally {
                                          setSibukAkun(null);
                                      }
                                  },
                              },
                          ]
                        : []),
                ]}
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
                        <Ikon.Berkas className="h-4 w-4 shrink-0" /> Template Excel
                    </button>
                    <button className={kelasTombolKedua} onClick={() => berkasImporSiswa.current?.click()}>
                        <Ikon.Unggah className="h-4 w-4 shrink-0" /> Impor Siswa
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
                        <Ikon.Unduh className="h-4 w-4 shrink-0" /> Ekspor Siswa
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
                    {
                        kunci: 'agama',
                        label: 'Agama',
                        tipe: 'select',
                        opsi: ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu'].map((a) => ({
                            nilai: a,
                            label: a,
                        })),
                    },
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
            { kunci: 'tingkat', label: 'Tingkat', tipe: 'select', opsi: [{ nilai: 10, label: 'X' }, { nilai: 11, label: 'XI' }, { nilai: 12, label: 'XII' }], wajib: true },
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
                        { label: 'Kelas', isi: (b) => romawi(b.tingkat as number) },
                        { label: 'Tahun Ajaran', isi: (b) => String(b.tahun_ajaran_nama ?? '-') },
                        { label: 'Wali Kelas', isi: (b) => String(b.wali_kelas_nama ?? '-') },
                        { label: 'Jumlah Siswa', isi: (b) => String(b.jumlah_siswa ?? 0) },
                    ]}
                    kolomForm={kolomForm}
                    simpan={async (id, data) => (id ? api.put(`/admin/kelas/${id}`, data) : api.post('/admin/kelas', data))}
                    hapus={async (id) => api.del(`/admin/kelas/${id}`)}
                    aksiBaris={(b) => [
                        {
                            label: 'Anggota',
                            ikon: <Ikon.ParaPengguna className="h-3.5 w-3.5" />,
                            warna: 'biru' as const,
                            onClick: () => setAnggota(b),
                        },
                    ]}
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
                    <Ikon.Batal className="h-4 w-4 shrink-0" /> Batal
                </button>
                <button className={kelasTombol} onClick={() => void kirim()} disabled={proses}>
                    <Ikon.KunciSandi className="h-4 w-4 shrink-0" /> Reset Sandi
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
        <Modal judul={`Anggota Kelas ${romawi(kelas.tingkat as number)}`} onTutup={onTutup}>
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
                            {String(s.nama)} <span className="text-slate-500">({String(s.nis)})</span>
                        </span>
                    </label>
                ))}
                {semua.length === 0 && <p className="text-sm text-slate-500">Belum ada data siswa.</p>}
            </div>
            <div className="flex justify-end gap-2">
                <button className={kelasTombolKedua} onClick={onTutup}>
                    <Ikon.Batal className="h-4 w-4 shrink-0" /> Batal
                </button>
                <button
                    className={kelasTombol}
                    disabled={menyimpan}
                    onClick={() => tanya('Simpan Data', 'Simpan anggota kelas ini?', 'Simpan', () => void simpan())}
                >
                    <Ikon.ParaPengguna className="h-4 w-4 shrink-0" /> {menyimpan ? 'Menyimpan…' : 'Simpan Anggota'}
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
        <div>
            <h2 className="mb-4 border-l-4 border-hijau-rdm pl-3 text-xl font-bold text-slate-800">Pengaturan Sekolah</h2>
            <PesanGalat teks={galat} />
            {info && <div className="mb-3 rounded-md border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">{info}</div>}
            <div className="grid gap-3 rounded-md border border-slate-300 bg-white p-5 lg:grid-cols-2">
                {Object.keys(label).map((k) => (
                    <label key={k} className="block">
                        <span className="mb-1 block text-sm font-medium text-slate-700">{label[k]}</span>
                        <input
                            type={k.startsWith('periode_') ? 'date' : 'text'}
                            className={kelasInput}
                            value={data[k] ?? ''}
                            onChange={(e) => setData({ ...data, [k]: e.target.value })}
                        />
                    </label>
                ))}
                <label className="block">
                    <span className="mb-1 block text-sm font-medium text-slate-700">Logo Sekolah</span>
                    {data.logo_sekolah ? (
                        <div className="mb-2 flex items-center gap-3">
                            <img src={data.logo_sekolah} alt="Logo sekolah" className="h-16 w-16 rounded-lg border border-slate-200 object-contain" />
                            <button className={kelasTombolKedua} onClick={() => setData({ ...data, logo_sekolah: '' })}>
                                <Ikon.Sampah className="h-4 w-4 shrink-0" /> Hapus Logo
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
                    <span className="mb-1 block text-sm font-medium text-slate-700">Penerbitan Rapor (izin cetak untuk wali kelas)</span>
                    <select
                        className={kelasInput}
                        value={data.penerbitan_dibuka === '1' ? '1' : '0'}
                        onChange={(e) => setData({ ...data, penerbitan_dibuka: e.target.value })}
                    >
                        <option value="0">Ditutup — wali kelas belum boleh mencetak rapor</option>
                        <option value="1">Dibuka — wali kelas boleh mencetak rapor</option>
                    </select>
                </label>
                <button
                    className={kelasTombol}
                    disabled={menyimpan || !dimuat}
                    onClick={() => tanya('Simpan Data', 'Simpan pengaturan ini?', 'Simpan', () => void simpan())}
                >
                    <Ikon.Simpan className="h-4 w-4 shrink-0" /> {menyimpan ? 'Menyimpan…' : 'Simpan Pengaturan'}
                </button>
            </div>
            {elemen}
        </div>
    );
}

export function AdminBackup() {
    const { tanya, elemen } = usePopupKonfirmasi();
    const [galat, setGalat] = useState<string | null>(null);
    const [info, setInfo] = useState<string | null>(null);
    const [sibukBackup, setSibukBackup] = useState(false);
    const [berkasPulihkan, setBerkasPulihkan] = useState<File | null>(null);

    async function unduhBackup() {
        if (sibukBackup) return;
        setSibukBackup(true);
        setGalat(null);
        setInfo(null);
        try {
            const kini = new Date();
            const pad = (n: number) => String(n).padStart(2, '0');
            const nama = `backup-e-rapor-${kini.getFullYear()}${pad(kini.getMonth() + 1)}${pad(kini.getDate())}-${pad(kini.getHours())}${pad(kini.getMinutes())}.json`;
            await unduh('/admin/backup', nama);
            setInfo('Backup terunduh.');
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal mengunduh backup.');
        } finally {
            setSibukBackup(false);
        }
    }

    async function pulihkanBackup() {
        if (sibukBackup || !berkasPulihkan) return;
        setSibukBackup(true);
        setGalat(null);
        setInfo(null);
        try {
            const hasil = await unggah<{ total_baris: number; pesan: string }>('/admin/backup/pulihkan', berkasPulihkan);
            setBerkasPulihkan(null);
            setInfo(`${hasil.pesan} (${hasil.total_baris} baris dipulihkan.)`);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memulihkan backup.');
        } finally {
            setSibukBackup(false);
        }
    }

    return (
        <div>
            <h2 className="mb-4 border-l-4 border-hijau-rdm pl-3 text-xl font-bold text-slate-800">Backup Data</h2>
            <PesanGalat teks={galat} />
            {info && (
                <div className="mb-3 rounded-md border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
                    {info}
                </div>
            )}
            <p className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
                Berkas backup berisi data penting, simpan di tempat aman.
            </p>
            <div className="grid items-start gap-4 lg:grid-cols-2">
                <PanelDatar judul="Unduh Backup">
                    <button className={kelasTombol} disabled={sibukBackup} onClick={() => void unduhBackup()}>
                        <Ikon.Unduh className="h-4 w-4 shrink-0" /> {sibukBackup ? 'Memproses…' : 'Backup Data'}
                    </button>
                </PanelDatar>
                <PanelDatar judul="Pulihkan Backup">
                    <div className="space-y-3">
                        <label className="block">
                            <span className="mb-1 block text-sm font-medium text-slate-700">Berkas Backup</span>
                            <input
                                type="file"
                                accept=".json,application/json"
                                className={kelasInput}
                                onChange={(e) => setBerkasPulihkan(e.target.files?.[0] ?? null)}
                            />
                        </label>
                        <button
                            className={kelasTombolMerah}
                            disabled={sibukBackup || !berkasPulihkan}
                            onClick={() =>
                                tanya(
                                    'Pulihkan Backup',
                                    'Seluruh data saat ini akan diganti dengan isi berkas backup. Lanjutkan?',
                                    'Pulihkan',
                                    () => void pulihkanBackup(),
                                )
                            }
                        >
                            <Ikon.Unggah className="h-4 w-4 shrink-0" /> Pulihkan Backup
                        </button>
                    </div>
                </PanelDatar>
            </div>
            {elemen}
        </div>
    );
}

export function AdminAudit() {
    const [baris, setBaris] = useState<Baris[]>([]);
    const muat = useCallback(async () => {
        try {
            setBaris(await api.get<Baris[]>('/admin/audit-log'));
        } catch {
            // abaikan: daftar lama tetap tampil bila penyegaran gagal
        }
    }, []);

    useEffect(() => {
        void muat();
    }, [muat]);

    useSegarSaatFokus(muat);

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
                                <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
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

    useSegarSaatFokus(muat);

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
                    <Ikon.Tambah className="h-4 w-4 shrink-0" /> {sibukTambah ? 'Menyimpan…' : 'Tambah Admin'}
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
                                <td className="px-4 py-3 text-slate-500">{i + 1}</td>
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
                                    <MenuAksi
                                        items={[
                                            {
                                                label: 'Detail',
                                                ikon: <Ikon.Mata className="h-3.5 w-3.5" />,
                                                warna: 'biru',
                                                onClick: () => setDetail(a),
                                            },
                                            {
                                                label: 'Reset Sandi',
                                                ikon: <Ikon.KunciSandi className="h-3.5 w-3.5" />,
                                                warna: 'abu',
                                                onClick: () => void resetSandi(a),
                                            },
                                            {
                                                label: a.is_active ? 'Nonaktifkan' : 'Aktifkan',
                                                ikon: a.is_active ? (
                                                    <Ikon.Larangan className="h-3.5 w-3.5" />
                                                ) : (
                                                    <Ikon.Terapkan className="h-3.5 w-3.5" />
                                                ),
                                                warna: 'kuning',
                                                onClick: () => void alihAktif(a),
                                            },
                                            {
                                                label: 'Hapus',
                                                ikon: <Ikon.Sampah className="h-3.5 w-3.5" />,
                                                warna: 'merah',
                                                onClick: () => void hapus(a),
                                            },
                                        ]}
                                    />
                                </td>
                            </tr>
                        ))}
                        {daftar.length === 0 && (
                            <tr>
                                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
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
                            <Ikon.Tutup className="h-4 w-4 shrink-0" /> Tutup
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

    const muat = useCallback(async () => {
        try {
            setDaftar(await api.get<Aktivitas[]>('/admin/aktivitas'));
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat aktivitas.');
        }
    }, []);

    useEffect(() => {
        void muat();
    }, [muat]);

    useSegarSaatFokus(muat);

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
                                <td className="px-4 py-3 text-slate-500">{i + 1}</td>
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
                                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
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
                // KKM per tingkat belum diisi -> tampilkan nilai fallback-nya.
                for (const tingkat of ['10', '11', '12']) {
                    const kunci = `predikat_default_cukup_${tingkat}`;
                    if (!bersih[kunci]) bersih[kunci] = bersih.predikat_default_cukup || '70';
                }
                setData(bersih);
            })
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat pengaturan penilaian.'));
    }, []);

    async function simpan(): Promise<boolean> {
        if (menyimpan) return false;
        setMenyimpan(true);
        setGalat(null);
        try {
            await api.put('/admin/pengaturan', {
                bobot_default_sumatif: data.bobot_default_sumatif || '1',
                bobot_default_sas: data.bobot_default_sas || '1',
                predikat_default_sangat_baik: data.predikat_default_sangat_baik || '90',
                predikat_default_baik: data.predikat_default_baik || '80',
                predikat_default_cukup: data.predikat_default_cukup || '70',
                predikat_default_cukup_10: data.predikat_default_cukup_10 || '70',
                predikat_default_cukup_11: data.predikat_default_cukup_11 || '70',
                predikat_default_cukup_12: data.predikat_default_cukup_12 || '70',
            });
            setInfo('Pengaturan penilaian tersimpan.');
            return true;
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan.');
            return false;
        } finally {
            setMenyimpan(false);
        }
    }

    async function terapkanKkm() {
        if (menyimpan) return;
        if (!(await simpan())) return;
        setMenyimpan(true);
        try {
            const hasil = await api.post<{
                diubah_per_tingkat: Record<string, number>;
                total_pengampu: number;
                total_diubah: number;
            }>('/admin/pengaturan/kkm-terapkan', {});
            const rincian = ['10', '11', '12']
                .map((t) => `kelas ${romawi(t)}: ${hasil.diubah_per_tingkat[t] ?? 0}`)
                .join(', ');
            setInfo(
                `KKM diterapkan: ${hasil.total_diubah} dari ${hasil.total_pengampu} pengampu diubah (${rincian}).`,
            );
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menerapkan KKM.');
        } finally {
            setMenyimpan(false);
        }
    }

    const komponen: [string, string, string][] = [
        ['Sumatif', 'Rerata sumatif per TP', 'bobot_default_sumatif'],
        ['SAS', 'Sumatif Akhir Semester; 0 = tanpa SAS', 'bobot_default_sas'],
        ['Keterampilan', 'Praktik, proyek, unjuk kerja', ''],
        ['Sikap', 'Sangat Baik / Baik / Cukup / Kurang', ''],
    ];

    return (
        <div>
            <h2 className="mb-4 border-l-4 border-hijau-rdm pl-3 text-xl font-bold text-slate-800">Pengaturan Penilaian</h2>
            <PesanGalat teks={galat} />
            {info && <div className="mb-3 rounded-md border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">{info}</div>}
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
                                            className="min-h-10 w-20 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-center shadow-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none"
                                            value={data[kunci] ?? ''}
                                            placeholder="1"
                                            onChange={(e) => setData({ ...data, [kunci]: e.target.value })}
                                        />
                                    ) : (
                                        <span className="text-slate-500">—</span>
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
                        <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
                        <input
                            type="number"
                            className={kelasInput}
                            value={data[kunci] ?? ''}
                            placeholder={kunci.endsWith('sangat_baik') ? '90' : kunci.endsWith('_baik') ? '80' : '70'}
                            onChange={(e) => setData({ ...data, [kunci]: e.target.value })}
                        />
                    </label>
                ))}
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                    {(
                        [
                            ['predikat_default_cukup_10', 'KKM Kelas X'],
                            ['predikat_default_cukup_11', 'KKM Kelas XI'],
                            ['predikat_default_cukup_12', 'KKM Kelas XII'],
                        ] as const
                    ).map(([kunci, label]) => (
                        <label key={kunci} className="block">
                            <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
                            <input
                                type="number"
                                className={kelasInput}
                                value={data[kunci] ?? ''}
                                placeholder="70"
                                onChange={(e) => setData({ ...data, [kunci]: e.target.value })}
                            />
                        </label>
                    ))}
                </div>
                <div className="flex flex-wrap gap-2">
                    <button
                        className={kelasTombol}
                        disabled={menyimpan}
                        onClick={() => tanya('Simpan Data', 'Simpan pengaturan penilaian ini?', 'Simpan', () => void simpan())}
                    >
                        <Ikon.Simpan className="h-4 w-4 shrink-0" /> {menyimpan ? 'Menyimpan…' : 'Simpan Pengaturan Penilaian'}
                    </button>
                    <button
                        className={kelasTombol}
                        disabled={menyimpan}
                        onClick={() =>
                            tanya(
                                'Terapkan KKM',
                                'Terapkan KKM per tingkat ke semua pengampu periode aktif?',
                                'Terapkan',
                                () => void terapkanKkm(),
                            )
                        }
                    >
                        <Ikon.Terapkan className="h-4 w-4 shrink-0" /> Terapkan KKM ke Semua Pengampu
                    </button>
                </div>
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
        return { total: terkait.length, terkirim };
    }

    const [detailKelasId, setDetailKelasId] = useState<number | null>(null);
    const [view, setView] = useState<{ jenis: 'leger'; kelasId: number } | null>(null);

    // Jangan segarkan saat modal buka kunci terbuka agar alasan yang
    // sedang diketik tidak tertimpa.
    const segarPengelolaan = useCallback(() => {
        if (!bukaKunci) void muat();
    }, [muat, bukaKunci]);
    useSegarSaatFokus(segarPengelolaan);

    if (view?.jenis === 'leger') {
        return (
            <HalamanLeger
                pathRekap={`/admin/kelas/${view.kelasId}/rekap`}
                pathPdf={`/admin/kelas/${view.kelasId}/leger.pdf`}
                pathExcel={`/admin/kelas/${view.kelasId}/leger.xlsx`}
                onKembali={() => setView(null)}
            />
        );
    }
    return (
        <div>
            <h2 className="mb-4 border-l-4 border-hijau-rdm pl-3 text-xl font-bold text-slate-800">Pengelolaan Rapor</h2>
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
                                            {romawi(k.tingkat)}
                                        </td>
                                        <td className="px-4 py-3">{k.wali_kelas_nama ?? '—'}</td>
                                        <td className="px-4 py-3">
                                            {siap.total === 0
                                                ? 'Belum ada pengampu'
                                                : `${siap.terkirim}/${siap.total} terkirim`}
                                            {kunci && (
                                                <span className="ml-2 rounded bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">
                                                    Nilai Terkunci
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            <MenuAksi
                                                items={[
                                                    {
                                                        label: 'Detail',
                                                        ikon: <Ikon.Mata className="h-3.5 w-3.5" />,
                                                        warna: 'abu',
                                                        onClick: () => setDetailKelasId(detailBuka ? null : k.id),
                                                    },
                                                    {
                                                        label: 'Leger',
                                                        ikon: <Ikon.Tabel className="h-3.5 w-3.5" />,
                                                        warna: 'biru',
                                                        onClick: () => setView({ jenis: 'leger', kelasId: k.id }),
                                                    },
                                                    {
                                                        label: 'Rapor Massal',
                                                        ikon: <Ikon.Buku className="h-3.5 w-3.5" />,
                                                        warna: 'hijau',
                                                        onClick: () => {
                                                            setGalat(null);
                                                            void bukaPdfTabBaru(
                                                                `/admin/kelas/${k.id}/rapor-massal.pdf`,
                                                                'rapor-massal.pdf',
                                                            ).catch((e) =>
                                                                setGalat(
                                                                    e instanceof Error ? e.message : 'Dokumen tidak dapat dibuka.',
                                                                ),
                                                            );
                                                        },
                                                    },
                                                    ...(kunci
                                                        ? [
                                                              {
                                                                  label: 'Buka Kunci Nilai',
                                                                  ikon: <Ikon.BukaKunci className="h-3.5 w-3.5" />,
                                                                  warna: 'kuning' as const,
                                                                  onClick: () => setBukaKunci(kunci),
                                                              },
                                                          ]
                                                        : []),
                                                ]}
                                            />
                                        </td>
                                    </tr>
                                    {detailBuka && (
                                        <tr className="border-b border-slate-100 bg-slate-50/70">
                                            <td colSpan={5} className="px-4 py-3">
                                                {pengampuKelas.length === 0 ? (
                                                    <span className="text-slate-500">Belum ada pengampu di kelas ini.</span>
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
                                <td className="px-4 py-3 text-slate-500" colSpan={5}>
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
                                <Ikon.Batal className="h-4 w-4 shrink-0" /> Batal
                            </button>
                            <button
                                className={kelasTombol}
                                disabled={!alasanBuka.trim() || proses}
                                onClick={() => void kirimBukaKunci()}
                            >
                                <Ikon.BukaKunci className="h-4 w-4 shrink-0" /> {proses ? 'Memproses…' : 'Buka Kunci'}
                            </button>
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}
