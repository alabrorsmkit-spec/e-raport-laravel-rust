import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ambilSesi, api, formatNilai, unduh, unggah } from '../lib/api';
import RichText from '../components/RichText';
import {
    Ikon,
    Modal,
    PanelDatar,
    PesanGalat,
    aksiAbu,
    aksiBiru,
    kelasInput,
    kelasTombol,
    kelasTombolHijau,
    kelasTombolKedua,
    kelasTombolMerah,
    labelKelasPendek,
    usePopupKonfirmasi,
} from '../components/ui';

/** Tombol Export amber solid ala RDM (halaman Penilaian pengampu). */
const tombolExport =
    'rounded-lg bg-amber-500 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-amber-600 disabled:opacity-50';

/** Input nilai latar abu-abu ala RDM. */
const inputNilai =
    'w-full rounded border border-slate-300 bg-slate-200 px-2 py-1.5 text-sm focus:border-blue-500 focus:bg-white focus:outline-none disabled:opacity-60';

const thDatar = 'px-3 py-2.5 text-left text-xs font-semibold tracking-wider text-slate-600 uppercase';
const thDatarTengah = 'px-3 py-2.5 text-center text-xs font-semibold tracking-wider text-slate-600 uppercase';

/** Panel datar dengan judul besar + subjudul di dalam panel dan tombol Kembali/Export (pola halaman nilai RDM). */
function PanelNilai({
    judul,
    subjudul,
    onKembali,
    onExport,
    extra,
    children,
}: {
    judul: string;
    subjudul?: string;
    onKembali: () => void;
    onExport: () => void;
    extra?: ReactNode;
    children: ReactNode;
}) {
    return (
        <section className="rounded-md border border-slate-300 bg-white">
            <header className="flex flex-wrap items-start justify-between gap-2 px-4 pt-3">
                <div>
                    <h3 className="text-lg font-semibold text-slate-800">{judul}</h3>
                    {subjudul && <p className="text-sm text-slate-500">{subjudul}</p>}
                </div>
                <div className="flex gap-2">
                    <button className={kelasTombolMerah} onClick={onKembali}>
                        ← Kembali
                    </button>
                    {extra}
                    <button className={tombolExport} onClick={onExport}>
                        Export
                    </button>
                </div>
            </header>
            <div className="p-4">{children}</div>
        </section>
    );
}

/** Tombol Upload + modal alur impor Excel nilai pengampu (endpoint impor-nilai yang
 * sudah ada; berkasnya memuat kolom per TP dan SAS). Di dalam modal yang sama guru
 * mengunduh template dan nilai saat ini dalam format Excel. */
function AlurImporNilai({
    gmkId,
    setGalat,
    onSelesai,
}: {
    gmkId: number;
    setGalat: (s: string | null) => void;
    onSelesai: () => void;
}) {
    const [terbuka, setTerbuka] = useState(false);
    const berkasRef = useRef<HTMLInputElement>(null);

    async function lakukanUnggah(file: File) {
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
            setTerbuka(false);
            onSelesai();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Impor gagal.');
        }
    }

    function unduhAman(path: string, nama: string) {
        void unduh(path, nama).catch((e) =>
            setGalat(e instanceof Error ? e.message : 'Gagal mengunduh berkas Excel.'),
        );
    }

    return (
        <>
            <button className={kelasTombolHijau} onClick={() => setTerbuka(true)}>
                Upload
            </button>
            {terbuka && (
                <Modal judul="Impor Nilai Excel" onTutup={() => setTerbuka(false)}>
                    <p className="text-sm text-slate-600">
                        Unduh template Excel, isi nilai pada kolom TP dan SAS, lalu unggah kembali berkasnya.
                    </p>
                    <div className="mt-4 flex flex-col gap-2">
                        <button
                            className={kelasTombolKedua}
                            onClick={() =>
                                unduhAman(`/guru/guru-mapel-kelas/${gmkId}/template-nilai`, 'template-nilai.xlsx')
                            }
                        >
                            Unduh Template Excel
                        </button>
                        <button
                            className={kelasTombolKedua}
                            onClick={() => unduhAman(`/guru/guru-mapel-kelas/${gmkId}/ekspor-nilai`, 'nilai.xlsx')}
                        >
                            Unduh Nilai Saat Ini (Excel)
                        </button>
                        <button className={kelasTombol} onClick={() => berkasRef.current?.click()}>
                            Pilih Berkas & Unggah
                        </button>
                        <input
                            ref={berkasRef}
                            type="file"
                            accept=".xlsx"
                            className="hidden"
                            onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void lakukanUnggah(f);
                                e.target.value = '';
                            }}
                        />
                    </div>
                    <div className="mt-4 text-right">
                        <button className={kelasTombolKedua} onClick={() => setTerbuka(false)}>
                            Tutup
                        </button>
                    </div>
                </Modal>
            )}
        </>
    );
}

/** Baris "Search:" ala DataTables — menyaring baris yang sudah dimuat (client-side). */
function KotakCari({ nilai, onUbah }: { nilai: string; onUbah: (v: string) => void }) {
    return (
        <div className="mb-3 flex items-center justify-end gap-2">
            <span className="text-sm text-slate-600">Search:</span>
            <input
                className="w-56 rounded border border-slate-300 px-2 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
                value={nilai}
                onChange={(e) => onUbah(e.target.value)}
            />
        </div>
    );
}

