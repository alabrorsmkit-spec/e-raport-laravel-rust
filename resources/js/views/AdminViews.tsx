import { useCallback, useEffect, useRef, useState } from 'react';
import { api, unduh, unggah } from '../lib/api';
import {
    CrudPage,
    Ikon,
    KartuStatistik,
    Modal,
    PesanGalat,
    aksiAbu,
    aksiBiru,
    aksiHijau,
    aksiUbah,
    kelasInput,
    kelasTombol,
    kelasTombolKedua,
    type KolomForm,
} from '../components/ui';

interface Baris {
    id: number;
    [kunci: string]: unknown;
}

function LencanaStatus({ status }: { status: string }) {
    return status === 'terkirim' ? (
        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">Terkirim</span>
    ) : (
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">Belum Upload</span>
    );
}

export function AdminBeranda() {
    const [baris, setBaris] = useState<Baris[]>([]);
    const [galat, setGalat] = useState<string | null>(null);
    const [reopen, setReopen] = useState<Baris | null>(null);
    const [alasan, setAlasan] = useState('');
    const [hitung, setHitung] = useState({ guru: 0, siswa: 0, kelas: 0, mapel: 0 });

    const muat = useCallback(async () => {
        try {
            setBaris(await api.get<Baris[]>('/admin/monitoring'));
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat monitoring.');
        }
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
    }, []);

    useEffect(() => {
        void muat();
    }, [muat]);

    async function kirimReopen() {
        if (!reopen) return;
        try {
            await api.post(`/admin/guru-mapel-kelas/${reopen.id}/reopen`, { alasan });
            setReopen(null);
            setAlasan('');
            await muat();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal membuka kembali.');
        }
    }

    const terkirim = baris.filter((b) => b.status === 'terkirim').length;

    return (
        <div>
            <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
                <KartuStatistik label="Guru" nilai={hitung.guru} warna="bg-sky-500" ikon={<Ikon.Pengguna className="h-11 w-11" />} />
                <KartuStatistik
                    label="Siswa"
                    nilai={hitung.siswa}
                    warna="bg-green-500"
                    ikon={<Ikon.ParaPengguna className="h-11 w-11" />}
                />
                <KartuStatistik label="Kelas" nilai={hitung.kelas} warna="bg-red-500" ikon={<Ikon.Kotak className="h-11 w-11" />} />
                <KartuStatistik
                    label="Mata Pelajaran"
                    nilai={hitung.mapel}
                    warna="bg-amber-500"
                    ikon={<Ikon.Buku className="h-11 w-11" />}
                />
            </div>
            <div className="mb-5 rounded-lg bg-amber-400 px-5 py-4 text-slate-900 shadow">
                <div className="mb-1 font-bold">Selamat datang di aplikasi E-Rapor SMK IT AL-ABROR</div>
                <p className="text-sm leading-relaxed">
                    Aplikasi ini membantu sekolah mengelola penilaian hasil belajar dan menjadi basis data nilai rapor siswa.
                    Pantau pengiriman nilai dari guru pada tabel monitoring di bawah — rapor dapat dicetak wali kelas setelah
                    semua mata pelajaran terkirim.
                </p>
            </div>
            <h2 className="mb-4 border-l-4 border-hijau-rdm pl-3 text-xl font-bold text-slate-800">
                Monitoring Pengiriman Nilai
            </h2>
            <PesanGalat teks={galat} />
            <div className="mb-4 grid grid-cols-3 gap-3">
                {[
                    ['Total Pengampu', baris.length, 'text-slate-800'],
                    ['Terkirim', terkirim, 'text-emerald-600'],
                    ['Belum Upload', baris.length - terkirim, 'text-amber-600'],
                ].map(([label, nilai, warna]) => (
                    <div key={label as string} className="rounded-xl bg-white p-4 shadow-sm">
                        <div className={`text-2xl font-bold ${warna}`}>{nilai}</div>
                        <div className="text-sm text-slate-500">{label}</div>
                    </div>
                ))}
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Guru</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Mata Pelajaran</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Kelas</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Semester</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Status</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>
                        {baris.map((b) => (
                            <tr key={b.id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 hover:bg-blue-50/60 last:border-0">
                                <td className="px-4 py-3">{String(b.guru_nama ?? '-')}</td>
                                <td className="px-4 py-3">{String(b.mapel_nama ?? '-')}</td>
                                <td className="px-4 py-3">{String(b.kelas_label ?? '-')}</td>
                                <td className="px-4 py-2 capitalize">{String(b.semester)}</td>
                                <td className="px-4 py-3">
                                    <LencanaStatus status={String(b.status)} />
                                </td>
                                <td className="px-4 py-3">
                                    {b.status === 'terkirim' && (
                                        <button className={aksiUbah} onClick={() => setReopen(b)}>
                                            <Ikon.PutarUlang className="h-3.5 w-3.5" />
                                            Buka Kembali
                                        </button>
                                    )}
                                </td>
                            </tr>
                        ))}
                        {baris.length === 0 && (
                            <tr>
                                <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                                    Belum ada pengampu.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {reopen && (
                <Modal judul="Buka Kembali Nilai" onTutup={() => setReopen(null)}>
                    <p className="mb-3 text-sm text-slate-600">
                        Nilai {String(reopen.mapel_nama)} oleh {String(reopen.guru_nama)} akan dibuka kembali dan tercatat di
                        audit log.
                    </p>
                    <label className="mb-4 block">
                        <span className="mb-1 block text-sm font-medium text-slate-600">Alasan *</span>
                        <textarea className={kelasInput} rows={3} value={alasan} onChange={(e) => setAlasan(e.target.value)} />
                    </label>
                    <div className="flex justify-end gap-2">
                        <button className={kelasTombolKedua} onClick={() => setReopen(null)}>
                            Batal
                        </button>
                        <button className={kelasTombol} onClick={() => void kirimReopen()}>
                            Buka Kembali
                        </button>
                    </div>
                </Modal>
            )}
        </div>
    );
}

export function HalamanMaster({ halaman }: { halaman: string }) {
    const [opsi, setOpsi] = useState<Record<string, { nilai: number; label: string }[]>>({});
    const [anggota, setAnggota] = useState<Baris | null>(null);
    const [sinyalSiswa, setSinyalSiswa] = useState(0);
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
            const [ta, jurusan, guru, mapel, kelas] = await Promise.all([
                api.get<Baris[]>('/tahun-ajaran').catch(() => []),
                api.get<Baris[]>('/admin/jurusan').catch(() => []),
                api.get<Baris[]>('/admin/guru').catch(() => []),
                api.get<Baris[]>('/admin/mapel').catch(() => []),
                api.get<Baris[]>('/admin/kelas').catch(() => []),
            ]);
            setOpsi({
                ta: ta.map((t) => ({ nilai: t.id, label: String(t.nama) })),
                jurusan: jurusan.map((j) => ({ nilai: j.id, label: String(j.nama) })),
                guru: guru.map((g) => ({ nilai: g.id, label: String(g.nama) })),
                mapel: mapel.map((m) => ({ nilai: m.id, label: String(m.nama) })),
                kelas: kelas.map((k) => ({
                    nilai: k.id,
                    label: `${String(k.tingkat)} ${String(k.jurusan_nama ?? '')} ${String(k.nomor_rombel)}`,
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
                                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700">Aktif</span>
                            ) : (
                                <span className="text-slate-400">-</span>
                            ),
                    },
                ]}
                kolomForm={[{ kunci: 'nama', label: 'Nama (mis. 2026/2027)', wajib: true }]}
                simpan={async (id, data) => {
                    if (id) {
                        // endpoint admin khusus tahun ajaran
                        await api.put(`/admin/tahun-ajaran/${id}`, data);
                    } else {
                        await api.post('/admin/tahun-ajaran', data);
                    }
                }}
                hapus={async (id) => api.del(`/admin/tahun-ajaran/${id}`)}
                aksiBaris={(b, muatUlang) =>
                    !b.is_active ? (
                        <button
                            className={aksiHijau}
                            onClick={async () => {
                                await api.put(`/admin/tahun-ajaran/${b.id}/aktifkan`, {});
                                muatUlang();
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
                    { label: 'Kelompok', isi: (b) => String(b.kelompok ?? '-') },
                    { label: 'Urutan Rapor', isi: (b) => String(b.urutan_rapor ?? '-') },
                ]}
                kolomForm={[
                    { kunci: 'nama', label: 'Nama Mapel', wajib: true },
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
                    { kunci: 'urutan_rapor', label: 'Urutan di Rapor', tipe: 'number' },
                ]}
                simpan={async (id, data) => (id ? api.put(`/admin/mapel/${id}`, data) : api.post('/admin/mapel', data))}
                hapus={async (id) => api.del(`/admin/mapel/${id}`)}
            />
        );
    }

    if (halaman === 'guru') {
        return (
            <CrudPage<Baris>
                judul="Data Guru"
                muat={() => api.get<Baris[]>('/admin/guru')}
                kolom={[
                    { label: 'Nama', isi: (b) => String(b.nama) },
                    { label: 'NIK (username & sandi awal)', isi: (b) => String(b.nik) },
                    { label: 'NIP', isi: (b) => String(b.nip ?? '-') },
                ]}
                kolomForm={[
                    { kunci: 'nama', label: 'Nama Guru', wajib: true },
                    { kunci: 'nik', label: 'NIK', wajib: true },
                    { kunci: 'nip', label: 'NIP (opsional)' },
                ]}
                simpan={async (id, data) => (id ? api.put(`/admin/guru/${id}`, data) : api.post('/admin/guru', data))}
                hapus={async (id) => api.del(`/admin/guru/${id}`)}
                aksiBaris={(b) => (
                    <button
                        className={aksiAbu}
                        onClick={async () => {
                            if (window.confirm(`Atur ulang kata sandi ${String(b.nama)} ke NIK-nya?`)) {
                                await api.post(`/admin/guru/${b.id}/reset-password`, {});
                                window.alert('Kata sandi diatur ulang ke NIK.');
                            }
                        }}
                    >
                        <Ikon.PutarUlang className="h-3.5 w-3.5" />
                        Reset Sandi
                    </button>
                )}
            />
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
                    { kunci: 'agama', label: 'Agama' },
                    { kunci: 'alamat', label: 'Alamat', tipe: 'textarea' },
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
            { kunci: 'nomor_rombel', label: 'Nomor Rombel', wajib: true },
            { kunci: 'kurikulum', label: 'Kurikulum' },
            { kunci: 'wali_kelas_id', label: 'Wali Kelas', tipe: 'select', opsi: opsi.guru ?? [] },
        ];
        return (
            <>
                <CrudPage<Baris>
                    judul="Data Kelas"
                    muat={() => api.get<Baris[]>('/admin/kelas')}
                    kolom={[
                        { label: 'Kelas', isi: (b) => `${String(b.tingkat)} ${String(b.jurusan_nama ?? '')} ${String(b.nomor_rombel)}` },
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
                {anggota && <ModalAnggota kelas={anggota} onTutup={() => setAnggota(null)} />}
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

function ModalAnggota({ kelas, onTutup }: { kelas: Baris; onTutup: () => void }) {
    const [semua, setSemua] = useState<Baris[]>([]);
    const [terpilih, setTerpilih] = useState<Set<number>>(new Set());
    const [galat, setGalat] = useState<string | null>(null);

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
        try {
            await api.put(`/admin/kelas/${kelas.id}/siswa`, { siswa_ids: [...terpilih] });
            onTutup();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan anggota.');
        }
    }

    return (
        <Modal judul={`Anggota Kelas ${String(kelas.tingkat)} ${String(kelas.nomor_rombel)}`} onTutup={onTutup}>
            <PesanGalat teks={galat} />
            <div className="mb-4 max-h-72 space-y-1 overflow-y-auto">
                {semua.map((s) => (
                    <label key={s.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50">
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
                <button className={kelasTombol} onClick={() => void simpan()}>
                    Simpan Anggota
                </button>
            </div>
        </Modal>
    );
}

export function AdminPengaturan() {
    const [data, setData] = useState<Record<string, string>>({});
    const [galat, setGalat] = useState<string | null>(null);
    const [info, setInfo] = useState<string | null>(null);

    useEffect(() => {
        api.get<Record<string, string | null>>('/admin/pengaturan')
            .then((p) => {
                const bersih: Record<string, string> = {};
                for (const [k, v] of Object.entries(p)) bersih[k] = v ?? '';
                setData(bersih);
            })
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat pengaturan.'));
    }, []);

    async function simpan() {
        try {
            await api.put('/admin/pengaturan', data);
            setInfo('Pengaturan tersimpan.');
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan.');
        }
    }

    const label: Record<string, string> = {
        nama_sekolah: 'Nama Sekolah',
        alamat_sekolah: 'Alamat Sekolah',
        nama_kepala_sekolah: 'Nama Kepala Sekolah',
        nip_kepala_sekolah: 'NIP Kepala Sekolah',
        tempat_rapor: 'Tempat Rapor',
        tanggal_rapor: 'Tanggal Rapor',
    };

    return (
        <div className="max-w-xl">
            <h2 className="mb-4 text-lg font-semibold text-slate-800">Pengaturan Sekolah</h2>
            <PesanGalat teks={galat} />
            {info && <div className="mb-3 rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-700">{info}</div>}
            <div className="space-y-3 rounded-xl bg-white p-5 shadow-sm">
                {Object.keys(label).map((k) => (
                    <label key={k} className="block">
                        <span className="mb-1 block text-sm font-medium text-slate-600">{label[k]}</span>
                        <input
                            className={kelasInput}
                            value={data[k] ?? ''}
                            onChange={(e) => setData({ ...data, [k]: e.target.value })}
                        />
                    </label>
                ))}
                <button className={kelasTombol} onClick={() => void simpan()}>
                    Simpan Pengaturan
                </button>
            </div>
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
            <h2 className="mb-4 text-lg font-semibold text-slate-800">Audit Log</h2>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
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
                            <tr key={b.id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 hover:bg-blue-50/60 last:border-0">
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
