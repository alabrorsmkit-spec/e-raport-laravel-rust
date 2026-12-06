import { useEffect, useState, type ComponentType } from 'react';
import { api, ambilSesi, simpanSesi, type Sesi } from '../lib/api';
import { Ikon, PesanGalat, kelasInput } from '../components/ui';
import {
    AdminAktivitas,
    AdminAkun,
    AdminAudit,
    AdminBeranda,
    AdminPengaturan,
    AdminPengaturanPenilaian,
    AdminPengelolaanRapor,
    HalamanMaster,
} from '../views/AdminViews';
import ProfilView from '../views/ProfilView';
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
    | { area: 'wali-kelas'; kelasId: number; label: string }
    | { area: 'profil' };

function Login({ onMasuk }: { onMasuk: (sesi: Sesi) => void }) {
    const [daftarTa, setDaftarTa] = useState<TahunAjaran[]>([]);
    const [username, setUsername] = useState('');
    const [sandi, setSandi] = useState('');
    const [taId, setTaId] = useState('');
    const [semester, setSemester] = useState('ganjil');
    const [galat, setGalat] = useState<string | null>(null);
    const [sibuk, setSibuk] = useState(false);
    const [logo, setLogo] = useState('');

    useEffect(() => {
        fetch('/api/sekolah')
            .then((r) => r.json())
            .then((j: { data: { logo_sekolah: string | null } }) => {
                if (j.data?.logo_sekolah) setLogo(j.data.logo_sekolah);
            })
            .catch(() => undefined);
    }, []);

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
        <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-samping via-samping-gelap to-hijau-rdm-gelap p-4">
            <div className="w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl">
                <div className="bg-hijau-rdm px-6 py-5 text-center text-white">
                    <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl bg-white/20">
                        {logo ? (
                            <img src={logo} alt="Logo sekolah" className="h-full w-full object-contain" />
                        ) : (
                            <Ikon.Buku className="h-7 w-7" />
                        )}
                    </div>
                    <h1 className="text-xl font-bold tracking-wide">E-RAPOR</h1>
                    <p className="text-sm text-white/85">SMK IT AL-ABROR</p>
                </div>
                <div className="p-6">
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
                        <button
                            className="w-full rounded-lg bg-hijau-rdm px-4 py-2.5 text-sm font-semibold text-white shadow hover:bg-hijau-rdm-gelap disabled:opacity-50"
                            disabled={sibuk}
                            onClick={() => void masuk()}
                        >
                            {sibuk ? 'Memproses…' : 'Masuk'}
                        </button>
                    </div>
                    <p className="mt-4 text-center text-xs text-slate-400">Aplikasi Rapor Digital · SMK IT AL-ABROR</p>
                </div>
            </div>
        </div>
    );
}

const MENU_ADMIN: { kunci: string; label: string; ikon: ComponentType<{ className?: string }> }[] = [
    { kunci: 'beranda', label: 'Beranda & Monitoring', ikon: Ikon.Beranda },
    { kunci: 'tahun-ajaran', label: 'Tahun Ajaran', ikon: Ikon.Kalender },
    { kunci: 'jurusan', label: 'Jurusan', ikon: Ikon.Lapisan },
    { kunci: 'mapel', label: 'Mata Pelajaran', ikon: Ikon.Buku },
    { kunci: 'guru', label: 'Data Guru', ikon: Ikon.Pengguna },
    { kunci: 'siswa', label: 'Data Siswa', ikon: Ikon.ParaPengguna },
    { kunci: 'kelas', label: 'Data Kelas', ikon: Ikon.Kotak },
    { kunci: 'pengampu', label: 'Pengampu', ikon: Ikon.Tautan },
    { kunci: 'jadwal', label: 'Jadwal Mengajar', ikon: Ikon.Kalender },
    { kunci: 'pengelolaan-rapor', label: 'Pengelolaan Rapor', ikon: Ikon.Printer },
    { kunci: 'pengaturan-penilaian', label: 'Pengaturan Penilaian', ikon: Ikon.Papan },
    { kunci: 'pengaturan', label: 'Pengaturan Sekolah', ikon: Ikon.Pengaturan },
    { kunci: 'akun-admin', label: 'Akun Admin', ikon: Ikon.Perisai },
    { kunci: 'aktivitas', label: 'Aktivitas Login', ikon: Ikon.Daftar },
    { kunci: 'audit-log', label: 'Audit Log', ikon: Ikon.Daftar },
];

// Grup dropdown sidebar admin: menu datar di atas dikelompokkan di sini.
const GRUP_ADMIN: { label: string; ikon: ComponentType<{ className?: string }>; kunci: string[] }[] = [
    {
        label: 'Data Master',
        ikon: Ikon.Lapisan,
        kunci: ['tahun-ajaran', 'jurusan', 'mapel', 'guru', 'siswa', 'kelas', 'pengampu', 'jadwal'],
    },
    {
        label: 'Pengaturan',
        ikon: Ikon.Pengaturan,
        kunci: ['pengaturan-penilaian', 'pengaturan', 'akun-admin', 'aktivitas', 'audit-log'],
    },
];

