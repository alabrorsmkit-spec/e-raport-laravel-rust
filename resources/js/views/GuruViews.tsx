import { useCallback, useEffect, useRef, useState } from 'react';
import { api, formatNilai, unduh, unggah } from '../lib/api';
import RichText from '../components/RichText';
import {
    Ikon,
    Modal,
    PesanGalat,
    aksiAbu,
    aksiBiru,
    aksiHapus,
    aksiUbah,
    kelasInput,
    kelasTombol,
    kelasTombolHijau,
    kelasTombolKedua,
} from '../components/ui';

interface GrupKelas {
    mapel_id: number;
    mapel_nama: string;
    kelas: {
        id: number;
        kelas_id: number;
        kelas_label: string;
        status: string;
        status_label: string;
        status_validasi: string;
        catatan_validasi: string | null;
    }[];
}

interface Tp {
    id: number;
    urutan: number;
    judul: string;
    ringkasan_html: string | null;
    batas_ketercapaian: number;
}

interface SiswaPenilaian {
    siswa_id: number;
    nama: string;
    nis: string;
    rerata_sumatif: number | null;
    nilai_sas: number | null;
    nilai_rapor: number | null;
    predikat: string | null;
    capaian_html: string | null;
    capaian_plain: string | null;
    capaian_manual: boolean;
    lengkap: boolean;
    alasan: string | null;
}

interface BerandaGuru {
    jumlah_mapel: number;
    jumlah_kelas: number;
    jumlah_siswa: number;
    jumlah_pengampu: number;
    jumlah_terkirim: number;
    jumlah_tervalidasi: number;
    jadwal: {
        id: number;
        hari: string;
        jam_mulai: string;
        jam_selesai: string;
        ruang: string | null;
        mapel_nama: string | null;
        kelas_label: string | null;
        semester: string;
    }[];
}

