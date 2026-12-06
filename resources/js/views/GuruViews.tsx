import { useCallback, useEffect, useRef, useState } from 'react';
import { api, formatNilai, unduh, unggah } from '../lib/api';
import RichText from '../components/RichText';
import {
    Ikon,
    Modal,
    PesanGalat,
    aksiAbu,
    aksiBiru,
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

interface SiswaPenilaian {
    siswa_id: number;
    nama: string;
    nis: string;
    tugas: number | null;
    uh: number | null;
    uts: number | null;
    uas: number | null;
    keterampilan: number | null;
    sikap_predikat: string | null;
    pengetahuan: number | null;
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

const TAB = ['bobot', 'input', 'absensi', 'penilaian'] as const;
type Tab = (typeof TAB)[number];
const LABEL_TAB: Record<Tab, string> = {
    bobot: 'Komponen & Bobot',
    input: 'Input Nilai',
    absensi: 'Absensi',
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
                    ? `Impor selesai: ${hasil.terisi} baris terisi. ${hasil.kesalahan.join(' ')}`
                    : null,
            );
            if (hasil.kesalahan.length === 0) window.alert(`Impor selesai: ${hasil.terisi} baris terisi.`);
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
            {tab === 'input' && <TabInputNilai gmkId={gmkId} terkirim={terkirim} setGalat={setGalat} />}
            {tab === 'absensi' && <TabAbsensi gmkId={gmkId} setGalat={setGalat} />}
            {tab === 'penilaian' && (
                <TabPenilaian gmkId={gmkId} terkirim={terkirim} setGalat={setGalat} onTerkirim={muatStatus} />
            )}
        </div>
    );
}

interface BobotKomponen {
    bobot_tugas: number;
    bobot_uh: number;
    bobot_uts: number;
    bobot_uas: number;
    persentase_tugas: number;
    persentase_uh: number;
    persentase_uts: number;
    persentase_uas: number;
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
    const [bobot, setBobot] = useState<BobotKomponen>({
        bobot_tugas: 1,
        bobot_uh: 1,
        bobot_uts: 1,
        bobot_uas: 1,
        persentase_tugas: 25,
        persentase_uh: 25,
        persentase_uts: 25,
        persentase_uas: 25,
    });
    const [predikat, setPredikat] = useState({ sangat_baik: 90, baik: 80, cukup: 70 });
    const [info, setInfo] = useState<string | null>(null);

    useEffect(() => {
        api.get<BobotKomponen>(`/guru/guru-mapel-kelas/${gmkId}/bobot`).then(setBobot).catch(() => {});
        api.get<typeof predikat>(`/guru/guru-mapel-kelas/${gmkId}/predikat`).then(setPredikat).catch(() => {});
    }, [gmkId]);