export default function App() {
    const [sesi, setSesi] = useState<Sesi | null>(() => ambilSesi());
    const [tampilan, setTampilan] = useState<Tampilan>({ area: 'guru' });
    const [grupTerbuka, setGrupTerbuka] = useState<string | null>(null);
    const [punyaKelasWali, setPunyaKelasWali] = useState(false);
    const [namaTa, setNamaTa] = useState('');
    const [logoSekolah, setLogoSekolah] = useState('');

    useEffect(() => {
        fetch('/api/sekolah')
            .then((r) => r.json())
            .then((j: { data: { logo_sekolah: string | null } }) => {
                if (j.data?.logo_sekolah) setLogoSekolah(j.data.logo_sekolah);
            })
            .catch(() => undefined);
    }, []);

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

    useEffect(() => {
        if (!sesi) return;
        fetch('/api/tahun-ajaran')
            .then((r) => r.json())
            .then((j: { data: TahunAjaran[] }) => {
                const ta = j.data.find((t) => t.id === sesi.konteks.tahun_ajaran_id);
                if (ta) setNamaTa(ta.nama);
            })
            .catch(() => undefined);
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
        `flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm transition-colors ${
            cocok ? 'bg-blue-600 font-medium text-white shadow' : 'text-slate-300 hover:bg-white/10 hover:text-white'
        }`;

    const grupAktif =
        tampilan.area === 'admin' ? GRUP_ADMIN.find((g) => g.kunci.includes(tampilan.halaman))?.label : undefined;
    const tombolMenu = (m: (typeof MENU_ADMIN)[number]) => (
        <button
            key={m.kunci}
            className={menuAktif(tampilan.area === 'admin' && tampilan.halaman === m.kunci)}
            onClick={() => setTampilan({ area: 'admin', halaman: m.kunci })}
        >
            <m.ikon className="h-5 w-5 shrink-0" />
            {m.label}
        </button>
    );
    const grupMenu = (g: (typeof GRUP_ADMIN)[number]) => {
        const terbuka = (grupTerbuka ?? grupAktif) === g.label;
        return (
            <div key={g.label}>
                <button
                    className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                    onClick={() => setGrupTerbuka(terbuka ? '' : g.label)}
                >
                    <g.ikon className="h-5 w-5 shrink-0" />
                    <span className="flex-1">{g.label}</span>
                    <Ikon.PanahBawah className={`h-4 w-4 shrink-0 transition-transform ${terbuka ? '' : '-rotate-90'}`} />
                </button>
                {terbuka && (
                    <div className="mt-1 ml-4 space-y-1 border-l border-white/10 pl-2">
                        {MENU_ADMIN.filter((m) => g.kunci.includes(m.kunci)).map(tombolMenu)}
                    </div>
                )}
            </div>
        );
    };

    const judulHalaman =
        tampilan.area === 'admin'
            ? (MENU_ADMIN.find((m) => m.kunci === tampilan.halaman)?.label ?? 'Admin')
            : tampilan.area === 'guru'
              ? 'Kelas Anda'
              : tampilan.area === 'guru-pengampu'
                ? tampilan.label
                : tampilan.area === 'wali'
                  ? 'Kelas Saya'
                  : tampilan.area === 'profil'
                    ? 'Profil'
                    : tampilan.label;

    const areaLabel = tampilan.area.startsWith('admin')
        ? 'Admin'
        : tampilan.area.startsWith('wali')
          ? 'Wali Kelas'
          : tampilan.area === 'profil'
            ? 'Pengguna'
            : 'Guru';

    const inisial = sesi.user.name
        .split(' ')
        .slice(0, 2)
        .map((k) => k.charAt(0).toUpperCase())
        .join('');

    return (
        <div className="flex min-h-screen bg-latar">
            <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col bg-samping shadow-lg">
                <div className="flex items-center gap-3 px-4 pt-5 pb-3">
                    <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-lg bg-blue-600 text-white">
                        {logoSekolah ? (
                            <img src={logoSekolah} alt="Logo sekolah" className="h-full w-full object-contain" />
                        ) : (
                            <Ikon.Buku className="h-6 w-6" />
                        )}
                    </div>
                    <div>
                        <div className="leading-tight font-bold text-white">E-Rapor</div>
                        <div className="text-[11px] tracking-wide text-slate-300">SMK IT AL-ABROR</div>
                    </div>
                </div>
                <div className="mx-4 mb-3 rounded-lg border border-white/15 bg-white/10 px-2 py-1.5 text-center text-[11px] font-bold tracking-wider text-white uppercase">
                    Semester {sesi.konteks.semester}
                    {namaTa ? ` · ${namaTa}` : ''}
                </div>
                <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-3">
                    {isAdmin && (
                        <>
                            <div className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-widest text-slate-400">
                                ADMIN
                            </div>
                            {MENU_ADMIN.filter((m) => m.kunci === 'beranda').map(tombolMenu)}
                            {grupMenu(GRUP_ADMIN[0])}
                            {MENU_ADMIN.filter((m) => m.kunci === 'pengelolaan-rapor').map(tombolMenu)}
                            {grupMenu(GRUP_ADMIN[1])}
                        </>
                    )}
                    {isGuru && (
                        <>
                            <div className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-widest text-slate-400">
                                GURU
                            </div>
                            <button
                                className={menuAktif(tampilan.area === 'guru' || tampilan.area === 'guru-pengampu')}
                                onClick={() => setTampilan({ area: 'guru' })}
                            >
                                <Ikon.Papan className="h-5 w-5 shrink-0" />
                                Kelas Anda
                            </button>
                            {punyaKelasWali && (
                                <>
                                    <div className="px-3 pt-3 pb-1 text-[11px] font-semibold tracking-widest text-slate-400">
                                        WALI KELAS
                                    </div>
                                    <button
                                        className={menuAktif(tampilan.area === 'wali' || tampilan.area === 'wali-kelas')}
                                        onClick={() => setTampilan({ area: 'wali' })}
                                    >
                                        <Ikon.Perisai className="h-5 w-5 shrink-0" />
                                        Kelas Saya
                                    </button>
                                </>
                            )}
                        </>
                    )}
                </nav>
                <div className="border-t border-white/10 px-4 py-3">
                    <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">
                            {inisial}
                        </div>
                        <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-white">{sesi.user.name}</div>
                            <div className="text-xs text-slate-400 capitalize">{sesi.roles.join(', ')}</div>
                        </div>
                    </div>
                    <button
                        className="mt-3 flex items-center gap-2 text-sm text-slate-300 transition-colors hover:text-white"
                        onClick={() => setTampilan({ area: 'profil' })}
                    >
                        <Ikon.Pengguna className="h-4 w-4" />
                        Profil & Ganti Sandi
                    </button>
                    <button
                        className="mt-2 flex items-center gap-2 text-sm text-slate-300 transition-colors hover:text-white"
                        onClick={() => void keluar()}
                    >
                        <Ikon.Keluar className="h-4 w-4" />
                        Keluar
                    </button>
                </div>
            </aside>
            <div className="flex min-w-0 flex-1 flex-col">
                <header className="sticky top-0 z-40 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3 shadow-sm">
                    <div>
                        <div className="text-base font-bold text-slate-800">{judulHalaman}</div>
                        <div className="text-xs text-slate-400">
                            Home / {areaLabel} / {judulHalaman}
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <span className="hidden rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 sm:block">
                            Tahun Ajaran {namaTa || '—'} · Semester {sesi.konteks.semester}
                        </span>
                        <div className="text-right leading-tight">
                            <div className="text-sm font-semibold text-slate-800">{sesi.user.name}</div>
                            <div className="text-[11px] text-slate-400 capitalize">{sesi.roles.join(', ')}</div>
                        </div>
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">
                            {inisial}
                        </div>
                    </div>
                </header>
                <main className="min-w-0 flex-1 p-6">
                    {tampilan.area === 'admin' && tampilan.halaman === 'beranda' && (
                        <AdminBeranda onKeAktivitas={() => setTampilan({ area: 'admin', halaman: 'aktivitas' })} />
                    )}
                    {tampilan.area === 'admin' && tampilan.halaman === 'pengaturan' && <AdminPengaturan />}
                    {tampilan.area === 'admin' && tampilan.halaman === 'pengelolaan-rapor' && <AdminPengelolaanRapor />}
                    {tampilan.area === 'admin' && tampilan.halaman === 'pengaturan-penilaian' && (
                        <AdminPengaturanPenilaian />
                    )}
                    {tampilan.area === 'admin' && tampilan.halaman === 'akun-admin' && <AdminAkun />}
                    {tampilan.area === 'admin' && tampilan.halaman === 'aktivitas' && <AdminAktivitas />}
                    {tampilan.area === 'admin' && tampilan.halaman === 'audit-log' && <AdminAudit />}
                    {tampilan.area === 'profil' && <ProfilView />}
                    {tampilan.area === 'admin' &&
                        ['tahun-ajaran', 'jurusan', 'mapel', 'guru', 'siswa', 'kelas', 'pengampu', 'jadwal'].includes(
                            tampilan.halaman,
                        ) && <HalamanMaster halaman={tampilan.halaman} />}
                    {tampilan.area === 'guru' && (
                        <GuruBeranda
                            onBuka={(gmkId, label) => setTampilan({ area: 'guru-pengampu', gmkId, label })}
                            onProfil={() => setTampilan({ area: 'profil' })}
                        />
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
                        <WaliKelas
                            kelasId={tampilan.kelasId}
                            label={tampilan.label}
                            onKembali={() => setTampilan({ area: 'wali' })}
                        />
                    )}
                </main>
            </div>
        </div>
    );
}
