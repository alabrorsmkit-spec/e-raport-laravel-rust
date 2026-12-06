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
    mapel_tervalidasi: number;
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

function DonatKehadiran({ kelasId, label }: { kelasId: number; label: string }) {
    const [baris, setBaris] = useState<BarisKehadiran[] | null>(null);

    useEffect(() => {
        api.get<{ siswa: BarisKehadiran[] }>(`/wali-kelas/kelas/${kelasId}/kehadiran`)
            .then((d) => setBaris(d.siswa))
            .catch(() => setBaris([]));
    }, [kelasId]);

    if (baris === null) return null;
    const total = baris.length;
    const hadir = baris.filter((b) => b.sakit === 0 && b.izin === 0 && b.alpa === 0).length;
    const sakit = baris.filter((b) => b.alpa === 0 && b.sakit > 0).length;
    const izin = baris.filter((b) => b.alpa === 0 && b.sakit === 0 && b.izin > 0).length;
    const alpa = baris.filter((b) => b.alpa > 0).length;
    const persenHadir = total > 0 ? Math.round((hadir / total) * 100) : 0;

    const KELILING = 2 * Math.PI * 52;
    const segmen = [
        { nama: 'Hadir', jumlah: hadir, warna: '#10b981' },
        { nama: 'Sakit', jumlah: sakit, warna: '#f59e0b' },
        { nama: 'Izin', jumlah: izin, warna: '#0ea5e9' },
        { nama: 'Alpa', jumlah: alpa, warna: '#ef4444' },
    ].filter((s) => s.jumlah > 0);
    let akumulasi = 0;
    const busur = segmen.map((s) => {
        const panjang = (s.jumlah / Math.max(1, total)) * KELILING;
        const el = (
            <circle
                key={s.nama}
                cx={70}
                cy={70}
                r={52}
                fill="none"
                stroke={s.warna}
                strokeWidth={16}
                strokeDasharray={`${panjang} ${KELILING - panjang}`}
                strokeDashoffset={-akumulasi}
                transform="rotate(-90 70 70)"
            />
        );
        akumulasi += panjang;
        return el;
    });

    return (
        <div className="mt-4 rounded-xl bg-white p-4 shadow-sm">
            <h3 className="mb-3 font-semibold text-slate-700">Rekap Kehadiran — Kelas {label}</h3>
            {total === 0 ? (
                <p className="text-sm text-slate-400">Belum ada siswa di kelas ini.</p>
            ) : (
                <div className="flex flex-wrap items-center gap-6">
                    <div className="relative h-[140px] w-[140px] shrink-0">
                        <svg viewBox="0 0 140 140" className="h-full w-full">
                            <circle cx={70} cy={70} r={52} fill="none" stroke="#e2e8f0" strokeWidth={16} />
                            {busur}
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                            <span className="text-2xl font-bold text-slate-800">{persenHadir}%</span>
                            <span className="text-xs text-slate-500">Hadir Penuh</span>
                        </div>
                    </div>
                    <ul className="space-y-2 text-sm">
                        {[
                            ['Hadir Penuh', hadir, 'bg-emerald-500'],
                            ['Pernah Sakit', sakit, 'bg-amber-500'],
                            ['Pernah Izin', izin, 'bg-sky-500'],
                            ['Pernah Alpa', alpa, 'bg-red-500'],
                        ].map(([nama, jumlah, warna]) => (
                            <li key={nama as string} className="flex items-center gap-2">
                                <span className={`h-3 w-3 rounded-sm ${warna}`} />
                                <span className="w-28 text-slate-600">{nama}</span>
                                <span className="font-semibold text-slate-800">{jumlah}</span>
                                <span className="text-slate-400">siswa</span>
                            </li>
                        ))}
                    </ul>
                    <p className="w-full text-xs text-slate-400">
                        Siswa dikelompokkan menurut catatan ketidakhadiran semester ini: alpa didahulukan, lalu sakit,
                        lalu izin; siswa tanpa catatan ketidakhadiran terhitung hadir penuh.
                    </p>
                </div>
            )}
        </div>
    );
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
                            {k.jumlah_siswa} siswa · Nilai terkirim {k.mapel_terkirim}/{k.total_mapel} mapel · Tervalidasi{' '}
                            {k.mapel_tervalidasi}/{k.total_mapel}
                            {!k.penerbitan_dibuka ? ' · Penerbitan belum dibuka admin' : ''}
                        </div>
                        <div className="mt-0.5 text-sm text-slate-500">
                            Ketidakhadiran kelas: Sakit {k.kehadiran_total.sakit} · Izin {k.kehadiran_total.izin} · Alpa{' '}
                            {k.kehadiran_total.alpa} hari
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
            {kelas.map((k) => (
                <DonatKehadiran key={k.id} kelasId={k.id} label={k.label} />
            ))}
        </div>
    );
}

interface PengampuMon {
    id: number;
    mapel_nama: string | null;
    guru_nama: string | null;
    status: string;
    status_label: string;
    status_validasi: string;
}

