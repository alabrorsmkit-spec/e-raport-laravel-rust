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
        jumlah_siswa: number;
        wali_kelas_nama: string | null;
        kurikulum: string | null;
    }[];
}

interface SiswaPenilaian {
    siswa_id: number;
    nama: string;
    nis: string;
    nisn: string | null;
    rerata_sumatif: number | null;
    sas: number | null;
    nilai_rapor: number | null;
    predikat: string | null;
    capaian_html: string | null;
    capaian_plain: string | null;
    capaian_manual: boolean;
    lengkap: boolean;
    alasan: string | null;
}

interface BerandaGuru {
    guru: {
        id: number;
        nama: string;
        nik: string;
        nip: string | null;
        telepon: string | null;
        status_kepegawaian: string | null;
    };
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

    const guru = beranda?.guru;
    const barisKelas = grup.flatMap((g) => g.kelas.map((k) => ({ grup: g, kelas: k })));

    return (
        <div>
            <PesanGalat teks={galat} />
            <div className="mb-4 grid gap-4 lg:grid-cols-3">
                <div className="rounded-xl bg-white p-5 text-center shadow-sm">
                    <div className="mx-auto mb-3 flex h-24 w-24 items-center justify-center rounded-full bg-sky-100 text-3xl font-bold text-sky-600">
                        {(guru?.nama ?? '?').charAt(0)}
                    </div>
                    <div className="text-lg font-bold text-slate-800">{guru?.nama ?? '—'}</div>
                    <div className="text-sm text-slate-400">Guru</div>
                    <div className="text-sm text-slate-500">{guru?.nik ?? ''}</div>
                    <button className={`${kelasTombol} mt-4`} onClick={() => onProfil?.()}>
                        Edit Profile
                    </button>
                </div>
                <div className="rounded-xl bg-white p-5 shadow-sm lg:col-span-2">
                    <h3 className="mb-2 font-semibold text-slate-700">Biodata</h3>
                    {[
                        ['Nama Lengkap', guru?.nama],
                        ['NIK', guru?.nik],
                        ['NIP', guru?.nip],
                        ['Telepon', guru?.telepon],
                        ['Status Kepegawaian', guru?.status_kepegawaian],
                    ].map(([label, nilai]) => (
                        <div
                            key={label as string}
                            className="flex items-center justify-between border-b border-slate-100 py-2.5 text-sm last:border-0"
                        >
                            <span className="font-medium text-slate-600">{label}</span>
                            <span className="text-slate-800">: {nilai ?? '-'}</span>
                        </div>
                    ))}
                    {beranda && (
                        <div className="mt-3 flex flex-wrap gap-2 text-xs">
                            <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-600">
                                {beranda.jumlah_pengampu} Pengampu
                            </span>
                            <span className="rounded-full bg-emerald-100 px-2.5 py-1 font-medium text-emerald-700">
                                Terkirim {beranda.jumlah_terkirim}/{beranda.jumlah_pengampu}
                            </span>
                            <span className="rounded-full bg-blue-100 px-2.5 py-1 font-medium text-blue-700">
                                Tervalidasi {beranda.jumlah_tervalidasi}/{beranda.jumlah_pengampu}
                            </span>
                        </div>
                    )}
                </div>
            </div>

            <div className="mb-4 rounded-xl bg-white p-5 shadow-sm">
                <h3 className="mb-3 font-semibold text-slate-700">Kelas Anda</h3>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-left text-slate-600">
                                <th className="px-3 py-2.5 text-xs font-semibold tracking-wider uppercase">Kelas</th>
                                <th className="px-3 py-2.5 text-xs font-semibold tracking-wider uppercase">Mapel</th>
                                <th className="px-3 py-2.5 text-xs font-semibold tracking-wider uppercase">Status Nilai</th>
                            </tr>
                        </thead>
                        <tbody>
                            {barisKelas.map(({ grup: g, kelas: k }) => (
                                <tr
                                    key={k.id}
                                    className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-50"
                                    onClick={() => onBuka(k.id, `${g.mapel_nama} — Kelas ${k.kelas_label}`)}
                                >
                                    <td className="px-3 py-2.5 font-medium text-blue-700">Kelas {k.kelas_label}</td>
                                    <td className="px-3 py-2.5">{g.mapel_nama}</td>
                                    <td className="px-3 py-2.5">
                                        <span
                                            className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                                                k.status === 'terkirim'
                                                    ? 'bg-emerald-100 text-emerald-700'
                                                    : k.status === 'lengkap_belum_dikirim'
                                                      ? 'bg-sky-100 text-sky-700'
                                                      : 'bg-red-100 text-red-600'
                                            }`}
                                        >
                                            {k.status === 'terkirim'
                                                ? 'Terkirim'
                                                : k.status === 'lengkap_belum_dikirim'
                                                  ? 'Lengkap'
                                                  : 'Belum'}
                                        </span>
                                        {k.status_validasi === 'dikembalikan' && (
                                            <span className="ml-1 inline-block rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
                                                Dikembalikan{k.catatan_validasi ? `: ${k.catatan_validasi}` : ''}
                                            </span>
                                        )}
                                        {k.status_validasi === 'diterima' && (
                                            <span className="ml-1 inline-block rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
                                                Diterima Admin
                                            </span>
                                        )}
                                    </td>
                                </tr>
                            ))}
                            {barisKelas.length === 0 && (
                                <tr>
                                    <td colSpan={3} className="px-3 py-4 text-center text-slate-400">
                                        Belum ada pengampu pada konteks ini.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {beranda && beranda.jadwal.length > 0 && (
                <div className="rounded-xl bg-white p-5 shadow-sm">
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
        </div>
    );
}

const TAB = ['beranda', 'bobot', 'penilaian', 'absensi', 'materi'] as const;
type Tab = (typeof TAB)[number];
const LABEL_TAB: Record<Tab, string> = {
    beranda: 'Beranda',
    bobot: 'Bobot',
    penilaian: 'Penilaian',
    absensi: 'Absensi',
    materi: 'Materi Pembelajaran',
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
    const [tab, setTab] = useState<Tab>(tabAwal ?? 'beranda');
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
            {tab === 'beranda' && <TabBerandaPengampu gmkId={gmkId} setGalat={setGalat} />}
            {tab === 'bobot' && <TabBobot gmkId={gmkId} terkirim={terkirim} setGalat={setGalat} />}
            {tab === 'penilaian' && (
                <TabPenilaian gmkId={gmkId} terkirim={terkirim} setGalat={setGalat} onTerkirim={muatStatus} />
            )}
            {tab === 'absensi' && <TabAbsensi gmkId={gmkId} setGalat={setGalat} />}
            {tab === 'materi' && <TabMateri gmkId={gmkId} terkirim={terkirim} setGalat={setGalat} />}
        </div>
    );
}

// ---------- Beranda pengampu (rincian kelas + siswa mapel) ----------

interface SiswaMapel {
    id: number;
    nis: string;
    nisn: string | null;
    nama: string;
    jenis_kelamin: string | null;
}

function TabBerandaPengampu({ gmkId, setGalat }: { gmkId: number; setGalat: (s: string | null) => void }) {
    const [info, setInfo] = useState<{
        mapel_nama: string;
        kelas_label: string;
        jumlah_siswa: number;
        wali_kelas_nama: string | null;
        kurikulum: string | null;
        semester: string;
    } | null>(null);
    const [siswa, setSiswa] = useState<SiswaMapel[]>([]);
    const [cari, setCari] = useState('');

    useEffect(() => {
        (async () => {
            try {
                const grup = await api.get<GrupKelas[]>('/guru/kelas-anda');
                for (const g of grup) {
                    const k = g.kelas.find((x) => x.id === gmkId);
                    if (k) {
                        const p = await api.get<{ pengampu: { semester: string } }>(
                            `/guru/guru-mapel-kelas/${gmkId}/penilaian`,
                        );
                        setInfo({
                            mapel_nama: g.mapel_nama,
                            kelas_label: k.kelas_label,
                            jumlah_siswa: k.jumlah_siswa,
                            wali_kelas_nama: k.wali_kelas_nama,
                            kurikulum: k.kurikulum,
                            semester: p.pengampu.semester,
                        });
                        const daftar = await api.get<SiswaMapel[]>(`/guru/kelas/${k.kelas_id}/siswa`);
                        setSiswa(daftar);
                        return;
                    }
                }
            } catch (e) {
                setGalat(e instanceof Error ? e.message : 'Gagal memuat rincian kelas.');
            }
        })();
    }, [gmkId, setGalat]);

    const tampil = siswa.filter(
        (s) =>
            cari === '' ||
            s.nama.toLowerCase().includes(cari.toLowerCase()) ||
            (s.nisn ?? '').includes(cari) ||
            s.nis.includes(cari),
    );

    return (
        <div>
            <div className="mb-4 grid gap-4 lg:grid-cols-3">
                <div className="rounded-xl bg-white p-5 text-center shadow-sm">
                    <div className="mx-auto mb-3 flex h-24 w-24 items-center justify-center rounded-full bg-sky-100">
                        
                    </div>
                    <div className="text-lg font-bold text-slate-800">Kelas {info?.kelas_label ?? '—'}</div>
                    <div className="text-sm text-slate-400">Wali Kelas</div>
                    <div className="font-semibold text-slate-700">{info?.wali_kelas_nama ?? '—'}</div>
                </div>
                <div className="rounded-xl bg-white p-5 shadow-sm lg:col-span-2">
                    <h3 className="mb-2 font-semibold text-slate-700">Rincian Kelas</h3>
                    {[
                        ['Mata Pelajaran', info?.mapel_nama],
                        ['Jumlah Siswa', info ? String(info.jumlah_siswa) : undefined],
                        ['Semester', info?.semester ? info.semester.charAt(0).toUpperCase() + info.semester.slice(1) : undefined],
                        ['Kurikulum', info?.kurikulum ?? 'Kurikulum Merdeka'],
                    ].map(([label, nilai]) => (
                        <div
                            key={label as string}
                            className="flex items-center justify-between border-b border-slate-100 py-2.5 text-sm last:border-0"
                        >
                            <span className="font-medium text-slate-600">{label}</span>
                            <span className="text-blue-700">{nilai ?? '—'}</span>
                        </div>
                    ))}
                </div>
            </div>
            <div className="rounded-xl bg-white p-5 shadow-sm">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold text-slate-700">Siswa Mapel</h3>
                    <input
                        className={`${kelasInput} w-56`}
                        placeholder="Cari siswa…"
                        value={cari}
                        onChange={(e) => setCari(e.target.value)}
                    />
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-left text-slate-600">
                                <th className="px-3 py-2.5 text-xs font-semibold tracking-wider uppercase">No</th>
                                <th className="px-3 py-2.5 text-xs font-semibold tracking-wider uppercase">NISN</th>
                                <th className="px-3 py-2.5 text-xs font-semibold tracking-wider uppercase">Nama</th>
                                <th className="px-3 py-2.5 text-xs font-semibold tracking-wider uppercase">L/P</th>
                            </tr>
                        </thead>
                        <tbody>
                            {tampil.map((s, i) => (
                                <tr key={s.id} className="border-b border-slate-100 last:border-0">
                                    <td className="px-3 py-2.5">{i + 1}</td>
                                    <td className="px-3 py-2.5">{s.nisn ?? s.nis}</td>
                                    <td className="px-3 py-2.5">{s.nama}</td>
                                    <td className="px-3 py-2.5">{s.jenis_kelamin ?? '—'}</td>
                                </tr>
                            ))}
                            {tampil.length === 0 && (
                                <tr>
                                    <td colSpan={4} className="px-3 py-4 text-center text-slate-400">
                                        Tidak ada siswa.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}

interface BobotNilai {
    bobot_sumatif: number;
    bobot_sas: number;
    persentase_sumatif: number;
    persentase_sas: number;
    jam_per_minggu: number | null;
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
    const [bobot, setBobot] = useState<BobotNilai | null>(null);
    const [sumatif, setSumatif] = useState('1');
    const [sas, setSas] = useState('1');
    const [jam, setJam] = useState('');
    const [ambang, setAmbang] = useState<{ sangat_baik: number; baik: number; cukup: number } | null>(null);
    const [sb, setSb] = useState('90');
    const [bk, setBk] = useState('80');
    const [ck, setCk] = useState('70');

    const muat = useCallback(async () => {
        try {
            const b = await api.get<BobotNilai>(`/guru/guru-mapel-kelas/${gmkId}/bobot`);
            setBobot(b);
            setSumatif(String(b.bobot_sumatif));
            setSas(String(b.bobot_sas));
            setJam(b.jam_per_minggu === null ? '' : String(b.jam_per_minggu));
            const p = await api.get<{ sangat_baik: number; baik: number; cukup: number }>(
                `/guru/guru-mapel-kelas/${gmkId}/predikat`,
            );
            setAmbang(p);
            setSb(String(p.sangat_baik));
            setBk(String(p.baik));
            setCk(String(p.cukup));
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat bobot.');
        }
    }, [gmkId, setGalat]);

    useEffect(() => {
        void muat();
    }, [muat]);

    const total = (parseInt(sumatif) || 0) + (parseInt(sas) || 0);
    const persen = (v: string) => (total > 0 ? Math.round(((parseInt(v) || 0) / total) * 1000) / 10 : 0);

    async function simpanBobot() {
        try {
            await api.put(`/guru/guru-mapel-kelas/${gmkId}/bobot`, {
                bobot_sumatif: parseInt(sumatif) || 0,
                bobot_sas: parseInt(sas) || 0,
                jam_per_minggu: jam === '' ? undefined : parseInt(jam) || 0,
            });
            await muat();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan bobot.');
        }
    }

    async function simpanPredikat() {
        try {
            await api.put(`/guru/guru-mapel-kelas/${gmkId}/predikat`, {
                sangat_baik: parseFloat(sb),
                baik: parseFloat(bk),
                cukup: parseFloat(ck),
            });
            await muat();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan predikat.');
        }
    }

    if (!bobot) return <p className="text-sm text-slate-400">Memuat…</p>;

    return (
        <div className="space-y-4">
            <div className="rounded-xl bg-white p-5 shadow-sm">
                <h3 className="mb-4 font-semibold text-slate-700">Bobot</h3>
                <div className="mb-4 flex items-center gap-3">
                    <label className="w-44 text-sm text-slate-600">Jumlah Jam Perminggu</label>
                    <input
                        type="number"
                        min={0}
                        className={`${kelasInput} w-28`}
                        value={jam}
                        disabled={terkirim}
                        onChange={(e) => setJam(e.target.value)}
                    />
                </div>
                <div className="rounded-lg border border-slate-200">
                    <div className="border-b border-slate-200 px-4 py-3 font-semibold text-slate-700">Bobot Nilai</div>
                    <div className="p-4">
                        <p className="mb-4 rounded-lg bg-violet-100 px-3 py-2 text-sm text-violet-800">
                            Untuk sekolah yang tidak menyelenggarakan SAS, bobot nilai SAS diisi dengan 0 — Nilai Rapor
                            menjadi Rerata Sumatif saja.
                        </p>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                                <label className="mb-1 block text-sm text-slate-600">Sumatif</label>
                                <input
                                    type="number"
                                    min={0}
                                    className={`${kelasInput} w-full`}
                                    value={sumatif}
                                    disabled={terkirim}
                                    onChange={(e) => setSumatif(e.target.value)}
                                />
                                <div className="mt-1 text-sm text-slate-500">
                                    Bobot: <b>{persen(sumatif)}%</b>
                                </div>
                            </div>
                            <div>
                                <label className="mb-1 block text-sm text-slate-600">SAS</label>
                                <input
                                    type="number"
                                    min={0}
                                    className={`${kelasInput} w-full`}
                                    value={sas}
                                    disabled={terkirim}
                                    onChange={(e) => setSas(e.target.value)}
                                />
                                <div className="mt-1 text-sm text-slate-500">
                                    Bobot: <b>{persen(sas)}%</b>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
                {!terkirim && (
                    <div className="mt-4 text-right">
                        <button className={kelasTombol} onClick={() => void simpanBobot()}>
                            Simpan
                        </button>
                    </div>
                )}
            </div>

            <div className="rounded-xl bg-white p-5 shadow-sm">
                <h3 className="mb-1 font-semibold text-slate-700">Predikat Nilai Rapor</h3>
                <p className="mb-4 text-sm text-slate-500">
                    Ambang bawah predikat dari Nilai Rapor{ambang ? '' : ''}: Sangat Baik ≥ ambang pertama, Baik ≥ kedua,
                    Cukup ≥ ketiga, di bawahnya Perlu Bimbingan.
                </p>
                <div className="grid gap-4 sm:grid-cols-3">
                    {(
                        [
                            ['Sangat Baik ≥', sb, setSb],
                            ['Baik ≥', bk, setBk],
                            ['Cukup ≥', ck, setCk],
                        ] as const
                    ).map(([label, nilai, set]) => (
                        <div key={label}>
                            <label className="mb-1 block text-sm text-slate-600">{label}</label>
                            <input
                                type="number"
                                min={0}
                                max={100}
                                className={`${kelasInput} w-full`}
                                value={nilai}
                                disabled={terkirim}
                                onChange={(e) => set(e.target.value)}
                            />
                        </div>
                    ))}
                </div>
                {!terkirim && (
                    <div className="mt-4 text-right">
                        <button className={kelasTombol} onClick={() => void simpanPredikat()}>
                            Simpan Predikat
                        </button>
                    </div>
                )}
            </div>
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

function labelKetercapaianTs(nilai: number, batas: number): string {
    if (nilai < batas) return 'Belum Tercapai';
    const sisa = (100 - batas) / 3;
    if (nilai >= batas + 2 * sisa) return 'Sangat Baik';
    if (nilai >= batas + sisa) return 'Baik';
    return 'Cukup';
}

interface BarisTpBaru {
    id: number;
    judul: string;
    urutan: number;
    ringkasan_html: string | null;
    ringkasan_plain: string | null;
    batas_ketercapaian: number;
}

interface BarisNilaiTp {
    siswa_id: number;
    nis: string;
    nisn: string | null;
    nama: string;
    jenis_kelamin: string | null;
    nilai: number | null;
    ketercapaian: string | null;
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
    const [tampilan, setTampilan] = useState<'utama' | 'sumatif' | 'sas'>('utama');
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

    if (tampilan === 'sumatif') {
        return (
            <TampilanSumatif
                gmkId={gmkId}
                terkirim={terkirim}
                setGalat={setGalat}
                onKembali={() => {
                    setTampilan('utama');
                    void muat();
                }}
            />
        );
    }
    if (tampilan === 'sas') {
        return (
            <TampilanSas
                gmkId={gmkId}
                terkirim={terkirim}
                setGalat={setGalat}
                onKembali={() => {
                    setTampilan('utama');
                    void muat();
                }}
            />
        );
    }

    return (
        <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-semibold text-slate-800">Penilaian Kurikulum Merdeka</h3>
                <div className="flex gap-2">
                    <button className={kelasTombol} onClick={() => setTampilan('sumatif')}>
                        Sumatif
                    </button>
                    <button className={kelasTombolKedua} onClick={() => setTampilan('sas')}>
                        SAS
                    </button>
                    {!terkirim && (
                        <button className={kelasTombolHijau} onClick={() => void kirim()}>
                            Kirim
                        </button>
                    )}
                </div>
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">No</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">NISN</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Nama</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Rerata Sumatif</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">SAS</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Nilai Rapor</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Capaian Kompetensi</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Status</th>
                            {!terkirim && <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Aksi</th>}
                        </tr>
                    </thead>
                    <tbody>
                        {siswa.map((s, i) => (
                            <tr key={s.siswa_id} className="border-b border-slate-100 align-top last:border-0">
                                <td className="px-4 py-3">{i + 1}</td>
                                <td className="px-4 py-3">{s.nisn ?? s.nis}</td>
                                <td className="px-4 py-3 whitespace-nowrap">{s.nama}</td>
                                <td className="px-4 py-3">{formatNilai(s.rerata_sumatif)}</td>
                                <td className="px-4 py-3">{formatNilai(s.sas)}</td>
                                <td className="px-4 py-2 font-semibold">{formatNilai(s.nilai_rapor)}</td>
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

// ---------- Nilai Sumatif per TP ----------

function TampilanSumatif({
    gmkId,
    terkirim,
    setGalat,
    onKembali,
}: {
    gmkId: number;
    terkirim: boolean;
    setGalat: (s: string | null) => void;
    onKembali: () => void;
}) {
    const [tps, setTps] = useState<BarisTpBaru[]>([]);
    const [tpAktif, setTpAktif] = useState<number | null>(null);
    const [baris, setBaris] = useState<BarisNilaiTp[]>([]);
    const [isian, setIsian] = useState<Record<number, string>>({});
    const [modalTp, setModalTp] = useState<{ id: number | null; judul: string; ringkasan: string; batas: string } | null>(
        null,
    );

    const tpPilihan = tps.find((t) => t.id === tpAktif) ?? null;

    const muatNilai = useCallback(
        async (tpId: number) => {
            try {
                const d = await api.get<{ siswa: BarisNilaiTp[] }>(`/guru/guru-mapel-kelas/${gmkId}/sumatif/${tpId}`);
                setBaris(d.siswa);
                setIsian(
                    Object.fromEntries(
                        d.siswa.map((s) => [s.siswa_id, s.nilai === null ? '' : String(s.nilai)]),
                    ),
                );
            } catch (e) {
                setGalat(e instanceof Error ? e.message : 'Gagal memuat nilai sumatif.');
            }
        },
        [gmkId, setGalat],
    );

    const muatTp = useCallback(async () => {
        try {
            const d = await api.get<BarisTpBaru[]>(`/guru/guru-mapel-kelas/${gmkId}/tp`);
            setTps(d);
            if (d.length > 0) {
                setTpAktif((lama) => {
                    const pilih = lama !== null && d.some((t) => t.id === lama) ? lama : d[0].id;
                    void muatNilai(pilih);
                    return pilih;
                });
            }
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat TP.');
        }
    }, [gmkId, setGalat, muatNilai]);

    useEffect(() => {
        void muatTp();
    }, [muatTp]);

    async function simpanNilai() {
        if (!tpPilihan) return;
        try {
            await api.put(`/guru/guru-mapel-kelas/${gmkId}/sumatif/${tpPilihan.id}`, {
                baris: baris.map((s) => ({
                    siswa_id: s.siswa_id,
                    nilai: isian[s.siswa_id] === '' || isian[s.siswa_id] === undefined ? null : parseFloat(isian[s.siswa_id]),
                })),
            });
            await muatNilai(tpPilihan.id);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan nilai sumatif.');
        }
    }

    async function simpanTp() {
        if (!modalTp) return;
        const kirim = {
            judul: modalTp.judul,
            ringkasan_html: modalTp.ringkasan.trim() === '' ? undefined : `<p>${modalTp.ringkasan.trim()}</p>`,
            batas_ketercapaian: parseFloat(modalTp.batas) || 75,
        };
        try {
            if (modalTp.id === null) {
                await api.post(`/guru/guru-mapel-kelas/${gmkId}/tp`, kirim);
            } else {
                await api.put(`/guru/guru-mapel-kelas/${gmkId}/tp/${modalTp.id}`, kirim);
            }
            setModalTp(null);
            await muatTp();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan TP.');
        }
    }

    async function hapusTp() {
        if (!tpPilihan) return;
        if (!window.confirm(`Hapus TP ${tpPilihan.urutan} beserta nilai sumatifnya?`)) return;
        try {
            await api.del(`/guru/guru-mapel-kelas/${gmkId}/tp/${tpPilihan.id}`);
            setTpAktif(null);
            setBaris([]);
            await muatTp();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menghapus TP.');
        }
    }

    const batas = tpPilihan?.batas_ketercapaian ?? 75;

    return (
        <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-semibold text-slate-800">Nilai Sumatif Lingkup Materi</h3>
                <div className="flex gap-2">
                    <button className={kelasTombolKedua} onClick={onKembali}>
                        ← Kembali
                    </button>
                    {!terkirim && (
                        <button
                            className={kelasTombol}
                            onClick={() => setModalTp({ id: null, judul: '', ringkasan: '', batas: '75' })}
                        >
                            + Tambah TP
                        </button>
                    )}
                </div>
            </div>

            {tps.length === 0 && (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
                    Belum ada TP. Klik <b>+ Tambah TP</b> untuk membuat Tujuan Pembelajaran pertama — sumatif diisi per TP,
                    sesuai alur RDM.
                </div>
            )}

            {tps.length > 0 && (
                <>
                    <div className="mb-4 flex flex-wrap gap-2">
                        {tps.map((t) => (
                            <button
                                key={t.id}
                                onClick={() => {
                                    setTpAktif(t.id);
                                    void muatNilai(t.id);
                                }}
                                className={`rounded-full px-3 py-1.5 text-sm ${
                                    t.id === tpAktif
                                        ? 'bg-blue-600 font-medium text-white'
                                        : 'bg-white text-slate-600 shadow-sm hover:bg-slate-50'
                                }`}
                            >
                                TP {t.urutan}
                            </button>
                        ))}
                    </div>

                    {tpPilihan && (
                        <div className="mb-4 rounded-xl bg-white p-4 shadow-sm">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                    <div className="font-semibold text-slate-800">
                                        TP {tpPilihan.urutan}: {tpPilihan.judul}
                                    </div>
                                    {tpPilihan.ringkasan_plain && (
                                        <p className="mt-1 text-sm text-slate-500">{tpPilihan.ringkasan_plain}</p>
                                    )}
                                    <p className="mt-1 text-sm text-slate-500">
                                        Batas Ketercapaian: <b>{tpPilihan.batas_ketercapaian}</b> · Interval: Belum Tercapai
                                        (&lt; {batas}), Cukup, Baik, Sangat Baik
                                    </p>
                                </div>
                                {!terkirim && (
                                    <div className="flex gap-1.5">
                                        <button
                                            className={aksiBiru}
                                            onClick={() =>
                                                setModalTp({
                                                    id: tpPilihan.id,
                                                    judul: tpPilihan.judul,
                                                    ringkasan: tpPilihan.ringkasan_plain ?? '',
                                                    batas: String(tpPilihan.batas_ketercapaian),
                                                })
                                            }
                                        >
                                            <Ikon.Pensil className="h-3.5 w-3.5" />
                                            Ubah TP
                                        </button>
                                        <button className={aksiAbu} onClick={() => void hapusTp()}>
                                            <Ikon.Sampah className="h-3.5 w-3.5" />
                                            Hapus
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                                    <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">No</th>
                                    <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">NISN</th>
                                    <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Nama</th>
                                    <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">L/P</th>
                                    <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Nilai</th>
                                    <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Ketercapaian</th>
                                </tr>
                            </thead>
                            <tbody>
                                {baris.map((s, i) => {
                                    const mentah = isian[s.siswa_id] ?? '';
                                    const angka = mentah === '' ? null : parseFloat(mentah);
                                    return (
                                        <tr key={s.siswa_id} className="border-b border-slate-100 last:border-0">
                                            <td className="px-4 py-2.5">{i + 1}</td>
                                            <td className="px-4 py-2.5">{s.nisn ?? s.nis}</td>
                                            <td className="px-4 py-2.5">{s.nama}</td>
                                            <td className="px-4 py-2.5">{s.jenis_kelamin ?? '—'}</td>
                                            <td className="px-4 py-2.5">
                                                <input
                                                    type="number"
                                                    min={0}
                                                    max={100}
                                                    className={`${kelasInput} w-24`}
                                                    value={mentah}
                                                    disabled={terkirim}
                                                    placeholder="00"
                                                    onChange={(e) =>
                                                        setIsian((lama) => ({ ...lama, [s.siswa_id]: e.target.value }))
                                                    }
                                                />
                                            </td>
                                            <td className="px-4 py-2.5">
                                                {angka === null || Number.isNaN(angka) ? (
                                                    <span className="text-slate-400">Belum ada</span>
                                                ) : (
                                                    labelKetercapaianTs(angka, batas)
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    {!terkirim && (
                        <div className="mt-4 text-right">
                            <button className={kelasTombol} onClick={() => void simpanNilai()}>
                                Simpan Nilai Sumatif
                            </button>
                        </div>
                    )}
                </>
            )}

            {modalTp && (
                <Modal judul={modalTp.id === null ? 'Tambah TP' : 'Ubah TP'} onTutup={() => setModalTp(null)} lebar="max-w-xl">
                    <div className="space-y-3">
                        <div>
                            <label className="mb-1 block text-sm font-medium text-slate-600">Tujuan Pembelajaran / Lingkup Materi</label>
                            <input
                                className={`${kelasInput} w-full`}
                                value={modalTp.judul}
                                onChange={(e) => setModalTp({ ...modalTp, judul: e.target.value })}
                                placeholder="Contoh: Memahami konsep dasar jaringan"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-sm font-medium text-slate-600">Ringkasan TP/Lingkup Materi</label>
                            <textarea
                                className={`${kelasInput} w-full`}
                                rows={3}
                                value={modalTp.ringkasan}
                                onChange={(e) => setModalTp({ ...modalTp, ringkasan: e.target.value })}
                                placeholder="Poin penting dari TP/Lingkup Materi, diawali kata kerja operasional"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-sm font-medium text-slate-600">Nilai Batas Ketercapaian</label>
                            <input
                                type="number"
                                min={0}
                                max={100}
                                className={`${kelasInput} w-28`}
                                value={modalTp.batas}
                                onChange={(e) => setModalTp({ ...modalTp, batas: e.target.value })}
                            />
                        </div>
                    </div>
                    <div className="mt-4 flex justify-end gap-2">
                        <button className={kelasTombolKedua} onClick={() => setModalTp(null)}>
                            Batal
                        </button>
                        <button className={kelasTombol} onClick={() => void simpanTp()}>
                            Simpan TP
                        </button>
                    </div>
                </Modal>
            )}
        </div>
    );
}

// ---------- Nilai SAS ----------

function TampilanSas({
    gmkId,
    terkirim,
    setGalat,
    onKembali,
}: {
    gmkId: number;
    terkirim: boolean;
    setGalat: (s: string | null) => void;
    onKembali: () => void;
}) {
    const [baris, setBaris] = useState<BarisNilaiTp[]>([]);
    const [isian, setIsian] = useState<Record<number, string>>({});

    const muat = useCallback(async () => {
        try {
            const d = await api.get<{ siswa: BarisNilaiTp[] }>(`/guru/guru-mapel-kelas/${gmkId}/sas`);
            setBaris(d.siswa);
            setIsian(
                Object.fromEntries(d.siswa.map((s) => [s.siswa_id, s.nilai === null ? '' : String(s.nilai)])),
            );
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat nilai SAS.');
        }
    }, [gmkId, setGalat]);

    useEffect(() => {
        void muat();
    }, [muat]);

    async function simpan() {
        try {
            await api.put(`/guru/guru-mapel-kelas/${gmkId}/sas`, {
                baris: baris.map((s) => ({
                    siswa_id: s.siswa_id,
                    nilai: isian[s.siswa_id] === '' || isian[s.siswa_id] === undefined ? null : parseFloat(isian[s.siswa_id]),
                })),
            });
            await muat();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan nilai SAS.');
        }
    }

    return (
        <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h3 className="text-lg font-semibold text-slate-800">Nilai SAS</h3>
                    <p className="text-sm text-slate-500">Tinggal masukkan nilai SAS tiap siswa, lalu Simpan.</p>
                </div>
                <button className={kelasTombolKedua} onClick={onKembali}>
                    ← Kembali
                </button>
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">No</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">NISN</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Nama</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">L/P</th>
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Nilai SAS</th>
                        </tr>
                    </thead>
                    <tbody>
                        {baris.map((s, i) => (
                            <tr key={s.siswa_id} className="border-b border-slate-100 last:border-0">
                                <td className="px-4 py-2.5">{i + 1}</td>
                                <td className="px-4 py-2.5">{s.nisn ?? s.nis}</td>
                                <td className="px-4 py-2.5">{s.nama}</td>
                                <td className="px-4 py-2.5">{s.jenis_kelamin ?? '—'}</td>
                                <td className="px-4 py-2.5">
                                    <input
                                        type="number"
                                        min={0}
                                        max={100}
                                        className={`${kelasInput} w-24`}
                                        value={isian[s.siswa_id] ?? ''}
                                        disabled={terkirim}
                                        placeholder="00"
                                        onChange={(e) => setIsian((lama) => ({ ...lama, [s.siswa_id]: e.target.value }))}
                                    />
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {!terkirim && (
                <div className="mt-4 text-right">
                    <button className={kelasTombol} onClick={() => void simpan()}>
                        Simpan Nilai SAS
                    </button>
                </div>
            )}
        </div>
    );
}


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
