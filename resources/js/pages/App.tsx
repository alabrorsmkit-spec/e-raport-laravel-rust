import { useEffect, useState } from 'react';
import { api, ambilSesi, simpanSesi, type Sesi } from '../lib/api';
import { PesanGalat, kelasInput, kelasTombol } from '../components/ui';
import { AdminAudit, AdminBeranda, AdminPengaturan, HalamanMaster } from '../views/AdminViews';
import { GuruBeranda, GuruPengampu } from '../views/GuruViews';
import { WaliBeranda, WaliKelas } from '../views/WaliViews';

interface TahunAjaran {
    id: number;
    nama: string;
    is_active: boolean;
}

type Tampilan =
    | { area: 'admin'; halaman: string }
    | { area: 'guru' }
    | { area: 'guru-pengampu'; gmkId: number; label: string }
    | { area: 'wali' }
    | { area: 'wali-kelas'; kelasId: number; label: string };

function Login({ onMasuk }: { onMasuk: (sesi: Sesi) => void }) {
    const [daftarTa, setDaftarTa] = useState<TahunAjaran[]>([]);
    const [username, setUsername] = useState('');
    const [sandi, setSandi] = useState('');
    const [taId, setTaId] = useState('');
    const [semester, setSemester] = useState('ganjil');
    const [galat, setGalat] = useState<string | null>(null);
    const [sibuk, setSibuk] = useState(false);

    useEffect(() => {
        fetch('/api/tahun-ajaran')
            .then((r) => r.json())
            .then((j: { data: TahunAjaran[] }) => {
                setDaftarTa(j.data);
                const aktif = j.data.find((t) => t.is_active) ?? j.data[0];
                if (aktif) setTaId(String(aktif.id));
            })
            .catch(() => setGalat('Tidak dapat memuat daftar tahun ajaran.'));
    }, []);

    async function masuk() {
        setSibuk(true);
        setGalat(null);
        try {
            const respons = await fetch('/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    username,
                    password: sandi,
                    tahun_ajaran_id: Number(taId),
                    semester,
                }),
            });
            const json = (await respons.json()) as { data?: Sesi; message?: string };
            if (!respons.ok || !json.data) throw new Error(json.message ?? 'Login gagal.');
            simpanSesi(json.data);
            onMasuk(json.data);
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Login gagal.');
        } finally {
            setSibuk(false);
        }
    }

    return (
        <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow">
                <h1 className="text-xl font-bold text-slate-800">E-Rapor</h1>
                <p className="mb-5 text-sm text-slate-500">SMK IT AL-ABROR — versi Laravel Rust</p>
                <PesanGalat teks={galat} />
                <div className="space-y-3">
                    <label className="block">
                        <span className="mb-1 block text-sm font-medium text-slate-600">Username / NIK</span>
                        <input className={kelasInput} value={username} onChange={(e) => setUsername(e.target.value)} />
                    </label>
                    <label className="block">
                        <span className="mb-1 block text-sm font-medium text-slate-600">Kata Sandi</span>
                        <input
                            className={kelasInput}
                            type="password"
                            value={sandi}
                            onChange={(e) => setSandi(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && void masuk()}
                        />
                    </label>
                    <label className="block">
                        <span className="mb-1 block text-sm font-medium text-slate-600">Tahun Ajaran</span>
                        <select className={kelasInput} value={taId} onChange={(e) => setTaId(e.target.value)}>
                            {daftarTa.map((t) => (
                                <option key={t.id} value={t.id}>
                                    {t.nama}
                                    {t.is_active ? ' (aktif)' : ''}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label className="block">
                        <span className="mb-1 block text-sm font-medium text-slate-600">Semester</span>
                        <select className={kelasInput} value={semester} onChange={(e) => setSemester(e.target.value)}>
                            <option value="ganjil">Ganjil</option>
                            <option value="genap">Genap</option>
                        </select>
                    </label>
                    <button className={`${kelasTombol} w-full`} disabled={sibuk} onClick={() => void masuk()}>
                        Masuk
                    </button>
                </div>
            </div>
        </div>
    );
}

const MENU_ADMIN: { kunci: string; label: string }[] = [
    { kunci: 'beranda', label: 'Beranda & Monitoring' },
    { kunci: 'tahun-ajaran', label: 'Tahun Ajaran' },
    { kunci: 'jurusan', label: 'Jurusan' },
    { kunci: 'mapel', label: 'Mata Pelajaran' },
    { kunci: 'guru', label: 'Data Guru' },
    { kunci: 'siswa', label: 'Data Siswa' },
    { kunci: 'kelas', label: 'Data Kelas' },
    { kunci: 'pengampu', label: 'Pengampu' },
    { kunci: 'pengaturan', label: 'Pengaturan' },
    { kunci: 'audit-log', label: 'Audit Log' },
];

export default function App() {
    const [sesi, setSesi] = useState<Sesi | null>(() => ambilSesi());
    const [tampilan, setTampilan] = useState<Tampilan>({ area: 'guru' });
    const [punyaKelasWali, setPunyaKelasWali] = useState(false);

    const isAdmin = sesi?.roles.includes('admin') ?? false;
    const isGuru = sesi?.roles.includes('guru') ?? false;

    useEffect(() => {
        if (sesi && isAdmin) setTampilan({ area: 'admin', halaman: 'beranda' });
        else if (sesi) setTampilan({ area: 'guru' });
    }, [sesi?.token]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!sesi || !isGuru) return;
        api.get<unknown[]>('/wali-kelas/kelas-saya')
            .then((k) => setPunyaKelasWali(k.length > 0))
            .catch(() => setPunyaKelasWali(false));
    }, [sesi?.token]); // eslint-disable-line react-hooks/exhaustive-deps

    if (!sesi) return <Login onMasuk={setSesi} />;

    async function keluar() {
        try {
            await api.post('/auth/logout');
        } catch {
            // token mungkin sudah tidak berlaku; tetap keluar
        }
        simpanSesi(null);
        setSesi(null);
    }

    const menuAktif = (cocok: boolean) =>
        `block w-full rounded-lg px-3 py-2 text-left text-sm ${cocok ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`;

    return (
        <div className="flex min-h-screen bg-slate-100">
            <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col bg-white p-4 shadow-sm">
                <div className="mb-1 text-lg font-bold text-slate-800">E-Rapor</div>
                <div className="mb-4 text-xs text-slate-400">Laravel Rust · {sesi.konteks.semester}</div>
                <nav className="flex-1 space-y-1 overflow-y-auto">
                    {isAdmin && (
                        <>
                            <div className="px-3 pt-2 text-xs font-semibold tracking-wide text-slate-400">ADMIN</div>
                            {MENU_ADMIN.map((m) => (
                                <button
                                    key={m.kunci}
                                    className={menuAktif(tampilan.area === 'admin' && tampilan.halaman === m.kunci)}
                                    onClick={() => setTampilan({ area: 'admin', halaman: m.kunci })}
                                >
                                    {m.label}
                                </button>
                            ))}
                        </>
                    )}
                    {isGuru && (
                        <>
                            <div className="px-3 pt-2 text-xs font-semibold tracking-wide text-slate-400">GURU</div>
                            <button
                                className={menuAktif(tampilan.area === 'guru' || tampilan.area === 'guru-pengampu')}
                                onClick={() => setTampilan({ area: 'guru' })}
                            >
                                Kelas Anda
                            </button>
                            {punyaKelasWali && (
                                <>
                                    <div className="px-3 pt-2 text-xs font-semibold tracking-wide text-slate-400">
                                        WALI KELAS
                                    </div>
                                    <button
                                        className={menuAktif(tampilan.area === 'wali' || tampilan.area === 'wali-kelas')}
                                        onClick={() => setTampilan({ area: 'wali' })}
                                    >
                                        Kelas Saya
                                    </button>
                                </>
                            )}
                        </>
                    )}
                </nav>
                <div className="border-t border-slate-100 pt-3">
                    <div className="px-3 text-sm font-medium text-slate-700">{sesi.user.name}</div>
                    <div className="px-3 text-xs text-slate-400">{sesi.roles.join(', ')}</div>
                    <button className="mt-2 px-3 text-sm text-red-600 hover:underline" onClick={() => void keluar()}>
                        Keluar
                    </button>
                </div>
            </aside>
            <main className="min-w-0 flex-1 p-6">
                {tampilan.area === 'admin' && tampilan.halaman === 'beranda' && <AdminBeranda />}
                {tampilan.area === 'admin' && tampilan.halaman === 'pengaturan' && <AdminPengaturan />}
                {tampilan.area === 'admin' && tampilan.halaman === 'audit-log' && <AdminAudit />}
                {tampilan.area === 'admin' &&
                    ['tahun-ajaran', 'jurusan', 'mapel', 'guru', 'siswa', 'kelas', 'pengampu'].includes(tampilan.halaman) && (
                        <HalamanMaster halaman={tampilan.halaman} />
                    )}
                {tampilan.area === 'guru' && (
                    <GuruBeranda onBuka={(gmkId, label) => setTampilan({ area: 'guru-pengampu', gmkId, label })} />
                )}
                {tampilan.area === 'guru-pengampu' && (
                    <GuruPengampu
                        gmkId={tampilan.gmkId}
                        label={tampilan.label}
                        onKembali={() => setTampilan({ area: 'guru' })}
                    />
                )}
                {tampilan.area === 'wali' && (
                    <WaliBeranda onBuka={(kelasId, label) => setTampilan({ area: 'wali-kelas', kelasId, label })} />
                )}
                {tampilan.area === 'wali-kelas' && (
                    <WaliKelas kelasId={tampilan.kelasId} label={tampilan.label} onKembali={() => setTampilan({ area: 'wali' })} />
                )}
            </main>
        </div>
    );
}
