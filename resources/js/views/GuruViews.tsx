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

const TAB = ['bobot', 'input', 'tp', 'materi', 'absensi', 'penilaian'] as const;
type Tab = (typeof TAB)[number];
const LABEL_TAB: Record<Tab, string> = {
    bobot: 'Komponen & Bobot',
    input: 'Input Penilaian',
    tp: 'Tujuan Pembelajaran',
    materi: 'Materi Pembelajaran',
    absensi: 'Absensi',
    penilaian: 'Rekap & Pengiriman',
};

export function GuruPengampu({
    gmkId,
    label,
    onKembali,
    tabAwal,
}: {
    gmkId: number;
    label: string;
    onKembali: () => void;
    tabAwal?: Tab;
}) {
    const [tab, setTab] = useState<Tab>(tabAwal ?? 'bobot');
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
            {tab === 'tp' && <TabTp gmkId={gmkId} terkirim={terkirim} setGalat={setGalat} />}
            {tab === 'materi' && <TabMateri gmkId={gmkId} terkirim={terkirim} setGalat={setGalat} />}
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

// ---------- Tujuan Pembelajaran ----------

interface BarisTp {
    id: number;
    judul: string;
    urutan: number;
}

function TabTp({ gmkId, terkirim, setGalat }: { gmkId: number; terkirim: boolean; setGalat: (s: string | null) => void }) {
    const [daftar, setDaftar] = useState<BarisTp[]>([]);
    const [baru, setBaru] = useState('');
    const [ubah, setUbah] = useState<BarisTp | null>(null);

    const muat = useCallback(async () => {
        try {
            setDaftar(await api.get<BarisTp[]>(`/guru/guru-mapel-kelas/${gmkId}/tp`));
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat tujuan pembelajaran.');
        }
    }, [gmkId, setGalat]);

    useEffect(() => {
        void muat();
    }, [muat]);

    async function tambah() {
        if (!baru.trim()) return;
        try {
            await api.post(`/guru/guru-mapel-kelas/${gmkId}/tp`, { judul: baru });
            setBaru('');
            await muat();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menambah tujuan pembelajaran.');
        }
    }

    async function simpanUbah() {
        if (!ubah) return;
        try {
            await api.put(`/guru/guru-mapel-kelas/${gmkId}/tp/${ubah.id}`, { judul: ubah.judul });
            setUbah(null);
            await muat();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memperbarui tujuan pembelajaran.');
        }
    }

    async function hapus(id: number) {
        if (!window.confirm('Hapus tujuan pembelajaran ini?')) return;
        try {
            await api.del(`/guru/guru-mapel-kelas/${gmkId}/tp/${id}`);
            await muat();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menghapus tujuan pembelajaran.');
        }
    }

    return (
        <div className="rounded-xl bg-white p-4 shadow-sm">
            <p className="mb-3 text-sm text-slate-500">
                Daftar tujuan pembelajaran (TP) mata pelajaran ini pada kelas tersebut, sesuai kurikulum yang berlaku.
            </p>
            {!terkirim && (
                <div className="mb-3 flex gap-2">
                    <input
                        className={kelasInput}
                        placeholder="Tulis tujuan pembelajaran…"
                        value={baru}
                        onChange={(e) => setBaru(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') void tambah();
                        }}
                    />
                    <button className={`${kelasTombol} shrink-0`} onClick={() => void tambah()}>
                        + Tambah
                    </button>
                </div>
            )}
            <ol className="space-y-2">
                {daftar.map((t, i) => (
                    <li key={t.id} className="flex items-start gap-2 rounded-lg border border-slate-200 px-3 py-2">
                        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">
                            {i + 1}
                        </span>
                        {ubah?.id === t.id ? (
                            <>
                                <input
                                    className={kelasInput}
                                    value={ubah.judul}
                                    onChange={(e) => setUbah({ ...ubah, judul: e.target.value })}
                                />
                                <button className={`${kelasTombol} shrink-0`} onClick={() => void simpanUbah()}>
                                    Simpan
                                </button>
                                <button className={`${kelasTombolKedua} shrink-0`} onClick={() => setUbah(null)}>
                                    Batal
                                </button>
                            </>
                        ) : (
                            <>
                                <span className="flex-1 text-sm text-slate-700">{t.judul}</span>
                                {!terkirim && (
                                    <>
                                        <button className={aksiBiru} onClick={() => setUbah(t)}>
                                            Ubah
                                        </button>
                                        <button className={aksiAbu} onClick={() => void hapus(t.id)}>
                                            Hapus
                                        </button>
                                    </>
                                )}
                            </>
                        )}
                    </li>
                ))}
                {daftar.length === 0 && <li className="py-3 text-center text-sm text-slate-400">Belum ada tujuan pembelajaran.</li>}
            </ol>
        </div>
    );
}

// ---------- Materi Pembelajaran ----------

interface BarisMateri {
    id: number;
    judul: string;
    deskripsi: string | null;
    tautan: string | null;
}

function TabMateri({ gmkId, terkirim, setGalat }: { gmkId: number; terkirim: boolean; setGalat: (s: string | null) => void }) {
    const [daftar, setDaftar] = useState<BarisMateri[]>([]);
    const [form, setForm] = useState<{ id: number | null; judul: string; deskripsi: string; tautan: string } | null>(null);

    const muat = useCallback(async () => {
        try {
            setDaftar(await api.get<BarisMateri[]>(`/guru/guru-mapel-kelas/${gmkId}/materi`));
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat materi pembelajaran.');
        }
    }, [gmkId, setGalat]);

    useEffect(() => {
        void muat();
    }, [muat]);

    async function simpan() {
        if (!form || !form.judul.trim()) return;
        const isi = {
            judul: form.judul,
            deskripsi: form.deskripsi || null,
            tautan: form.tautan || null,
        };
        try {
            if (form.id === null) await api.post(`/guru/guru-mapel-kelas/${gmkId}/materi`, isi);
            else await api.put(`/guru/guru-mapel-kelas/${gmkId}/materi/${form.id}`, isi);
            setForm(null);
            await muat();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan materi.');
        }
    }

    async function hapus(id: number) {
        if (!window.confirm('Hapus materi ini?')) return;
        try {
            await api.del(`/guru/guru-mapel-kelas/${gmkId}/materi/${id}`);
            await muat();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menghapus materi.');
        }
    }

    return (
        <div className="rounded-xl bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
                <p className="text-sm text-slate-500">Materi pembelajaran yang digunakan pada mata pelajaran dan kelas ini.</p>
                {!terkirim && (
                    <button className={kelasTombol} onClick={() => setForm({ id: null, judul: '', deskripsi: '', tautan: '' })}>
                        + Materi
                    </button>
                )}
            </div>
            <div className="space-y-2">
                {daftar.map((m) => (
                    <div key={m.id} className="rounded-lg border border-slate-200 px-3 py-2">
                        <div className="flex items-start justify-between gap-2">
                            <div className="font-medium text-slate-800">{m.judul}</div>
                            {!terkirim && (
                                <div className="flex shrink-0 gap-1.5">
                                    <button
                                        className={aksiBiru}
                                        onClick={() =>
                                            setForm({ id: m.id, judul: m.judul, deskripsi: m.deskripsi ?? '', tautan: m.tautan ?? '' })
                                        }
                                    >
                                        Ubah
                                    </button>
                                    <button className={aksiAbu} onClick={() => void hapus(m.id)}>
                                        Hapus
                                    </button>
                                </div>
                            )}
                        </div>
                        {m.deskripsi && <p className="mt-0.5 text-sm text-slate-500">{m.deskripsi}</p>}
                        {m.tautan && (
                            <a className="text-sm text-blue-700 hover:underline" href={m.tautan} target="_blank" rel="noreferrer">
                                {m.tautan}
                            </a>
                        )}
                    </div>
                ))}
                {daftar.length === 0 && <p className="py-3 text-center text-sm text-slate-400">Belum ada materi.</p>}
            </div>
            {form && (
                <Modal judul={form.id === null ? 'Tambah Materi' : 'Ubah Materi'} onTutup={() => setForm(null)}>
                    <div className="space-y-3">
                        <label className="block">
                            <span className="mb-1 block text-sm font-medium text-slate-600">Judul Materi</span>
                            <input className={kelasInput} value={form.judul} onChange={(e) => setForm({ ...form, judul: e.target.value })} />
                        </label>
                        <label className="block">
                            <span className="mb-1 block text-sm font-medium text-slate-600">Deskripsi</span>
                            <textarea
                                className={kelasInput}
                                rows={3}
                                value={form.deskripsi}
                                onChange={(e) => setForm({ ...form, deskripsi: e.target.value })}
                            />
                        </label>
                        <label className="block">
                            <span className="mb-1 block text-sm font-medium text-slate-600">Tautan (opsional)</span>
                            <input
                                className={kelasInput}
                                placeholder="https://…"
                                value={form.tautan}
                                onChange={(e) => setForm({ ...form, tautan: e.target.value })}
                            />
                        </label>
                    </div>
                    <div className="mt-4 flex justify-end gap-2">
                        <button className={kelasTombolKedua} onClick={() => setForm(null)}>
                            Batal
                        </button>
                        <button className={kelasTombol} onClick={() => void simpan()}>
                            Simpan Materi
                        </button>
                    </div>
                </Modal>
            )}
        </div>
    );
}

// ---------- Halaman Jadwal Mengajar ----------

const URUTAN_HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export function GuruJadwal() {
    const [beranda, setBeranda] = useState<BerandaGuru | null>(null);

    useEffect(() => {
        api.get<BerandaGuru>('/guru/beranda')
            .then(setBeranda)
            .catch(() => undefined);
    }, []);

    if (!beranda) return <p className="text-sm text-slate-400">Memuat jadwal…</p>;
    const perHari = URUTAN_HARI.map((hari) => ({ hari, isi: beranda.jadwal.filter((j) => j.hari === hari) })).filter(
        (h) => h.isi.length > 0,
    );

    return (
        <div>
            <h2 className="mb-4 border-l-4 border-hijau-rdm pl-3 text-xl font-bold text-slate-800">Jadwal Mengajar</h2>
            {perHari.length === 0 && (
                <p className="text-sm text-slate-400">Belum ada jadwal mengajar. Jadwal diatur oleh admin.</p>
            )}
            <div className="space-y-4">
                {perHari.map(({ hari, isi }) => (
                    <div key={hari} className="rounded-xl bg-white p-4 shadow-sm">
                        <h3 className="mb-3 font-semibold text-slate-700">{hari}</h3>
                        <div className="space-y-2">
                            {isi.map((j) => (
                                <div key={j.id} className="flex flex-wrap items-center gap-x-3 rounded-lg border border-slate-200 px-3 py-2 text-sm">
                                    <span className="font-semibold text-blue-700">
                                        {j.jam_mulai}–{j.jam_selesai}
                                    </span>
                                    <span className="font-medium text-slate-800">{j.mapel_nama ?? '-'}</span>
                                    <span className="text-slate-500">Kelas {j.kelas_label ?? '-'}</span>
                                    {j.ruang && <span className="text-slate-500">Ruang {j.ruang}</span>}
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

// ---------- Halaman Kelas Saya (guru) ----------

interface KelasSayaGuru {
    kelas_id: number;
    kelas_label: string;
    tingkat: number;
    jumlah_siswa: number;
    mapel: { gmk_id: number; mapel_id: number; mapel_nama: string | null; status: string; status_validasi: string }[];
}

export function GuruKelasSaya({
    onBuka,
    onDataSiswa,
}: {
    onBuka: (gmkId: number, label: string) => void;
    onDataSiswa: (kelasId: number) => void;
}) {
    const [kelas, setKelas] = useState<KelasSayaGuru[]>([]);
    const [galat, setGalat] = useState<string | null>(null);

    useEffect(() => {
        api.get<KelasSayaGuru[]>('/guru/kelas-saya')
            .then(setKelas)
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat kelas.'));
    }, []);

    return (
        <div>
            <h2 className="mb-4 border-l-4 border-hijau-rdm pl-3 text-xl font-bold text-slate-800">Kelas Saya</h2>
            <PesanGalat teks={galat} />
            <div className="space-y-4">
                {kelas.map((k) => (
                    <div key={k.kelas_id} className="rounded-xl bg-white p-4 shadow-sm">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <h3 className="font-semibold text-slate-700">Kelas {k.kelas_label}</h3>
                            <div className="flex items-center gap-2">
                                <span className="text-sm text-slate-500">{k.jumlah_siswa} siswa</span>
                                <button className={aksiBiru} onClick={() => onDataSiswa(k.kelas_id)}>
                                    Data Siswa
                                </button>
                            </div>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {k.mapel.map((m) => (
                                <button
                                    key={m.gmk_id}
                                    onClick={() => onBuka(m.gmk_id, `${m.mapel_nama ?? ''} — Kelas ${k.kelas_label}`)}
                                    className="rounded-xl border border-slate-200 p-4 text-left hover:border-blue-400 hover:shadow"
                                >
                                    <div className="font-medium text-slate-800">{m.mapel_nama ?? '-'}</div>
                                    <span
                                        className={`mt-2 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                                            m.status === 'terkirim'
                                                ? 'bg-emerald-100 text-emerald-700'
                                                : m.status === 'lengkap_belum_dikirim'
                                                  ? 'bg-sky-100 text-sky-700'
                                                  : 'bg-amber-100 text-amber-700'
                                        }`}
                                    >
                                        {m.status === 'terkirim'
                                            ? 'Terkirim'
                                            : m.status === 'lengkap_belum_dikirim'
                                              ? 'Lengkap — Belum Dikirim'
                                              : 'Belum Upload'}
                                    </span>
                                    {m.status_validasi === 'diterima' && (
                                        <span className="mt-1 ml-1 inline-block rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
                                            Diterima Admin
                                        </span>
                                    )}
                                    {m.status_validasi === 'dikembalikan' && (
                                        <span className="mt-1 ml-1 inline-block rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
                                            Dikembalikan
                                        </span>
                                    )}
                                </button>
                            ))}
                        </div>
                    </div>
                ))}
                {kelas.length === 0 && <p className="text-sm text-slate-400">Belum ada kelas yang Anda ajar pada konteks ini.</p>}
            </div>
        </div>
    );
}

// ---------- Halaman Data Siswa (guru) ----------

interface BiodataSiswa {
    id: number;
    nis: string;
    nisn: string | null;
    nama: string;
    jenis_kelamin: string | null;
    tempat_lahir: string | null;
    tanggal_lahir: string | null;
    agama: string | null;
    alamat: string | null;
    telepon_ortu: string | null;
}

export function GuruDataSiswa({ kelasIdAwal }: { kelasIdAwal?: number }) {
    const [kelas, setKelas] = useState<KelasSayaGuru[]>([]);
    const [kelasId, setKelasId] = useState<number | ''>(kelasIdAwal ?? '');
    const [siswa, setSiswa] = useState<BiodataSiswa[]>([]);
    const [galat, setGalat] = useState<string | null>(null);

    useEffect(() => {
        api.get<KelasSayaGuru[]>('/guru/kelas-saya')
            .then((k) => {
                setKelas(k);
                if (kelasIdAwal === undefined && k.length > 0) setKelasId(k[0].kelas_id);
            })
            .catch(() => undefined);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (kelasId === '') {
            setSiswa([]);
            return;
        }
        api.get<BiodataSiswa[]>(`/guru/kelas/${kelasId}/siswa`)
            .then(setSiswa)
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat data siswa.'));
    }, [kelasId]);

    return (
        <div>
            <h2 className="mb-4 border-l-4 border-hijau-rdm pl-3 text-xl font-bold text-slate-800">Data Siswa</h2>
            <PesanGalat teks={galat} />
            <div className="mb-3 max-w-xs">
                <select className={kelasInput} value={kelasId} onChange={(e) => setKelasId(e.target.value === '' ? '' : Number(e.target.value))}>
                    <option value="">— Pilih Kelas —</option>
                    {kelas.map((k) => (
                        <option key={k.kelas_id} value={k.kelas_id}>
                            Kelas {k.kelas_label}
                        </option>
                    ))}
                </select>
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                            {['NIS', 'Nama', 'JK', 'Tempat, Tanggal Lahir', 'Agama', 'Alamat', 'Telepon Ortu'].map((h) => (
                                <th key={h} className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">
                                    {h}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {siswa.map((s) => (
                            <tr key={s.id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 hover:bg-blue-50/60 last:border-0">
                                <td className="px-4 py-3 whitespace-nowrap">{s.nis}</td>
                                <td className="px-4 py-3 font-medium whitespace-nowrap">{s.nama}</td>
                                <td className="px-4 py-3">{s.jenis_kelamin ?? '—'}</td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                    {[s.tempat_lahir, s.tanggal_lahir].filter(Boolean).join(', ') || '—'}
                                </td>
                                <td className="px-4 py-3">{s.agama ?? '—'}</td>
                                <td className="px-4 py-3">{s.alamat ?? '—'}</td>
                                <td className="px-4 py-3 whitespace-nowrap">{s.telepon_ortu ?? '—'}</td>
                            </tr>
                        ))}
                        {siswa.length === 0 && (
                            <tr>
                                <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                                    {kelasId === '' ? 'Pilih kelas terlebih dahulu.' : 'Belum ada siswa di kelas ini.'}
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
