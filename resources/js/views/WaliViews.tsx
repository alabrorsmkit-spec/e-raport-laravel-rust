import { useCallback, useEffect, useState } from 'react';
import { api, formatNilai, unduh } from '../lib/api';
import RichText from '../components/RichText';
import {
    Ikon,
    Modal,
    PesanGalat,
    aksiBiru,
    aksiHijau,
    aksiUngu,
    kelasInput,
    kelasTombol,
    kelasTombolKedua,
} from '../components/ui';

interface KelasSaya {
    id: number;
    label: string;
    jumlah_siswa: number;
    total_mapel: number;
    mapel_terkirim: number;
    rapor_cetak_terkunci: boolean;
}

export function WaliBeranda({ onBuka }: { onBuka: (kelasId: number, label: string) => void }) {
    const [kelas, setKelas] = useState<KelasSaya[]>([]);
    const [galat, setGalat] = useState<string | null>(null);

    useEffect(() => {
        api.get<KelasSaya[]>('/wali-kelas/kelas-saya')
            .then(setKelas)
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat kelas.'));
    }, []);

    return (
        <div>
            <h2 className="mb-4 border-l-4 border-hijau-rdm pl-3 text-xl font-bold text-slate-800">Kelas Saya (Wali Kelas)</h2>
            <PesanGalat teks={galat} />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {kelas.map((k) => (
                    <button
                        key={k.id}
                        onClick={() => onBuka(k.id, k.label)}
                        className="rounded-xl bg-white p-4 text-left shadow-sm hover:shadow"
                    >
                        <div className="font-semibold text-slate-800">Kelas {k.label}</div>
                        <div className="mt-1 text-sm text-slate-500">
                            {k.jumlah_siswa} siswa · Nilai terkirim {k.mapel_terkirim}/{k.total_mapel} mapel
                        </div>
                        <span
                            className={`mt-2 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                                k.rapor_cetak_terkunci ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
                            }`}
                        >
                            {k.rapor_cetak_terkunci ? 'Cetak rapor terkunci' : 'Rapor siap dicetak'}
                        </span>
                    </button>
                ))}
                {kelas.length === 0 && <p className="text-sm text-slate-400">Anda belum menjadi wali kelas mana pun.</p>}
            </div>
        </div>
    );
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
    rapor_cetak_terkunci: boolean;
}

interface BarisRekap {
    siswa_id: number;
    nama: string;
    nis: string;
    nilai: Record<string, number | null>;
    rata_rata: number | null;
    peringkat: number | null;
}

interface Rekap {
    mapel: { mapel_id: number; mapel_nama: string }[];
    siswa: BarisRekap[];
}

interface Rapor {
    sekolah: { nama: string; kepala_sekolah: string | null };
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
}

type Tab = 'monitoring' | 'rekap' | 'siswa';

