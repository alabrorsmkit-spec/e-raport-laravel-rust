import { useCallback, useEffect, useRef, useState } from 'react';
import { ambilBlob, api, formatNilai, unduh } from '../lib/api';
import { Ikon, MenuAksi, Modal, PanelDatar, PesanGalat, kelasInput, kelasTombol, kelasTombolKedua, labelKelasPendek, usePopupKonfirmasi, useSegarSaatFokus } from '../components/ui';

interface SiswaWali {
    siswa_id: number;
    nis: string;
    nisn: string | null;
    nama: string;
    jenis_kelamin: string | null;
    tempat_lahir: string | null;
    tanggal_lahir: string | null;
    agama?: string | null;
    alamat?: string | null;
    nama_ayah?: string | null;
    pekerjaan_ayah?: string | null;
    nama_ibu?: string | null;
    pekerjaan_ibu?: string | null;
    nama_wali?: string | null;
    pekerjaan_wali?: string | null;
    telepon_ortu?: string | null;
    status_dalam_keluarga?: string | null;
    anak_ke?: number | null;
    sekolah_asal?: string | null;
    diterima_kelas?: string | null;
    diterima_tanggal?: string | null;
    alamat_ortu?: string | null;
    alamat_wali?: string | null;
}

interface BarisCatatan {
    siswa_id: number;
    nisn: string | null;
    nama: string;
    jenis_kelamin: string | null;
    catatan_plain: string | null;
}

interface BarisKokurikuler {
    siswa_id: number;
    nisn: string | null;
    nama: string;
    jenis_kelamin: string | null;
    deskripsi_plain: string | null;
}

interface ItemPrestasi {
    id: number;
    nama_prestasi: string;
    tingkat: string | null;
    keterangan: string | null;
}

interface BarisPrestasi {
    siswa_id: number;
    nisn: string | null;
    nama: string;
    jenis_kelamin: string | null;
    items: ItemPrestasi[];
}

const BULAN = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

function formatTanggal(iso: string | null): string {
    if (!iso) return '-';
    const [y, m, d] = iso.split('-').map(Number);
    if (!y || !m || !d || m < 1 || m > 12) return iso;
    return `${d} ${BULAN[m - 1]} ${y}`;
}

function ttlSiswa(s: SiswaWali): string {
    const tempat = s.tempat_lahir ?? '-';
    return s.tanggal_lahir ? `${tempat}, ${formatTanggal(s.tanggal_lahir)}` : tempat;
}

const gayaTh = 'px-3 py-3 text-left text-xs font-semibold tracking-wider text-slate-600 uppercase';
function KepalaTabel({ kolom }: { kolom: string[] }) {
    return (
        <thead>
            <tr className="border-b border-slate-200 bg-slate-100">
                {kolom.map((k) => (
                    <th key={k} className={gayaTh}>{k}</th>
                ))}
            </tr>
        </thead>
    );
}

function PillStatus({ terkirim }: { terkirim: boolean }) {
    return terkirim ? (
        <span className="rounded bg-emerald-600 px-2.5 py-0.5 text-xs font-semibold text-white">Terkirim</span>
    ) : (
        <span className="rounded bg-red-600 px-2.5 py-0.5 text-xs font-semibold text-white">Belum</span>
    );
}

// ---------- Dashboard wali kelas ala RDM ----------