function cocokCari(s: { nama: string; nis: string; nisn: string | null }, cari: string): boolean {
    if (cari === '') return true;
    const c = cari.toLowerCase();
    return s.nama.toLowerCase().includes(c) || s.nis.includes(cari) || (s.nisn ?? '').includes(cari);
}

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
            <div className="mb-4 grid items-start gap-4 lg:grid-cols-3">
                <div className="rounded-md border border-slate-300 bg-white p-4 text-center">
                    <div className="mx-auto mb-3 flex h-20 w-20 items-center justify-center rounded bg-samping text-2xl font-bold text-white">
                        {(guru?.nama ?? '?').charAt(0)}
                    </div>
                    <div className="text-lg font-bold text-slate-800">{guru?.nama ?? '—'}</div>
                    <div className="text-sm text-slate-400">Guru</div>
                    <div className="text-sm text-slate-500">{guru?.nik ?? ''}</div>
                    <button className={`${kelasTombol} mt-4`} onClick={() => onProfil?.()}>
                        Edit Profile
                    </button>
                </div>
                <PanelDatar judul="Biodata" className="lg:col-span-2">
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
                        <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
                            <span className="rounded bg-slate-600 px-2 py-0.5 font-semibold text-white">
                                {beranda.jumlah_pengampu} Pengampu
                            </span>
                            <span className="rounded bg-emerald-600 px-2 py-0.5 font-semibold text-white">
                                Terkirim {beranda.jumlah_terkirim}/{beranda.jumlah_pengampu}
                            </span>
                            <span className="rounded bg-blue-600 px-2 py-0.5 font-semibold text-white">
                                Tervalidasi {beranda.jumlah_tervalidasi}/{beranda.jumlah_pengampu}
                            </span>
                        </div>
                    )}
                </PanelDatar>
            </div>

            <PanelDatar judul="Kelas Anda" className="mb-4">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                                <th className="px-3 py-2 text-xs font-semibold tracking-wider uppercase">Kelas</th>
                                <th className="px-3 py-2 text-xs font-semibold tracking-wider uppercase">Mapel</th>
                                <th className="px-3 py-2 text-xs font-semibold tracking-wider uppercase">
                                    Status Nilai
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {barisKelas.map(({ grup: g, kelas: k }) => (
                                <tr
                                    key={k.id}
                                    className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-50"
                                    onClick={() => onBuka(k.id, `${g.mapel_nama} — Kelas ${k.kelas_label}`)}
                                >
                                    <td className="px-3 py-2 font-medium text-blue-700">{labelKelasPendek(k.kelas_label)}</td>
                                    <td className="px-3 py-2">{g.mapel_nama}</td>
                                    <td className="px-3 py-2">
                                        <span
                                            className={`inline-block rounded px-2 py-0.5 text-xs font-semibold text-white ${
                                                k.status === 'terkirim'
                                                    ? 'bg-emerald-600'
                                                    : k.status === 'lengkap_belum_dikirim'
                                                      ? 'bg-sky-600'
                                                      : 'bg-red-600'
                                            }`}
                                        >
                                            {k.status === 'terkirim'
                                                ? 'Terkirim'
                                                : k.status === 'lengkap_belum_dikirim'
                                                  ? 'Lengkap'
                                                  : 'Belum'}
                                        </span>
                                        {k.status_validasi === 'dikembalikan' && (
                                            <span className="ml-1 inline-block rounded bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">
                                                Dikembalikan{k.catatan_validasi ? `: ${k.catatan_validasi}` : ''}
                                            </span>
                                        )}
                                        {k.status_validasi === 'diterima' && (
                                            <span className="ml-1 inline-block rounded bg-blue-600 px-2 py-0.5 text-xs font-semibold text-white">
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
            </PanelDatar>
        </div>
    );
}

const TAB = ['beranda', 'bobot', 'penilaian', 'absensi'] as const;
type Tab = (typeof TAB)[number];
const LABEL_TAB: Record<Tab, string> = {
    beranda: 'Beranda',
    bobot: 'Bobot',
    penilaian: 'Penilaian',
    absensi: 'Absensi',
};

export function GuruPengampu({ gmkId, label }: { gmkId: number; label: string }) {
    const [tab, setTab] = useState<Tab>('beranda');
    const [terkirim, setTerkirim] = useState(false);
    const [galat, setGalat] = useState<string | null>(null);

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
            <PesanGalat teks={galat} />
            <div className="mb-4 flex flex-wrap gap-1 border-b border-slate-200">
                {TAB.map((t) => (
                    <button
                        key={t}
                        onClick={() => setTab(t)}
                        className={`rounded-t-lg px-3 py-2 text-sm ${
                            tab === t
                                ? 'bg-white font-medium text-blue-700 shadow-sm'
                                : 'text-slate-500 hover:text-slate-700'
                        }`}
                    >
                        {LABEL_TAB[t]}
                    </button>
                ))}
            </div>
            {tab === 'beranda' && <TabBerandaPengampu gmkId={gmkId} setGalat={setGalat} />}
            {tab === 'bobot' && <TabBobot gmkId={gmkId} terkirim={terkirim} setGalat={setGalat} />}
            {tab === 'penilaian' && (
                <TabPenilaian
                    gmkId={gmkId}
                    terkirim={terkirim}
                    setGalat={setGalat}
                    onTerkirim={muatStatus}
                    subjudul={label.replace(' — Kelas ', ' ')}
                />
            )}
            {tab === 'absensi' && <TabAbsensi gmkId={gmkId} setGalat={setGalat} />}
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
    const [namaTa, setNamaTa] = useState<string | null>(null);
    const [namaGuru, setNamaGuru] = useState<string | null>(null);
    const [siswa, setSiswa] = useState<SiswaMapel[]>([]);
    const [cari, setCari] = useState('');
    const [perHalaman, setPerHalaman] = useState(50);
    const [halaman, setHalaman] = useState(1);
    const [tersalin, setTersalin] = useState(false);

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

    useEffect(() => {
        api.get<{ id: number; nama: string }[]>('/tahun-ajaran')
            .then((d) => {
                const id = ambilSesi()?.konteks.tahun_ajaran_id;
                setNamaTa(d.find((t) => t.id === id)?.nama ?? null);
            })
            .catch(() => undefined);
        api.get<BerandaGuru>('/guru/beranda')
            .then((b) => setNamaGuru(b.guru.nama))
            .catch(() => undefined);
    }, []);

    useEffect(() => {
        setHalaman(1);
    }, [cari, perHalaman]);

    const tampil = siswa.filter((s) => cocokCari(s, cari));
    const jumlahHalaman = Math.max(1, Math.ceil(tampil.length / perHalaman));
    const halamanAman = Math.min(halaman, jumlahHalaman);
    const awal = (halamanAman - 1) * perHalaman;
    const potongan = tampil.slice(awal, awal + perHalaman);

    async function salinSiswa() {
        const barisTeks = [
            'No\tNISN\tNama\tL/P',
            ...tampil.map((s, i) => `${i + 1}\t${s.nisn ?? s.nis}\t${s.nama}\t${s.jenis_kelamin ?? ''}`),
        ].join('\n');
        try {
            await navigator.clipboard.writeText(barisTeks);
        } catch {
            const ta = document.createElement('textarea');
            ta.value = barisTeks;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
        }
        setTersalin(true);
        window.setTimeout(() => setTersalin(false), 2000);
    }

    function cetakSiswa() {
        const aman = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const isi = tampil
            .map(
                (s, i) =>
                    `<tr><td>${i + 1}</td><td>${aman(s.nisn ?? s.nis)}</td><td>${aman(s.nama)}</td><td>${aman(s.jenis_kelamin ?? '')}</td></tr>`,
            )
            .join('');
        const w = window.open('', '_blank');
        if (!w) return;
        w.document.write(
            `<html><head><title>Siswa Mapel</title><style>` +
                `body{font-family:sans-serif;font-size:12px}table{border-collapse:collapse;width:100%}` +
                `th,td{border:1px solid #999;padding:4px 6px;text-align:left}h3{margin:0 0 2px}p{margin:0 0 10px;color:#555}` +
                `</style></head><body>` +
                `<h3>Siswa Mapel</h3><p>${aman(info?.mapel_nama ?? '')} — Kelas ${aman(info?.kelas_label ?? '')}</p>` +
                `<table><thead><tr><th>No</th><th>NISN</th><th>Nama</th><th>L/P</th></tr></thead><tbody>${isi}</tbody></table>` +
                `</body></html>`,
        );
        w.document.close();
        w.focus();
        w.print();
    }

    async function unduhSiswa() {
        try {
            await unduh(`/guru/guru-mapel-kelas/${gmkId}/siswa.xlsx`, 'siswa-mapel.xlsx');
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal mengunduh Excel siswa.');
        }
    }

    const rincian: [string, string | undefined][] = [
        ['Mata Pelajaran', info?.mapel_nama],
        ['Jumlah Siswa', info ? String(info.jumlah_siswa) : undefined],
        ['Tahun Ajaran', namaTa ?? undefined],
        ['Semester', info?.semester ? info.semester.charAt(0).toUpperCase() + info.semester.slice(1) : undefined],
    ];
    if (info?.kurikulum) rincian.push(['Kurikulum', info.kurikulum]);

    const tombolDt =
        'inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';

    return (
        <div>
            <div className="mb-4 grid items-start gap-4 lg:grid-cols-3">
                <section className="rounded-md border border-slate-300 bg-white p-4 text-center">
                    <div className="mx-auto mb-3 flex h-24 w-24 items-center justify-center rounded bg-samping text-white">
                        <Ikon.ParaPengguna className="h-12 w-12" />
                    </div>
                    <div className="text-xl font-bold text-slate-800">Kelas {info?.kelas_label ?? '—'}</div>
                    <div className="text-sm text-slate-500">{info?.mapel_nama ?? ''}</div>
                    <div className="mt-3 border-t border-slate-100 pt-3">
                        <div className="text-xs text-slate-400">Wali Kelas</div>
                        <div className="font-semibold text-slate-700">{info?.wali_kelas_nama ?? '—'}</div>
                        <div className="mt-2 text-xs text-slate-400">Pengampu</div>
                        <div className="font-semibold text-slate-700">{namaGuru ?? '—'}</div>
                    </div>
                </section>
                <PanelDatar judul="Rincian Kelas" className="lg:col-span-2">
                    {rincian.map(([label, nilai]) => (
                        <div
                            key={label}
                            className="flex items-center justify-between border-b border-slate-100 py-2.5 text-sm last:border-0"
                        >
                            <span className="font-medium text-slate-600">{label}</span>
                            <span className="text-blue-700">{nilai ?? '—'}</span>
                        </div>
                    ))}
                </PanelDatar>
            </div>
            <PanelDatar
                judul="Siswa Mapel"
                kanan={info ? <span className="text-xs text-slate-500">Kelas {info.kelas_label}</span> : undefined}
            >
                <div className="mb-3 flex flex-wrap items-center gap-2">
                    <button className={tombolDt} onClick={() => void salinSiswa()}>
                        {tersalin ? 'Tersalin ✓' : 'Copy'}
                    </button>
                    <button className={tombolDt} onClick={cetakSiswa}>
                        <Ikon.Printer className="h-3.5 w-3.5" />
                        Print
                    </button>
                    <button className={tombolDt} onClick={() => void unduhSiswa()}>
                        <Ikon.Berkas className="h-3.5 w-3.5" />
                        Excel
                    </button>
                    <span className="ml-1 flex items-center gap-1.5 text-sm text-slate-600">
                        Show
                        <select
                            className="rounded border border-slate-300 px-1.5 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
                            value={perHalaman}
                            onChange={(e) => setPerHalaman(Number(e.target.value))}
                        >
                            {[10, 25, 50, 100].map((n) => (
                                <option key={n} value={n}>
                                    {n}
                                </option>
                            ))}
                        </select>
                        entries
                    </span>
                    <span className="ml-auto flex items-center gap-2">
                        <span className="text-sm text-slate-600">Search:</span>
                        <input
                            className="w-48 rounded border border-slate-300 px-2 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
                            value={cari}
                            onChange={(e) => setCari(e.target.value)}
                        />
                    </span>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-slate-200 bg-slate-100">
                                <th className={thDatar}>No</th>
                                <th className={thDatar}>NISN</th>
                                <th className={thDatar}>Nama</th>
                                <th className={thDatar}>L/P</th>
                            </tr>
                        </thead>
                        <tbody>
                            {potongan.map((s, i) => (
                                <tr
                                    key={s.id}
                                    className="border-b border-slate-100 odd:bg-white even:bg-slate-50 last:border-0"
                                >
                                    <td className="px-3 py-2">{awal + i + 1}</td>
                                    <td className="px-3 py-2">{s.nisn ?? s.nis}</td>
                                    <td className="px-3 py-2">{s.nama}</td>
                                    <td className="px-3 py-2">{s.jenis_kelamin ?? '—'}</td>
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
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
                    <span>
                        Menampilkan {tampil.length === 0 ? 0 : awal + 1} sampai{' '}
                        {Math.min(awal + perHalaman, tampil.length)} dari {tampil.length} data
                    </span>
                    <span className="flex gap-1.5">
                        <button
                            className={tombolDt}
                            disabled={halamanAman <= 1}
                            onClick={() => setHalaman(halamanAman - 1)}
                        >
                            Sebelumnya
                        </button>
                        <button
                            className={tombolDt}
                            disabled={halamanAman >= jumlahHalaman}
                            onClick={() => setHalaman(halamanAman + 1)}
                        >
                            Berikutnya
                        </button>
                    </span>
                </div>
            </PanelDatar>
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
    const [, setAmbang] = useState<{ sangat_baik: number; baik: number; cukup: number } | null>(null);
    const [sb, setSb] = useState('90');
    const [bk, setBk] = useState('80');
    const [ck, setCk] = useState('70');
    const { tanya, elemen } = usePopupKonfirmasi();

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

    const [menyimpan, setMenyimpan] = useState(false);

    async function simpanBobot() {
        if (menyimpan) return;
        setMenyimpan(true);
        try {
            // Respons PUT adalah bobot terbaru: sinkronkan state langsung darinya.
            const b = await api.put<BobotNilai>(`/guru/guru-mapel-kelas/${gmkId}/bobot`, {
                bobot_sumatif: parseInt(sumatif) || 0,
                bobot_sas: parseInt(sas) || 0,
                jam_per_minggu: jam === '' ? undefined : parseInt(jam) || 0,
            });
            setBobot(b);
            setSumatif(String(b.bobot_sumatif));
            setSas(String(b.bobot_sas));
            setJam(b.jam_per_minggu === null ? '' : String(b.jam_per_minggu));
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan bobot.');
        } finally {
            setMenyimpan(false);
        }
    }

    async function simpanPredikat() {
        if (menyimpan) return;
        setMenyimpan(true);
        try {
            const p = await api.put<{ sangat_baik: number; baik: number; cukup: number }>(
                `/guru/guru-mapel-kelas/${gmkId}/predikat`,
                {
                    sangat_baik: parseFloat(sb),
                    baik: parseFloat(bk),
                    cukup: parseFloat(ck),
                },
            );
            setAmbang(p);
            setSb(String(p.sangat_baik));
            setBk(String(p.baik));
            setCk(String(p.cukup));
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan predikat.');
        } finally {
            setMenyimpan(false);
        }
    }

    if (!bobot) return <p className="text-sm text-slate-400">Memuat…</p>;

    return (
        <div className="space-y-4">
            <PanelDatar judul="Bobot">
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
                <div className="rounded-md border border-slate-300">
                    <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-700">
                        Bobot Nilai
                    </div>
                    <div className="p-4">
                        <p className="mb-4 rounded border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-600">
                            Tanpa SAS, isi bobot SAS = 0 — Nilai Rapor menjadi Rerata Sumatif saja.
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
                        <button
                            className={kelasTombol}
                            disabled={menyimpan}
                            onClick={() => tanya('Simpan Data', 'Simpan bobot penilaian ini?', 'Simpan', () => void simpanBobot())}
                        >
                            {menyimpan ? 'Menyimpan…' : 'Simpan'}
                        </button>
                    </div>
                )}
            </PanelDatar>

            <PanelDatar judul="Predikat Nilai Rapor">
                <p className="mb-4 text-sm text-slate-500">Ambang bawah Nilai Rapor untuk tiap predikat.</p>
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
                        <button
                            className={kelasTombol}
                            disabled={menyimpan}
                            onClick={() => tanya('Simpan Data', 'Simpan predikat nilai rapor ini?', 'Simpan', () => void simpanPredikat())}
                        >
                            {menyimpan ? 'Menyimpan…' : 'Simpan Predikat'}
                        </button>
                    </div>
                )}
            </PanelDatar>
            {elemen}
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
    const { tanya, elemen } = usePopupKonfirmasi();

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

    const [menyimpan, setMenyimpan] = useState(false);

    async function simpan() {
        if (menyimpan) return;
        const kiriman = baris
            .filter((b) => pilihan[b.siswa_id])
            .map((b) => ({ siswa_id: b.siswa_id, status: pilihan[b.siswa_id] }));
        if (kiriman.length === 0) {
            setGalat('Pilih status kehadiran minimal untuk satu siswa.');
            return;
        }
        setMenyimpan(true);
        try {
            await api.put(`/guru/guru-mapel-kelas/${gmkId}/absensi/${tanggal}`, { baris: kiriman });
            setInfo('Absensi tersimpan.');
            // Server menyimpan persis status yang dikirim: cerminkan setempat —
            // baris harian dari kiriman, rekap bulanan dihitung ulang dari selisih
            // status lama → baru (bila bulan rekap sama dengan bulan tanggal ini).
            const statusLama = new Map(baris.map((b) => [b.siswa_id, b.status]));
            setBaris((lama) =>
                lama.map((b) => {
                    const k = kiriman.find((x) => x.siswa_id === b.siswa_id);
                    return k ? { ...b, status: k.status } : b;
                }),
            );
            if (tanggal.slice(0, 7) === bulan) {
                setRekap((lama) =>
                    lama.map((r) => {
                        const k = kiriman.find((x) => x.siswa_id === r.siswa_id);
                        if (!k) return r;
                        const hasil = { ...r };
                        const lamaStatus = statusLama.get(r.siswa_id);
                        if (lamaStatus && lamaStatus !== k.status) {
                            hasil[lamaStatus as 'hadir' | 'izin' | 'sakit' | 'alpa'] -= 1;
                        }
                        if (lamaStatus !== k.status) {
                            hasil[k.status as 'hadir' | 'izin' | 'sakit' | 'alpa'] += 1;
                        }
                        return hasil;
                    }),
                );
            }
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan absensi.');
        } finally {
            setMenyimpan(false);
        }
    }

    return (
        <div>
            {info && (
                <div className="mb-3 rounded border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-700">
                    {info}
                </div>
            )}
            <PanelDatar
                judul="Absensi Harian"
                kanan={
                    <label className="flex items-center gap-2 text-sm text-slate-600">
                        Tanggal
                        <input
                            type="date"
                            className="rounded border border-slate-300 px-2 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
                            value={tanggal}
                            onChange={(e) => setTanggal(e.target.value)}
                        />
                    </label>
                }
            >
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-slate-200 bg-slate-100">
                                <th className={thDatar}>Siswa</th>
                                <th className={thDatar}>Kehadiran</th>
                            </tr>
                        </thead>
                        <tbody>
                            {baris.map((b) => (
                                <tr
                                    key={b.siswa_id}
                                    className="border-b border-slate-100 odd:bg-white even:bg-slate-50 last:border-0"
                                >
                                    <td className="px-3 py-2 whitespace-nowrap">{b.nama}</td>
                                    <td className="px-3 py-2">
                                        <div className="flex flex-wrap gap-1.5">
                                            {STATUS_ABSENSI.map(([nilai, label, aktif]) => (
                                                <button
                                                    key={nilai}
                                                    onClick={() => setPilihan({ ...pilihan, [b.siswa_id]: nilai })}
                                                    className={`rounded-md border px-3 py-1 text-xs font-medium ${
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
                <div className="mt-3 text-right">
                    <button
                        className={kelasTombol}
                        disabled={menyimpan}
                        onClick={() => tanya('Simpan Data', 'Simpan absensi ini?', 'Simpan', () => void simpan())}
                    >
                        {menyimpan ? 'Menyimpan…' : 'Simpan Absensi'}
                    </button>
                </div>
            </PanelDatar>

            <PanelDatar
                judul="Rekap Absensi Bulanan"
                className="mt-4"
                kanan={
                    <label className="flex items-center gap-2 text-sm text-slate-600">
                        Bulan
                        <input
                            type="month"
                            className="rounded border border-slate-300 px-2 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
                            value={bulan}
                            onChange={(e) => setBulan(e.target.value)}
                        />
                    </label>
                }
            >
                <div className="max-w-2xl overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-slate-200 bg-slate-100">
                                <th className={thDatar}>Siswa</th>
                                <th className={thDatar}>Hadir</th>
                                <th className={thDatar}>Izin</th>
                                <th className={thDatar}>Sakit</th>
                                <th className={thDatar}>Alpa</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rekap.map((r) => (
                                <tr
                                    key={r.siswa_id}
                                    className="border-b border-slate-100 odd:bg-white even:bg-slate-50 last:border-0"
                                >
                                    <td className="px-3 py-2">{r.nama}</td>
                                    <td className="px-3 py-2">{r.hadir}</td>
                                    <td className="px-3 py-2">{r.izin}</td>
                                    <td className="px-3 py-2">{r.sakit}</td>
                                    <td className="px-3 py-2">{r.alpa}</td>
                                </tr>
                            ))}
                            {rekap.length === 0 && (
                                <tr>
                                    <td className="px-3 py-2 text-slate-400" colSpan={5}>
                                        Belum ada data absensi pada bulan ini.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </PanelDatar>
            {elemen}
        </div>
    );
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
    subjudul,
}: {
    gmkId: number;
    terkirim: boolean;
    setGalat: (s: string | null) => void;
    onTerkirim: () => void;
    subjudul?: string;
}) {
    const [tampilan, setTampilan] = useState<'utama' | 'sumatif' | 'sas'>('utama');
    const [siswa, setSiswa] = useState<SiswaPenilaian[]>([]);
    const [editCapaian, setEditCapaian] = useState<SiswaPenilaian | null>(null);
    const [htmlCapaian, setHtmlCapaian] = useState('');
    const { tanya, elemen } = usePopupKonfirmasi();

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

    function kirim() {
        tanya(
            'Kirim Nilai',
            'Kirim nilai? Setelah terkirim, nilai terkunci dan hanya admin yang dapat membuka kembali.',
            'Kirim',
            () => void lakukanKirim(),
        );
    }

    async function lakukanKirim() {
        try {
            await api.post(`/guru/guru-mapel-kelas/${gmkId}/kirim`, {});
            // Baris penilaian tidak berubah oleh pengiriman; status terkirim
            // disegarkan induk (mengunci UI) — tak perlu memuat ulang daftar.
            onTerkirim();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal mengirim nilai.');
        }
    }

    async function simpanCapaian() {
        if (!editCapaian) return;
        try {
            const segar = await api.put<{
                siswa_id: number;
                capaian_html: string | null;
                capaian_plain: string | null;
                capaian_manual: boolean;
            }>(`/guru/guru-mapel-kelas/${gmkId}/capaian/${editCapaian.siswa_id}`, {
                capaian_html: htmlCapaian,
            });
            setSiswa((lama) =>
                lama.map((x) =>
                    x.siswa_id === segar.siswa_id
                        ? {
                              ...x,
                              capaian_html: segar.capaian_html,
                              capaian_plain: segar.capaian_plain,
                              capaian_manual: segar.capaian_manual,
                          }
                        : x,
                ),
            );
            setEditCapaian(null);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan capaian.');
        }
    }

    async function regenerasi(s: SiswaPenilaian) {
        try {
            const segar = await api.post<{
                siswa_id: number;
                capaian_html: string | null;
                capaian_plain: string | null;
                capaian_manual: boolean;
            }>(`/guru/guru-mapel-kelas/${gmkId}/capaian/regenerasi`, { siswa_id: s.siswa_id });
            setSiswa((lama) =>
                lama.map((x) =>
                    x.siswa_id === segar.siswa_id
                        ? {
                              ...x,
                              capaian_html: segar.capaian_html,
                              capaian_plain: segar.capaian_plain,
                              capaian_manual: segar.capaian_manual,
                          }
                        : x,
                ),
            );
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
                subjudul={subjudul}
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
                subjudul={subjudul}
                onKembali={() => {
                    setTampilan('utama');
                    void muat();
                }}
            />
        );
    }

    return (
        <PanelDatar
            judul="Penilaian Kurikulum Merdeka"
            kanan={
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
            }
        >
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100">
                            <th className={thDatar}>No</th>
                            <th className={thDatar}>NISN</th>
                            <th className={thDatar}>Nama</th>
                            <th className={thDatar}>Rerata Sumatif</th>
                            <th className={thDatar}>SAS</th>
                            <th className={thDatar}>Nilai Rapor</th>
                            <th className={thDatar}>Capaian Kompetensi</th>
                            <th className={thDatar}>Status</th>
                            {!terkirim && <th className={thDatar}>Aksi</th>}
                        </tr>
                    </thead>
                    <tbody>
                        {siswa.map((s, i) => (
                            <tr
                                key={s.siswa_id}
                                className="border-b border-slate-100 align-top odd:bg-white even:bg-slate-50 last:border-0"
                            >
                                <td className="px-3 py-2.5">{i + 1}</td>
                                <td className="px-3 py-2.5">{s.nisn ?? s.nis}</td>
                                <td className="px-3 py-2.5 whitespace-nowrap">{s.nama}</td>
                                <td className="px-3 py-2.5">{formatNilai(s.rerata_sumatif)}</td>
                                <td className="px-3 py-2.5">{formatNilai(s.sas)}</td>
                                <td className="px-3 py-2 font-semibold">{formatNilai(s.nilai_rapor)}</td>
                                <td className="max-w-xs px-3 py-2 text-slate-600">
                                    {s.capaian_plain ?? '—'}
                                    {s.capaian_manual && <span className="ml-1 text-xs text-blue-600">(manual)</span>}
                                </td>
                                <td className="px-3 py-2.5">
                                    {s.lengkap ? (
                                        <span className="text-emerald-600">Lengkap</span>
                                    ) : (
                                        <span className="text-amber-600">{s.alasan}</span>
                                    )}
                                </td>
                                {!terkirim && (
                                    <td className="px-3 py-2.5 whitespace-nowrap">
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
                        <button
                            className={kelasTombol}
                            onClick={() => tanya('Simpan Data', 'Simpan capaian kompetensi ini?', 'Simpan', () => void simpanCapaian())}
                        >
                            Simpan Capaian
                        </button>
                    </div>
                </Modal>
            )}
            {elemen}
        </PanelDatar>
    );
}

// ---------- Nilai Sumatif per TP ----------

/** Cermin persis label_ketercapaian di backend (guru.rs): di bawah batas = Belum
 * Tercapai; di atasnya rentang (100 - batas) terbagi tiga: Cukup, Baik, Sangat Baik. */
function labelKetercapaian(nilai: number, batas: number): string {
    if (nilai < batas) return 'Belum Tercapai';
    const sisa = (100 - batas) / 3;
    if (nilai >= batas + 2 * sisa) return 'Sangat Baik';
    if (nilai >= batas + sisa) return 'Baik';
    return 'Cukup';
}

/** Rentang interval tampilan (bilangan bulat) dari batas ketercapaian, mengikuti
 * ambang labelKetercapaian di atas; null bila batas belum diisi/tidak sah. */
function rentangInterval(batas: number | null): { label: string; rentang: string }[] {
    const kosong = [
        { label: 'Belum Tercapai', rentang: '-' },
        { label: 'Cukup', rentang: '-' },
        { label: 'Baik', rentang: '-' },
        { label: 'Sangat Baik', rentang: '-' },
    ];
    if (batas === null || Number.isNaN(batas) || batas < 0 || batas > 100) return kosong;
    const sisa = (100 - batas) / 3;
    const bawah = (x: number) => Math.ceil(x);
    const atas = (x: number) => Math.min(100, Math.ceil(x) - 1);
    const rentang = (lo: number, hi: number) => (lo > hi ? '-' : `${lo} - ${hi}`);
    return [
        { label: 'Belum Tercapai', rentang: rentang(0, atas(batas)) },
        { label: 'Cukup', rentang: rentang(bawah(batas), atas(batas + sisa)) },
        { label: 'Baik', rentang: rentang(bawah(batas + sisa), atas(batas + 2 * sisa)) },
        { label: 'Sangat Baik', rentang: rentang(bawah(batas + 2 * sisa), 100) },
    ];
}

/** Form gabungan ala RDM "Tambah Nilai": definisi TP (urutan, judul, ringkasan,
 * batas + interval live) dan nilai semua siswa untuk TP itu dalam satu layar. */
function FormNilaiTp({
    gmkId,
    tp,
    urutanTampil,
    siswa,
    nilaiAwal,
    setGalat,
    onBatal,
    onSelesai,
}: {
    gmkId: number;
    tp: BarisTpBaru | null;
    urutanTampil: number;
    siswa: BarisNilaiTp[];
    nilaiAwal: Record<number, string>;
    setGalat: (s: string | null) => void;
    onBatal: () => void;
    /** Dipanggil dengan TP hasil simpan (dari respons server) dan peta nilai
     *  tampil per siswa, agar induk menyinkronkan matriks setempat. */
    onSelesai: (tp: BarisTpBaru, nilai: Record<number, string>) => void;
}) {
    const [judul, setJudul] = useState(tp?.judul ?? '');
    const [ringkasan, setRingkasan] = useState(tp?.ringkasan_plain ?? '');
    const [batas, setBatas] = useState(tp ? String(tp.batas_ketercapaian) : '');
    const [isian, setIsian] = useState<Record<number, string>>(nilaiAwal);
    const [massal, setMassal] = useState('');
    const [cari, setCari] = useState('');
    const [menyimpan, setMenyimpan] = useState(false);
    const { tanya, elemen } = usePopupKonfirmasi();

    const batasNum = batas.trim() === '' ? null : parseFloat(batas);
    const interval = rentangInterval(batasNum);
    const tampil = siswa.filter((s) => cocokCari(s, cari));

    function isiMassal(v: string) {
        setMassal(v);
        if (v === '') return;
        setIsian((lama) => ({ ...lama, ...Object.fromEntries(siswa.map((s) => [s.siswa_id, v])) }));
    }

    async function simpan() {
        setMenyimpan(true);
        try {
            const kirimTp = {
                judul,
                ringkasan_html: ringkasan.trim() === '' ? undefined : `<p>${ringkasan.trim()}</p>`,
                batas_ketercapaian: parseFloat(batas) || 75,
            };
            // Kedua endpoint TP mengembalikan TP terbaru; nilai sumatif disimpan
            // server persis seperti yang dikirim, jadi induk cukup menambal
            // matriks dari data ini — tanpa memuat ulang daftar TP & nilai.
            let tpHasil: BarisTpBaru;
            if (tp) {
                tpHasil = await api.put<BarisTpBaru>(`/guru/guru-mapel-kelas/${gmkId}/tp/${tp.id}`, kirimTp);
            } else {
                tpHasil = await api.post<BarisTpBaru>(`/guru/guru-mapel-kelas/${gmkId}/tp`, kirimTp);
            }
            await api.put(`/guru/guru-mapel-kelas/${gmkId}/sumatif/${tpHasil.id}`, {
                baris: siswa.map((s) => {
                    const v = isian[s.siswa_id];
                    return {
                        siswa_id: s.siswa_id,
                        nilai: v === '' || v === undefined ? null : parseFloat(v),
                    };
                }),
            });
            const nilaiTampil: Record<number, string> = {};
            for (const s of siswa) {
                const v = isian[s.siswa_id];
                nilaiTampil[s.siswa_id] = v === '' || v === undefined ? '' : String(parseFloat(v));
            }
            onSelesai(tpHasil, nilaiTampil);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan TP dan nilai sumatif.');
        } finally {
            setMenyimpan(false);
        }
    }

    return (
        <div>
            <div className="mb-4 grid gap-4 md:grid-cols-2">
                <div className="space-y-3">
                    <div>
                        <label className="mb-1 block text-sm font-medium text-slate-600">TP/LM Ke</label>
                        <input
                            type="number"
                            className={`${kelasInput} w-28`}
                            value={urutanTampil}
                            placeholder="Contoh:1"
                            readOnly
                            title="Nomor urut TP ditentukan otomatis mengikuti urutan TP yang ada"
                        />
                    </div>
                    <div>
                        <label className="mb-1 block text-sm font-medium text-slate-600">
                            Tujuan Pembelajaran / Lingkup Materi
                        </label>
                        <input
                            className={`${kelasInput} w-full`}
                            value={judul}
                            onChange={(e) => setJudul(e.target.value)}
                            placeholder="Contoh: Memahami konsep dasar jaringan"
                        />
                    </div>
                    <div>
                        <label className="mb-1 block text-sm font-medium text-slate-600">
                            Ringkasan TP/Lingkup Materi
                        </label>
                        <textarea
                            className={`${kelasInput} w-full`}
                            rows={4}
                            value={ringkasan}
                            onChange={(e) => setRingkasan(e.target.value)}
                            placeholder="Poin penting dari TP/Lingkup Materi, diawali kata kerja operasional"
                        />
                    </div>
                </div>
                <div className="space-y-3">
                    <div>
                        <label className="mb-1 block text-sm font-medium text-slate-600">
                            Nilai Batas Ketercapaian
                        </label>
                        <input
                            type="number"
                            min={0}
                            max={100}
                            className={`${kelasInput} w-28`}
                            value={batas}
                            onChange={(e) => setBatas(e.target.value)}
                            placeholder="Contoh:65"
                        />
                    </div>
                    <div>
                        <span className="mb-1 block text-sm font-medium text-slate-600">Interval</span>
                        <ul className="divide-y divide-slate-100 rounded-md border border-slate-200 text-sm">
                            {interval.map((b) => (
                                <li key={b.label} className="flex items-center justify-between px-3 py-1.5">
                                    <span className="text-slate-600">{b.label}</span>
                                    <span className="font-medium text-slate-700">{b.rentang}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            </div>

            <KotakCari nilai={cari} onUbah={setCari} />

            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100">
                            <th className={thDatar}>NISN</th>
                            <th className={thDatar}>Nama</th>
                            <th className={thDatar}>L/P</th>
                            <th className={thDatar}>
                                <span className="flex items-center gap-2">
                                    Nilai
                                    <input
                                        type="number"
                                        min={0}
                                        max={100}
                                        className="w-20 rounded border border-slate-300 bg-white px-2 py-1 text-sm normal-case focus:border-blue-500 focus:outline-none"
                                        value={massal}
                                        placeholder="00"
                                        title="Isi nilai yang sama ke semua siswa"
                                        onChange={(e) => isiMassal(e.target.value)}
                                    />
                                </span>
                            </th>
                            <th className={thDatar}>Ketercapaian</th>
                        </tr>
                    </thead>
                    <tbody>
                        {tampil.map((s) => {
                            const v = isian[s.siswa_id];
                            const angka = v === '' || v === undefined ? null : parseFloat(v);
                            return (
                                <tr
                                    key={s.siswa_id}
                                    className="border-b border-slate-100 odd:bg-white even:bg-slate-50 last:border-0"
                                >
                                    <td className="px-3 py-2">{s.nisn ?? s.nis}</td>
                                    <td className="px-3 py-2">{s.nama}</td>
                                    <td className="px-3 py-2">{s.jenis_kelamin ?? '—'}</td>
                                    <td className="px-2 py-1.5">
                                        <input
                                            type="number"
                                            min={0}
                                            max={100}
                                            className={`${inputNilai} w-full`}
                                            value={v ?? ''}
                                            placeholder="00"
                                            onChange={(e) =>
                                                setIsian((lama) => ({ ...lama, [s.siswa_id]: e.target.value }))
                                            }
                                        />
                                    </td>
                                    <td className="px-3 py-2 text-slate-600">
                                        {angka === null || Number.isNaN(angka) || batasNum === null
                                            ? '—'
                                            : labelKetercapaian(angka, batasNum)}
                                    </td>
                                </tr>
                            );
                        })}
                        {tampil.length === 0 && (
                            <tr>
                                <td colSpan={5} className="px-3 py-4 text-center text-slate-400">
                                    Tidak ada siswa.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            <div className="mt-4 flex justify-end gap-2">
                <button className={kelasTombolKedua} onClick={onBatal} disabled={menyimpan}>
                    Batal
                </button>
                <button
                    className={kelasTombol}
                    onClick={() => tanya('Simpan Data', 'Simpan TP dan nilai sumatif ini?', 'Simpan', () => void simpan())}
                    disabled={menyimpan}
                >
                    {menyimpan ? 'Menyimpan…' : 'Simpan'}
                </button>
            </div>
            {elemen}
        </div>
    );
}

function TampilanSumatif({
    gmkId,
    terkirim,
    setGalat,
    subjudul,
    onKembali,
}: {
    gmkId: number;
    terkirim: boolean;
    setGalat: (s: string | null) => void;
    subjudul?: string;
    onKembali: () => void;
}) {
    const [tps, setTps] = useState<BarisTpBaru[]>([]);
    const [daftarSiswa, setDaftarSiswa] = useState<BarisNilaiTp[]>([]);
    const [isian, setIsian] = useState<Record<number, Record<number, string>>>({});
    const [cari, setCari] = useState('');
    const [formTp, setFormTp] = useState<{ tp: BarisTpBaru | null } | null>(null);
    const { tanya, elemen } = usePopupKonfirmasi();

    const muatSemua = useCallback(async () => {
        try {
            const d = await api.get<BarisTpBaru[]>(`/guru/guru-mapel-kelas/${gmkId}/tp`);
            setTps(d);
            const baru: Record<number, Record<number, string>> = {};
            let roster: BarisNilaiTp[] = [];
            // Nilai per TP dimuat paralel (sebelumnya satu per satu berurutan).
            const hasil = await Promise.all(
                d.map((t) => api.get<{ siswa: BarisNilaiTp[] }>(`/guru/guru-mapel-kelas/${gmkId}/sumatif/${t.id}`)),
            );
            hasil.forEach((r, i) => {
                if (roster.length === 0) roster = r.siswa;
                baru[d[i].id] = Object.fromEntries(
                    r.siswa.map((s) => [s.siswa_id, s.nilai === null ? '' : String(s.nilai)]),
                );
            });
            if (roster.length === 0) {
                // Belum ada TP: daftar siswa diambil dari endpoint SAS (roster kelas yang sama).
                const r = await api.get<{ siswa: BarisNilaiTp[] }>(`/guru/guru-mapel-kelas/${gmkId}/sas`);
                roster = r.siswa;
            }
            setDaftarSiswa(roster);
            setIsian(baru);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat nilai sumatif.');
        }
    }, [gmkId, setGalat]);

    useEffect(() => {
        void muatSemua();
    }, [muatSemua]);

    function hapusTp(tp: BarisTpBaru) {
        tanya('Hapus TP', `Hapus TP ${tp.urutan} beserta nilai sumatifnya?`, 'Hapus', () => void lakukanHapusTp(tp));
    }

    async function lakukanHapusTp(tp: BarisTpBaru) {
        try {
            await api.del(`/guru/guru-mapel-kelas/${gmkId}/tp/${tp.id}`);
            // Server menghapus TP tanpa menomori ulang TP lain: hapus setempat.
            setTps((lama) => lama.filter((t) => t.id !== tp.id));
            setIsian((lama) => {
                const salinan = { ...lama };
                delete salinan[tp.id];
                return salinan;
            });
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menghapus TP.');
        }
    }

    function eksporPdf() {
        void unduh(`/guru/guru-mapel-kelas/${gmkId}/daftar-nilai.pdf`, 'daftar-nilai.pdf').catch((e) =>
            setGalat(e instanceof Error ? e.message : 'Gagal mengekspor daftar nilai.'),
        );
    }

    const tampil = daftarSiswa.filter((s) => cocokCari(s, cari));

    return (
        <section className="rounded-md border border-slate-300 bg-white">
            <header className="flex flex-wrap items-start justify-between gap-2 px-4 pt-3">
                <div>
                    <h3 className="text-lg font-semibold text-slate-800">Nilai Sumatif Lingkup Materi</h3>
                    {subjudul && <p className="text-sm text-slate-500">{subjudul}</p>}
                </div>
                <div className="flex gap-2">
                    <button className={kelasTombolMerah} onClick={onKembali}>
                        ← Kembali
                    </button>
                    {!terkirim && (
                        <button className={kelasTombol} onClick={() => setFormTp({ tp: null })}>
                            + Tambah
                        </button>
                    )}
                    {!terkirim && (
                        <AlurImporNilai gmkId={gmkId} setGalat={setGalat} onSelesai={() => void muatSemua()} />
                    )}
                    <button className={tombolExport} onClick={eksporPdf}>
                        Export
                    </button>
                </div>
            </header>
            <div className="p-4">
                {tps.length === 0 && <p className="mb-2 text-sm text-slate-500">Belum ada TP.</p>}

                <KotakCari nilai={cari} onUbah={setCari} />

                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-slate-200 bg-slate-100">
                                <th className={thDatar} rowSpan={2}>
                                    No
                                </th>
                                <th className={thDatar} rowSpan={2}>
                                    NISN
                                </th>
                                <th className={thDatar} rowSpan={2}>
                                    Nama
                                </th>
                                <th className={thDatar} rowSpan={2}>
                                    L/P
                                </th>
                                {tps.length > 0 ? (
                                    <th className={thDatarTengah} colSpan={tps.length}>
                                        Nilai
                                    </th>
                                ) : (
                                    <th className={thDatarTengah} rowSpan={2}>
                                        Nilai
                                    </th>
                                )}
                            </tr>
                            {tps.length > 0 && (
                                <tr className="border-b border-slate-200 bg-slate-100">
                                    {tps.map((t) => (
                                        <th key={t.id} className={thDatarTengah}>
                                            <span className="flex items-center justify-center gap-1.5">
                                                <span>{t.urutan}</span>
                                                {!terkirim && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            title={`Ubah TP ${t.urutan} beserta nilainya`}
                                                            className="text-emerald-600 hover:text-emerald-700"
                                                            onClick={() => setFormTp({ tp: t })}
                                                        >
                                                            <Ikon.Pensil className="h-3.5 w-3.5" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            title={`Hapus TP ${t.urutan}`}
                                                            className="text-sm leading-none font-bold text-red-600 hover:text-red-700"
                                                            onClick={() => void hapusTp(t)}
                                                        >
                                                            ✕
                                                        </button>
                                                    </>
                                                )}
                                            </span>
                                            <span
                                                className="mx-auto block max-w-28 truncate text-[10px] font-normal tracking-normal normal-case text-slate-500"
                                                title={`${t.judul}${t.ringkasan_plain ? ` — ${t.ringkasan_plain}` : ''} · Batas ${t.batas_ketercapaian}`}
                                            >
                                                {t.judul}
                                            </span>
                                        </th>
                                    ))}
                                </tr>
                            )}
                        </thead>
                        <tbody>
                            {tampil.map((s, i) => (
                                <tr
                                    key={s.siswa_id}
                                    className="border-b border-slate-100 odd:bg-white even:bg-slate-50 last:border-0"
                                >
                                    <td className="px-3 py-2">{i + 1}</td>
                                    <td className="px-3 py-2">{s.nisn ?? s.nis}</td>
                                    <td className="px-3 py-2">{s.nama}</td>
                                    <td className="px-3 py-2">{s.jenis_kelamin ?? '—'}</td>
                                    {tps.length === 0 && <td className="px-3 py-2" />}
                                    {tps.map((t) => (
                                        <td key={t.id} className="px-3 py-2 text-center">
                                            {isian[t.id]?.[s.siswa_id] ? isian[t.id][s.siswa_id] : '—'}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                            {tampil.length === 0 && (
                                <tr>
                                    <td
                                        colSpan={4 + Math.max(tps.length, 1)}
                                        className="px-3 py-4 text-center text-slate-400"
                                    >
                                        Tidak ada siswa.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
            {formTp && (
                <Modal
                    judul={formTp.tp ? 'Ubah Nilai Sumatif' : 'Tambah Nilai Sumatif'}
                    onTutup={() => setFormTp(null)}
                    lebar="max-w-4xl"
                >
                    <FormNilaiTp
                        gmkId={gmkId}
                        tp={formTp.tp}
                        urutanTampil={formTp.tp ? formTp.tp.urutan : tps.length + 1}
                        siswa={daftarSiswa}
                        nilaiAwal={formTp.tp ? (isian[formTp.tp.id] ?? {}) : {}}
                        setGalat={setGalat}
                        onBatal={() => setFormTp(null)}
                        onSelesai={(tpBaru, nilai) => {
                            setFormTp(null);
                            // Matriks ditambal dari hasil simpan; di belakang modal
                            // data sudah baru begitu modal tertutup.
                            setTps((lama) =>
                                lama.some((t) => t.id === tpBaru.id)
                                    ? lama.map((t) => (t.id === tpBaru.id ? tpBaru : t))
                                    : [...lama, tpBaru],
                            );
                            setIsian((lama) => ({ ...lama, [tpBaru.id]: nilai }));
                        }}
                    />
                </Modal>
            )}
            {elemen}
        </section>
    );
}

// ---------- Nilai SAS ----------

function TampilanSas({
    gmkId,
    terkirim,
    setGalat,
    subjudul,
    onKembali,
}: {
    gmkId: number;
    terkirim: boolean;
    setGalat: (s: string | null) => void;
    subjudul?: string;
    onKembali: () => void;
}) {
    const [baris, setBaris] = useState<BarisNilaiTp[]>([]);
    const [isian, setIsian] = useState<Record<number, string>>({});
    const [cari, setCari] = useState('');
    const [massal, setMassal] = useState('');
    const { tanya, elemen } = usePopupKonfirmasi();

    const muat = useCallback(async () => {
        try {
            const d = await api.get<{ siswa: BarisNilaiTp[] }>(`/guru/guru-mapel-kelas/${gmkId}/sas`);
            setBaris(d.siswa);
            setIsian(Object.fromEntries(d.siswa.map((s) => [s.siswa_id, s.nilai === null ? '' : String(s.nilai)])));
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat nilai SAS.');
        }
    }, [gmkId, setGalat]);

    useEffect(() => {
        void muat();
    }, [muat]);

    const [menyimpan, setMenyimpan] = useState(false);

    async function simpan() {
        if (menyimpan) return;
        setMenyimpan(true);
        try {
            await api.put(`/guru/guru-mapel-kelas/${gmkId}/sas`, {
                baris: baris.map((s) => ({
                    siswa_id: s.siswa_id,
                    nilai:
                        isian[s.siswa_id] === '' || isian[s.siswa_id] === undefined
                            ? null
                            : parseFloat(isian[s.siswa_id]),
                })),
            });
            // Server menyimpan persis nilai yang dikirim: cerminkan ke baris setempat.
            setBaris((lama) =>
                lama.map((s) => ({
                    ...s,
                    nilai:
                        isian[s.siswa_id] === '' || isian[s.siswa_id] === undefined
                            ? null
                            : parseFloat(isian[s.siswa_id]),
                })),
            );
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan nilai SAS.');
        } finally {
            setMenyimpan(false);
        }
    }

    function isiMassal(v: string) {
        setMassal(v);
        if (v === '' || terkirim) return;
        setIsian(Object.fromEntries(baris.map((s) => [s.siswa_id, v])));
    }

    function eksporPdf() {
        void unduh(`/guru/guru-mapel-kelas/${gmkId}/daftar-nilai.pdf`, 'daftar-nilai.pdf').catch((e) =>
            setGalat(e instanceof Error ? e.message : 'Gagal mengekspor daftar nilai.'),
        );
    }

    const tampil = baris.filter((s) => cocokCari(s, cari));

    return (
        <PanelNilai
            judul="Nilai SAS"
            subjudul={subjudul}
            onKembali={onKembali}
            onExport={eksporPdf}
            extra={
                !terkirim ? (
                    <AlurImporNilai gmkId={gmkId} setGalat={setGalat} onSelesai={() => void muat()} />
                ) : undefined
            }
        >
            <KotakCari nilai={cari} onUbah={setCari} />
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100">
                            <th className={thDatar}>No</th>
                            <th className={thDatar}>NISN</th>
                            <th className={thDatar}>Nama</th>
                            <th className={thDatar}>L/P</th>
                            <th className={thDatar}>
                                <span className="flex items-center gap-2">
                                    Nilai
                                    <input
                                        type="number"
                                        min={0}
                                        max={100}
                                        className="w-20 rounded border border-slate-300 bg-white px-2 py-1 text-sm normal-case focus:border-blue-500 focus:outline-none disabled:opacity-60"
                                        value={massal}
                                        disabled={terkirim}
                                        placeholder="00"
                                        title="Isi nilai yang sama ke semua siswa"
                                        onChange={(e) => isiMassal(e.target.value)}
                                    />
                                </span>
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {tampil.map((s, i) => (
                            <tr
                                key={s.siswa_id}
                                className="border-b border-slate-100 odd:bg-white even:bg-slate-50 last:border-0"
                            >
                                <td className="px-3 py-2">{i + 1}</td>
                                <td className="px-3 py-2">{s.nisn ?? s.nis}</td>
                                <td className="px-3 py-2">{s.nama}</td>
                                <td className="px-3 py-2">{s.jenis_kelamin ?? '—'}</td>
                                <td className="px-3 py-1.5">
                                    <input
                                        type="number"
                                        min={0}
                                        max={100}
                                        className={`${inputNilai} max-w-md`}
                                        value={isian[s.siswa_id] ?? ''}
                                        disabled={terkirim}
                                        placeholder="00"
                                        onChange={(e) =>
                                            setIsian((lama) => ({ ...lama, [s.siswa_id]: e.target.value }))
                                        }
                                    />
                                </td>
                            </tr>
                        ))}
                        {tampil.length === 0 && (
                            <tr>
                                <td colSpan={5} className="px-3 py-4 text-center text-slate-400">
                                    Tidak ada siswa.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
            {!terkirim && (
                <div className="mt-4 text-right">
                    <button
                        className={kelasTombol}
                        disabled={menyimpan}
                        onClick={() => tanya('Simpan Data', 'Simpan nilai SAS ini?', 'Simpan', () => void simpan())}
                    >
                        {menyimpan ? 'Menyimpan…' : 'Simpan Nilai SAS'}
                    </button>
                </div>
            )}
            {elemen}
        </PanelNilai>
    );
}