interface Monitoring {
    pengampu: PengampuMon[];
    total_mapel: number;
    mapel_terkirim: number;
    mapel_tervalidasi: number;
    penerbitan_dibuka: boolean;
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

export function WaliKelas({ kelasId, label, halaman }: { kelasId: number; label: string; halaman: string }) {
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
            <div className="mb-4 flex items-center gap-3">
                <h2 className="border-l-4 border-hijau-rdm pl-3 text-xl font-bold text-slate-800">Kelas {label}</h2>
                {monitoring &&
                    (monitoring.rapor_cetak_terkunci ? (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                            Cetak rapor terkunci ({monitoring.mapel_terkirim}/{monitoring.total_mapel} terkirim ·{' '}
                            {monitoring.mapel_tervalidasi}/{monitoring.total_mapel} tervalidasi
                            {!monitoring.penerbitan_dibuka ? ' · penerbitan ditutup' : ''})
                        </span>
                    ) : (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
                            Rapor siap dicetak
                        </span>
                    ))}
            </div>
            <PesanGalat teks={galat} />
            {halaman === 'info' && <InfoKelas kelasId={kelasId} label={label} monitoring={monitoring} />}
            {halaman === 'pemeriksaan' && monitoring && (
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
                                        <div className="flex flex-wrap gap-1">
                                            {p.status === 'terkirim' ? (
                                                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700">
                                                    Terkirim
                                                </span>
                                            ) : (
                                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-700">
                                                    Belum Upload
                                                </span>
                                            )}
                                            {p.status === 'terkirim' && p.status_validasi === 'menunggu' && (
                                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-700">
                                                    Menunggu Validasi
                                                </span>
                                            )}
                                            {p.status_validasi === 'diterima' && (
                                                <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-700">
                                                    Diterima
                                                </span>
                                            )}
                                            {p.status_validasi === 'dikembalikan' && (
                                                <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-700">
                                                    Dikembalikan
                                                </span>
                                            )}
                                        </div>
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
            {halaman === 'rekap-nilai' && <TabRekap kelasId={kelasId} setGalat={setGalat} />}
            {halaman === 'data-siswa' && (
                <TabSiswa kelasId={kelasId} terkunci={monitoring?.rapor_cetak_terkunci ?? true} setGalat={setGalat} />
            )}
            {halaman === 'rekap-absensi' && <TabRekapAbsensi kelasId={kelasId} setGalat={setGalat} />}
            {halaman === 'catatan' && <TabCatatanKarakter kelasId={kelasId} mode="catatan" setGalat={setGalat} />}
            {halaman === 'karakter' && <TabCatatanKarakter kelasId={kelasId} mode="karakter" setGalat={setGalat} />}
            {halaman === 'ekstrakurikuler' && <TabEkskulPrestasi kelasId={kelasId} mode="ekskul" setGalat={setGalat} />}
            {halaman === 'prestasi' && <TabEkskulPrestasi kelasId={kelasId} mode="prestasi" setGalat={setGalat} />}
            {halaman === 'kenaikan' && <TabKenaikan kelasId={kelasId} setGalat={setGalat} />}
            {halaman === 'cetak' && (
                <TabCetak kelasId={kelasId} terkunci={monitoring?.rapor_cetak_terkunci ?? true} setGalat={setGalat} />
            )}
            {halaman === 'riwayat' && <TabRiwayat kelasId={kelasId} setGalat={setGalat} />}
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

function PratinjauRapor({ rapor, kelasId, onTutup }: { rapor: Rapor; kelasId: number; onTutup: () => void }) {
    return (
        <Modal judul={`Rapor — ${rapor.siswa.nama}`} onTutup={onTutup} lebar="max-w-3xl">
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
                    {(rapor.ekstrakurikuler.length > 0 || rapor.prestasi.length > 0 || rapor.kokurikuler_plain || rapor.pkl) && (
                        <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                            {rapor.ekstrakurikuler.length > 0 && (
                                <div className="rounded-lg bg-slate-50 p-3">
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
                                <div className="rounded-lg bg-slate-50 p-3">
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
                                <div className="rounded-lg bg-slate-50 p-3">
                                    <div className="font-medium text-slate-600">Kokurikuler</div>
                                    <p>{rapor.kokurikuler_plain}</p>
                                </div>
                            )}
                            {rapor.pkl && (
                                <div className="rounded-lg bg-slate-50 p-3">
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
                        <div className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm">
                            <span className="font-medium text-emerald-800">Keputusan: {rapor.keputusan.label}</span>
                            {rapor.keputusan.keterangan ? <span className="text-emerald-700"> — {rapor.keputusan.keterangan}</span> : null}
                        </div>
                    )}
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
    );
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
    const [pelengkapUntuk, setPelengkapUntuk] = useState<BarisHadir | null>(null);
    const [ekskul, setEkskul] = useState<{ kegiatan: string; predikat: string; keterangan: string }[]>([]);
    const [prestasi, setPrestasi] = useState<{ nama_prestasi: string; tingkat: string; keterangan: string }[]>([]);
    const [kokurikulerHtml, setKokurikulerHtml] = useState('');
    const [pkl, setPkl] = useState<{
        nama_perusahaan: string;
        alamat: string;
        tanggal_mulai: string;
        tanggal_selesai: string;
        nilai: string;
        keterangan: string;
    } | null>(null);
    const [keputusan, setKeputusan] = useState('');
    const [keputusanKet, setKeputusanKet] = useState('');
    const [tingkatKelas, setTingkatKelas] = useState(10);
    const [riwayatUntuk, setRiwayatUntuk] = useState<BarisHadir | null>(null);
    const [daftarTa, setDaftarTa] = useState<{ id: number; nama: string }[]>([]);
    const [riwayatTa, setRiwayatTa] = useState('');
    const [riwayatSemester, setRiwayatSemester] = useState('ganjil');
    const [riwayatData, setRiwayatData] = useState<Rapor | null>(null);
    const [riwayatGalat, setRiwayatGalat] = useState<string | null>(null);

    useEffect(() => {
        api.get<{ id: number; nama: string }[]>('/tahun-ajaran')
            .then(setDaftarTa)
            .catch(() => undefined);
    }, []);

    async function muatRiwayat(siswaId: number, ta: string, semester: string) {
        if (!ta) return;
        setRiwayatGalat(null);
        setRiwayatData(null);
        try {
            setRiwayatData(await api.get<Rapor>(`/wali-kelas/riwayat/${siswaId}/${ta}/${semester}`));
        } catch (e) {
            setRiwayatGalat(e instanceof Error ? e.message : 'Riwayat rapor tidak ditemukan.');
        }
    }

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

    async function bukaPelengkap(s: BarisHadir) {
        try {
            const dasar = `/wali-kelas/kelas/${kelasId}`;
            const [e, p, k, pk, kep] = await Promise.all([
                api.get<{ items: { kegiatan: string; predikat: string | null; keterangan: string | null }[] }>(
                    `${dasar}/ekstrakurikuler/${s.siswa_id}`,
                ),
                api.get<{ items: { nama_prestasi: string; tingkat: string | null; keterangan: string | null }[] }>(
                    `${dasar}/prestasi/${s.siswa_id}`,
                ),
                api.get<{ deskripsi_html: string | null }>(`${dasar}/kokurikuler/${s.siswa_id}`),
                api.get<{
                    pkl: {
                        nama_perusahaan: string;
                        alamat: string | null;
                        tanggal_mulai: string | null;
                        tanggal_selesai: string | null;
                        nilai: number | null;
                        keterangan: string | null;
                    } | null;
                }>(`${dasar}/pkl/${s.siswa_id}`),
                api.get<{
                    tingkat: number;
                    siswa: { siswa_id: number; keputusan: string | null; keterangan: string | null }[];
                }>(`${dasar}/keputusan`),
            ]);
            setEkskul(
                e.items.map((x) => ({
                    kegiatan: x.kegiatan,
                    predikat: x.predikat ?? '',
                    keterangan: x.keterangan ?? '',
                })),
            );
            setPrestasi(
                p.items.map((x) => ({
                    nama_prestasi: x.nama_prestasi,
                    tingkat: x.tingkat ?? '',
                    keterangan: x.keterangan ?? '',
                })),
            );
            setKokurikulerHtml(k.deskripsi_html ?? '');
            setPkl(
                pk.pkl
                    ? {
                          nama_perusahaan: pk.pkl.nama_perusahaan,
                          alamat: pk.pkl.alamat ?? '',
                          tanggal_mulai: pk.pkl.tanggal_mulai ?? '',
                          tanggal_selesai: pk.pkl.tanggal_selesai ?? '',
                          nilai: pk.pkl.nilai !== null ? String(pk.pkl.nilai) : '',
                          keterangan: pk.pkl.keterangan ?? '',
                      }
                    : null,
            );
            setTingkatKelas(kep.tingkat);
            const milik = kep.siswa.find((x) => x.siswa_id === s.siswa_id);
            setKeputusan(milik?.keputusan ?? '');
            setKeputusanKet(milik?.keterangan ?? '');
            setPelengkapUntuk(s);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat pelengkap rapor.');
        }
    }

    async function simpanEkskul() {
        if (!pelengkapUntuk) return;
        try {
            await api.put(`/wali-kelas/kelas/${kelasId}/ekstrakurikuler/${pelengkapUntuk.siswa_id}`, { items: ekskul });
            setGalat(null);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan ekstrakurikuler.');
        }
    }

    async function simpanPrestasi() {
        if (!pelengkapUntuk) return;
        try {
            await api.put(`/wali-kelas/kelas/${kelasId}/prestasi/${pelengkapUntuk.siswa_id}`, { items: prestasi });
            setGalat(null);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan prestasi.');
        }
    }

    async function simpanKokurikuler() {
        if (!pelengkapUntuk) return;
        try {
            await api.put(`/wali-kelas/kelas/${kelasId}/kokurikuler/${pelengkapUntuk.siswa_id}`, {
                deskripsi_html: kokurikulerHtml,
            });
            setGalat(null);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan kokurikuler.');
        }
    }

    async function simpanPkl() {
        if (!pelengkapUntuk || !pkl) return;
        try {
            await api.put(`/wali-kelas/kelas/${kelasId}/pkl/${pelengkapUntuk.siswa_id}`, {
                nama_perusahaan: pkl.nama_perusahaan,
                alamat: pkl.alamat || null,
                tanggal_mulai: pkl.tanggal_mulai || null,
                tanggal_selesai: pkl.tanggal_selesai || null,
                nilai: pkl.nilai === '' ? null : Number(pkl.nilai),
                keterangan: pkl.keterangan || null,
            });
            setGalat(null);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan PKL.');
        }
    }

    async function hapusPkl() {
        if (!pelengkapUntuk) return;
        try {
            await api.del(`/wali-kelas/kelas/${kelasId}/pkl/${pelengkapUntuk.siswa_id}`);
            setPkl(null);
            setGalat(null);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menghapus PKL.');
        }
    }

    async function simpanKeputusan() {
        if (!pelengkapUntuk || !keputusan) return;
        try {
            await api.put(`/wali-kelas/kelas/${kelasId}/keputusan/${pelengkapUntuk.siswa_id}`, {
                keputusan,
                keterangan: keputusanKet || null,
            });
            setGalat(null);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan keputusan.');
        }
    }

    return (
        <div>
            <div className="mb-3 flex items-center justify-between">
                <p className="text-sm text-slate-500">Isi catatan, kehadiran, dan pelengkap rapor setiap siswa di sini.</p>
                <button
                    className="rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700 shadow-sm hover:bg-red-100 disabled:opacity-40"
                    disabled={terkunci}
                    title={terkunci ? 'Terkunci: belum semua mapel terkirim' : ''}
                    onClick={() => void unduh(`/wali-kelas/kelas/${kelasId}/rapor-massal.pdf`, 'rapor-massal.pdf')}
                >
                    Cetak Rapor Massal (PDF)
                </button>
            </div>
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
                                        <button className={aksiBiru} onClick={() => void bukaPelengkap(s)}>
                                            <Ikon.Lapisan className="h-3.5 w-3.5" />
                                            Pelengkap
                                        </button>
                                        <button
                                            className={aksiHijau}
                                            onClick={() => {
                                                setRiwayatUntuk(s);
                                                setRiwayatData(null);
                                                setRiwayatGalat(null);
                                                setRiwayatTa('');
                                                setRiwayatSemester('ganjil');
                                            }}
                                        >
                                            <Ikon.Daftar className="h-3.5 w-3.5" />
                                            Riwayat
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

            {riwayatUntuk && (
                <Modal judul={`Riwayat Rapor — ${riwayatUntuk.nama}`} onTutup={() => setRiwayatUntuk(null)} lebar="max-w-3xl">
                    <div className="mb-3 grid grid-cols-[1fr_140px_auto] gap-2">
                        <select
                            className={kelasInput}
                            value={riwayatTa}
                            onChange={(e) => {
                                setRiwayatTa(e.target.value);
                                void muatRiwayat(riwayatUntuk.siswa_id, e.target.value, riwayatSemester);
                            }}
                        >
                            <option value="">— Pilih Tahun Ajaran —</option>
                            {daftarTa.map((t) => (
                                <option key={t.id} value={t.id}>
                                    {t.nama}
                                </option>
                            ))}
                        </select>
                        <select
                            className={kelasInput}
                            value={riwayatSemester}
                            onChange={(e) => {
                                setRiwayatSemester(e.target.value);
                                void muatRiwayat(riwayatUntuk.siswa_id, riwayatTa, e.target.value);
                            }}
                        >
                            <option value="ganjil">Ganjil</option>
                            <option value="genap">Genap</option>
                        </select>
                        <button
                            className={kelasTombol}
                            disabled={!riwayatTa}
                            onClick={() => void muatRiwayat(riwayatUntuk.siswa_id, riwayatTa, riwayatSemester)}
                        >
                            Lihat
                        </button>
                    </div>
                    {riwayatGalat && <p className="mb-2 text-sm text-red-600">{riwayatGalat}</p>}
                    {riwayatData && (
                        <div>
                            <div className="mb-2 text-sm text-slate-600">
                                Kelas {riwayatData.kelas_label} · {riwayatData.tahun_ajaran} · Semester{' '}
                                <span className="capitalize">{riwayatData.semester}</span>
                                {riwayatData.rata_rata !== null ? ` · Rata-rata ${formatNilai(riwayatData.rata_rata)}` : ''}
                                {riwayatData.peringkat ? ` · Peringkat ${riwayatData.peringkat}` : ''}
                            </div>
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                                        <th className="px-3 py-3 text-xs font-semibold tracking-wider uppercase">Mata Pelajaran</th>
                                        <th className="px-3 py-3 text-xs font-semibold tracking-wider uppercase">Nilai</th>
                                        <th className="px-3 py-3 text-xs font-semibold tracking-wider uppercase">Predikat</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {riwayatData.nilai.map((n, i) => (
                                        <tr key={i} className="border-b border-slate-100 last:border-0">
                                            <td className="px-3 py-2">{n.mapel_nama}</td>
                                            <td className="px-3 py-2 font-semibold">{formatNilai(n.nilai_rapor)}</td>
                                            <td className="px-3 py-2">{n.predikat ?? '—'}</td>
                                        </tr>
                                    ))}
                                    {riwayatData.nilai.length === 0 && (
                                        <tr>
                                            <td colSpan={3} className="px-3 py-4 text-center text-slate-400">
                                                Belum ada nilai pada periode ini.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}
                </Modal>
            )}

            {pelengkapUntuk && (
                <Modal judul={`Pelengkap Rapor — ${pelengkapUntuk.nama}`} onTutup={() => setPelengkapUntuk(null)} lebar="max-w-3xl">
                    <div className="max-h-[70vh] space-y-6 overflow-y-auto pr-1">
                        <section>
                            <div className="mb-2 flex items-center justify-between">
                                <h4 className="font-semibold text-slate-700">Ekstrakurikuler</h4>
                                <button
                                    className={kelasTombolKedua}
                                    onClick={() => setEkskul([...ekskul, { kegiatan: '', predikat: '', keterangan: '' }])}
                                >
                                    + Kegiatan
                                </button>
                            </div>
                            {ekskul.map((x, i) => (
                                <div key={i} className="mb-2 grid grid-cols-[1fr_110px_1fr_auto] gap-2">
                                    <input
                                        className={kelasInput}
                                        placeholder="Kegiatan"
                                        value={x.kegiatan}
                                        onChange={(e) => setEkskul(ekskul.map((y, j) => (j === i ? { ...y, kegiatan: e.target.value } : y)))}
                                    />
                                    <input
                                        className={kelasInput}
                                        placeholder="Predikat"
                                        value={x.predikat}
                                        onChange={(e) => setEkskul(ekskul.map((y, j) => (j === i ? { ...y, predikat: e.target.value } : y)))}
                                    />
                                    <input
                                        className={kelasInput}
                                        placeholder="Keterangan"
                                        value={x.keterangan}
                                        onChange={(e) =>
                                            setEkskul(ekskul.map((y, j) => (j === i ? { ...y, keterangan: e.target.value } : y)))
                                        }
                                    />
                                    <button className={aksiUngu} onClick={() => setEkskul(ekskul.filter((_, j) => j !== i))}>
                                        Hapus
                                    </button>
                                </div>
                            ))}
                            {ekskul.length === 0 && <p className="text-sm text-slate-400">Belum ada kegiatan.</p>}
                            <div className="mt-2 flex justify-end">
                                <button className={kelasTombol} onClick={() => void simpanEkskul()}>
                                    Simpan Ekstrakurikuler
                                </button>
                            </div>
                        </section>

                        <section>
                            <div className="mb-2 flex items-center justify-between">
                                <h4 className="font-semibold text-slate-700">Prestasi</h4>
                                <button
                                    className={kelasTombolKedua}
                                    onClick={() => setPrestasi([...prestasi, { nama_prestasi: '', tingkat: '', keterangan: '' }])}
                                >
                                    + Prestasi
                                </button>
                            </div>
                            {prestasi.map((x, i) => (
                                <div key={i} className="mb-2 grid grid-cols-[1fr_130px_1fr_auto] gap-2">
                                    <input
                                        className={kelasInput}
                                        placeholder="Nama prestasi"
                                        value={x.nama_prestasi}
                                        onChange={(e) =>
                                            setPrestasi(prestasi.map((y, j) => (j === i ? { ...y, nama_prestasi: e.target.value } : y)))
                                        }
                                    />
                                    <input
                                        className={kelasInput}
                                        placeholder="Tingkat"
                                        value={x.tingkat}
                                        onChange={(e) =>
                                            setPrestasi(prestasi.map((y, j) => (j === i ? { ...y, tingkat: e.target.value } : y)))
                                        }
                                    />
                                    <input
                                        className={kelasInput}
                                        placeholder="Keterangan"
                                        value={x.keterangan}
                                        onChange={(e) =>
                                            setPrestasi(prestasi.map((y, j) => (j === i ? { ...y, keterangan: e.target.value } : y)))
                                        }
                                    />
                                    <button className={aksiUngu} onClick={() => setPrestasi(prestasi.filter((_, j) => j !== i))}>
                                        Hapus
                                    </button>
                                </div>
                            ))}
                            {prestasi.length === 0 && <p className="text-sm text-slate-400">Belum ada prestasi.</p>}
                            <div className="mt-2 flex justify-end">
                                <button className={kelasTombol} onClick={() => void simpanPrestasi()}>
                                    Simpan Prestasi
                                </button>
                            </div>
                        </section>

                        <section>
                            <h4 className="mb-2 font-semibold text-slate-700">Kokurikuler</h4>
                            <RichText value={kokurikulerHtml} onChange={setKokurikulerHtml} />
                            <div className="mt-2 flex justify-end">
                                <button className={kelasTombol} onClick={() => void simpanKokurikuler()}>
                                    Simpan Kokurikuler
                                </button>
                            </div>
                        </section>

                        <section>
                            <div className="mb-2 flex items-center justify-between">
                                <h4 className="font-semibold text-slate-700">Praktik Kerja Lapangan (PKL)</h4>
                                {!pkl && (
                                    <button
                                        className={kelasTombolKedua}
                                        onClick={() =>
                                            setPkl({
                                                nama_perusahaan: '',
                                                alamat: '',
                                                tanggal_mulai: '',
                                                tanggal_selesai: '',
                                                nilai: '',
                                                keterangan: '',
                                            })
                                        }
                                    >
                                        + Data PKL
                                    </button>
                                )}
                            </div>
                            {pkl ? (
                                <div>
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <label className="block">
                                            <span className="mb-1 block text-sm font-medium text-slate-600">Nama Perusahaan</span>
                                            <input
                                                className={kelasInput}
                                                value={pkl.nama_perusahaan}
                                                onChange={(e) => setPkl({ ...pkl, nama_perusahaan: e.target.value })}
                                            />
                                        </label>
                                        <label className="block">
                                            <span className="mb-1 block text-sm font-medium text-slate-600">Nilai PKL</span>
                                            <input
                                                type="number"
                                                min={0}
                                                max={100}
                                                className={kelasInput}
                                                value={pkl.nilai}
                                                onChange={(e) => setPkl({ ...pkl, nilai: e.target.value })}
                                            />
                                        </label>
                                        <label className="block">
                                            <span className="mb-1 block text-sm font-medium text-slate-600">Tanggal Mulai</span>
                                            <input
                                                type="date"
                                                className={kelasInput}
                                                value={pkl.tanggal_mulai}
                                                onChange={(e) => setPkl({ ...pkl, tanggal_mulai: e.target.value })}
                                            />
                                        </label>
                                        <label className="block">
                                            <span className="mb-1 block text-sm font-medium text-slate-600">Tanggal Selesai</span>
                                            <input
                                                type="date"
                                                className={kelasInput}
                                                value={pkl.tanggal_selesai}
                                                onChange={(e) => setPkl({ ...pkl, tanggal_selesai: e.target.value })}
                                            />
                                        </label>
                                        <label className="block sm:col-span-2">
                                            <span className="mb-1 block text-sm font-medium text-slate-600">Alamat</span>
                                            <input
                                                className={kelasInput}
                                                value={pkl.alamat}
                                                onChange={(e) => setPkl({ ...pkl, alamat: e.target.value })}
                                            />
                                        </label>
                                        <label className="block sm:col-span-2">
                                            <span className="mb-1 block text-sm font-medium text-slate-600">Keterangan</span>
                                            <input
                                                className={kelasInput}
                                                value={pkl.keterangan}
                                                onChange={(e) => setPkl({ ...pkl, keterangan: e.target.value })}
                                            />
                                        </label>
                                    </div>
                                    <div className="mt-2 flex justify-end gap-2">
                                        <button className={aksiUngu} onClick={() => void hapusPkl()}>
                                            Hapus PKL
                                        </button>
                                        <button className={kelasTombol} onClick={() => void simpanPkl()}>
                                            Simpan PKL
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <p className="text-sm text-slate-400">Tidak ada data PKL semester ini.</p>
                            )}
                        </section>

                        <section>
                            <h4 className="mb-2 font-semibold text-slate-700">
                                {tingkatKelas >= 12 ? 'Keputusan Kelulusan' : 'Keputusan Kenaikan Kelas'}
                            </h4>
                            <div className="grid gap-3 sm:grid-cols-2">
                                <label className="block">
                                    <span className="mb-1 block text-sm font-medium text-slate-600">Keputusan</span>
                                    <select className={kelasInput} value={keputusan} onChange={(e) => setKeputusan(e.target.value)}>
                                        <option value="">— Belum diputuskan —</option>
                                        {tingkatKelas >= 12 ? (
                                            <>
                                                <option value="lulus">Lulus</option>
                                                <option value="tidak_lulus">Tidak Lulus</option>
                                            </>
                                        ) : (
                                            <>
                                                <option value="naik">Naik Kelas</option>
                                                <option value="tidak_naik">Tidak Naik Kelas</option>
                                            </>
                                        )}
                                    </select>
                                </label>
                                <label className="block">
                                    <span className="mb-1 block text-sm font-medium text-slate-600">Keterangan</span>
                                    <input
                                        className={kelasInput}
                                        value={keputusanKet}
                                        onChange={(e) => setKeputusanKet(e.target.value)}
                                    />
                                </label>
                            </div>
                            <div className="mt-2 flex justify-end">
                                <button className={kelasTombol} disabled={!keputusan} onClick={() => void simpanKeputusan()}>
                                    Simpan Keputusan
                                </button>
                            </div>
                        </section>
                    </div>
                </Modal>
            )}

            {rapor && <PratinjauRapor rapor={rapor} kelasId={kelasId} onTutup={() => setRapor(null)} />}
        </div>
    );
}

// ---------- Halaman Informasi Kelas ----------

function InfoKelas({ kelasId, label, monitoring }: { kelasId: number; label: string; monitoring: Monitoring | null }) {
    const [info, setInfo] = useState<KelasSaya | null>(null);

    useEffect(() => {
        api.get<KelasSaya[]>('/wali-kelas/kelas-saya')
            .then((k) => setInfo(k.find((x) => x.id === kelasId) ?? null))
            .catch(() => undefined);
    }, [kelasId]);

    const kartu: [string, string][] = [
        ['Kelas', label],
        ['Jumlah Siswa', info ? String(info.jumlah_siswa) : '—'],
        ['Total Mata Pelajaran', info ? String(info.total_mapel) : '—'],
        ['Nilai Terkirim', info ? `${info.mapel_terkirim}/${info.total_mapel} mapel` : '—'],
        ['Nilai Tervalidasi Admin', info ? `${info.mapel_tervalidasi}/${info.total_mapel} mapel` : '—'],
        ['Izin Penerbitan Rapor', info ? (info.penerbitan_dibuka ? 'Dibuka' : 'Belum dibuka admin') : '—'],
        [
            'Ketidakhadiran Kelas (semester ini)',
            info ? `Sakit ${info.kehadiran_total.sakit} · Izin ${info.kehadiran_total.izin} · Alpa ${info.kehadiran_total.alpa} hari` : '—',
        ],
        ['Status Cetak Rapor', monitoring ? (monitoring.rapor_cetak_terkunci ? 'Terkunci' : 'Siap dicetak') : '—'],
    ];

    return (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {kartu.map(([judul, isi]) => (
                <div key={judul} className="rounded-xl bg-white p-4 shadow-sm">
                    <div className="text-sm text-slate-500">{judul}</div>
                    <div className="mt-1 font-semibold text-slate-800">{isi}</div>
                </div>
            ))}
            <p className="text-xs text-slate-400 sm:col-span-2 lg:col-span-3">
                Tahun ajaran dan semester mengikuti konteks pada bagian atas halaman. Identitas wali kelas adalah akun yang
                sedang masuk.
            </p>
        </div>
    );
}

// ---------- Halaman Rekap Absensi ----------

function TabRekapAbsensi({ kelasId, setGalat }: { kelasId: number; setGalat: (s: string | null) => void }) {
    const [daftar, setDaftar] = useState<BarisHadir[]>([]);
    const [ubah, setUbah] = useState<BarisHadir | null>(null);
    const [form, setForm] = useState({ sakit: 0, izin: 0, alpa: 0 });

    const muat = useCallback(async () => {
        try {
            const d = await api.get<{ siswa: BarisHadir[] }>(`/wali-kelas/kelas/${kelasId}/kehadiran`);
            setDaftar(d.siswa);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat rekap absensi.');
        }
    }, [kelasId, setGalat]);

    useEffect(() => {
        void muat();
    }, [muat]);

    async function simpan() {
        if (!ubah) return;
        try {
            await api.put(`/wali-kelas/kelas/${kelasId}/kehadiran/${ubah.siswa_id}`, form);
            setUbah(null);
            await muat();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan kehadiran.');
        }
    }

    return (
        <div>
            <p className="mb-3 text-sm text-slate-500">Rekap ketidakhadiran semester ini per siswa (dalam hari).</p>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Siswa</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Sakit</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Izin</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Alpa</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>
                        {daftar.map((s) => (
                            <tr key={s.siswa_id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 hover:bg-blue-50/60 last:border-0">
                                <td className="px-4 py-3">{s.nama}</td>
                                <td className="px-4 py-3">{s.sakit}</td>
                                <td className="px-4 py-3">{s.izin}</td>
                                <td className="px-4 py-3">{s.alpa}</td>
                                <td className="px-4 py-3">
                                    <button
                                        className={aksiHijau}
                                        onClick={() => {
                                            setUbah(s);
                                            setForm({ sakit: s.sakit, izin: s.izin, alpa: s.alpa });
                                        }}
                                    >
                                        <Ikon.Pensil className="h-3.5 w-3.5" />
                                        Ubah
                                    </button>
                                </td>
                            </tr>
                        ))}
                        {daftar.length === 0 && (
                            <tr>
                                <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                                    Belum ada siswa di kelas ini.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
            {ubah && (
                <Modal judul={`Kehadiran — ${ubah.nama}`} onTutup={() => setUbah(null)}>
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
                                    value={form[kunci]}
                                    onChange={(e) => setForm({ ...form, [kunci]: Number(e.target.value) })}
                                />
                            </label>
                        ))}
                    </div>
                    <div className="mt-4 flex justify-end gap-2">
                        <button className={kelasTombolKedua} onClick={() => setUbah(null)}>
                            Batal
                        </button>
                        <button className={kelasTombol} onClick={() => void simpan()}>
                            Simpan Kehadiran
                        </button>
                    </div>
                </Modal>
            )}
        </div>
    );
}

// ---------- Halaman Catatan & Perkembangan Karakter ----------

function TabCatatanKarakter({
    kelasId,
    mode,
    setGalat,
}: {
    kelasId: number;
    mode: 'catatan' | 'karakter';
    setGalat: (s: string | null) => void;
}) {
    const [daftar, setDaftar] = useState<BarisHadir[]>([]);
    const [untuk, setUntuk] = useState<BarisHadir | null>(null);
    const [html, setHtml] = useState('');

    useEffect(() => {
        api.get<{ siswa: BarisHadir[] }>(`/wali-kelas/kelas/${kelasId}/kehadiran`)
            .then((d) => setDaftar(d.siswa))
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat daftar siswa.'));
    }, [kelasId, setGalat]);

    async function buka(s: BarisHadir) {
        try {
            const d = await api.get<{ catatan_html: string | null; karakter_html: string | null }>(
                `/wali-kelas/kelas/${kelasId}/catatan/${s.siswa_id}`,
            );
            setHtml((mode === 'catatan' ? d.catatan_html : d.karakter_html) ?? '');
            setUntuk(s);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat isi.');
        }
    }

    async function simpan() {
        if (!untuk) return;
        try {
            if (mode === 'catatan') {
                await api.put(`/wali-kelas/kelas/${kelasId}/catatan/${untuk.siswa_id}`, { catatan_html: html });
            } else {
                await api.put(`/wali-kelas/kelas/${kelasId}/karakter/${untuk.siswa_id}`, { karakter_html: html });
            }
            setUntuk(null);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan.');
        }
    }

    const judul = mode === 'catatan' ? 'Catatan Wali Kelas' : 'Perkembangan Karakter';

    return (
        <div>
            <p className="mb-3 text-sm text-slate-500">
                {mode === 'catatan'
                    ? 'Catatan perkembangan dan evaluasi siswa yang tampil pada rapor.'
                    : 'Catatan perkembangan sikap atau karakter siswa sesuai format sekolah.'}
            </p>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Siswa</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>
                        {daftar.map((s) => (
                            <tr key={s.siswa_id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 hover:bg-blue-50/60 last:border-0">
                                <td className="px-4 py-3">{s.nama}</td>
                                <td className="px-4 py-3">
                                    <button className={aksiBiru} onClick={() => void buka(s)}>
                                        <Ikon.Berkas className="h-3.5 w-3.5" />
                                        Isi {judul}
                                    </button>
                                </td>
                            </tr>
                        ))}
                        {daftar.length === 0 && (
                            <tr>
                                <td colSpan={2} className="px-4 py-6 text-center text-slate-400">
                                    Belum ada siswa di kelas ini.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
            {untuk && (
                <Modal judul={`${judul} — ${untuk.nama}`} onTutup={() => setUntuk(null)} lebar="max-w-2xl">
                    <RichText value={html} onChange={setHtml} />
                    <div className="mt-4 flex justify-end gap-2">
                        <button className={kelasTombolKedua} onClick={() => setUntuk(null)}>
                            Batal
                        </button>
                        <button className={kelasTombol} onClick={() => void simpan()}>
                            Simpan
                        </button>
                    </div>
                </Modal>
            )}
        </div>
    );
}

// ---------- Halaman Ekstrakurikuler & Prestasi ----------

type BarisPelengkap = { a: string; b: string; c: string };

function TabEkskulPrestasi({
    kelasId,
    mode,
    setGalat,
}: {
    kelasId: number;
    mode: 'ekskul' | 'prestasi';
    setGalat: (s: string | null) => void;
}) {
    const [daftar, setDaftar] = useState<BarisHadir[]>([]);
    const [terbuka, setTerbuka] = useState<number | null>(null);
    const [baris, setBaris] = useState<BarisPelengkap[]>([]);

    const segmen = mode === 'ekskul' ? 'ekstrakurikuler' : 'prestasi';
    const labelA = mode === 'ekskul' ? 'Kegiatan' : 'Nama prestasi';
    const labelB = mode === 'ekskul' ? 'Predikat' : 'Tingkat';

    useEffect(() => {
        api.get<{ siswa: BarisHadir[] }>(`/wali-kelas/kelas/${kelasId}/kehadiran`)
            .then((d) => setDaftar(d.siswa))
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat daftar siswa.'));
    }, [kelasId, setGalat]);

    async function buka(siswaId: number) {
        if (terbuka === siswaId) {
            setTerbuka(null);
            return;
        }
        try {
            const d = await api.get<{ items: Record<string, string | null>[] }>(
                `/wali-kelas/kelas/${kelasId}/${segmen}/${siswaId}`,
            );
            setBaris(
                d.items.map((x) =>
                    mode === 'ekskul'
                        ? { a: x.kegiatan ?? '', b: x.predikat ?? '', c: x.keterangan ?? '' }
                        : { a: x.nama_prestasi ?? '', b: x.tingkat ?? '', c: x.keterangan ?? '' },
                ),
            );
            setTerbuka(siswaId);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat data.');
        }
    }

    async function simpan(siswaId: number) {
        const items = baris.map((r) =>
            mode === 'ekskul' ? { kegiatan: r.a, predikat: r.b, keterangan: r.c } : { nama_prestasi: r.a, tingkat: r.b, keterangan: r.c },
        );
        try {
            await api.put(`/wali-kelas/kelas/${kelasId}/${segmen}/${siswaId}`, { items });
            setGalat(null);
            setTerbuka(null);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan data.');
        }
    }

    return (
        <div className="space-y-2">
            {daftar.map((s) => (
                <div key={s.siswa_id} className="rounded-xl border border-slate-200 bg-white">
                    <button className="flex w-full items-center justify-between px-4 py-3 text-left" onClick={() => void buka(s.siswa_id)}>
                        <span className="font-medium text-slate-800">{s.nama}</span>
                        <Ikon.PanahBawah className={`h-4 w-4 text-slate-400 transition-transform ${terbuka === s.siswa_id ? '' : '-rotate-90'}`} />
                    </button>
                    {terbuka === s.siswa_id && (
                        <div className="border-t border-slate-100 px-4 py-3">
                            {baris.map((r, i) => (
                                <div key={i} className="mb-2 grid grid-cols-[1fr_130px_1fr_auto] gap-2">
                                    <input
                                        className={kelasInput}
                                        placeholder={labelA}
                                        value={r.a}
                                        onChange={(e) => setBaris(baris.map((y, j) => (j === i ? { ...y, a: e.target.value } : y)))}
                                    />
                                    <input
                                        className={kelasInput}
                                        placeholder={labelB}
                                        value={r.b}
                                        onChange={(e) => setBaris(baris.map((y, j) => (j === i ? { ...y, b: e.target.value } : y)))}
                                    />
                                    <input
                                        className={kelasInput}
                                        placeholder="Keterangan"
                                        value={r.c}
                                        onChange={(e) => setBaris(baris.map((y, j) => (j === i ? { ...y, c: e.target.value } : y)))}
                                    />
                                    <button className={aksiUngu} onClick={() => setBaris(baris.filter((_, j) => j !== i))}>
                                        Hapus
                                    </button>
                                </div>
                            ))}
                            <div className="mt-2 flex justify-between">
                                <button className={kelasTombolKedua} onClick={() => setBaris([...baris, { a: '', b: '', c: '' }])}>
                                    + Baris
                                </button>
                                <button className={kelasTombol} onClick={() => void simpan(s.siswa_id)}>
                                    Simpan
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            ))}
            {daftar.length === 0 && <p className="py-3 text-center text-sm text-slate-400">Belum ada siswa di kelas ini.</p>}
        </div>
    );
}

// ---------- Halaman Rekomendasi Kenaikan ----------

function TabKenaikan({ kelasId, setGalat }: { kelasId: number; setGalat: (s: string | null) => void }) {
    const [tingkat, setTingkat] = useState(10);
    const [baris, setBaris] = useState<{ siswa_id: number; nama: string; keputusan: string; keterangan: string }[]>([]);

    useEffect(() => {
        Promise.all([
            api.get<{ siswa: BarisHadir[] }>(`/wali-kelas/kelas/${kelasId}/kehadiran`),
            api.get<{ tingkat: number; siswa: { siswa_id: number; keputusan: string | null; keterangan: string | null }[] }>(
                `/wali-kelas/kelas/${kelasId}/keputusan`,
            ),
        ])
            .then(([hadir, kep]) => {
                setTingkat(kep.tingkat);
                setBaris(
                    hadir.siswa.map((s) => {
                        const k = kep.siswa.find((x) => x.siswa_id === s.siswa_id);
                        return {
                            siswa_id: s.siswa_id,
                            nama: s.nama,
                            keputusan: k?.keputusan ?? '',
                            keterangan: k?.keterangan ?? '',
                        };
                    }),
                );
            })
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat keputusan.'));
    }, [kelasId, setGalat]);

    async function simpan(siswaId: number) {
        const r = baris.find((x) => x.siswa_id === siswaId);
        if (!r || !r.keputusan) return;
        try {
            await api.put(`/wali-kelas/kelas/${kelasId}/keputusan/${siswaId}`, {
                keputusan: r.keputusan,
                keterangan: r.keterangan || null,
            });
            setGalat(null);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan keputusan.');
        }
    }

    return (
        <div>
            <p className="mb-3 text-sm text-slate-500">
                Rekomendasi {tingkat >= 12 ? 'kelulusan' : 'kenaikan kelas'} per siswa. Keputusan akhir mengikuti kebijakan sekolah.
            </p>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Siswa</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Keputusan</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Keterangan</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>
                        {baris.map((r) => (
                            <tr key={r.siswa_id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 last:border-0">
                                <td className="px-4 py-3">{r.nama}</td>
                                <td className="px-4 py-2">
                                    <select
                                        className={kelasInput}
                                        value={r.keputusan}
                                        onChange={(e) =>
                                            setBaris(baris.map((x) => (x.siswa_id === r.siswa_id ? { ...x, keputusan: e.target.value } : x)))
                                        }
                                    >
                                        <option value="">— Belum diputuskan —</option>
                                        {tingkat >= 12 ? (
                                            <>
                                                <option value="lulus">Lulus</option>
                                                <option value="tidak_lulus">Tidak Lulus</option>
                                            </>
                                        ) : (
                                            <>
                                                <option value="naik">Naik Kelas</option>
                                                <option value="tidak_naik">Tidak Naik Kelas</option>
                                            </>
                                        )}
                                    </select>
                                </td>
                                <td className="px-4 py-2">
                                    <input
                                        className={kelasInput}
                                        value={r.keterangan}
                                        onChange={(e) =>
                                            setBaris(baris.map((x) => (x.siswa_id === r.siswa_id ? { ...x, keterangan: e.target.value } : x)))
                                        }
                                    />
                                </td>
                                <td className="px-4 py-2">
                                    <button className={kelasTombol} disabled={!r.keputusan} onClick={() => void simpan(r.siswa_id)}>
                                        Simpan
                                    </button>
                                </td>
                            </tr>
                        ))}
                        {baris.length === 0 && (
                            <tr>
                                <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                                    Belum ada siswa di kelas ini.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

// ---------- Halaman Cetak Rapor ----------

function TabCetak({ kelasId, terkunci, setGalat }: { kelasId: number; terkunci: boolean; setGalat: (s: string | null) => void }) {
    const [daftar, setDaftar] = useState<BarisHadir[]>([]);
    const [rapor, setRapor] = useState<Rapor | null>(null);

    useEffect(() => {
        api.get<{ siswa: BarisHadir[] }>(`/wali-kelas/kelas/${kelasId}/kehadiran`)
            .then((d) => setDaftar(d.siswa))
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat daftar siswa.'));
    }, [kelasId, setGalat]);

    async function bukaRapor(s: BarisHadir) {
        try {
            setRapor(await api.get<Rapor>(`/wali-kelas/kelas/${kelasId}/rapor/${s.siswa_id}`));
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Rapor belum dapat dibuka.');
        }
    }

    return (
        <div>
            <div className="mb-3 flex items-center justify-between">
                <p className="text-sm text-slate-500">Pratinjau, unduh, dan cetak rapor per siswa atau satu kelas sekaligus.</p>
                <button
                    className="rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700 shadow-sm hover:bg-red-100 disabled:opacity-40"
                    disabled={terkunci}
                    title={terkunci ? 'Terkunci: nilai belum lengkap, belum divalidasi, atau penerbitan belum dibuka' : ''}
                    onClick={() => void unduh(`/wali-kelas/kelas/${kelasId}/rapor-massal.pdf`, 'rapor-massal.pdf')}
                >
                    Cetak Rapor Massal (PDF)
                </button>
            </div>
            {terkunci && (
                <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700">
                    Cetak rapor masih terkunci: nilai belum lengkap, belum divalidasi admin, atau izin penerbitan belum dibuka.
                </p>
            )}
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Siswa</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>
                        {daftar.map((s) => (
                            <tr key={s.siswa_id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 hover:bg-blue-50/60 last:border-0">
                                <td className="px-4 py-3">{s.nama}</td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                    <div className="flex flex-wrap gap-1.5">
                                        <button className={aksiBiru} disabled={terkunci} onClick={() => void bukaRapor(s)}>
                                            <Ikon.Berkas className="h-3.5 w-3.5" />
                                            Pratinjau
                                        </button>
                                        <button
                                            className={aksiUngu}
                                            disabled={terkunci}
                                            onClick={() => void unduh(`/wali-kelas/kelas/${kelasId}/rapor/${s.siswa_id}/pdf`, 'rapor.pdf')}
                                        >
                                            <Ikon.Printer className="h-3.5 w-3.5" />
                                            PDF
                                        </button>
                                        <button
                                            className={aksiBiru}
                                            disabled={terkunci}
                                            onClick={() => void unduh(`/wali-kelas/kelas/${kelasId}/rapor/${s.siswa_id}/docx`, 'rapor.docx')}
                                        >
                                            <Ikon.Berkas className="h-3.5 w-3.5" />
                                            Word
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                        {daftar.length === 0 && (
                            <tr>
                                <td colSpan={2} className="px-4 py-6 text-center text-slate-400">
                                    Belum ada siswa di kelas ini.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
            {rapor && <PratinjauRapor rapor={rapor} kelasId={kelasId} onTutup={() => setRapor(null)} />}
        </div>
    );
}

// ---------- Halaman Riwayat Rapor ----------

function TabRiwayat({ kelasId, setGalat }: { kelasId: number; setGalat: (s: string | null) => void }) {
    const [daftar, setDaftar] = useState<BarisHadir[]>([]);
    const [daftarTa, setDaftarTa] = useState<{ id: number; nama: string }[]>([]);
    const [siswaId, setSiswaId] = useState('');
    const [ta, setTa] = useState('');
    const [semester, setSemester] = useState('ganjil');
    const [data, setData] = useState<Rapor | null>(null);
    const [galatRiwayat, setGalatRiwayat] = useState<string | null>(null);

    useEffect(() => {
        api.get<{ siswa: BarisHadir[] }>(`/wali-kelas/kelas/${kelasId}/kehadiran`)
            .then((d) => setDaftar(d.siswa))
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat daftar siswa.'));
        api.get<{ id: number; nama: string }[]>('/tahun-ajaran')
            .then(setDaftarTa)
            .catch(() => undefined);
    }, [kelasId, setGalat]);

    async function lihat() {
        if (!siswaId || !ta) return;
        setGalatRiwayat(null);
        setData(null);
        try {
            setData(await api.get<Rapor>(`/wali-kelas/riwayat/${siswaId}/${ta}/${semester}`));
        } catch (e) {
            setGalatRiwayat(e instanceof Error ? e.message : 'Riwayat rapor tidak ditemukan.');
        }
    }

    return (
        <div>
            <div className="mb-3 grid gap-2 sm:grid-cols-[1fr_1fr_140px_auto]">
                <select className={kelasInput} value={siswaId} onChange={(e) => setSiswaId(e.target.value)}>
                    <option value="">— Pilih Siswa —</option>
                    {daftar.map((s) => (
                        <option key={s.siswa_id} value={s.siswa_id}>
                            {s.nama}
                        </option>
                    ))}
                </select>
                <select className={kelasInput} value={ta} onChange={(e) => setTa(e.target.value)}>
                    <option value="">— Pilih Tahun Ajaran —</option>
                    {daftarTa.map((t) => (
                        <option key={t.id} value={t.id}>
                            {t.nama}
                        </option>
                    ))}
                </select>
                <select className={kelasInput} value={semester} onChange={(e) => setSemester(e.target.value)}>
                    <option value="ganjil">Ganjil</option>
                    <option value="genap">Genap</option>
                </select>
                <button className={kelasTombol} disabled={!siswaId || !ta} onClick={() => void lihat()}>
                    Lihat
                </button>
            </div>
            {galatRiwayat && <p className="mb-2 text-sm text-red-600">{galatRiwayat}</p>}
            {data && (
                <div className="rounded-xl bg-white p-4 shadow-sm">
                    <div className="mb-2 text-sm text-slate-600">
                        Kelas {data.kelas_label} · {data.tahun_ajaran} · Semester <span className="capitalize">{data.semester}</span>
                        {data.rata_rata !== null ? ` · Rata-rata ${formatNilai(data.rata_rata)}` : ''}
                        {data.peringkat ? ` · Peringkat ${data.peringkat}` : ''}
                    </div>
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                                <th className="px-3 py-3 text-xs font-semibold tracking-wider uppercase">Mata Pelajaran</th>
                                <th className="px-3 py-3 text-xs font-semibold tracking-wider uppercase">Nilai</th>
                                <th className="px-3 py-3 text-xs font-semibold tracking-wider uppercase">Predikat</th>
                            </tr>
                        </thead>
                        <tbody>
                            {data.nilai.map((n, i) => (
                                <tr key={i} className="border-b border-slate-100 last:border-0">
                                    <td className="px-3 py-2">{n.mapel_nama}</td>
                                    <td className="px-3 py-2 font-semibold">{formatNilai(n.nilai_rapor)}</td>
                                    <td className="px-3 py-2">{n.predikat ?? '—'}</td>
                                </tr>
                            ))}
                            {data.nilai.length === 0 && (
                                <tr>
                                    <td colSpan={3} className="px-3 py-4 text-center text-slate-400">
                                        Belum ada nilai pada periode ini.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