export function WaliBeranda({ onBuka }: { onBuka: (kelasId: number, label: string) => void }) {
    const [kelas, setKelas] = useState<KelasSaya[]>([]);
    const [monitoring, setMonitoring] = useState<Record<number, Monitoring | null>>({});
    const [galat, setGalat] = useState<string | null>(null);

    const muat = useCallback(() => {
        api.get<KelasSaya[]>('/wali-kelas/kelas-saya')
            .then(async (daftar) => {
                setKelas(daftar);
                const hasil: Record<number, Monitoring | null> = {};
                for (const k of daftar) {
                    try {
                        hasil[k.id] = await api.get<Monitoring>(`/wali-kelas/kelas/${k.id}/monitoring`);
                    } catch {
                        hasil[k.id] = null;
                    }
                }
                setMonitoring(hasil);
            })
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat kelas.'));
    }, []);

    useEffect(muat, [muat]);
    useSegarSaatFokus(muat);

    return (
        <div className="space-y-4">
            <PesanGalat teks={galat} />
            {kelas.length === 0 && !galat && (
                <div className="rounded-md border border-slate-300 bg-white p-4">
                    <p className="text-sm text-slate-600">Anda belum tercatat sebagai wali kelas pada tahun ajaran ini.</p>
                </div>
            )}
            {kelas.map((k) => (
                <div key={k.id} className="grid items-start gap-4 lg:grid-cols-[300px_1fr]">
                    <PanelDatar judul="Wali Kelas">
                        <dl className="space-y-2 text-sm">
                            <div className="flex justify-between gap-3">
                                <dt className="text-slate-500">Kelas</dt>
                                <dd className="font-semibold">{labelKelasPendek(k.label)}</dd>
                            </div>
                            <div className="flex justify-between gap-3">
                                <dt className="text-slate-500">Jumlah Siswa</dt>
                                <dd className="font-semibold">{k.jumlah_siswa}</dd>
                            </div>
                            <div className="flex justify-between gap-3">
                                <dt className="text-slate-500">Mapel Terkirim</dt>
                                <dd className="font-semibold">{k.mapel_terkirim} dari {k.total_mapel}</dd>
                            </div>
                            <div className="flex justify-between gap-3">
                                <dt className="text-slate-500">Penerbitan Rapor</dt>
                                <dd className="font-semibold">{k.penerbitan_dibuka ? 'Dibuka' : 'Belum dibuka'}</dd>
                            </div>
                        </dl>
                        <button className={`${kelasTombol} mt-4 w-full`} onClick={() => onBuka(k.id, k.label)}>
                            <Ikon.Pengaturan className="h-4 w-4 shrink-0" /> Kelola Kelas
                        </button>
                    </PanelDatar>
                    <PanelDatar judul="Kelas Anda">
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <KepalaTabel kolom={['Kelas', 'Mapel', 'Guru', 'Status Nilai']} />
                                <tbody>
                                    {(monitoring[k.id]?.pengampu ?? []).map((p) => (
                                        <tr key={p.id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 last:border-0">
                                            <td className="px-3 py-2">{labelKelasPendek(k.label)}</td>
                                            <td className="px-3 py-2">{p.mapel_nama ?? '-'}</td>
                                            <td className="px-3 py-2">{p.guru_nama ?? '-'}</td>
                                            <td className="px-3 py-2"><PillStatus terkirim={p.status === 'terkirim'} /></td>
                                        </tr>
                                    ))}
                                    {(monitoring[k.id]?.pengampu ?? []).length === 0 && (
                                        <tr>
                                            <td className="px-3 py-3 text-slate-500" colSpan={4}>Belum ada pengampu.</td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </PanelDatar>
                </div>
            ))}
        </div>
    );
}

// ---------- Kerangka halaman wali ----------

export function WaliKelas({ kelasId, halaman }: { kelasId: number; label: string; halaman: string }) {
    return (
        <div>
            {halaman === 'data-siswa' && <TabDataSiswaWali kelasId={kelasId} />}
            {halaman === 'absen' && <TabAbsenWali kelasId={kelasId} />}
            {halaman === 'catatan' && <TabCatatanWali kelasId={kelasId} />}
            {halaman === 'prestasi' && <TabPrestasiWali kelasId={kelasId} />}
            {halaman === 'status-nilai' && <TabStatusNilai kelasId={kelasId} />}
            {halaman === 'kokurikuler' && <TabKokurikulerWali kelasId={kelasId} />}
            {halaman === 'rapor' && <TabRaporSiswa kelasId={kelasId} />}
        </div>
    );
}

function PesanSukses({ pesan }: { pesan: string | null }) {
    if (!pesan) return null;
    return <div className="mb-3 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{pesan}</div>;
}

// ---------- Data Siswa ----------

function TabDataSiswaWali({ kelasId }: { kelasId: number }) {
    const [baris, setBaris] = useState<SiswaWali[]>([]);
    const [cari, setCari] = useState('');
    const [galat, setGalat] = useState<string | null>(null);
    const [sukses, setSukses] = useState<string | null>(null);
    const [diedit, setDiedit] = useState<SiswaWali | null>(null);

    const muat = useCallback(() => {
        api.get<{ siswa: SiswaWali[] }>(`/wali-kelas/kelas/${kelasId}/siswa`)
            .then((d) => setBaris(d.siswa))
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat data siswa.'));
    }, [kelasId]);

    useEffect(muat, [muat]);
    useSegarSaatFokus(muat);

    const tampil = baris.filter(
        (s) => s.nama.toLowerCase().includes(cari.toLowerCase()) || (s.nisn ?? '').includes(cari),
    );

    return (
        <PanelDatar
            judul="Data Siswa"
            kanan={
                <input
                    className={`${kelasInput} w-56`}
                    placeholder="Cari nama / NISN…"
                    value={cari}
                    onChange={(e) => setCari(e.target.value)}
                />
            }
        >
            <PesanGalat teks={galat} />
            <PesanSukses pesan={sukses} />
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <KepalaTabel kolom={['#', 'NISN', 'Nama', 'L/P', 'TTL', 'Aksi']} />
                    <tbody>
                        {tampil.map((s, i) => (
                            <tr key={s.siswa_id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 last:border-0">
                                <td className="px-3 py-2">{i + 1}</td>
                                <td className="px-3 py-2">{s.nisn ?? '-'}</td>
                                <td className="px-3 py-2 font-medium">{s.nama}</td>
                                <td className="px-3 py-2">{s.jenis_kelamin ?? '-'}</td>
                                <td className="px-3 py-2">{ttlSiswa(s)}</td>
                                <td className="px-3 py-2">
                                    <MenuAksi
                                        items={[
                                            {
                                                label: 'Edit',
                                                warna: 'kuning',
                                                ikon: <Ikon.Pensil className="h-3.5 w-3.5" />,
                                                onClick: () => {
                                                    setSukses(null);
                                                    setDiedit(s);
                                                },
                                            },
                                        ]}
                                    />
                                </td>
                            </tr>
                        ))}
                        {tampil.length === 0 && (
                            <tr>
                                <td className="px-3 py-3 text-slate-500" colSpan={6}>Tidak ada siswa.</td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
            {diedit && (
                <FormEditSiswaWali
                    kelasId={kelasId}
                    siswa={diedit}
                    onTutup={() => setDiedit(null)}
                    onTersimpan={(baru) => {
                        setBaris((lama) =>
                            lama
                                .map((s) => (s.siswa_id === baru.siswa_id ? baru : s))
                                .sort((a, b) => a.nama.localeCompare(b.nama)),
                        );
                        setDiedit(null);
                        setSukses(`Data ${baru.nama} tersimpan.`);
                    }}
                />
            )}
        </PanelDatar>
    );
}

const OPSI_AGAMA = ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu'];
const OPSI_STATUS_KELUARGA = ['Anak Kandung', 'Anak Tiri', 'Anak Angkat', 'Anak Asuh'];
const OPSI_PEKERJAAN = [
    'Tidak Bekerja', 'Pensiunan', 'PNS', 'TNI', 'Polri', 'Pegawai Swasta',
    'Wiraswasta', 'Petani', 'Peternak', 'Nelayan', 'Buruh (Tani/Pabrik/Bangunan)',
    'Guru', 'Dokter', 'Lainnya',
];
const OPSI_DITERIMA_KELAS = ['X', 'XI', 'XII'];

interface KolomEditSiswa {
    kunci: string;
    label: string;
    tipe?: 'select' | 'date' | 'number' | 'textarea';
    opsi?: { nilai: string; label: string }[];
    wajib?: boolean;
}

const opsiDari = (daftar: string[]) => daftar.map((o) => ({ nilai: o, label: o }));

const KOLOM_EDIT_SISWA: KolomEditSiswa[] = [
    { kunci: 'nis', label: 'NIS', wajib: true },
    { kunci: 'sekolah_asal', label: 'Sekolah Asal' },
    { kunci: 'nisn', label: 'NISN' },
    { kunci: 'diterima_tanggal', label: 'Tanggal Diterima', tipe: 'date' },
    { kunci: 'nama', label: 'Nama', wajib: true },
    { kunci: 'diterima_kelas', label: 'Terima di Kelas', tipe: 'select', opsi: opsiDari(OPSI_DITERIMA_KELAS) },
    {
        kunci: 'jenis_kelamin',
        label: 'Jenis Kelamin',
        tipe: 'select',
        opsi: [
            { nilai: 'L', label: 'Laki-laki' },
            { nilai: 'P', label: 'Perempuan' },
        ],
    },
    { kunci: 'nama_ayah', label: 'Nama Ayah' },
    { kunci: 'tempat_lahir', label: 'Tempat Lahir' },
    { kunci: 'nama_ibu', label: 'Nama Ibu' },
    { kunci: 'tanggal_lahir', label: 'Tanggal Lahir', tipe: 'date' },
    { kunci: 'pekerjaan_ayah', label: 'Pekerjaan Ayah', tipe: 'select', opsi: opsiDari(OPSI_PEKERJAAN) },
    { kunci: 'agama', label: 'Agama', tipe: 'select', opsi: opsiDari(OPSI_AGAMA) },
    { kunci: 'pekerjaan_ibu', label: 'Pekerjaan Ibu', tipe: 'select', opsi: opsiDari(OPSI_PEKERJAAN) },
    { kunci: 'status_dalam_keluarga', label: 'Status Keluarga', tipe: 'select', opsi: opsiDari(OPSI_STATUS_KELUARGA) },
    { kunci: 'alamat_ortu', label: 'Alamat Orang Tua', tipe: 'textarea' },
    { kunci: 'anak_ke', label: 'Anak Ke', tipe: 'number' },
    { kunci: 'nama_wali', label: 'Nama Wali' },
    { kunci: 'telepon_ortu', label: 'Telepon Orang Tua/Wali' },
    { kunci: 'pekerjaan_wali', label: 'Pekerjaan Wali', tipe: 'select', opsi: opsiDari(OPSI_PEKERJAAN) },
    { kunci: 'alamat', label: 'Alamat Siswa', tipe: 'textarea' },
    { kunci: 'alamat_wali', label: 'Alamat Wali', tipe: 'textarea' },
];

function FormEditSiswaWali({
    kelasId,
    siswa,
    onTutup,
    onTersimpan,
}: {
    kelasId: number;
    siswa: SiswaWali;
    onTutup: () => void;
    onTersimpan: (baru: SiswaWali) => void;
}) {
    const [data, setData] = useState<Record<string, string>>(() => {
        const awal: Record<string, string> = {};
        for (const k of KOLOM_EDIT_SISWA) {
            const nilai = (siswa as unknown as Record<string, unknown>)[k.kunci];
            awal[k.kunci] = nilai === null || nilai === undefined ? '' : String(nilai);
        }
        return awal;
    });
    const [galat, setGalat] = useState<string | null>(null);
    const [menyimpan, setMenyimpan] = useState(false);
    const { tanya, elemen } = usePopupKonfirmasi();

    const simpan = async () => {
        if (menyimpan) return;
        setMenyimpan(true);
        setGalat(null);
        const kirim: Record<string, string | number | null> = {};
        for (const k of KOLOM_EDIT_SISWA) {
            const nilai = data[k.kunci].trim();
            kirim[k.kunci] =
                k.tipe === 'number' ? (nilai === '' ? null : Number(nilai)) : nilai === '' ? null : nilai;
        }
        try {
            const hasil = await api.put<{ siswa: SiswaWali }>(
                `/wali-kelas/kelas/${kelasId}/siswa/${siswa.siswa_id}`,
                kirim,
            );
            onTersimpan(hasil.siswa);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan data siswa.');
            setMenyimpan(false);
        }
    };

    return (
        <Modal judul="Edit Siswa" onTutup={onTutup} lebar="max-w-4xl">
            <PesanGalat teks={galat} />
            <div className="grid gap-x-8 gap-y-3 lg:grid-cols-2">
                {KOLOM_EDIT_SISWA.map((k) => (
                    <label key={k.kunci} className="grid grid-cols-[7.5rem_1fr] items-center gap-3 sm:grid-cols-[10rem_1fr]">
                        <span className="text-sm font-medium text-slate-700">
                            {k.label}
                            {k.wajib ? ' *' : ''}
                        </span>
                        {k.tipe === 'select' ? (
                            <select
                                className={kelasInput}
                                value={data[k.kunci]}
                                onChange={(e) => setData({ ...data, [k.kunci]: e.target.value })}
                            >
                                <option value="">— pilih —</option>
                                {data[k.kunci] && !(k.opsi ?? []).some((o) => o.nilai === data[k.kunci]) ? (
                                    <option value={data[k.kunci]}>{data[k.kunci]}</option>
                                ) : null}
                                {(k.opsi ?? []).map((o) => (
                                    <option key={o.nilai} value={o.nilai}>
                                        {o.label}
                                    </option>
                                ))}
                            </select>
                        ) : k.tipe === 'textarea' ? (
                            <textarea
                                className={kelasInput}
                                rows={2}
                                value={data[k.kunci]}
                                onChange={(e) => setData({ ...data, [k.kunci]: e.target.value })}
                            />
                        ) : (
                            <input
                                className={kelasInput}
                                type={k.tipe === 'number' ? 'number' : k.tipe === 'date' ? 'date' : 'text'}
                                min={k.tipe === 'number' ? 1 : undefined}
                                value={data[k.kunci]}
                                onChange={(e) => setData({ ...data, [k.kunci]: e.target.value })}
                            />
                        )}
                    </label>
                ))}
            </div>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
                <button className={kelasTombolKedua} onClick={onTutup} disabled={menyimpan}>
                    <Ikon.Batal className="h-4 w-4 shrink-0" /> Batal
                </button>
                <button
                    className={kelasTombol}
                    disabled={menyimpan}
                    onClick={() =>
                        tanya('Simpan Data Siswa', `Simpan perubahan data ${siswa.nama}?`, 'Simpan', () => void simpan())
                    }
                >
                    <Ikon.Simpan className="h-4 w-4 shrink-0" /> Simpan
                </button>
            </div>
            {elemen}
        </Modal>
    );
}

// ---------- Absen Siswa (inline) ----------

function TabAbsenWali({ kelasId }: { kelasId: number }) {
    const [baris, setBaris] = useState<BarisKehadiran[]>([]);
    const [awal, setAwal] = useState<Record<number, { sakit: number; izin: number; alpa: number }>>({});
    const [info, setInfo] = useState<Record<number, SiswaWali>>({});
    const [galat, setGalat] = useState<string | null>(null);
    const [sukses, setSukses] = useState<string | null>(null);
    const [menyimpan, setMenyimpan] = useState(false);
    const { tanya, elemen } = usePopupKonfirmasi();

    // Penyegaran fokus dilewati bila ada ketikan belum tersimpan.
    const kotorRef = useRef(false);
    kotorRef.current =
        menyimpan ||
        baris.some((b) => {
            const a = awal[b.siswa_id];
            return !a || a.sakit !== b.sakit || a.izin !== b.izin || a.alpa !== b.alpa;
        });

    const muat = useCallback(() => {
        if (kotorRef.current) return;
        api.get<{ siswa: BarisKehadiran[] }>(`/wali-kelas/kelas/${kelasId}/kehadiran`)
            .then((d) => {
                setBaris(d.siswa);
                setAwal(
                    Object.fromEntries(d.siswa.map((s) => [s.siswa_id, { sakit: s.sakit, izin: s.izin, alpa: s.alpa }])),
                );
            })
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat absensi.'));
        api.get<{ siswa: SiswaWali[] }>(`/wali-kelas/kelas/${kelasId}/siswa`)
            .then((d) => setInfo(Object.fromEntries(d.siswa.map((s) => [s.siswa_id, s]))))
            .catch(() => undefined);
    }, [kelasId]);

    useEffect(muat, [muat]);
    useSegarSaatFokus(muat);

    const ubah = (id: number, kolom: 'sakit' | 'izin' | 'alpa', nilai: number) =>
        setBaris((lama) => lama.map((b) => (b.siswa_id === id ? { ...b, [kolom]: nilai } : b)));

    const simpan = async () => {
        setMenyimpan(true);
        setGalat(null);
        setSukses(null);
        // Hanya baris yang berubah yang dikirim, dan semuanya paralel —
        // sebelumnya seluruh kelas dikirim satu per satu secara berurutan.
        const berubah = baris.filter((b) => {
            const a = awal[b.siswa_id];
            return !a || a.sakit !== b.sakit || a.izin !== b.izin || a.alpa !== b.alpa;
        });
        const hasil = await Promise.allSettled(
            berubah.map((b) =>
                api.put(`/wali-kelas/kelas/${kelasId}/kehadiran/${b.siswa_id}`, {
                    sakit: b.sakit,
                    izin: b.izin,
                    alpa: b.alpa,
                }),
            ),
        );
        const terkirim: BarisKehadiran[] = [];
        let gagal = 0;
        hasil.forEach((r, i) => {
            if (r.status === 'fulfilled') terkirim.push(berubah[i]);
            else gagal += 1;
        });
        if (terkirim.length > 0) {
            setAwal((lama) => {
                const salinan = { ...lama };
                for (const b of terkirim) salinan[b.siswa_id] = { sakit: b.sakit, izin: b.izin, alpa: b.alpa };
                return salinan;
            });
        }
        if (gagal > 0) {
            setGalat(`${gagal} dari ${berubah.length} baris gagal disimpan. Klik Simpan lagi untuk mengulang yang gagal.`);
        } else {
            setSukses(berubah.length > 0 ? 'Absensi tersimpan.' : 'Tidak ada perubahan untuk disimpan.');
        }
        setMenyimpan(false);
    };

    return (
        <PanelDatar
            judul="Data Absen Siswa"
            kanan={
                <button
                    className={kelasTombol}
                    onClick={() => tanya('Simpan Data', 'Simpan data absen siswa ini?', 'Simpan', () => void simpan())}
                    disabled={menyimpan}
                >
                    <Ikon.Simpan className="h-4 w-4 shrink-0" /> {menyimpan ? 'Menyimpan…' : 'Simpan'}
                </button>
            }
        >
            <PesanGalat teks={galat} />
            <PesanSukses pesan={sukses} />
            <table className="w-full text-sm">
                <KepalaTabel kolom={['No', 'NISN', 'Nama', 'L/P', 'Sakit', 'Ijin', 'Alpa']} />
                <tbody>
                    {baris.map((b, i) => (
                        <tr key={b.siswa_id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 last:border-0">
                            <td className="px-3 py-2">{i + 1}</td>
                            <td className="px-3 py-2">{info[b.siswa_id]?.nisn ?? '-'}</td>
                            <td className="px-3 py-2 font-medium">{b.nama}</td>
                            <td className="px-3 py-2">{info[b.siswa_id]?.jenis_kelamin ?? '-'}</td>
                            {(['sakit', 'izin', 'alpa'] as const).map((kolom) => (
                                <td key={kolom} className="px-3 py-2">
                                    <input
                                        type="number"
                                        min={0}
                                        className={`${kelasInput} w-20`}
                                        value={b[kolom]}
                                        onChange={(e) => ubah(b.siswa_id, kolom, Math.max(0, Number(e.target.value) || 0))}
                                    />
                                </td>
                            ))}
                        </tr>
                    ))}
                    {baris.length === 0 && (
                        <tr>
                            <td className="px-3 py-3 text-slate-500" colSpan={7}>Tidak ada siswa.</td>
                        </tr>
                    )}
                </tbody>
            </table>
            {elemen}
        </PanelDatar>
    );
}

// ---------- Catatan Wali Kelas (inline) ----------

function TabCatatanWali({ kelasId }: { kelasId: number }) {
    const [baris, setBaris] = useState<BarisCatatan[]>([]);
    const [edit, setEdit] = useState<Record<number, string>>({});
    const [awal, setAwal] = useState<Record<number, string>>({});
    const [galat, setGalat] = useState<string | null>(null);
    const [sukses, setSukses] = useState<string | null>(null);
    const [menyimpan, setMenyimpan] = useState(false);
    const { tanya, elemen } = usePopupKonfirmasi();

    const kotorRef = useRef(false);
    kotorRef.current = menyimpan || baris.some((b) => (edit[b.siswa_id] ?? '') !== (awal[b.siswa_id] ?? ''));

    const muat = useCallback(() => {
        if (kotorRef.current) return;
        api.get<{ siswa: BarisCatatan[] }>(`/wali-kelas/kelas/${kelasId}/catatan`)
            .then((d) => {
                setBaris(d.siswa);
                const peta = Object.fromEntries(d.siswa.map((s) => [s.siswa_id, s.catatan_plain ?? '']));
                setEdit(peta);
                setAwal(peta);
            })
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat catatan.'));
    }, [kelasId]);

    useEffect(muat, [muat]);
    useSegarSaatFokus(muat);

    const simpan = async () => {
        setMenyimpan(true);
        setGalat(null);
        setSukses(null);
        // Hanya catatan yang berubah yang dikirim, dan semuanya paralel —
        // sebelumnya seluruh kelas dikirim satu per satu secara berurutan.
        const berubah = baris.filter((b) => (edit[b.siswa_id] ?? '') !== (awal[b.siswa_id] ?? ''));
        const hasil = await Promise.allSettled(
            berubah.map((b) =>
                api.put(`/wali-kelas/kelas/${kelasId}/catatan/${b.siswa_id}`, {
                    catatan_html: edit[b.siswa_id] ?? '',
                }),
            ),
        );
        const terkirim: BarisCatatan[] = [];
        let gagal = 0;
        hasil.forEach((r, i) => {
            if (r.status === 'fulfilled') terkirim.push(berubah[i]);
            else gagal += 1;
        });
        if (terkirim.length > 0) {
            setAwal((lama) => {
                const salinan = { ...lama };
                for (const b of terkirim) salinan[b.siswa_id] = edit[b.siswa_id] ?? '';
                return salinan;
            });
            setBaris((lama) =>
                lama.map((b) =>
                    terkirim.some((t) => t.siswa_id === b.siswa_id)
                        ? { ...b, catatan_plain: edit[b.siswa_id] ?? '' }
                        : b,
                ),
            );
        }
        if (gagal > 0) {
            setGalat(`${gagal} dari ${berubah.length} baris gagal disimpan. Klik Simpan lagi untuk mengulang yang gagal.`);
        } else {
            setSukses(berubah.length > 0 ? 'Catatan tersimpan.' : 'Tidak ada perubahan untuk disimpan.');
        }
        setMenyimpan(false);
    };

    return (
        <PanelDatar
            judul="Catatan Wali Kelas"
            kanan={
                <button
                    className={kelasTombol}
                    onClick={() => tanya('Simpan Data', 'Simpan catatan wali kelas ini?', 'Simpan', () => void simpan())}
                    disabled={menyimpan}
                >
                    <Ikon.Simpan className="h-4 w-4 shrink-0" /> {menyimpan ? 'Menyimpan…' : 'Simpan'}
                </button>
            }
        >
            <PesanGalat teks={galat} />
            <PesanSukses pesan={sukses} />
            <table className="w-full text-sm">
                <KepalaTabel kolom={['No', 'NISN', 'Nama', 'L/P', 'Catatan']} />
                <tbody>
                    {baris.map((b, i) => (
                        <tr key={b.siswa_id} className="border-b border-slate-100 align-top odd:bg-white even:bg-slate-50 last:border-0">
                            <td className="px-3 py-2">{i + 1}</td>
                            <td className="px-3 py-2">{b.nisn ?? '-'}</td>
                            <td className="px-3 py-2 font-medium">{b.nama}</td>
                            <td className="px-3 py-2">{b.jenis_kelamin ?? '-'}</td>
                            <td className="px-3 py-2">
                                <textarea
                                    className={`${kelasInput} w-full`}
                                    rows={3}
                                    value={edit[b.siswa_id] ?? ''}
                                    onChange={(e) => setEdit((lama) => ({ ...lama, [b.siswa_id]: e.target.value }))}
                                    />
                            </td>
                        </tr>
                    ))}
                    {baris.length === 0 && (
                        <tr>
                            <td className="px-3 py-3 text-slate-500" colSpan={5}>Tidak ada siswa.</td>
                        </tr>
                    )}
                </tbody>
            </table>
            {elemen}
        </PanelDatar>
    );
}

// ---------- Prestasi ----------

const TINGKAT_PRESTASI = ['Sekolah', 'Kecamatan', 'Kabupaten/Kota', 'Provinsi', 'Nasional', 'Internasional'];

function TabPrestasiWali({ kelasId }: { kelasId: number }) {
    const [baris, setBaris] = useState<BarisPrestasi[]>([]);
    const [galat, setGalat] = useState<string | null>(null);
    const [modal, setModal] = useState(false);
    const [fSiswa, setFSiswa] = useState<number>(0);
    const [fNama, setFNama] = useState('');
    const [fTingkat, setFTingkat] = useState('Sekolah');
    const [fKeterangan, setFKeterangan] = useState('');
    const [menyimpan, setMenyimpan] = useState(false);
    const idSementara = useRef(-1);
    const { tanya, elemen } = usePopupKonfirmasi();

    const modalRef = useRef(false);
    modalRef.current = modal;

    const muat = useCallback(() => {
        if (modalRef.current) return;
        api.get<{ siswa: BarisPrestasi[] }>(`/wali-kelas/kelas/${kelasId}/prestasi`)
            .then((d) => setBaris(d.siswa))
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat prestasi.'));
    }, [kelasId]);

    useEffect(muat, [muat]);
    useSegarSaatFokus(muat);

    const kirimItems = async (siswaId: number, items: { nama_prestasi: string; tingkat: string | null; keterangan: string | null }[]) => {
        await api.put(`/wali-kelas/kelas/${kelasId}/prestasi/${siswaId}`, { items });
    };

    const tambah = async () => {
        if (!fSiswa || !fNama.trim()) return;
        setMenyimpan(true);
        setGalat(null);
        try {
            const target = baris.find((b) => b.siswa_id === fSiswa);
            const baru: ItemPrestasi = {
                // Id asli dibuat server; id sementara negatif hanya untuk kunci
                // tampilan — payload ke server tidak memakai id sama sekali.
                id: idSementara.current--,
                nama_prestasi: fNama.trim(),
                tingkat: fTingkat,
                keterangan: fKeterangan.trim() || null,
            };
            const items = [
                ...(target?.items ?? []).map((it) => ({
                    nama_prestasi: it.nama_prestasi,
                    tingkat: it.tingkat,
                    keterangan: it.keterangan,
                })),
                { nama_prestasi: baru.nama_prestasi, tingkat: baru.tingkat, keterangan: baru.keterangan },
            ];
            await kirimItems(fSiswa, items);
            setBaris((lama) =>
                lama.map((b) => (b.siswa_id === fSiswa ? { ...b, items: [...b.items, baru] } : b)),
            );
            setModal(false);
            setFNama('');
            setFKeterangan('');
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan prestasi.');
        } finally {
            setMenyimpan(false);
        }
    };

    const hapusItem = async (b: BarisPrestasi, idx: number) => {
        setGalat(null);
        try {
            const items = b.items
                .filter((_, i) => i !== idx)
                .map((it) => ({ nama_prestasi: it.nama_prestasi, tingkat: it.tingkat, keterangan: it.keterangan }));
            await kirimItems(b.siswa_id, items);
            setBaris((lama) =>
                lama.map((x) => (x.siswa_id === b.siswa_id ? { ...x, items: x.items.filter((_, i) => i !== idx) } : x)),
            );
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menghapus prestasi.');
        }
    };

    return (
        <PanelDatar
            judul="Data Prestasi"
            kanan={
                <button
                    className={kelasTombol}
                    onClick={() => {
                        setFSiswa(baris[0]?.siswa_id ?? 0);
                        setModal(true);
                    }}
                >
                    <Ikon.Tambah className="h-4 w-4 shrink-0" /> Tambah
                </button>
            }
        >
            <PesanGalat teks={galat} />
            <table className="w-full text-sm">
                <KepalaTabel kolom={['No', 'NISN', 'Nama', 'L/P', 'Prestasi']} />
                <tbody>
                    {baris.map((b, i) => (
                        <tr key={b.siswa_id} className="border-b border-slate-100 align-top odd:bg-white even:bg-slate-50 last:border-0">
                            <td className="px-3 py-2">{i + 1}</td>
                            <td className="px-3 py-2">{b.nisn ?? '-'}</td>
                            <td className="px-3 py-2 font-medium">{b.nama}</td>
                            <td className="px-3 py-2">{b.jenis_kelamin ?? '-'}</td>
                            <td className="px-3 py-2">
                                {b.items.length === 0 && <span className="text-slate-500">—</span>}
                                <ul className="space-y-1">
                                    {b.items.map((it, idx) => (
                                        <li key={it.id} className="flex items-start justify-between gap-2">
                                            <span>
                                                {it.nama_prestasi}
                                                {it.tingkat ? <span className="text-slate-500"> ({it.tingkat})</span> : null}
                                                {it.keterangan ? <span className="text-slate-500"> — {it.keterangan}</span> : null}
                                            </span>
                                            <button
                                                className="rounded px-1 text-red-600 hover:bg-slate-100"
                                                title="Hapus prestasi"
                                                onClick={() =>
                                                    tanya(
                                                        'Hapus Prestasi',
                                                        `Hapus prestasi "${it.nama_prestasi}"?`,
                                                        'Hapus',
                                                        () => void hapusItem(b, idx),
                                                    )
                                                }
                                            >
                                                ×
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            </td>
                        </tr>
                    ))}
                    {baris.length === 0 && (
                        <tr>
                            <td className="px-3 py-3 text-slate-500" colSpan={5}>Tidak ada siswa.</td>
                        </tr>
                    )}
                </tbody>
            </table>
            {modal && (
                <Modal judul="Tambah Prestasi" onTutup={() => setModal(false)}>
                    <div className="space-y-3">
                        <label className="block text-sm">
                            <span className="mb-1 block font-medium text-slate-600">Siswa</span>
                            <select className={kelasInput} value={fSiswa} onChange={(e) => setFSiswa(Number(e.target.value))}>
                                {baris.map((b) => (
                                    <option key={b.siswa_id} value={b.siswa_id}>{b.nama}</option>
                                ))}
                            </select>
                        </label>
                        <label className="block text-sm">
                            <span className="mb-1 block font-medium text-slate-600">Nama Prestasi</span>
                            <input className={kelasInput} value={fNama} onChange={(e) => setFNama(e.target.value)} />
                        </label>
                        <label className="block text-sm">
                            <span className="mb-1 block font-medium text-slate-600">Tingkat</span>
                            <select className={kelasInput} value={fTingkat} onChange={(e) => setFTingkat(e.target.value)}>
                                {TINGKAT_PRESTASI.map((t) => (
                                    <option key={t} value={t}>{t}</option>
                                ))}
                            </select>
                        </label>
                        <label className="block text-sm">
                            <span className="mb-1 block font-medium text-slate-600">Keterangan</span>
                            <input className={kelasInput} value={fKeterangan} onChange={(e) => setFKeterangan(e.target.value)} />
                        </label>
                        <div className="flex justify-end gap-2 pt-1">
                            <button className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50" onClick={() => setModal(false)}>
                                <Ikon.Tutup className="h-4 w-4 shrink-0" /> Tutup
                            </button>
                            <button
                                className={kelasTombol}
                                onClick={() => tanya('Simpan Data', 'Simpan prestasi ini?', 'Simpan', () => void tambah())}
                                disabled={menyimpan || !fNama.trim()}
                            >
                                <Ikon.Simpan className="h-4 w-4 shrink-0" /> {menyimpan ? 'Menyimpan…' : 'Simpan'}
                            </button>
                        </div>
                    </div>
                </Modal>
            )}
            {elemen}
        </PanelDatar>
    );
}

// ---------- Status Nilai ----------

function TabStatusNilai({ kelasId }: { kelasId: number }) {
    const [mon, setMon] = useState<Monitoring | null>(null);
    const [galat, setGalat] = useState<string | null>(null);
    const [konfirmasiKunci, setKonfirmasiKunci] = useState(false);
    const [mengunci, setMengunci] = useState(false);

    const muat = useCallback(() => {
        api.get<Monitoring>(`/wali-kelas/kelas/${kelasId}/monitoring`)
            .then(setMon)
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat status nilai.'));
    }, [kelasId]);

    useEffect(() => {
        muat();
    }, [muat]);
    useSegarSaatFokus(muat);

    const kunciNilai = async () => {
        setMengunci(true);
        setGalat(null);
        try {
            await api.post(`/wali-kelas/kelas/${kelasId}/kunci-nilai`);
            setKonfirmasiKunci(false);
            // Status terkunci langsung tercermin tanpa memuat ulang monitoring.
            setMon((lama) =>
                lama ? { ...lama, nilai_terkunci: true, dikunci_pada: new Date().toISOString() } : lama,
            );
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal mengunci nilai.');
            setKonfirmasiKunci(false);
        } finally {
            setMengunci(false);
        }
    };

    const persen = mon && mon.total_mapel > 0 ? Math.round((mon.mapel_terkirim / mon.total_mapel) * 100) : 0;

    return (
        <div className="space-y-4">
            <PanelDatar judul="Progres Nilai">
                <PesanGalat teks={galat} />
                {mon && (
                    <>
                        <div className="mb-1 flex items-center justify-between text-sm">
                            <span className="font-medium text-slate-700">Rapor</span>
                            <span className="text-slate-500">
                                {mon.mapel_terkirim}/{mon.total_mapel} · {persen}%
                            </span>
                        </div>
                        <div className="h-2.5 overflow-hidden rounded-sm bg-slate-200">
                            <div className="h-full bg-blue-600 transition-all" style={{ width: `${persen}%` }} />
                        </div>
                    </>
                )}
            </PanelDatar>
            <PanelDatar
                judul="Status Nilai"
                kanan={
                    mon ? (
                        mon.nilai_terkunci ? (
                            <span className="rounded-md bg-red-600 px-3 py-1.5 text-sm font-semibold text-white">
                                Nilai Terkunci
                            </span>
                        ) : (
                            <button
                                className="inline-flex items-center justify-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                                disabled={!mon.semua_terkirim}
                                onClick={() => setKonfirmasiKunci(true)}
                            >
                                <Ikon.Kunci className="h-4 w-4 shrink-0" /> Kunci Nilai
                            </button>
                        )
                    ) : undefined
                }
            >
            {konfirmasiKunci && (
                <Modal judul="Kunci Nilai" onTutup={() => setKonfirmasiKunci(false)}>
                    <div className="flex justify-end gap-2">
                        <button
                            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
                            onClick={() => setKonfirmasiKunci(false)}
                        >
                            <Ikon.Batal className="h-4 w-4 shrink-0" /> Batal
                        </button>
                        <button
                            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                            disabled={mengunci}
                            onClick={() => void kunciNilai()}
                        >
                            <Ikon.Kunci className="h-4 w-4 shrink-0" /> {mengunci ? 'Mengunci…' : 'Kunci Nilai'}
                        </button>
                    </div>
                </Modal>
            )}
            {mon && (
                <>
                    {mon.rapor_cetak_terkunci ? (
                        <div className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-700">
                            {teksRaporTerkunci(mon)}
                        </div>
                    ) : (
                        <div className="mb-4 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                            Rapor siap dicetak.
                        </div>
                    )}
                    <table className="w-full text-sm">
                        <KepalaTabel kolom={['Mapel', 'Guru', 'Nilai']} />
                        <tbody>
                            {mon.pengampu.map((p) => (
                                <tr key={p.id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 last:border-0">
                                    <td className="px-3 py-2 font-medium">{p.mapel_nama ?? '-'}</td>
                                    <td className="px-3 py-2">{p.guru_nama ?? '-'}</td>
                                    <td className="px-3 py-2"><PillStatus terkirim={p.status === 'terkirim'} /></td>
                                </tr>
                            ))}
                            {mon.pengampu.length === 0 && (
                                <tr>
                                    <td className="px-3 py-3 text-slate-500" colSpan={3}>Belum ada pengampu.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </>
            )}
            </PanelDatar>
        </div>
    );
}

// ---------- Kokurikuler (inline) ----------

function TabKokurikulerWali({ kelasId }: { kelasId: number }) {
    const [baris, setBaris] = useState<BarisKokurikuler[]>([]);
    const [edit, setEdit] = useState<Record<number, string>>({});
    const [awal, setAwal] = useState<Record<number, string>>({});
    const [galat, setGalat] = useState<string | null>(null);
    const [sukses, setSukses] = useState<string | null>(null);
    const [menyimpan, setMenyimpan] = useState(false);
    const { tanya, elemen } = usePopupKonfirmasi();

    const kotorRef = useRef(false);
    kotorRef.current = menyimpan || baris.some((b) => (edit[b.siswa_id] ?? '') !== (awal[b.siswa_id] ?? ''));

    const muat = useCallback(() => {
        if (kotorRef.current) return;
        api.get<{ siswa: BarisKokurikuler[] }>(`/wali-kelas/kelas/${kelasId}/kokurikuler`)
            .then((d) => {
                setBaris(d.siswa);
                const peta = Object.fromEntries(d.siswa.map((s) => [s.siswa_id, s.deskripsi_plain ?? '']));
                setEdit(peta);
                setAwal(peta);
            })
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat kokurikuler.'));
    }, [kelasId]);

    useEffect(muat, [muat]);
    useSegarSaatFokus(muat);

    const simpan = async () => {
        setMenyimpan(true);
        setGalat(null);
        setSukses(null);
        // Hanya deskripsi yang berubah yang dikirim, dan semuanya paralel —
        // sebelumnya seluruh kelas dikirim satu per satu secara berurutan.
        const berubah = baris.filter((b) => (edit[b.siswa_id] ?? '') !== (awal[b.siswa_id] ?? ''));
        const hasil = await Promise.allSettled(
            berubah.map((b) =>
                api.put(`/wali-kelas/kelas/${kelasId}/kokurikuler/${b.siswa_id}`, {
                    deskripsi_html: edit[b.siswa_id] ?? '',
                }),
            ),
        );
        const terkirim: BarisKokurikuler[] = [];
        let gagal = 0;
        hasil.forEach((r, i) => {
            if (r.status === 'fulfilled') terkirim.push(berubah[i]);
            else gagal += 1;
        });
        if (terkirim.length > 0) {
            setAwal((lama) => {
                const salinan = { ...lama };
                for (const b of terkirim) salinan[b.siswa_id] = edit[b.siswa_id] ?? '';
                return salinan;
            });
            setBaris((lama) =>
                lama.map((b) =>
                    terkirim.some((t) => t.siswa_id === b.siswa_id)
                        ? { ...b, deskripsi_plain: edit[b.siswa_id] ?? '' }
                        : b,
                ),
            );
        }
        if (gagal > 0) {
            setGalat(`${gagal} dari ${berubah.length} baris gagal disimpan. Klik Simpan lagi untuk mengulang yang gagal.`);
        } else {
            setSukses(berubah.length > 0 ? 'Kokurikuler tersimpan.' : 'Tidak ada perubahan untuk disimpan.');
        }
        setMenyimpan(false);
    };

    return (
        <PanelDatar
            judul="Daftar Nilai Kokurikuler"
            kanan={
                <button
                    className={kelasTombol}
                    onClick={() => tanya('Simpan Data', 'Simpan data kokurikuler ini?', 'Simpan', () => void simpan())}
                    disabled={menyimpan}
                >
                    <Ikon.Simpan className="h-4 w-4 shrink-0" /> {menyimpan ? 'Menyimpan…' : 'Simpan'}
                </button>
            }
        >
            <PesanGalat teks={galat} />
            <PesanSukses pesan={sukses} />
            <table className="w-full text-sm">
                <KepalaTabel kolom={['No', 'NISN', 'Nama', 'L/P', 'Deskripsi Kokurikuler']} />
                <tbody>
                    {baris.map((b, i) => (
                        <tr key={b.siswa_id} className="border-b border-slate-100 align-top odd:bg-white even:bg-slate-50 last:border-0">
                            <td className="px-3 py-2">{i + 1}</td>
                            <td className="px-3 py-2">{b.nisn ?? '-'}</td>
                            <td className="px-3 py-2 font-medium">{b.nama}</td>
                            <td className="px-3 py-2">{b.jenis_kelamin ?? '-'}</td>
                            <td className="px-3 py-2">
                                <textarea
                                    className={`${kelasInput} w-full`}
                                    rows={3}
                                    value={edit[b.siswa_id] ?? ''}
                                    onChange={(e) => setEdit((lama) => ({ ...lama, [b.siswa_id]: e.target.value }))}
                                    />
                            </td>
                        </tr>
                    ))}
                    {baris.length === 0 && (
                        <tr>
                            <td className="px-3 py-3 text-slate-500" colSpan={5}>Tidak ada siswa.</td>
                        </tr>
                    )}
                </tbody>
            </table>
            {elemen}
        </PanelDatar>
    );
}

// ---------- Rapor Siswa ----------

const gayaTombolWarna =
    'inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-50';

function TabRaporSiswa({ kelasId }: { kelasId: number }) {
    const [siswa, setSiswa] = useState<SiswaWali[]>([]);
    const [mon, setMon] = useState<Monitoring | null>(null);
    const [galat, setGalat] = useState<string | null>(null);
    const [rapor, setRapor] = useState<Rapor | null>(null);
    const [rekapPilih, setRekapPilih] = useState<{ rekap: Rekap; baris: BarisRekap } | null>(null);
    const [view, setView] = useState<
        | { jenis: 'leger' }
        | { jenis: 'pdf'; judul: string; path: string; namaFile: string }
        | { jenis: 'nilai' }
        | { jenis: 'rekap' }
        | null
    >(null);

    const muatMon = useCallback(() => {
        api.get<Monitoring>(`/wali-kelas/kelas/${kelasId}/monitoring`)
            .then(setMon)
            .catch(() => undefined);
    }, [kelasId]);

    useEffect(() => {
        api.get<{ siswa: SiswaWali[] }>(`/wali-kelas/kelas/${kelasId}/siswa`)
            .then((d) => setSiswa(d.siswa))
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat data siswa.'));
        muatMon();
    }, [kelasId, muatMon]);
    useSegarSaatFokus(muatMon);

    const terkunci = mon?.rapor_cetak_terkunci ?? true;

    const bukaNilai = async (s: SiswaWali) => {
        setGalat(null);
        try {
            const data = await api.get<Rapor>(`/wali-kelas/kelas/${kelasId}/rapor/${s.siswa_id}`);
            setRapor(data);
            setView({ jenis: 'nilai' });
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal membuka nilai siswa.');
        }
    };

    const bukaRekap = async (s: SiswaWali) => {
        setGalat(null);
        try {
            const rekap = await api.get<Rekap>(`/wali-kelas/kelas/${kelasId}/rekap`);
            const baris = rekap.siswa.find((b) => b.siswa_id === s.siswa_id);
            if (baris) {
                setRekapPilih({ rekap, baris });
                setView({ jenis: 'rekap' });
            }
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal membuka rekap siswa.');
        }
    };

    if (view?.jenis === 'leger') {
        return (
            <HalamanLeger
                pathRekap={`/wali-kelas/kelas/${kelasId}/rekap`}
                pathPdf={`/wali-kelas/kelas/${kelasId}/leger.pdf`}
                pathExcel={`/wali-kelas/kelas/${kelasId}/leger.xlsx`}
                onKembali={() => setView(null)}
            />
        );
    }
    if (view?.jenis === 'pdf') {
        return <HalamanDokumenPdf judul={view.judul} pathPdf={view.path} namaFile={view.namaFile} onKembali={() => setView(null)} />;
    }
    if (view?.jenis === 'nilai' && rapor) {
        return (
            <PanelDatar
                judul={`Nilai — ${rapor.siswa.nama}`}
                kanan={
                    <div className="flex flex-wrap gap-2">
                        <button className={`${gayaTombolView} bg-slate-600 hover:bg-slate-700`} onClick={() => setView(null)}>
                            <Ikon.Kembali className="h-4 w-4 shrink-0" /> Kembali
                        </button>
                        <button
                            className={`${gayaTombolView} bg-red-600 hover:bg-red-700`}
                            disabled={terkunci}
                            onClick={() =>
                                setView({
                                    jenis: 'pdf',
                                    judul: `Rapor — ${rapor.siswa.nama}`,
                                    path: `/wali-kelas/kelas/${kelasId}/rapor/${rapor.siswa.id}/pdf`,
                                    namaFile: 'rapor.pdf',
                                })
                            }
                        >
                            <Ikon.Buku className="h-4 w-4 shrink-0" /> Rapor PDF
                        </button>
                        <button
                            className={`${gayaTombolView} bg-emerald-600 hover:bg-emerald-700`}
                            disabled={terkunci}
                            onClick={() => void unduh(`/wali-kelas/kelas/${kelasId}/rapor/${rapor.siswa.id}/docx`, 'rapor.docx')}
                        >
                            <Ikon.Unduh className="h-4 w-4 shrink-0" /> Unduh Word
                        </button>
                        <button className={`${gayaTombolView} bg-blue-600 hover:bg-blue-700`} onClick={() => window.print()}>
                            <Ikon.Printer className="h-4 w-4 shrink-0" /> Print
                        </button>
                    </div>
                }
            >
                {terkunci && mon && (
                    <div className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-700">
                        {teksRaporTerkunci(mon)}
                    </div>
                )}
                <IsiPratinjauRapor rapor={rapor} />
            </PanelDatar>
        );
    }
    if (view?.jenis === 'rekap' && rekapPilih) {
        return (
            <PanelDatar
                judul={`Rekap Nilai — ${rekapPilih.baris.nama}`}
                kanan={
                    <div className="flex flex-wrap gap-2">
                        <button className={`${gayaTombolView} bg-slate-600 hover:bg-slate-700`} onClick={() => setView(null)}>
                            <Ikon.Kembali className="h-4 w-4 shrink-0" /> Kembali
                        </button>
                        <button
                            className={`${gayaTombolView} bg-emerald-600 hover:bg-emerald-700`}
                            onClick={() => void unduh(`/wali-kelas/kelas/${kelasId}/leger.xlsx`, 'leger.xlsx')}
                        >
                            <Ikon.Unduh className="h-4 w-4 shrink-0" /> Unduh Excel
                        </button>
                        <button className={`${gayaTombolView} bg-blue-600 hover:bg-blue-700`} onClick={() => window.print()}>
                            <Ikon.Printer className="h-4 w-4 shrink-0" /> Print
                        </button>
                    </div>
                }
            >
                <table className="w-full text-sm">
                    <KepalaTabel kolom={['Mata Pelajaran', 'Nilai']} />
                    <tbody>
                        {rekapPilih.rekap.mapel.map((m) => (
                            <tr key={m.mapel_id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 last:border-0">
                                <td className="px-3 py-2">{m.mapel_nama}</td>
                                <td className="px-3 py-2 font-semibold">
                                    {formatNilai(rekapPilih.baris.nilai[String(m.mapel_id)] ?? null)}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                <div className="mt-3 text-sm text-slate-600">
                    Jumlah: <span className="font-semibold text-slate-800">{formatNilai(rekapPilih.baris.jumlah)}</span> ·
                    Rata-rata: <span className="font-semibold text-slate-800">{formatNilai(rekapPilih.baris.rata_rata)}</span>
                    {rekapPilih.baris.peringkat ? (
                        <>
                            {' '}· Peringkat: <span className="font-semibold text-slate-800">{rekapPilih.baris.peringkat}</span>
                        </>
                    ) : null}
                </div>
            </PanelDatar>
        );
    }

    return (
        <PanelDatar judul="Rapor Siswa">
            <PesanGalat teks={galat} />
            <div className="mb-4 flex flex-wrap gap-2">
                <button
                    className={`${gayaTombolWarna} bg-blue-600 hover:bg-blue-700`}
                    onClick={() =>
                        setView({ jenis: 'pdf', judul: 'Semua Rapor', path: `/wali-kelas/kelas/${kelasId}/rapor-massal.pdf`, namaFile: 'semua-rapor.pdf' })
                    }
                >
                    <Ikon.Buku className="h-4 w-4 shrink-0" /> Semua Rapor
                </button>
                <button
                    className={`${gayaTombolWarna} bg-sky-500 hover:bg-sky-600`}
                    onClick={() =>
                        setView({ jenis: 'pdf', judul: 'Semua Nilai', path: `/wali-kelas/kelas/${kelasId}/nilai-massal.pdf`, namaFile: 'semua-nilai.pdf' })
                    }
                >
                    <Ikon.Nilai className="h-4 w-4 shrink-0" /> Semua Nilai
                </button>
                <button
                    className={`${gayaTombolWarna} bg-orange-500 hover:bg-orange-600`}
                    onClick={() =>
                        setView({ jenis: 'pdf', judul: 'Sampul', path: `/wali-kelas/kelas/${kelasId}/sampul.pdf`, namaFile: 'sampul.pdf' })
                    }
                >
                    <Ikon.BukuTerbuka className="h-4 w-4 shrink-0" /> Sampul
                </button>
                <button
                    className={`${gayaTombolWarna} bg-slate-600 hover:bg-slate-700`}
                    onClick={() =>
                        setView({ jenis: 'pdf', judul: 'Identitas', path: `/wali-kelas/kelas/${kelasId}/identitas.pdf`, namaFile: 'identitas.pdf' })
                    }
                >
                    <Ikon.KartuId className="h-4 w-4 shrink-0" /> Identitas
                </button>
                <button
                    className={`${gayaTombolWarna} bg-red-600 hover:bg-red-700`}
                    onClick={() => setView({ jenis: 'leger' })}
                >
                    <Ikon.Tabel className="h-4 w-4 shrink-0" /> Leger
                </button>
            </div>
            {terkunci && mon && (
                <div className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-700">
                    {teksRaporTerkunci(mon)}
                </div>
            )}
            <table className="w-full text-sm">
                <KepalaTabel kolom={['#', 'NISN', 'Nama', 'L/P', 'TTL', 'Aksi']} />
                <tbody>
                    {siswa.map((s, i) => (
                        <tr key={s.siswa_id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 last:border-0">
                            <td className="px-3 py-2">{i + 1}</td>
                            <td className="px-3 py-2">{s.nisn ?? '-'}</td>
                            <td className="px-3 py-2 font-medium">{s.nama}</td>
                            <td className="px-3 py-2">{s.jenis_kelamin ?? '-'}</td>
                            <td className="px-3 py-2">{ttlSiswa(s)}</td>
                            <td className="px-3 py-2">
                                <MenuAksi
                                    items={[
                                        {
                                            label: 'Nilai',
                                            ikon: <Ikon.Nilai className="h-3.5 w-3.5" />,
                                            warna: 'merahTerang',
                                            onClick: () => void bukaNilai(s),
                                        },
                                        {
                                            label: 'Rapor',
                                            ikon: <Ikon.Buku className="h-3.5 w-3.5" />,
                                            warna: 'langit',
                                            onClick: () =>
                                                setView({
                                                    jenis: 'pdf',
                                                    judul: `Rapor — ${s.nama}`,
                                                    path: `/wali-kelas/kelas/${kelasId}/rapor/${s.siswa_id}/pdf`,
                                                    namaFile: 'rapor.pdf',
                                                }),
                                        },
                                        {
                                            label: 'Rekap',
                                            ikon: <Ikon.Daftar className="h-3.5 w-3.5" />,
                                            warna: 'biru',
                                            onClick: () => void bukaRekap(s),
                                        },
                                    ]}
                                />
                            </td>
                        </tr>
                    ))}
                    {siswa.length === 0 && (
                        <tr>
                            <td className="px-3 py-3 text-slate-500" colSpan={6}>Tidak ada siswa.</td>
                        </tr>
                    )}
                </tbody>
            </table>
        </PanelDatar>
    );
}
/** Banner kunci cetak: sebut hanya syarat yang benar-benar belum terpenuhi. */
function teksRaporTerkunci(mon: Monitoring): string {
    const alasan: string[] = [];
    if (!mon.nilai_terkunci) alasan.push('nilai belum dikunci wali kelas');
    if (!mon.penerbitan_dibuka) alasan.push('penerbitan belum dibuka');
    const gabung =
        alasan.length > 1 ? `${alasan.slice(0, -1).join(', ')} dan ${alasan[alasan.length - 1]}` : alasan[0];
    return `Rapor terkunci: ${gabung}.`;
}

interface KelasSaya {
    id: number;
    label: string;
    jumlah_siswa: number;
    total_mapel: number;
    mapel_terkirim: number;
    penerbitan_dibuka: boolean;
    rapor_cetak_terkunci: boolean;
    kehadiran_total: { sakit: number; izin: number; alpa: number };
}

interface BarisKehadiran {
    siswa_id: number;
    nama: string;
    sakit: number;
    izin: number;
    alpa: number;
}
interface PengampuMon {
    id: number;
    mapel_nama: string | null;
    guru_nama: string | null;
    status: string;
    status_label: string;
}

interface Monitoring {
    pengampu: PengampuMon[];
    total_mapel: number;
    mapel_terkirim: number;
    penerbitan_dibuka: boolean;
    rapor_cetak_terkunci: boolean;
    nilai_terkunci: boolean;
    dikunci_pada: string | null;
    semua_terkirim: boolean;
}

interface BarisRekap {
    siswa_id: number;
    nama: string;
    nis: string;
    nilai: Record<string, number | null>;
    jumlah: number | null;
    rata_rata: number | null;
    peringkat: number | null;
}

interface Rekap {
    kelas_label: string;
    tahun_ajaran: string | null;
    semester: string;
    wali_kelas_nama: string | null;
    sekolah: { nama: string; alamat: string | null; logo: string | null };
    mapel: { mapel_id: number; mapel_nama: string; mapel_kode: string | null }[];
    siswa: BarisRekap[];
}

interface Rapor {
    sekolah: { nama: string; npsn: string | null; logo: string | null; kepala_sekolah: string | null };
    siswa: { id: number; nama: string; nis: string; nisn: string | null };
    kelas_label: string;
    fase: string;
    tahun_ajaran: string | null;
    semester: string;
    nilai: {
        mapel_nama: string;
        nilai_rapor: number | null;
        predikat: string | null;
        capaian_plain: string | null;
    }[];
    rata_rata: number | null;
    peringkat: number | null;
    catatan_wali_kelas: string | null;
    kehadiran: { sakit: number; izin: number; alpa: number };
    ekstrakurikuler: { kegiatan: string; predikat: string | null; keterangan: string | null }[];
    prestasi: { nama_prestasi: string; tingkat: string | null; keterangan: string | null }[];
    kokurikuler_plain: string | null;
    pkl: {
        nama_perusahaan: string;
        alamat: string | null;
        tanggal_mulai: string | null;
        tanggal_selesai: string | null;
        nilai: number | null;
        keterangan: string | null;
    } | null;
    keputusan: { keputusan: string; label: string; keterangan: string | null } | null;
}
function IsiPratinjauRapor({ rapor }: { rapor: Rapor }) {
    return (
        <div>
                    <div className="mb-3 text-center">
                        {rapor.sekolah.logo ? (
                            <img src={rapor.sekolah.logo} alt="Logo sekolah" className="mx-auto mb-1 h-14 w-14 object-contain" />
                        ) : null}
                        <div className="text-lg font-bold">{rapor.sekolah.nama}</div>
                        {rapor.sekolah.npsn ? <div className="text-xs text-slate-500">NPSN {rapor.sekolah.npsn}</div> : null}
                        <div className="text-sm text-slate-500">
                            Kelas {rapor.kelas_label} · Fase {rapor.fase} · {rapor.tahun_ajaran} · Semester{' '}
                            <span className="capitalize">{rapor.semester}</span>
                        </div>
                        <div className="mt-1 text-sm">
                            {rapor.siswa.nama} · NIS {rapor.siswa.nis}
                            {rapor.peringkat ? ` · Peringkat ${rapor.peringkat}` : ''}
                            {rapor.rata_rata !== null ? ` · Rata-rata ${formatNilai(rapor.rata_rata)}` : ''}
                        </div>
                    </div>
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                                <th className="px-3 py-3 text-xs font-semibold tracking-wider uppercase">Mata Pelajaran</th>
                                <th className="px-3 py-3 text-xs font-semibold tracking-wider uppercase">Nilai</th>
                                <th className="px-3 py-3 text-xs font-semibold tracking-wider uppercase">Predikat</th>
                                <th className="px-3 py-3 text-xs font-semibold tracking-wider uppercase">Capaian</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rapor.nilai.map((n, i) => (
                                <tr key={i} className="border-b border-slate-100 align-top odd:bg-white even:bg-slate-50 last:border-0">
                                    <td className="px-3 py-3">{n.mapel_nama}</td>
                                    <td className="px-3 py-2 font-semibold">{formatNilai(n.nilai_rapor)}</td>
                                    <td className="px-3 py-3">{n.predikat ?? '—'}</td>
                                    <td className="px-3 py-2 text-slate-600">{n.capaian_plain ?? '—'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                        <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                            <div className="font-medium text-slate-600">Catatan Wali Kelas</div>
                            <p>{rapor.catatan_wali_kelas ?? '—'}</p>
                        </div>
                        <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                            <div className="font-medium text-slate-600">Ketidakhadiran</div>
                            <p>
                                Sakit {rapor.kehadiran.sakit} · Izin {rapor.kehadiran.izin} · Alpa {rapor.kehadiran.alpa} hari
                            </p>
                        </div>
                    </div>
                    {(rapor.ekstrakurikuler.length > 0 || rapor.prestasi.length > 0 || rapor.kokurikuler_plain || rapor.pkl) && (
                        <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                            {rapor.ekstrakurikuler.length > 0 && (
                                <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                                    <div className="font-medium text-slate-600">Ekstrakurikuler</div>
                                    <ul className="mt-1 list-inside list-disc">
                                        {rapor.ekstrakurikuler.map((e, i) => (
                                            <li key={i}>
                                                {e.kegiatan}
                                                {e.predikat ? ` — ${e.predikat}` : ''}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            {rapor.prestasi.length > 0 && (
                                <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                                    <div className="font-medium text-slate-600">Prestasi</div>
                                    <ul className="mt-1 list-inside list-disc">
                                        {rapor.prestasi.map((p, i) => (
                                            <li key={i}>
                                                {p.nama_prestasi}
                                                {p.tingkat ? ` (${p.tingkat})` : ''}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            {rapor.kokurikuler_plain && (
                                <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                                    <div className="font-medium text-slate-600">Kokurikuler</div>
                                    <p>{rapor.kokurikuler_plain}</p>
                                </div>
                            )}
                            {rapor.pkl && (
                                <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                                    <div className="font-medium text-slate-600">PKL</div>
                                    <p>
                                        {rapor.pkl.nama_perusahaan}
                                        {rapor.pkl.nilai !== null ? ` — Nilai ${formatNilai(rapor.pkl.nilai)}` : ''}
                                    </p>
                                </div>
                            )}
                        </div>
                    )}
                    {rapor.keputusan && (
                        <div className="mt-3 rounded-md border border-emerald-300 bg-emerald-50 p-3 text-sm">
                            <span className="font-medium text-emerald-800">Keputusan: {rapor.keputusan.label}</span>
                            {rapor.keputusan.keterangan ? <span className="text-emerald-700"> — {rapor.keputusan.keterangan}</span> : null}
                        </div>
                    )}
        </div>
    );
}

// ---------- Halaman view dokumen (pratinjau dulu, baru Unduh/Print) ----------

const gayaTombolView =
    'inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-50';

/** Cetak berkas PDF dari endpoint: ambil blob, buka jendela cetak. */
export async function cetakPdf(path: string): Promise<void> {
    const jendela = window.open('', '_blank');
    try {
        const blob = await ambilBlob(`${path}?pratinjau=1`);
        const url = URL.createObjectURL(blob);
        if (jendela) {
            jendela.location.href = url;
            jendela.addEventListener('load', () => {
                try {
                    jendela.print();
                } catch {
                    // Penampil PDF bawaan tetap terbuka; pengguna bisa Ctrl+P.
                }
            });
        } else {
            window.open(url, '_blank');
        }
    } catch (e) {
        jendela?.close();
        throw e;
    }
}

export function HalamanDokumenPdf({
    judul,
    pathPdf,
    namaFile,
    onKembali,
}: {
    judul: string;
    pathPdf: string;
    namaFile: string;
    onKembali: () => void;
}) {
    const [url, setUrl] = useState<string | null>(null);
    const [galat, setGalat] = useState<string | null>(null);
    const bingkai = useRef<HTMLIFrameElement>(null);

    useEffect(() => {
        let aktif = true;
        let objek: string | null = null;
        ambilBlob(`${pathPdf}?pratinjau=1`)
            .then((blob) => {
                if (!aktif) return;
                objek = URL.createObjectURL(blob);
                setUrl(objek);
            })
            .catch((e) => {
                if (aktif) setGalat(e instanceof Error ? e.message : 'Gagal memuat dokumen.');
            });
        return () => {
            aktif = false;
            if (objek) URL.revokeObjectURL(objek);
        };
    }, [pathPdf]);

    const print = () => {
        try {
            bingkai.current?.contentWindow?.print();
        } catch {
            if (url) window.open(url, '_blank');
        }
    };

    return (
        <PanelDatar
            judul={judul}
            kanan={
                <div className="flex flex-wrap gap-2">
                    <button className={`${gayaTombolView} bg-slate-600 hover:bg-slate-700`} onClick={onKembali}>
                        <Ikon.Kembali className="h-4 w-4 shrink-0" /> Kembali
                    </button>
                    <button
                        className={`${gayaTombolView} bg-red-600 hover:bg-red-700`}
                        disabled={!url}
                        onClick={() => void unduh(pathPdf, namaFile).catch((e) => setGalat(e instanceof Error ? e.message : 'Unduhan gagal.'))}
                    >
                        <Ikon.Unduh className="h-4 w-4 shrink-0" /> Unduh
                    </button>
                    <button className={`${gayaTombolView} bg-blue-600 hover:bg-blue-700`} disabled={!url} onClick={print}>
                        <Ikon.Printer className="h-4 w-4 shrink-0" /> Print
                    </button>
                </div>
            }
        >
            <PesanGalat teks={galat} />
            {url ? (
                <iframe ref={bingkai} src={url} title={judul} className="h-[75vh] w-full rounded-md border border-slate-300" />
            ) : !galat ? (
                <p className="py-8 text-center text-sm text-slate-500">Memuat dokumen…</p>
            ) : null}
        </PanelDatar>
    );
}

function singkatanMapel(m: { mapel_nama: string; mapel_kode: string | null }): string {
    if (m.mapel_kode && m.mapel_kode.trim()) return m.mapel_kode.trim();
    const kata = m.mapel_nama.split(/\s+/).filter(Boolean);
    if (kata.length <= 1) return m.mapel_nama.slice(0, 10);
    return kata.map((k) => k[0]).join('').toUpperCase();
}

/** Halaman Leger: tabel di layar berkop logo + nama + alamat sekolah,
 *  tombol Unduh PDF/Excel dan Print di atasnya. */
export function HalamanLeger({
    pathRekap,
    pathPdf,
    pathExcel,
    onKembali,
}: {
    pathRekap: string;
    pathPdf: string;
    pathExcel: string;
    onKembali: () => void;
}) {
    const [rekap, setRekap] = useState<Rekap | null>(null);
    const [galat, setGalat] = useState<string | null>(null);

    const muat = useCallback(() => {
        api.get<Rekap>(pathRekap)
            .then(setRekap)
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat leger.'));
    }, [pathRekap]);
    useEffect(muat, [muat]);
    useSegarSaatFokus(muat);

    const gagal = (e: unknown) => setGalat(e instanceof Error ? e.message : 'Permintaan gagal.');

    return (
        <PanelDatar
            judul="Leger Nilai"
            kanan={
                <div className="flex flex-wrap gap-2">
                    <button className={`${gayaTombolView} bg-slate-600 hover:bg-slate-700`} onClick={onKembali}>
                        <Ikon.Kembali className="h-4 w-4 shrink-0" /> Kembali
                    </button>
                    <button
                        className={`${gayaTombolView} bg-red-600 hover:bg-red-700`}
                        disabled={!rekap}
                        onClick={() => void unduh(pathPdf, 'leger.pdf').catch(gagal)}
                    >
                        <Ikon.Unduh className="h-4 w-4 shrink-0" /> Unduh PDF
                    </button>
                    <button
                        className={`${gayaTombolView} bg-emerald-600 hover:bg-emerald-700`}
                        disabled={!rekap}
                        onClick={() => void unduh(pathExcel, 'leger.xlsx').catch(gagal)}
                    >
                        <Ikon.Unduh className="h-4 w-4 shrink-0" /> Unduh Excel
                    </button>
                    <button
                        className={`${gayaTombolView} bg-blue-600 hover:bg-blue-700`}
                        disabled={!rekap}
                        onClick={() => void cetakPdf(pathPdf).catch(gagal)}
                    >
                        <Ikon.Printer className="h-4 w-4 shrink-0" /> Print
                    </button>
                </div>
            }
        >
            <PesanGalat teks={galat} />
            {rekap ? (
                <>
                    <div className="mb-3 border-b-2 border-slate-700 pb-3 text-center">
                        {rekap.sekolah.logo ? (
                            <img src={rekap.sekolah.logo} alt="Logo sekolah" className="mx-auto mb-1 h-16 w-16 object-contain" />
                        ) : null}
                        <div className="text-lg font-bold tracking-wide uppercase">{rekap.sekolah.nama}</div>
                        {rekap.sekolah.alamat ? <div className="text-sm text-slate-600">{rekap.sekolah.alamat}</div> : null}
                    </div>
                    <div className="mb-3 text-center">
                        <div className="font-bold">LEGER NILAI</div>
                        <div className="text-sm text-slate-600">
                            Kelas {rekap.kelas_label} — Semester <span className="capitalize">{rekap.semester}</span>
                            {rekap.tahun_ajaran ? ` — Tahun Ajaran ${rekap.tahun_ajaran}` : ''}
                            {rekap.wali_kelas_nama ? ` — Wali Kelas ${rekap.wali_kelas_nama}` : ''}
                        </div>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm whitespace-nowrap">
                            <thead>
                                <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                                    <th className={gayaTh}>No</th>
                                    <th className={gayaTh}>Nama</th>
                                    {rekap.mapel.map((m) => (
                                        <th key={m.mapel_id} className={`${gayaTh} text-center`} title={m.mapel_nama}>
                                            {singkatanMapel(m)}
                                        </th>
                                    ))}
                                    <th className={`${gayaTh} text-center`}>Jumlah</th>
                                    <th className={`${gayaTh} text-center`}>Rata-rata</th>
                                    <th className={`${gayaTh} text-center`}>Peringkat</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rekap.siswa.map((b, i) => (
                                    <tr key={b.siswa_id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 last:border-0">
                                        <td className="px-3 py-2">{i + 1}</td>
                                        <td className="px-3 py-2 font-medium">{b.nama}</td>
                                        {rekap.mapel.map((m) => (
                                            <td key={m.mapel_id} className="px-3 py-2 text-center tabular-nums">
                                                {formatNilai(b.nilai[String(m.mapel_id)] ?? null)}
                                            </td>
                                        ))}
                                        <td className="px-3 py-2 text-center font-semibold tabular-nums">{formatNilai(b.jumlah)}</td>
                                        <td className="px-3 py-2 text-center tabular-nums">{formatNilai(b.rata_rata)}</td>
                                        <td className="px-3 py-2 text-center tabular-nums">{b.peringkat ?? '—'}</td>
                                    </tr>
                                ))}
                                {rekap.siswa.length === 0 && (
                                    <tr>
                                        <td className="px-3 py-3 text-slate-500" colSpan={rekap.mapel.length + 5}>
                                            Tidak ada siswa.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </>
            ) : !galat ? (
                <p className="py-8 text-center text-sm text-slate-500">Memuat leger…</p>
            ) : null}
        </PanelDatar>
    );
}