export function GuruBeranda({
    onBuka,
    onProfil,
}: {
    onBuka: (gmkId: number, label: string) => void;
    onProfil?: () => void;
}) {
    const [grup, setGrup] = useState<GrupKelas[]>([]);
    const [beranda, setBeranda] = useState<BerandaGuru | null>(null);
    const [galat, setGalat] = useState<string | null>(null);

    useEffect(() => {
        api.get<BerandaGuru>('/guru/beranda')
            .then(setBeranda)
            .catch(() => undefined);
    }, []);

    useEffect(() => {
        api.get<GrupKelas[]>('/guru/kelas-anda')
            .then(setGrup)
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat kelas.'));
    }, []);

    return (
        <div>
            <h2 className="mb-4 border-l-4 border-hijau-rdm pl-3 text-xl font-bold text-slate-800">Kelas Anda</h2>
            <PesanGalat teks={galat} />
            {beranda && (
                <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
                    {[
                        ['Mata Pelajaran', beranda.jumlah_mapel, 'text-slate-800'],
                        ['Kelas Diampu', beranda.jumlah_kelas, 'text-slate-800'],
                        ['Total Siswa', beranda.jumlah_siswa, 'text-slate-800'],
                        [
                            'Terkirim',
                            `${beranda.jumlah_terkirim}/${beranda.jumlah_pengampu}`,
                            'text-emerald-600',
                        ],
                        [
                            'Tervalidasi',
                            `${beranda.jumlah_tervalidasi}/${beranda.jumlah_pengampu}`,
                            'text-blue-600',
                        ],
                    ].map(([label, nilai, warna]) => (
                        <div key={label as string} className="rounded-xl bg-white p-4 shadow-sm">
                            <div className={`text-2xl font-bold ${warna}`}>{nilai}</div>
                            <div className="text-sm text-slate-500">{label}</div>
                        </div>
                    ))}
                </div>
            )}
            <div className="mb-4 rounded-xl bg-white p-4 shadow-sm">
                <h3 className="mb-3 font-semibold text-slate-700">Menu Cepat</h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                        {
                            label: 'Input Nilai',
                            ikon: <Ikon.Pensil className="h-7 w-7" />,
                            warna: 'bg-sky-100 text-sky-600',
                            aksi: () => {
                                for (const g of grup) {
                                    const target = g.kelas.find((k) => k.status !== 'terkirim') ?? g.kelas[0];
                                    if (target) {
                                        onBuka(target.id, `${g.mapel_nama} — Kelas ${target.kelas_label}`);
                                        return;
                                    }
                                }
                            },
                        },
                        {
                            label: 'Kelas Saya',
                            ikon: <Ikon.ParaPengguna className="h-7 w-7" />,
                            warna: 'bg-emerald-100 text-emerald-600',
                            aksi: () => document.getElementById('daftar-kelas-anda')?.scrollIntoView({ behavior: 'smooth' }),
                        },
                        {
                            label: 'Jadwal Mengajar',
                            ikon: <Ikon.Kalender className="h-7 w-7" />,
                            warna: 'bg-amber-100 text-amber-600',
                            aksi: () =>
                                (document.getElementById('jadwal-mengajar') ?? document.getElementById('daftar-kelas-anda'))?.scrollIntoView({
                                    behavior: 'smooth',
                                }),
                        },
                        {
                            label: 'Profil & Ganti Sandi',
                            ikon: <Ikon.Pengguna className="h-7 w-7" />,
                            warna: 'bg-violet-100 text-violet-600',
                            aksi: () => onProfil?.(),
                        },
                    ].map((m) => (
                        <button
                            key={m.label}
                            onClick={m.aksi}
                            className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 px-3 py-4 hover:border-blue-400 hover:shadow"
                        >
                            <span className={`flex h-12 w-12 items-center justify-center rounded-full ${m.warna}`}>{m.ikon}</span>
                            <span className="text-sm font-medium text-slate-700">{m.label}</span>
                        </button>
                    ))}
                </div>
            </div>
            {beranda && beranda.jadwal.length > 0 && (
                <div id="jadwal-mengajar" className="mb-4 rounded-xl bg-white p-4 shadow-sm">
                    <h3 className="mb-3 font-semibold text-slate-700">Jadwal Mengajar</h3>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {beranda.jadwal.map((j) => (
                            <div key={j.id} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
                                <div className="font-medium text-slate-800">
                                    {j.hari} · {j.jam_mulai}–{j.jam_selesai}
                                </div>
                                <div className="text-slate-500">
                                    {j.mapel_nama ?? '-'} — Kelas {j.kelas_label ?? '-'}
                                    {j.ruang ? ` · Ruang ${j.ruang}` : ''} · <span className="capitalize">{j.semester}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
            <div id="daftar-kelas-anda" className="space-y-4">
                {grup.map((g) => (
                    <div key={g.mapel_id} className="rounded-xl bg-white p-4 shadow-sm">
                        <h3 className="mb-3 font-semibold text-slate-700">{g.mapel_nama}</h3>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {g.kelas.map((k) => (
                                <button
                                    key={k.id}
                                    onClick={() => onBuka(k.id, `${g.mapel_nama} — Kelas ${k.kelas_label}`)}
                                    className="rounded-xl border border-slate-200 p-4 text-left hover:border-blue-400 hover:shadow"
                                >
                                    <div className="font-medium text-slate-800">Kelas {k.kelas_label}</div>
                                    <span
                                        className={`mt-2 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                                            k.status === 'terkirim'
                                                ? 'bg-emerald-100 text-emerald-700'
                                                : k.status === 'lengkap_belum_dikirim'
                                                  ? 'bg-sky-100 text-sky-700'
                                                  : 'bg-amber-100 text-amber-700'
                                        }`}
                                    >
                                        {k.status_label}
                                    </span>
                                    {k.status === 'terkirim' && k.status_validasi === 'menunggu' && (
                                        <span className="mt-1 ml-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                                            Menunggu Validasi
                                        </span>
                                    )}
                                    {k.status_validasi === 'diterima' && (
                                        <span className="mt-1 ml-1 inline-block rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
                                            Diterima Admin
                                        </span>
                                    )}
                                    {k.status_validasi === 'dikembalikan' && (
                                        <div className="mt-2 rounded-lg bg-red-50 px-2 py-1.5 text-xs text-red-700">
                                            Dikembalikan admin{k.catatan_validasi ? `: ${k.catatan_validasi}` : ''} — silakan
                                            perbaiki lalu kirim ulang.
                                        </div>
                                    )}
                                </button>
                            ))}
                        </div>
                    </div>
                ))}
                {grup.length === 0 && <p className="text-sm text-slate-400">Belum ada pengampu pada konteks ini.</p>}
            </div>
        </div>
    );
}

const TAB = ['bobot', 'tp', 'sumatif', 'sas', 'penilaian'] as const;
type Tab = (typeof TAB)[number];
const LABEL_TAB: Record<Tab, string> = {
    bobot: 'Bobot & Predikat',
    tp: 'TP / Lingkup Materi',
    sumatif: 'Nilai Sumatif',
    sas: 'Nilai SAS',
    penilaian: 'Penilaian & Kirim',
};

export function GuruPengampu({
    gmkId,
    label,
    onKembali,
}: {
    gmkId: number;
    label: string;
    onKembali: () => void;
}) {
    const [tab, setTab] = useState<Tab>('bobot');
    const [terkirim, setTerkirim] = useState(false);
    const [galat, setGalat] = useState<string | null>(null);
    const berkasImpor = useRef<HTMLInputElement>(null);

    async function lakukanImpor(file: File) {
        try {
            const hasil = await unggah<{ terisi: number; kesalahan: string[] }>(
                `/guru/guru-mapel-kelas/${gmkId}/impor-nilai`,
                file,
            );
            setGalat(
                hasil.kesalahan.length > 0
                    ? `Impor selesai: ${hasil.terisi} nilai terisi. ${hasil.kesalahan.join(' ')}`
                    : null,
            );
            if (hasil.kesalahan.length === 0) window.alert(`Impor selesai: ${hasil.terisi} nilai terisi.`);
            setTab('penilaian');
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Impor gagal.');
        }
    }

    const muatStatus = useCallback(async () => {
        try {
            const p = await api.get<{ pengampu: { dikirim_pada: string | null } }>(
                `/guru/guru-mapel-kelas/${gmkId}/penilaian`,
            );
            setTerkirim(!!p.pengampu.dikirim_pada);
        } catch {
            // abaikan
        }
    }, [gmkId]);

    useEffect(() => {
        void muatStatus();
    }, [muatStatus]);

    return (
        <div>
            <button className="mb-2 text-sm text-blue-700 hover:underline" onClick={onKembali}>
                ← Kembali ke Kelas Anda
            </button>
            <div className="mb-4 flex items-center gap-3">
                <h2 className="border-l-4 border-hijau-rdm pl-3 text-xl font-bold text-slate-800">{label}</h2>
                {terkirim && (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
                        Terkirim & Terkunci
                    </span>
                )}
            </div>
            <PesanGalat teks={galat} />
            <div className="mb-4 flex flex-wrap gap-2">
                <button
                    className={kelasTombolKedua}
                    onClick={() => void unduh(`/guru/guru-mapel-kelas/${gmkId}/template-nilai`, 'template-nilai.xlsx')}
                >
                    Template Excel
                </button>
                {!terkirim && (
                    <>
                        <button className={kelasTombolKedua} onClick={() => berkasImpor.current?.click()}>
                            Impor Nilai
                        </button>
                        <input
                            ref={berkasImpor}
                            type="file"
                            accept=".xlsx"
                            className="hidden"
                            onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void lakukanImpor(f);
                                e.target.value = '';
                            }}
                        />
                    </>
                )}
                <button
                    className={kelasTombolKedua}
                    onClick={() => void unduh(`/guru/guru-mapel-kelas/${gmkId}/ekspor-nilai`, 'nilai.xlsx')}
                >
                    Ekspor Nilai
                </button>
                <button
                    className={kelasTombolKedua}
                    onClick={() => void unduh(`/guru/guru-mapel-kelas/${gmkId}/daftar-nilai.pdf`, 'daftar-nilai.pdf')}
                >
                    Daftar Nilai PDF
                </button>
            </div>
            <div className="mb-4 flex flex-wrap gap-1 border-b border-slate-200">
                {TAB.map((t) => (
                    <button
                        key={t}
                        onClick={() => setTab(t)}
                        className={`rounded-t-lg px-3 py-2 text-sm ${
                            tab === t ? 'bg-white font-medium text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                        }`}
                    >
                        {LABEL_TAB[t]}
                    </button>
                ))}
            </div>
            {tab === 'bobot' && <TabBobot gmkId={gmkId} terkirim={terkirim} setGalat={setGalat} />}
            {tab === 'tp' && <TabTp gmkId={gmkId} terkirim={terkirim} setGalat={setGalat} />}
            {tab === 'sumatif' && <TabSumatif gmkId={gmkId} terkirim={terkirim} setGalat={setGalat} />}
            {tab === 'sas' && <TabSas gmkId={gmkId} terkirim={terkirim} setGalat={setGalat} />}
            {tab === 'penilaian' && (
                <TabPenilaian gmkId={gmkId} terkirim={terkirim} setGalat={setGalat} onTerkirim={muatStatus} />
            )}
        </div>
    );
}

function TabBobot({
    gmkId,
    terkirim,
    setGalat,
}: {
    gmkId: number;
    terkirim: boolean;
    setGalat: (s: string | null) => void;
}) {
    const [bobot, setBobot] = useState({ bobot_sumatif: 0, bobot_sas: 0, persentase_sumatif: 0, persentase_sas: 0 });
    const [predikat, setPredikat] = useState({ sangat_baik: 90, baik: 80, cukup: 70 });
    const [info, setInfo] = useState<string | null>(null);

    useEffect(() => {
        api.get<typeof bobot>(`/guru/guru-mapel-kelas/${gmkId}/bobot`).then(setBobot).catch(() => {});
        api.get<typeof predikat>(`/guru/guru-mapel-kelas/${gmkId}/predikat`).then(setPredikat).catch(() => {});
    }, [gmkId]);

    async function simpanBobot() {
        try {
            setBobot(await api.put(`/guru/guru-mapel-kelas/${gmkId}/bobot`, bobot));
            setInfo('Bobot tersimpan.');
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan bobot.');
        }
    }

    async function simpanPredikat() {
        try {
            setPredikat(await api.put(`/guru/guru-mapel-kelas/${gmkId}/predikat`, predikat));
            setInfo('Ambang predikat tersimpan.');
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan predikat.');
        }
    }

    return (
        <div className="grid gap-4 lg:grid-cols-2">
            {info && <div className="rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-700 lg:col-span-2">{info}</div>}
            <div className="rounded-xl bg-white p-5 shadow-sm">
                <h3 className="mb-3 font-semibold text-slate-700">Bobot Nilai</h3>
                <div className="space-y-3">
                    <label className="block">
                        <span className="mb-1 block text-sm text-slate-600">Bobot Sumatif</span>
                        <input
                            type="number"
                            className={kelasInput}
                            disabled={terkirim}
                            value={bobot.bobot_sumatif}
                            onChange={(e) => setBobot({ ...bobot, bobot_sumatif: Number(e.target.value) })}
                        />
                    </label>
                    <label className="block">
                        <span className="mb-1 block text-sm text-slate-600">Bobot SAS</span>
                        <input
                            type="number"
                            className={kelasInput}
                            disabled={terkirim}
                            value={bobot.bobot_sas}
                            onChange={(e) => setBobot({ ...bobot, bobot_sas: Number(e.target.value) })}
                        />
                    </label>
                    <p className="text-sm text-slate-500">
                        Persentase: Sumatif {formatNilai(bobot.persentase_sumatif)}% · SAS {formatNilai(bobot.persentase_sas)}%
                    </p>
                    {!terkirim && (
                        <button className={kelasTombol} onClick={() => void simpanBobot()}>
                            Simpan Bobot
                        </button>
                    )}
                </div>
            </div>
            <div className="rounded-xl bg-white p-5 shadow-sm">
                <h3 className="mb-3 font-semibold text-slate-700">Ambang Predikat Nilai Rapor</h3>
                <div className="space-y-3">
                    {(
                        [
                            ['sangat_baik', 'Sangat Baik ≥'],
                            ['baik', 'Baik ≥'],
                            ['cukup', 'Cukup ≥'],
                        ] as const
                    ).map(([kunci, label]) => (
                        <label key={kunci} className="block">
                            <span className="mb-1 block text-sm text-slate-600">{label}</span>
                            <input
                                type="number"
                                className={kelasInput}
                                disabled={terkirim}
                                value={predikat[kunci]}
                                onChange={(e) => setPredikat({ ...predikat, [kunci]: Number(e.target.value) })}
                            />
                        </label>
                    ))}
                    {!terkirim && (
                        <button className={kelasTombol} onClick={() => void simpanPredikat()}>
                            Simpan Predikat
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}

function TabTp({
    gmkId,
    terkirim,
    setGalat,
}: {
    gmkId: number;
    terkirim: boolean;
    setGalat: (s: string | null) => void;
}) {
    const [daftar, setDaftar] = useState<Tp[]>([]);
    const [form, setForm] = useState<{ id: number | null; judul: string; ringkasan_html: string; batas: number } | null>(
        null,
    );

    const muat = useCallback(async () => {
        try {
            setDaftar(await api.get<Tp[]>(`/guru/guru-mapel-kelas/${gmkId}/tp`));
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat TP.');
        }
    }, [gmkId, setGalat]);

    useEffect(() => {
        void muat();
    }, [muat]);

    async function simpan() {
        if (!form) return;
        try {
            const kiriman = {
                judul: form.judul,
                ringkasan_html: form.ringkasan_html || null,
                batas_ketercapaian: form.batas,
            };
            if (form.id) await api.put(`/guru/guru-mapel-kelas/${gmkId}/tp/${form.id}`, kiriman);
            else await api.post(`/guru/guru-mapel-kelas/${gmkId}/tp`, kiriman);
            setForm(null);
            await muat();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan TP.');
        }
    }

    async function hapus(tp: Tp) {
        if (!window.confirm(`Hapus TP "${tp.judul}" beserta nilainya?`)) return;
        try {
            await api.del(`/guru/guru-mapel-kelas/${gmkId}/tp/${tp.id}`);
            await muat();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menghapus TP.');
        }
    }

    return (
        <div>
            {!terkirim && (
                <button
                    className={`${kelasTombol} mb-3`}
                    onClick={() => setForm({ id: null, judul: '', ringkasan_html: '', batas: 75 })}
                >
                    + Tambah TP
                </button>
            )}
            <div className="space-y-2">
                {daftar.map((tp) => (
                    <div key={tp.id} className="flex items-start justify-between rounded-xl bg-white p-4 shadow-sm">
                        <div>
                            <div className="font-medium text-slate-800">
                                TP Ke-{tp.urutan}: {tp.judul}
                            </div>
                            <div className="text-sm text-slate-500">Batas ketercapaian: {formatNilai(tp.batas_ketercapaian)}</div>
                        </div>
                        {!terkirim && (
                            <div className="flex gap-1.5 whitespace-nowrap">
                                <button
                                    className={aksiUbah}
                                    onClick={() =>
                                        setForm({
                                            id: tp.id,
                                            judul: tp.judul,
                                            ringkasan_html: tp.ringkasan_html ?? '',
                                            batas: tp.batas_ketercapaian,
                                        })
                                    }
                                >
                                    <Ikon.Pensil className="h-3.5 w-3.5" />
                                    Ubah
                                </button>
                                <button className={aksiHapus} onClick={() => void hapus(tp)}>
                                    <Ikon.Sampah className="h-3.5 w-3.5" />
                                    Hapus
                                </button>
                            </div>
                        )}
                    </div>
                ))}
                {daftar.length === 0 && <p className="text-sm text-slate-400">Belum ada TP/Lingkup Materi.</p>}
            </div>

            {form && (
                <Modal judul={form.id ? 'Ubah TP' : 'Tambah TP'} onTutup={() => setForm(null)} lebar="max-w-2xl">
                    <div className="space-y-3">
                        <label className="block">
                            <span className="mb-1 block text-sm font-medium text-slate-600">Judul TP *</span>
                            <input
                                className={kelasInput}
                                value={form.judul}
                                onChange={(e) => setForm({ ...form, judul: e.target.value })}
                            />
                        </label>
                        <div>
                            <span className="mb-1 block text-sm font-medium text-slate-600">Ringkasan Materi</span>
                            <RichText
                                value={form.ringkasan_html}
                                onChange={(html) => setForm((f) => (f ? { ...f, ringkasan_html: html } : f))}
                            />
                        </div>
                        <label className="block">
                            <span className="mb-1 block text-sm font-medium text-slate-600">Batas Ketercapaian</span>
                            <input
                                type="number"
                                className={kelasInput}
                                value={form.batas}
                                onChange={(e) => setForm({ ...form, batas: Number(e.target.value) })}
                            />
                        </label>
                        <div className="flex justify-end gap-2">
                            <button className={kelasTombolKedua} onClick={() => setForm(null)}>
                                Batal
                            </button>
                            <button className={kelasTombol} onClick={() => void simpan()}>
                                Simpan TP
                            </button>
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}

interface BarisSumatif {
    siswa_id: number;
    nama: string;
    nis: string;
    nilai: Record<string, number>;
}

function TabSumatif({
    gmkId,
    terkirim,
    setGalat,
}: {
    gmkId: number;
    terkirim: boolean;
    setGalat: (s: string | null) => void;
}) {
    const [tp, setTp] = useState<Tp[]>([]);
    const [baris, setBaris] = useState<BarisSumatif[]>([]);
    const [ubahan, setUbahan] = useState<Record<string, string>>({});
    const [info, setInfo] = useState<string | null>(null);

    const muat = useCallback(async () => {
        try {
            const d = await api.get<{ tp: Tp[]; siswa: BarisSumatif[] }>(`/guru/guru-mapel-kelas/${gmkId}/nilai-sumatif`);
            setTp(d.tp);
            setBaris(d.siswa);
            setUbahan({});
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat nilai sumatif.');
        }
    }, [gmkId, setGalat]);

    useEffect(() => {
        void muat();
    }, [muat]);

    async function simpan() {
        const entri = Object.entries(ubahan).map(([kunci, v]) => {
            const [siswa_id, tp_id] = kunci.split(':').map(Number);
            return { siswa_id, tp_id, nilai: v === '' ? null : Number(v) };
        });
        if (entri.length === 0) return;
        try {
            await api.put(`/guru/guru-mapel-kelas/${gmkId}/nilai-sumatif`, { entri });
            setInfo('Nilai sumatif tersimpan.');
            await muat();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan nilai.');
        }
    }

    return (
        <div>
            {info && <div className="mb-3 rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-700">{info}</div>}
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Siswa</th>
                            {tp.map((t) => (
                                <th key={t.id} className="px-2 py-3 text-xs font-semibold tracking-wider uppercase">
                                    TP {t.urutan}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {baris.map((b) => (
                            <tr key={b.siswa_id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 hover:bg-blue-50/60 last:border-0">
                                <td className="px-4 py-3 whitespace-nowrap">{b.nama}</td>
                                {tp.map((t) => {
                                    const kunci = `${b.siswa_id}:${t.id}`;
                                    const nilai = ubahan[kunci] ?? (b.nilai[String(t.id)] !== undefined ? String(b.nilai[String(t.id)]) : '');
                                    return (
                                        <td key={t.id} className="px-2 py-2">
                                            <input
                                                type="number"
                                                min={0}
                                                max={100}
                                                disabled={terkirim}
                                                className="w-20 rounded-md border border-slate-300 px-2 py-1.5 text-center shadow-sm focus:border-blue-500 focus:outline-none"
                                                value={nilai}
                                                onChange={(e) => setUbahan({ ...ubahan, [kunci]: e.target.value })}
                                            />
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {!terkirim && (
                <button className={`${kelasTombol} mt-3`} onClick={() => void simpan()}>
                    Simpan Nilai Sumatif
                </button>
            )}
        </div>
    );
}

interface BarisSas {
    siswa_id: number;
    nama: string;
    nis: string;
    nilai: number | null;
}

function TabSas({
    gmkId,
    terkirim,
    setGalat,
}: {
    gmkId: number;
    terkirim: boolean;
    setGalat: (s: string | null) => void;
}) {
    const [baris, setBaris] = useState<BarisSas[]>([]);
    const [ubahan, setUbahan] = useState<Record<number, string>>({});
    const [info, setInfo] = useState<string | null>(null);

    const muat = useCallback(async () => {
        try {
            const d = await api.get<{ siswa: BarisSas[] }>(`/guru/guru-mapel-kelas/${gmkId}/nilai-sas`);
            setBaris(d.siswa);
            setUbahan({});
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat nilai SAS.');
        }
    }, [gmkId, setGalat]);

    useEffect(() => {
        void muat();
    }, [muat]);

    async function simpan() {
        const entri = Object.entries(ubahan).map(([siswa_id, v]) => ({
            siswa_id: Number(siswa_id),
            nilai: v === '' ? null : Number(v),
        }));
        if (entri.length === 0) return;
        try {
            await api.put(`/guru/guru-mapel-kelas/${gmkId}/nilai-sas`, { entri });
            setInfo('Nilai SAS tersimpan.');
            await muat();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan nilai SAS.');
        }
    }

    return (
        <div>
            {info && <div className="mb-3 rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-700">{info}</div>}
            <div className="max-w-xl overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Siswa</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Nilai SAS</th>
                        </tr>
                    </thead>
                    <tbody>
                        {baris.map((b) => (
                            <tr key={b.siswa_id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 hover:bg-blue-50/60 last:border-0">
                                <td className="px-4 py-3">{b.nama}</td>
                                <td className="px-4 py-3">
                                    <input
                                        type="number"
                                        min={0}
                                        max={100}
                                        disabled={terkirim}
                                        className="w-24 rounded-md border border-slate-300 px-2 py-1.5 text-center shadow-sm focus:border-blue-500 focus:outline-none"
                                        value={ubahan[b.siswa_id] ?? (b.nilai !== null ? String(b.nilai) : '')}
                                        onChange={(e) => setUbahan({ ...ubahan, [b.siswa_id]: e.target.value })}
                                    />
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {!terkirim && (
                <button className={`${kelasTombol} mt-3`} onClick={() => void simpan()}>
                    Simpan Nilai SAS
                </button>
            )}
        </div>
    );
}

function TabPenilaian({
    gmkId,
    terkirim,
    setGalat,
    onTerkirim,
}: {
    gmkId: number;
    terkirim: boolean;
    setGalat: (s: string | null) => void;
    onTerkirim: () => void;
}) {
    const [siswa, setSiswa] = useState<SiswaPenilaian[]>([]);
    const [editCapaian, setEditCapaian] = useState<SiswaPenilaian | null>(null);
    const [htmlCapaian, setHtmlCapaian] = useState('');

    const muat = useCallback(async () => {
        try {
            const d = await api.get<{ siswa: SiswaPenilaian[] }>(`/guru/guru-mapel-kelas/${gmkId}/penilaian`);
            setSiswa(d.siswa);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat penilaian.');
        }
    }, [gmkId, setGalat]);

    useEffect(() => {
        void muat();
    }, [muat]);

    async function kirim() {
        if (!window.confirm('Kirim nilai? Setelah terkirim, nilai terkunci dan hanya admin yang dapat membuka kembali.')) return;
        try {
            await api.post(`/guru/guru-mapel-kelas/${gmkId}/kirim`, {});
            onTerkirim();
            await muat();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal mengirim nilai.');
        }
    }

    async function simpanCapaian() {
        if (!editCapaian) return;
        try {
            await api.put(`/guru/guru-mapel-kelas/${gmkId}/capaian/${editCapaian.siswa_id}`, {
                capaian_html: htmlCapaian,
            });
            setEditCapaian(null);
            await muat();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan capaian.');
        }
    }

    async function regenerasi(s: SiswaPenilaian) {
        try {
            await api.post(`/guru/guru-mapel-kelas/${gmkId}/capaian/regenerasi`, { siswa_id: s.siswa_id });
            await muat();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal membuat ulang capaian.');
        }
    }

    return (
        <div>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Siswa</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Rerata</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">SAS</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Nilai Rapor</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Predikat</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Capaian</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Status</th>
                            {!terkirim && <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Aksi</th>}
                        </tr>
                    </thead>
                    <tbody>
                        {siswa.map((s) => (
                            <tr key={s.siswa_id} className="border-b border-slate-100 align-top last:border-0">
                                <td className="px-4 py-3 whitespace-nowrap">{s.nama}</td>
                                <td className="px-4 py-3">{formatNilai(s.rerata_sumatif)}</td>
                                <td className="px-4 py-3">{formatNilai(s.nilai_sas)}</td>
                                <td className="px-4 py-2 font-semibold">{formatNilai(s.nilai_rapor)}</td>
                                <td className="px-4 py-3">{s.predikat ?? '—'}</td>
                                <td className="max-w-xs px-4 py-2 text-slate-600">
                                    {s.capaian_plain ?? '—'}
                                    {s.capaian_manual && <span className="ml-1 text-xs text-blue-600">(manual)</span>}
                                </td>
                                <td className="px-4 py-3">
                                    {s.lengkap ? (
                                        <span className="text-emerald-600">Lengkap</span>
                                    ) : (
                                        <span className="text-amber-600">{s.alasan}</span>
                                    )}
                                </td>
                                {!terkirim && (
                                    <td className="px-4 py-3 whitespace-nowrap">
                                        <div className="flex gap-1.5">
                                            <button
                                                className={aksiBiru}
                                                onClick={() => {
                                                    setEditCapaian(s);
                                                    setHtmlCapaian(s.capaian_html ?? '');
                                                }}
                                            >
                                                <Ikon.Berkas className="h-3.5 w-3.5" />
                                                Capaian
                                            </button>
                                            {s.capaian_manual && (
                                                <button className={aksiAbu} onClick={() => void regenerasi(s)}>
                                                    <Ikon.PutarUlang className="h-3.5 w-3.5" />
                                                    Buat Ulang
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                )}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {!terkirim && (
                <button className={`${kelasTombolHijau} mt-4`} onClick={() => void kirim()}>
                    Kirim Nilai (Kunci)
                </button>
            )}

            {editCapaian && (
                <Modal judul={`Capaian — ${editCapaian.nama}`} onTutup={() => setEditCapaian(null)} lebar="max-w-2xl">
                    <RichText value={htmlCapaian} onChange={setHtmlCapaian} />
                    <div className="mt-4 flex justify-end gap-2">
                        <button className={kelasTombolKedua} onClick={() => setEditCapaian(null)}>
                            Batal
                        </button>
                        <button className={kelasTombol} onClick={() => void simpanCapaian()}>
                            Simpan Capaian
                        </button>
                    </div>
                </Modal>
            )}
        </div>
    );
}