export function WaliKelas({
    kelasId,
    label,
    onKembali,
}: {
    kelasId: number;
    label: string;
    onKembali: () => void;
}) {
    const [tab, setTab] = useState<Tab>('monitoring');
    const [galat, setGalat] = useState<string | null>(null);
    const [monitoring, setMonitoring] = useState<Monitoring | null>(null);

    const muatMonitoring = useCallback(async () => {
        try {
            setMonitoring(await api.get<Monitoring>(`/wali-kelas/kelas/${kelasId}/monitoring`));
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat monitoring.');
        }
    }, [kelasId]);

    useEffect(() => {
        void muatMonitoring();
    }, [muatMonitoring]);

    return (
        <div>
            <button className="mb-2 text-sm text-blue-700 hover:underline" onClick={onKembali}>
                ← Kembali ke Kelas Saya
            </button>
            <div className="mb-4 flex items-center gap-3">
                <h2 className="border-l-4 border-hijau-rdm pl-3 text-xl font-bold text-slate-800">Kelas {label}</h2>
                {monitoring &&
                    (monitoring.rapor_cetak_terkunci ? (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                            Cetak rapor terkunci ({monitoring.mapel_terkirim}/{monitoring.total_mapel} terkirim)
                        </span>
                    ) : (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
                            Rapor siap dicetak
                        </span>
                    ))}
            </div>
            <PesanGalat teks={galat} />
            <div className="mb-4 flex gap-1 border-b border-slate-200">
                {(
                    [
                        ['monitoring', 'Monitoring'],
                        ['rekap', 'Rekap & Peringkat'],
                        ['siswa', 'Siswa'],
                    ] as [Tab, string][]
                ).map(([kunci, teks]) => (
                    <button
                        key={kunci}
                        onClick={() => setTab(kunci)}
                        className={`rounded-t-lg px-3 py-2 text-sm ${
                            tab === kunci ? 'bg-white font-medium text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                        }`}
                    >
                        {teks}
                    </button>
                ))}
            </div>

            {tab === 'monitoring' && monitoring && (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                                <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Mata Pelajaran</th>
                                <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Guru</th>
                                <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {monitoring.pengampu.map((p) => (
                                <tr key={p.id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 hover:bg-blue-50/60 last:border-0">
                                    <td className="px-4 py-3">{p.mapel_nama ?? '-'}</td>
                                    <td className="px-4 py-3">{p.guru_nama ?? '-'}</td>
                                    <td className="px-4 py-3">
                                        {p.status === 'terkirim' ? (
                                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700">
                                                Terkirim
                                            </span>
                                        ) : (
                                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-700">
                                                Belum Upload
                                            </span>
                                        )}
                                    </td>
                                </tr>
                            ))}
                            {monitoring.pengampu.length === 0 && (
                                <tr>
                                    <td colSpan={3} className="px-4 py-6 text-center text-slate-400">
                                        Belum ada pengampu di kelas ini.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            )}

            {tab === 'rekap' && <TabRekap kelasId={kelasId} setGalat={setGalat} />}
            {tab === 'siswa' && (
                <TabSiswa kelasId={kelasId} terkunci={monitoring?.rapor_cetak_terkunci ?? true} setGalat={setGalat} />
            )}
        </div>
    );
}

function TabRekap({ kelasId, setGalat }: { kelasId: number; setGalat: (s: string | null) => void }) {
    const [rekap, setRekap] = useState<Rekap | null>(null);

    useEffect(() => {
        api.get<Rekap>(`/wali-kelas/kelas/${kelasId}/rekap`)
            .then(setRekap)
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat rekap.'));
    }, [kelasId, setGalat]);

    if (!rekap) return <p className="text-sm text-slate-400">Memuat rekap…</p>;

    return (
        <div>
            <button
                className={`${kelasTombolKedua} mb-3`}
                onClick={() => void unduh(`/wali-kelas/kelas/${kelasId}/leger.pdf`, 'leger.pdf')}
            >
                Unduh Leger PDF
            </button>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-sm">
                <thead>
                    <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                        <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Siswa</th>
                        {rekap.mapel.map((m) => (
                            <th key={m.mapel_id} className="px-3 py-3 text-xs font-semibold tracking-wider uppercase">
                                {m.mapel_nama}
                            </th>
                        ))}
                        <th className="px-3 py-3 text-xs font-semibold tracking-wider uppercase">Rata-rata</th>
                        <th className="px-3 py-3 text-xs font-semibold tracking-wider uppercase">Peringkat</th>
                    </tr>
                </thead>
                <tbody>
                    {rekap.siswa.map((s) => (
                        <tr key={s.siswa_id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 hover:bg-blue-50/60 last:border-0">
                            <td className="px-4 py-3 whitespace-nowrap">{s.nama}</td>
                            {rekap.mapel.map((m) => (
                                <td key={m.mapel_id} className="px-3 py-3">
                                    {formatNilai(s.nilai[String(m.mapel_id)])}
                                </td>
                            ))}
                            <td className="px-3 py-2 font-semibold">{formatNilai(s.rata_rata)}</td>
                            <td className="px-3 py-3">{s.peringkat ?? '—'}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            </div>
        </div>
    );
}

interface BarisHadir {
    siswa_id: number;
    nama: string;
    sakit: number;
    izin: number;
    alpa: number;
}

function TabSiswa({
    kelasId,
    terkunci,
    setGalat,
}: {
    kelasId: number;
    terkunci: boolean;
    setGalat: (s: string | null) => void;
}) {
    const [daftar, setDaftar] = useState<BarisHadir[]>([]);
    const [catatanUntuk, setCatatanUntuk] = useState<BarisHadir | null>(null);
    const [htmlCatatan, setHtmlCatatan] = useState('');
    const [hadirUntuk, setHadirUntuk] = useState<BarisHadir | null>(null);
    const [formHadir, setFormHadir] = useState({ sakit: 0, izin: 0, alpa: 0 });
    const [rapor, setRapor] = useState<Rapor | null>(null);

    const muat = useCallback(async () => {
        try {
            const d = await api.get<{ siswa: BarisHadir[] }>(`/wali-kelas/kelas/${kelasId}/kehadiran`);
            setDaftar(d.siswa);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat daftar siswa.');
        }
    }, [kelasId, setGalat]);

    useEffect(() => {
        void muat();
    }, [muat]);

    async function bukaCatatan(s: BarisHadir) {
        try {
            const d = await api.get<{ catatan_html: string | null }>(`/wali-kelas/kelas/${kelasId}/catatan/${s.siswa_id}`);
            setHtmlCatatan(d.catatan_html ?? '');
            setCatatanUntuk(s);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat catatan.');
        }
    }

    async function simpanCatatan() {
        if (!catatanUntuk) return;
        try {
            await api.put(`/wali-kelas/kelas/${kelasId}/catatan/${catatanUntuk.siswa_id}`, {
                catatan_html: htmlCatatan,
            });
            setCatatanUntuk(null);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan catatan.');
        }
    }

    async function simpanHadir() {
        if (!hadirUntuk) return;
        try {
            await api.put(`/wali-kelas/kelas/${kelasId}/kehadiran/${hadirUntuk.siswa_id}`, formHadir);
            setHadirUntuk(null);
            await muat();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan kehadiran.');
        }
    }

    async function bukaRapor(s: BarisHadir) {
        try {
            setRapor(await api.get<Rapor>(`/wali-kelas/kelas/${kelasId}/rapor/${s.siswa_id}`));
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Rapor belum dapat dibuka.');
        }
    }

    return (
        <div>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Siswa</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Kehadiran (S/I/A)</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>
                        {daftar.map((s) => (
                            <tr key={s.siswa_id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 hover:bg-blue-50/60 last:border-0">
                                <td className="px-4 py-3">{s.nama}</td>
                                <td className="px-4 py-3">
                                    {s.sakit} / {s.izin} / {s.alpa}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                    <div className="flex flex-wrap gap-1.5">
                                        <button className={aksiBiru} onClick={() => void bukaCatatan(s)}>
                                            <Ikon.Berkas className="h-3.5 w-3.5" />
                                            Catatan
                                        </button>
                                        <button
                                            className={aksiHijau}
                                            onClick={() => {
                                                setHadirUntuk(s);
                                                setFormHadir({ sakit: s.sakit, izin: s.izin, alpa: s.alpa });
                                            }}
                                        >
                                            <Ikon.Kalender className="h-3.5 w-3.5" />
                                            Kehadiran
                                        </button>
                                        <button
                                            className={aksiUngu}
                                            disabled={terkunci}
                                            title={terkunci ? 'Terkunci: belum semua mapel terkirim' : ''}
                                            onClick={() => void bukaRapor(s)}
                                        >
                                            <Ikon.Printer className="h-3.5 w-3.5" />
                                            Rapor
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                        {daftar.length === 0 && (
                            <tr>
                                <td colSpan={3} className="px-4 py-6 text-center text-slate-400">
                                    Belum ada siswa di kelas ini.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {catatanUntuk && (
                <Modal judul={`Catatan — ${catatanUntuk.nama}`} onTutup={() => setCatatanUntuk(null)} lebar="max-w-2xl">
                    <RichText value={htmlCatatan} onChange={setHtmlCatatan} />
                    <div className="mt-4 flex justify-end gap-2">
                        <button className={kelasTombolKedua} onClick={() => setCatatanUntuk(null)}>
                            Batal
                        </button>
                        <button className={kelasTombol} onClick={() => void simpanCatatan()}>
                            Simpan Catatan
                        </button>
                    </div>
                </Modal>
            )}

            {hadirUntuk && (
                <Modal judul={`Kehadiran — ${hadirUntuk.nama}`} onTutup={() => setHadirUntuk(null)}>
                    <div className="grid grid-cols-3 gap-3">
                        {(
                            [
                                ['sakit', 'Sakit'],
                                ['izin', 'Izin'],
                                ['alpa', 'Alpa'],
                            ] as const
                        ).map(([kunci, teks]) => (
                            <label key={kunci} className="block">
                                <span className="mb-1 block text-sm font-medium text-slate-600">{teks} (hari)</span>
                                <input
                                    type="number"
                                    min={0}
                                    className={kelasInput}
                                    value={formHadir[kunci]}
                                    onChange={(e) => setFormHadir({ ...formHadir, [kunci]: Number(e.target.value) })}
                                />
                            </label>
                        ))}
                    </div>
                    <div className="mt-4 flex justify-end gap-2">
                        <button className={kelasTombolKedua} onClick={() => setHadirUntuk(null)}>
                            Batal
                        </button>
                        <button className={kelasTombol} onClick={() => void simpanHadir()}>
                            Simpan Kehadiran
                        </button>
                    </div>
                </Modal>
            )}

            {rapor && (
                <Modal judul={`Rapor — ${rapor.siswa.nama}`} onTutup={() => setRapor(null)} lebar="max-w-3xl">
                    <div className="mb-3 text-center">
                        <div className="text-lg font-bold">{rapor.sekolah.nama}</div>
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
                                <tr key={i} className="border-b border-slate-100 align-top last:border-0">
                                    <td className="px-3 py-3">{n.mapel_nama}</td>
                                    <td className="px-3 py-2 font-semibold">{formatNilai(n.nilai_rapor)}</td>
                                    <td className="px-3 py-3">{n.predikat ?? '—'}</td>
                                    <td className="px-3 py-2 text-slate-600">{n.capaian_plain ?? '—'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                        <div className="rounded-lg bg-slate-50 p-3">
                            <div className="font-medium text-slate-600">Catatan Wali Kelas</div>
                            <p>{rapor.catatan_wali_kelas ?? '—'}</p>
                        </div>
                        <div className="rounded-lg bg-slate-50 p-3">
                            <div className="font-medium text-slate-600">Ketidakhadiran</div>
                            <p>
                                Sakit {rapor.kehadiran.sakit} · Izin {rapor.kehadiran.izin} · Alpa {rapor.kehadiran.alpa} hari
                            </p>
                        </div>
                    </div>
                    <div className="mt-4 flex justify-end gap-2">
                        <button
                            className="rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700 shadow-sm hover:bg-red-100"
                            onClick={() =>
                                void unduh(`/wali-kelas/kelas/${kelasId}/rapor/${rapor.siswa.id}/pdf`, 'rapor.pdf')
                            }
                        >
                            Unduh PDF
                        </button>
                        <button
                            className="rounded-lg border border-blue-300 bg-blue-50 px-3 py-1.5 text-sm font-medium text-blue-700 shadow-sm hover:bg-blue-100"
                            onClick={() =>
                                void unduh(`/wali-kelas/kelas/${kelasId}/rapor/${rapor.siswa.id}/docx`, 'rapor.docx')
                            }
                        >
                            Unduh Word
                        </button>
                    </div>
                </Modal>
            )}
        </div>
    );
}