    async function simpanBobot() {
        try {
            setBobot(
                await api.put(`/guru/guru-mapel-kelas/${gmkId}/bobot`, {
                    bobot_tugas: bobot.bobot_tugas,
                    bobot_uh: bobot.bobot_uh,
                    bobot_uts: bobot.bobot_uts,
                    bobot_uas: bobot.bobot_uas,
                }),
            );
            setInfo('Bobot komponen tersimpan.');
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

    const kolomBobot = [
        ['bobot_tugas', 'Tugas', 'persentase_tugas'],
        ['bobot_uh', 'Ulangan Harian (UH)', 'persentase_uh'],
        ['bobot_uts', 'UTS', 'persentase_uts'],
        ['bobot_uas', 'UAS', 'persentase_uas'],
    ] as const;

    return (
        <div className="grid gap-4 lg:grid-cols-2">
            {info && <div className="rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-700 lg:col-span-2">{info}</div>}
            <div className="rounded-xl bg-white p-5 shadow-sm">
                <h3 className="mb-1 font-semibold text-slate-700">Bobot Komponen Pengetahuan</h3>
                <p className="mb-3 text-sm text-slate-500">
                    Nilai Pengetahuan adalah rata-rata berbobot dari Tugas, UH, UTS, dan UAS yang terisi. Bobot 0 berarti
                    komponen tidak dipakai. Nilai Akhir rapor = rata-rata Pengetahuan dan Keterampilan.
                </p>
                <div className="space-y-3">
                    {kolomBobot.map(([kunci, label, persen]) => (
                        <label key={kunci} className="block">
                            <span className="mb-1 block text-sm text-slate-600">
                                Bobot {label} <span className="text-slate-400">({formatNilai(bobot[persen])}%)</span>
                            </span>
                            <input
                                type="number"
                                min={0}
                                className={kelasInput}
                                disabled={terkirim}
                                value={bobot[kunci]}
                                onChange={(e) => setBobot({ ...bobot, [kunci]: Number(e.target.value) })}
                            />
                        </label>
                    ))}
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

const JENIS_NILAI = ['tugas', 'uh', 'uts', 'uas', 'keterampilan'] as const;
type JenisNilai = (typeof JENIS_NILAI)[number];
const LABEL_JENIS: Record<JenisNilai, string> = {
    tugas: 'Tugas',
    uh: 'UH',
    uts: 'UTS',
    uas: 'UAS',
    keterampilan: 'Keterampilan & Sikap',
};
const PILIHAN_SIKAP = ['Sangat Baik', 'Baik', 'Cukup', 'Kurang'];

function TabInputNilai({
    gmkId,
    terkirim,
    setGalat,
}: {
    gmkId: number;
    terkirim: boolean;
    setGalat: (s: string | null) => void;
}) {
    const [jenis, setJenis] = useState<JenisNilai>('tugas');
    const [siswa, setSiswa] = useState<SiswaPenilaian[]>([]);
    const [ubahan, setUbahan] = useState<Record<string, string>>({});
    const [info, setInfo] = useState<string | null>(null);

    const muat = useCallback(async () => {
        try {
            const d = await api.get<{ siswa: SiswaPenilaian[] }>(`/guru/guru-mapel-kelas/${gmkId}/penilaian`);
            setSiswa(d.siswa);
            setUbahan({});
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat nilai.');
        }
    }, [gmkId, setGalat]);

    useEffect(() => {
        void muat();
    }, [muat]);

    function nilaiSel(s: SiswaPenilaian, j: JenisNilai): string {
        const kunci = `${s.siswa_id}:${j}`;
        if (ubahan[kunci] !== undefined) return ubahan[kunci];
        const v = s[j];
        return v === null || v === undefined ? '' : String(v);
    }

    function sikapSel(s: SiswaPenilaian): string {
        const kunci = `${s.siswa_id}:sikap`;
        return ubahan[kunci] ?? s.sikap_predikat ?? '';
    }

    async function simpan() {
        const baris = siswa.map((s) => {
            const ambil = (j: JenisNilai): number | null => {
                const teks = nilaiSel(s, j);
                return teks === '' ? null : Number(teks);
            };
            return {
                siswa_id: s.siswa_id,
                tugas: ambil('tugas'),
                uh: ambil('uh'),
                uts: ambil('uts'),
                uas: ambil('uas'),
                keterampilan: ambil('keterampilan'),
                sikap_predikat: sikapSel(s) === '' ? null : sikapSel(s),
            };
        });
        try {
            await api.put(`/guru/guru-mapel-kelas/${gmkId}/komponen`, { baris });
            setInfo('Nilai tersimpan.');
            await muat();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan nilai.');
        }
    }

    return (
        <div>
            <div className="mb-3 flex flex-wrap gap-1">
                {JENIS_NILAI.map((j) => (
                    <button
                        key={j}
                        onClick={() => setJenis(j)}
                        className={`rounded-full px-3 py-1.5 text-sm ${
                            jenis === j ? 'bg-blue-600 font-medium text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                    >
                        {LABEL_JENIS[j]}
                    </button>
                ))}
            </div>
            {info && <div className="mb-3 rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-700">{info}</div>}
            <div className="max-w-2xl overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Siswa</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">
                                {jenis === 'keterampilan' ? 'Keterampilan' : `Nilai ${LABEL_JENIS[jenis]}`}
                            </th>
                            {jenis === 'keterampilan' && (
                                <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Sikap</th>
                            )}
                        </tr>
                    </thead>
                    <tbody>
                        {siswa.map((s) => (
                            <tr
                                key={s.siswa_id}
                                className="border-b border-slate-100 odd:bg-white even:bg-slate-50 hover:bg-blue-50/60 last:border-0"
                            >
                                <td className="px-4 py-3">{s.nama}</td>
                                <td className="px-4 py-3">
                                    <input
                                        type="number"
                                        min={0}
                                        max={100}
                                        disabled={terkirim}
                                        className="w-24 rounded-md border border-slate-300 px-2 py-1.5 text-center shadow-sm focus:border-blue-500 focus:outline-none"
                                        value={nilaiSel(s, jenis)}
                                        onChange={(e) =>
                                            setUbahan({ ...ubahan, [`${s.siswa_id}:${jenis}`]: e.target.value })
                                        }
                                    />
                                </td>
                                {jenis === 'keterampilan' && (
                                    <td className="px-4 py-3">
                                        <select
                                            disabled={terkirim}
                                            className="rounded-md border border-slate-300 px-2 py-1.5 shadow-sm focus:border-blue-500 focus:outline-none"
                                            value={sikapSel(s)}
                                            onChange={(e) =>
                                                setUbahan({ ...ubahan, [`${s.siswa_id}:sikap`]: e.target.value })
                                            }
                                        >
                                            <option value="">—</option>
                                            {PILIHAN_SIKAP.map((p) => (
                                                <option key={p} value={p}>
                                                    {p}
                                                </option>
                                            ))}
                                        </select>
                                    </td>
                                )}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {!terkirim && (
                <button className={`${kelasTombol} mt-3`} onClick={() => void simpan()}>
                    Simpan Nilai
                </button>
            )}
        </div>
    );
}

interface BarisAbsensi {
    siswa_id: number;
    nama: string;
    nis: string;
    status: string | null;
}

interface BarisRekapAbsensi {
    siswa_id: number;
    nama: string;
    hadir: number;
    izin: number;
    sakit: number;
    alpa: number;
}

const STATUS_ABSENSI = [
    ['hadir', 'Hadir', 'bg-emerald-600 text-white border-emerald-600'],
    ['izin', 'Izin', 'bg-sky-600 text-white border-sky-600'],
    ['sakit', 'Sakit', 'bg-amber-500 text-white border-amber-500'],
    ['alpa', 'Alpa', 'bg-red-600 text-white border-red-600'],
] as const;

function TabAbsensi({ gmkId, setGalat }: { gmkId: number; setGalat: (s: string | null) => void }) {
    const hariIni = new Date().toISOString().slice(0, 10);
    const [tanggal, setTanggal] = useState(hariIni);
    const [bulan, setBulan] = useState(hariIni.slice(0, 7));
    const [baris, setBaris] = useState<BarisAbsensi[]>([]);
    const [pilihan, setPilihan] = useState<Record<number, string>>({});
    const [rekap, setRekap] = useState<BarisRekapAbsensi[]>([]);
    const [info, setInfo] = useState<string | null>(null);

    const muat = useCallback(async () => {
        try {
            const d = await api.get<{ siswa: BarisAbsensi[] }>(`/guru/guru-mapel-kelas/${gmkId}/absensi/${tanggal}`);
            setBaris(d.siswa);
            const awal: Record<number, string> = {};
            for (const b of d.siswa) if (b.status) awal[b.siswa_id] = b.status;
            setPilihan(awal);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat absensi.');
        }
    }, [gmkId, tanggal, setGalat]);

    const muatRekap = useCallback(async () => {
        try {
            const d = await api.get<{ siswa: BarisRekapAbsensi[] }>(
                `/guru/guru-mapel-kelas/${gmkId}/absensi-rekap/${bulan}`,
            );
            setRekap(d.siswa);
        } catch {
            setRekap([]);
        }
    }, [gmkId, bulan]);

    useEffect(() => {
        void muat();
    }, [muat]);

    useEffect(() => {
        void muatRekap();
    }, [muatRekap]);

    async function simpan() {
        const kiriman = baris
            .filter((b) => pilihan[b.siswa_id])
            .map((b) => ({ siswa_id: b.siswa_id, status: pilihan[b.siswa_id] }));
        if (kiriman.length === 0) {
            setGalat('Pilih status kehadiran minimal untuk satu siswa.');
            return;
        }
        try {
            await api.put(`/guru/guru-mapel-kelas/${gmkId}/absensi/${tanggal}`, { baris: kiriman });
            setInfo('Absensi tersimpan.');
            await muat();
            await muatRekap();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan absensi.');
        }
    }

    return (
        <div>
            {info && <div className="mb-3 rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-700">{info}</div>}
            <div className="mb-3 flex flex-wrap items-end gap-3">
                <label className="block">
                    <span className="mb-1 block text-sm text-slate-600">Tanggal</span>
                    <input
                        type="date"
                        className={kelasInput}
                        value={tanggal}
                        onChange={(e) => setTanggal(e.target.value)}
                    />
                </label>
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Siswa</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Kehadiran</th>
                        </tr>
                    </thead>
                    <tbody>
                        {baris.map((b) => (
                            <tr key={b.siswa_id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 last:border-0">
                                <td className="px-4 py-3 whitespace-nowrap">{b.nama}</td>
                                <td className="px-4 py-2">
                                    <div className="flex flex-wrap gap-1.5">
                                        {STATUS_ABSENSI.map(([nilai, label, aktif]) => (
                                            <button
                                                key={nilai}
                                                onClick={() => setPilihan({ ...pilihan, [b.siswa_id]: nilai })}
                                                className={`rounded-full border px-3 py-1 text-xs font-medium ${
                                                    pilihan[b.siswa_id] === nilai
                                                        ? aktif
                                                        : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
                                                }`}
                                            >
                                                {label}
                                            </button>
                                        ))}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <button className={`${kelasTombol} mt-3`} onClick={() => void simpan()}>
                Simpan Absensi
            </button>

            <h3 className="mt-8 mb-3 border-l-4 border-hijau-rdm pl-3 text-lg font-bold text-slate-800">
                Rekap Absensi Bulanan
            </h3>
            <label className="mb-3 block max-w-xs">
                <span className="mb-1 block text-sm text-slate-600">Bulan</span>
                <input type="month" className={kelasInput} value={bulan} onChange={(e) => setBulan(e.target.value)} />
            </label>
            <div className="max-w-2xl overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Siswa</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Hadir</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Izin</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Sakit</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Alpa</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rekap.map((r) => (
                            <tr key={r.siswa_id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 last:border-0">
                                <td className="px-4 py-3">{r.nama}</td>
                                <td className="px-4 py-3">{r.hadir}</td>
                                <td className="px-4 py-3">{r.izin}</td>
                                <td className="px-4 py-3">{r.sakit}</td>
                                <td className="px-4 py-3">{r.alpa}</td>
                            </tr>
                        ))}
                        {rekap.length === 0 && (
                            <tr>
                                <td className="px-4 py-3 text-slate-400" colSpan={5}>
                                    Belum ada data absensi pada bulan ini.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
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
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Tugas</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">UH</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">UTS</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">UAS</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Pengetahuan</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Keterampilan</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Sikap</th>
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
                                <td className="px-4 py-3">{formatNilai(s.tugas)}</td>
                                <td className="px-4 py-3">{formatNilai(s.uh)}</td>
                                <td className="px-4 py-3">{formatNilai(s.uts)}</td>
                                <td className="px-4 py-3">{formatNilai(s.uas)}</td>
                                <td className="px-4 py-3">{formatNilai(s.pengetahuan)}</td>
                                <td className="px-4 py-3">{formatNilai(s.keterampilan)}</td>
                                <td className="px-4 py-3">{s.sikap_predikat ?? '—'}</td>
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
