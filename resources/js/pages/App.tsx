import { useCallback, useEffect, useState, type ComponentType } from 'react';
import { api, ambilSesi, simpanSesi, type Sesi } from '../lib/api';
import { EVENT_STATUS_PENGAMPU, Ikon, InputSandi, PesanGalat, kelasInput, labelKelasPendek, usePopupKonfirmasi, useSegarSaatFokus } from '../components/ui';
import {
    AdminAktivitas,
    AdminAkun,
    AdminAudit,
    AdminBackup,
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
    | { area: 'guru'; halaman: string }
    | { area: 'wali'; halaman: string }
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
                            <span className="mb-1 block text-sm font-medium text-slate-700">Username / NIK</span>
                            <input className={kelasInput} value={username} onChange={(e) => setUsername(e.target.value)} />
                        </label>
                        <label className="block">
                            <span className="mb-1 block text-sm font-medium text-slate-700">Kata Sandi</span>
                            <InputSandi
                                value={sandi}
                                onChange={(e) => setSandi(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && void masuk()}
                            />
                        </label>
                        <label className="block">
                            <span className="mb-1 block text-sm font-medium text-slate-700">Tahun Ajaran</span>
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
                            <span className="mb-1 block text-sm font-medium text-slate-700">Semester</span>
                            <select className={kelasInput} value={semester} onChange={(e) => setSemester(e.target.value)}>
                                <option value="ganjil">Ganjil</option>
                                <option value="genap">Genap</option>
                            </select>
                        </label>
                        <button
                            className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-hijau-rdm px-4 py-2.5 text-sm font-semibold text-white shadow transition-colors hover:bg-hijau-rdm-gelap active:bg-hijau-rdm-gelap disabled:cursor-not-allowed disabled:opacity-50"
                            disabled={sibuk}
                            onClick={() => void masuk()}
                        >
                            <Ikon.Masuk className="h-4 w-4 shrink-0" /> {sibuk ? 'Memproses…' : 'Masuk'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
const MENU_ADMIN: { kunci: string; label: string; ikon: ComponentType<{ className?: string }> }[] = [
    { kunci: 'beranda', label: 'Beranda', ikon: Ikon.Beranda },
    { kunci: 'tahun-ajaran', label: 'Tahun Ajaran', ikon: Ikon.Kalender },
    { kunci: 'jurusan', label: 'Jurusan', ikon: Ikon.Lapisan },
    { kunci: 'mapel', label: 'Mata Pelajaran', ikon: Ikon.Buku },
    { kunci: 'guru', label: 'Data Guru', ikon: Ikon.Pengguna },
    { kunci: 'siswa', label: 'Data Siswa', ikon: Ikon.ParaPengguna },
    { kunci: 'kelas', label: 'Data Kelas', ikon: Ikon.Kotak },
    { kunci: 'pengampu', label: 'Pengampu', ikon: Ikon.Tautan },
    { kunci: 'pengelolaan-rapor', label: 'Pengelolaan Rapor', ikon: Ikon.Printer },
    { kunci: 'pengaturan-penilaian', label: 'Pengaturan Penilaian', ikon: Ikon.Papan },
    { kunci: 'pengaturan', label: 'Pengaturan Sekolah', ikon: Ikon.Pengaturan },
    { kunci: 'backup-data', label: 'Backup Data', ikon: Ikon.Cadangan },
    { kunci: 'akun-admin', label: 'Akun Admin', ikon: Ikon.Perisai },
    { kunci: 'aktivitas', label: 'Aktivitas Login', ikon: Ikon.Daftar },
    { kunci: 'audit-log', label: 'Audit Log', ikon: Ikon.Daftar },
];

// Grup dropdown sidebar admin: menu datar di atas dikelompokkan di sini.
const GRUP_ADMIN: { label: string; ikon: ComponentType<{ className?: string }>; kunci: string[] }[] = [
    {
        label: 'Data Master',
        ikon: Ikon.Lapisan,
        kunci: ['tahun-ajaran', 'jurusan', 'mapel', 'guru', 'siswa', 'kelas', 'pengampu'],
    },
    {
        label: 'Pengaturan',
        ikon: Ikon.Pengaturan,
        kunci: ['pengaturan-penilaian', 'pengaturan', 'backup-data', 'akun-admin', 'aktivitas', 'audit-log'],
    },
];

type ItemMenu = { kunci: string; label: string; ikon: ComponentType<{ className?: string }> };

const MENU_GURU: ItemMenu[] = [{ kunci: 'dashboard', label: 'Dashboard Guru', ikon: Ikon.Beranda }];

interface GrupMapelSidebar {
    mapel_id: number;
    mapel_nama: string;
    kelas: { id: number; kelas_label: string; status: string }[];
}

const MENU_WALI: ItemMenu[] = [
    { kunci: 'dashboard', label: 'Dashboard Wali Kelas', ikon: Ikon.Beranda },
    { kunci: 'data-siswa', label: 'Data Siswa', ikon: Ikon.ParaPengguna },
    { kunci: 'absen', label: 'Absen Siswa', ikon: Ikon.Kalender },
    { kunci: 'catatan', label: 'Catatan Wali Kelas', ikon: Ikon.Berkas },
    { kunci: 'prestasi', label: 'Prestasi', ikon: Ikon.Piala },
    { kunci: 'status-nilai', label: 'Status Nilai', ikon: Ikon.Centang },
    { kunci: 'kokurikuler', label: 'Kokurikuler', ikon: Ikon.Kotak },
    { kunci: 'rapor', label: 'Rapor Siswa', ikon: Ikon.Printer },
];


export default function App() {
    const [sesi, setSesi] = useState<Sesi | null>(() => ambilSesi());
    const [tampilan, setTampilan] = useState<Tampilan>({ area: 'guru', halaman: 'dashboard' });
    const [grupTerbuka, setGrupTerbuka] = useState<string | null>(null);
    const [waliTerbuka, setWaliTerbuka] = useState(false);
    const [sidebarBuka, setSidebarBuka] = useState<boolean>(
        () => typeof window === 'undefined' || window.innerWidth >= 1024,
    );
    const [gmkPilihan, setGmkPilihan] = useState<{ id: number; label: string } | null>(null);
    const [kelasWaliPilihan, setKelasWaliPilihan] = useState<{ id: number; label: string } | null>(null);
    const [daftarKelasWali, setDaftarKelasWali] = useState<{ id: number; label: string }[]>([]);
    const [grupMapel, setGrupMapel] = useState<GrupMapelSidebar[]>([]);
    const [mapelTerbuka, setMapelTerbuka] = useState<number[]>([]);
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
    const punyaKelasWali = daftarKelasWali.length > 0;

    useEffect(() => {
        if (!sesi) return;
        if (isAdmin) setTampilan({ area: 'admin', halaman: 'beranda' });
        else if (isGuru) setTampilan({ area: 'guru', halaman: 'dashboard' });
        else setTampilan({ area: 'wali', halaman: 'dashboard' });
    }, [sesi?.token]); // eslint-disable-line react-hooks/exhaustive-deps

    const muatGrupMapel = useCallback(() => {
        if (!sesi || !isGuru) return;
        // Gagal muat ulang mempertahankan sidebar lama, bukan mengosongkannya.
        api.get<GrupMapelSidebar[]>('/guru/kelas-anda')
            .then(setGrupMapel)
            .catch(() => undefined);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sesi?.token, isGuru]);

    useEffect(muatGrupMapel, [muatGrupMapel]);
    useSegarSaatFokus(muatGrupMapel);
    // Kirim/Batal Kirim dari halaman pengampu: ceklis sidebar langsung segar.
    useEffect(() => {
        window.addEventListener(EVENT_STATUS_PENGAMPU, muatGrupMapel);
        return () => window.removeEventListener(EVENT_STATUS_PENGAMPU, muatGrupMapel);
    }, [muatGrupMapel]);

    const muatKelasWali = useCallback(() => {
        // Dilewati hanya untuk admin murni; akun wali kelas tanpa peran guru
        // tetap butuh daftar kelas waliannya agar sidebar wali bisa tampil.
        if (!sesi || (isAdmin && !isGuru)) return;
        api.get<{ id: number; label: string }[]>('/wali-kelas/kelas-saya')
            .then((k) => {
                setDaftarKelasWali(k);
                // Pilihan dipertahankan selama kelasnya masih diampu wali ini.
                setKelasWaliPilihan((lama) =>
                    lama && k.some((x) => x.id === lama.id)
                        ? lama
                        : k.length > 0
                          ? { id: k[0].id, label: k[0].label }
                          : null,
                );
            })
            .catch(() => undefined);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sesi?.token, isAdmin, isGuru]);

    useEffect(muatKelasWali, [muatKelasWali]);
    useSegarSaatFokus(muatKelasWali);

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

    const { tanya, elemen } = usePopupKonfirmasi();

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

    function bukaPengampu(gmkId: number, label: string) {
        setGmkPilihan({ id: gmkId, label });
        setTampilan({ area: 'guru', halaman: 'pengampu' });
    }

    const areaAktif = tampilan.area;

    const menuAktif = (cocok: boolean) =>
        `flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm transition-colors focus-visible:outline-white ${
            cocok ? 'bg-blue-600 font-medium text-white shadow' : 'text-slate-300 hover:bg-white/10 hover:text-white'
        }`;

    const grupAktif =
        tampilan.area === 'admin' ? GRUP_ADMIN.find((g) => g.kunci.includes(tampilan.halaman))?.label : undefined;
    const tombolMenu = (m: (typeof MENU_ADMIN)[number]) => (
        <button
            key={m.kunci}
            data-nav="1"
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
                    className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm text-slate-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-white"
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

    const tombolGuru = (m: ItemMenu) => (
        <button
            key={m.kunci}
            data-nav="1"
            className={menuAktif(tampilan.area === 'guru' && tampilan.halaman === m.kunci)}
            onClick={() => setTampilan({ area: 'guru', halaman: m.kunci })}
        >
            <m.ikon className="h-5 w-5 shrink-0" />
            {m.label}
        </button>
    );

    const tombolWali = (m: ItemMenu) => (
        <button
            key={m.kunci}
            data-nav="1"
            className={menuAktif(tampilan.area === 'wali' && tampilan.halaman === m.kunci)}
            onClick={() => setTampilan({ area: 'wali', halaman: m.kunci })}
        >
            <m.ikon className="h-5 w-5 shrink-0" />
            {m.label}
        </button>
    );

    const pemilihKelasWali = daftarKelasWali.length > 1 && (
        <select
            className="mb-2 min-h-10 w-full rounded-md border border-white/15 bg-white/10 px-2 py-1.5 text-sm text-white focus-visible:outline-white"
            value={kelasWaliPilihan?.id ?? ''}
            onChange={(e) => {
                const k = daftarKelasWali.find((x) => x.id === Number(e.target.value));
                if (k) setKelasWaliPilihan({ id: k.id, label: k.label });
            }}
        >
            {daftarKelasWali.map((k) => (
                <option key={k.id} value={k.id} className="text-slate-800">
                    {labelKelasPendek(k.label)}
                </option>
            ))}
        </select>
    );

    const blokMenuWali = (
        <>
            {pemilihKelasWali}
            {MENU_WALI.map(tombolWali)}
        </>
    );

    // Guru yang juga wali kelas memakai sidebar guru yang memuat seksi Wali
    // Kelas sekaligus (ala RDM); sidebar wali tersendiri hanya untuk akun
    // non-guru.
    // Halaman Profil memakai sidebar peran pemiliknya agar menu (dan jalan
    // kembali ke dashboard) tetap tampil, bukan sidebar kosong.
    const sidebarAdmin = areaAktif === 'admin' || (areaAktif === 'profil' && isAdmin);
    const sidebarGuru =
        areaAktif === 'guru' || (areaAktif === 'wali' && isGuru) || (areaAktif === 'profil' && !isAdmin && isGuru);
    const sidebarWali = (areaAktif === 'wali' && !isGuru) || (areaAktif === 'profil' && !isAdmin && !isGuru);
    const waliExpand = waliTerbuka || tampilan.area === 'wali';

    const judulHalaman =
        tampilan.area === 'admin'
            ? (MENU_ADMIN.find((m) => m.kunci === tampilan.halaman)?.label ?? 'Admin')
            : tampilan.area === 'guru'
              ? tampilan.halaman === 'pengampu'
                  ? (gmkPilihan?.label ?? 'Pengampu')
                  : (MENU_GURU.find((m) => m.kunci === tampilan.halaman)?.label ?? 'Guru')
              : tampilan.area === 'wali'
                ? (MENU_WALI.find((m) => m.kunci === tampilan.halaman)?.label ?? 'Wali Kelas')
                : 'Profil & Keamanan Akun';

    const inisial = sesi.user.name
        .split(' ')
        .slice(0, 2)
        .map((k) => k.charAt(0).toUpperCase())
        .join('');

    // Bilah bawah HP: jalan pintas utama saja, menu lengkap lewat tombol Menu.
    const jalanPintasBawah: {
        label: string;
        ikon: ComponentType<{ className?: string }>;
        aktif: boolean;
        onClick: () => void;
    }[] = sidebarAdmin
        ? [
              {
                  label: 'Beranda',
                  ikon: Ikon.Beranda,
                  aktif: tampilan.area === 'admin' && tampilan.halaman === 'beranda',
                  onClick: () => {
                      setTampilan({ area: 'admin', halaman: 'beranda' });
                      setSidebarBuka(false);
                  },
              },
              {
                  label: 'Rapor',
                  ikon: Ikon.Printer,
                  aktif: tampilan.area === 'admin' && tampilan.halaman === 'pengelolaan-rapor',
                  onClick: () => {
                      setTampilan({ area: 'admin', halaman: 'pengelolaan-rapor' });
                      setSidebarBuka(false);
                  },
              },
          ]
        : sidebarGuru
          ? [
                {
                    label: 'Dashboard',
                    ikon: Ikon.Beranda,
                    aktif: tampilan.area === 'guru' && tampilan.halaman === 'dashboard',
                    onClick: () => {
                        setTampilan({ area: 'guru', halaman: 'dashboard' });
                        setSidebarBuka(false);
                    },
                },
                ...(punyaKelasWali
                    ? [
                          {
                              label: 'Wali',
                              ikon: Ikon.Pengguna,
                              aktif: tampilan.area === 'wali',
                              onClick: () => {
                                  setTampilan({ area: 'wali', halaman: 'dashboard' });
                                  setSidebarBuka(false);
                              },
                          },
                      ]
                    : []),
            ]
          : [
                {
                    label: 'Dashboard',
                    ikon: Ikon.Beranda,
                    aktif: tampilan.area === 'wali' && tampilan.halaman === 'dashboard',
                    onClick: () => {
                        setTampilan({ area: 'wali', halaman: 'dashboard' });
                        setSidebarBuka(false);
                    },
                },
                {
                    label: 'Rapor',
                    ikon: Ikon.Printer,
                    aktif: tampilan.area === 'wali' && tampilan.halaman === 'rapor',
                    onClick: () => {
                        setTampilan({ area: 'wali', halaman: 'rapor' });
                        setSidebarBuka(false);
                    },
                },
            ];
    const menuBawahAktif = !jalanPintasBawah.some((j) => j.aktif);

    return (
        <div className="flex min-h-screen bg-latar">
            {sidebarBuka && (
                <>
                    <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setSidebarBuka(false)} />
                    <aside className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] w-full shrink-0 flex-col rounded-t-2xl bg-samping shadow-lg lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:max-h-none lg:w-64 lg:rounded-none">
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
                <nav
                    className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-3"
                    onClick={(e) => {
                        if (window.innerWidth < 1024 && (e.target as HTMLElement).closest('[data-nav]'))
                            setSidebarBuka(false);
                    }}
                >
                    {sidebarAdmin && (
                        <>
                            <div className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-widest text-slate-300">
                                ADMIN
                            </div>
                            {MENU_ADMIN.filter((m) => m.kunci === 'beranda').map(tombolMenu)}
                            {grupMenu(GRUP_ADMIN[0])}
                            {MENU_ADMIN.filter((m) => m.kunci === 'pengelolaan-rapor').map(tombolMenu)}
                            {grupMenu(GRUP_ADMIN[1])}
                        </>
                    )}
                    {sidebarGuru && (
                        <>
                            <div className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-widest text-slate-300">
                                GURU
                            </div>
                            {MENU_GURU.map(tombolGuru)}
                            <div className="px-3 pt-3 pb-1 text-[11px] font-semibold tracking-widest text-slate-300">
                                MAPEL SAYA
                            </div>
                            {grupMapel.map((g) => {
                                const terbuka = mapelTerbuka.includes(g.mapel_id);
                                return (
                                    <div key={g.mapel_id}>
                                        <button
                                            className="flex min-h-11 w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm font-medium text-slate-100 transition-colors hover:bg-white/10 focus-visible:outline-white"
                                            onClick={() =>
                                                setMapelTerbuka((lama) =>
                                                    terbuka ? lama.filter((x) => x !== g.mapel_id) : [...lama, g.mapel_id],
                                                )
                                            }
                                        >
                                            <Ikon.Buku className="h-5 w-5 shrink-0" />
                                            <span className="flex-1">{g.mapel_nama}</span>
                                            <Ikon.PanahBawah
                                                className={`h-4 w-4 shrink-0 transition-transform ${terbuka ? '' : '-rotate-90'}`}
                                            />
                                        </button>
                                        {terbuka &&
                                            g.kelas.map((k) => (
                                                <button
                                                    key={k.id}
                                                    data-nav="1"
                                                    className={menuAktif(
                                                        gmkPilihan?.id === k.id &&
                                                            tampilan.area === 'guru' &&
                                                            tampilan.halaman === 'pengampu',
                                                    )}
                                                    onClick={() =>
                                                        bukaPengampu(k.id, `${g.mapel_nama} — Kelas ${k.kelas_label}`)
                                                    }
                                                >
                                                    <Ikon.ParaPengguna className="ml-7 h-4 w-4 shrink-0" />
                                                    <span className="flex-1">{labelKelasPendek(k.kelas_label)}</span>
                                                    {k.status === 'terkirim' && (
                                                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                                                            <Ikon.Centang className="h-3 w-3" />
                                                        </span>
                                                    )}
                                                </button>
                                            ))}
                                    </div>
                                );
                            })}
                            {grupMapel.length === 0 && (
                                <p className="px-3 py-1 text-xs text-slate-300">Belum ada mapel.</p>
                            )}
                            {punyaKelasWali && (
                                <>
                                    <div className="px-3 pt-3 pb-1 text-[11px] font-semibold tracking-widest text-slate-300">
                                        TUGAS TAMBAHAN
                                    </div>
                                    <button
                                        className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm text-slate-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-white"
                                        onClick={() => setWaliTerbuka(!waliExpand)}
                                    >
                                        <Ikon.Pengguna className="h-5 w-5 shrink-0" />
                                        <span className="flex-1">Wali Kelas</span>
                                        <Ikon.PanahBawah
                                            className={`h-4 w-4 shrink-0 transition-transform ${waliExpand ? '' : '-rotate-90'}`}
                                        />
                                    </button>
                                    {waliExpand && (
                                        <div className="mt-1 ml-4 space-y-1 border-l border-white/10 pl-2">{blokMenuWali}</div>
                                    )}
                                </>
                            )}
                        </>
                    )}
                    {sidebarWali && (
                        <>
                            <div className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-widest text-slate-300">
                                WALI KELAS
                            </div>
                            {blokMenuWali}
                        </>
                    )}
                </nav>
                <div className="border-t border-white/10 px-4 py-3">
                    {sidebarAdmin ? (
                        <>
                            <div className="flex items-center gap-3">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">
                                    {inisial}
                                </div>
                                <div className="min-w-0">
                                    <div className="truncate text-sm font-medium text-white">{sesi.user.name}</div>
                                    <div className="text-xs text-slate-300 capitalize">{sesi.roles.join(', ')}</div>
                                </div>
                            </div>
                            <div className="mt-3 text-[11px] font-semibold tracking-widest text-slate-300">AKUN</div>
                            <button
                                className="mt-1 flex min-h-10 w-full items-center gap-2 rounded-md px-2 text-left text-sm text-slate-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-white"
                                onClick={() => {
                                    setTampilan({ area: 'profil' });
                                    if (window.innerWidth < 1024) setSidebarBuka(false);
                                }}
                            >
                                <Ikon.Pengguna className="h-4 w-4" />
                                Profil & Ganti Sandi
                            </button>
                            <button
                                className="mt-1 flex min-h-10 w-full items-center gap-2 rounded-md px-2 text-left text-sm text-slate-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-white"
                                onClick={() => tanya('Keluar', 'Keluar dari aplikasi?', 'Keluar', () => void keluar())}
                            >
                                <Ikon.Keluar className="h-4 w-4" />
                                Logout
                            </button>
                        </>
                    ) : (
                        <button
                            className="flex min-h-11 w-full items-center gap-3 rounded-md px-2 py-2 text-left text-sm text-slate-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-white"
                            onClick={() => tanya('Keluar', 'Keluar dari aplikasi?', 'Keluar', () => void keluar())}
                        >
                            <Ikon.Keluar className="h-5 w-5 shrink-0" />
                            Logout
                        </button>
                    )}
                </div>
                    </aside>
                </>
            )}
            <div className="flex min-w-0 flex-1 flex-col">
                <header className="sticky top-0 z-40 flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-3 shadow-sm sm:px-6">
                    <div className="flex min-w-0 items-center gap-3">
                        <button
                            className="hidden h-10 w-10 shrink-0 place-items-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 lg:grid"
                            onClick={() => setSidebarBuka(!sidebarBuka)}
                            title={sidebarBuka ? 'Sembunyikan menu' : 'Tampilkan menu'}
                        >
                            <Ikon.Menu className="h-5 w-5" />
                        </button>
                        <div className="truncate text-base font-bold text-slate-800">{judulHalaman}</div>
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="hidden text-right leading-tight sm:block">
                            <div className="text-sm font-semibold text-slate-800">{sesi.user.name}</div>
                            <div className="text-[11px] text-slate-500 capitalize">{sesi.roles.join(', ')}</div>
                        </div>
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">
                            {inisial}
                        </div>
                    </div>
                </header>
                <main className="min-w-0 flex-1 p-3 pb-24 sm:p-5 sm:pb-24 lg:p-6">
                    {tampilan.area === 'admin' && tampilan.halaman === 'beranda' && (
                        <AdminBeranda onKeAktivitas={() => setTampilan({ area: 'admin', halaman: 'aktivitas' })} />
                    )}
                    {tampilan.area === 'admin' && tampilan.halaman === 'pengaturan' && <AdminPengaturan />}
                    {tampilan.area === 'admin' && tampilan.halaman === 'backup-data' && <AdminBackup />}
                    {tampilan.area === 'admin' && tampilan.halaman === 'pengelolaan-rapor' && <AdminPengelolaanRapor />}
                    {tampilan.area === 'admin' && tampilan.halaman === 'pengaturan-penilaian' && (
                        <AdminPengaturanPenilaian />
                    )}
                    {tampilan.area === 'admin' && tampilan.halaman === 'akun-admin' && <AdminAkun />}
                    {tampilan.area === 'admin' && tampilan.halaman === 'aktivitas' && <AdminAktivitas />}
                    {tampilan.area === 'admin' && tampilan.halaman === 'audit-log' && <AdminAudit />}
                    {tampilan.area === 'profil' && (
                        <ProfilView
                            onNamaBerubah={(nama) =>
                                setSesi((lama) => {
                                    if (!lama) return lama;
                                    const segar = { ...lama, user: { ...lama.user, name: nama } };
                                    simpanSesi(segar);
                                    return segar;
                                })
                            }
                            onKembali={() =>
                                setTampilan(
                                    isAdmin
                                        ? { area: 'admin', halaman: 'beranda' }
                                        : isGuru
                                          ? { area: 'guru', halaman: 'dashboard' }
                                          : { area: 'wali', halaman: 'dashboard' },
                                )
                            }
                        />
                    )}
                    {tampilan.area === 'admin' &&
                        ['tahun-ajaran', 'jurusan', 'mapel', 'guru', 'siswa', 'kelas', 'pengampu'].includes(
                            tampilan.halaman,
                        ) && <HalamanMaster halaman={tampilan.halaman} />}
                    {tampilan.area === 'guru' && tampilan.halaman === 'dashboard' && (
                        <GuruBeranda
                            onBuka={(gmkId, label) => bukaPengampu(gmkId, label)}
                            onProfil={() => setTampilan({ area: 'profil' })}
                        />
                    )}

                    {tampilan.area === 'guru' && tampilan.halaman === 'pengampu' && gmkPilihan && (
                        <GuruPengampu key={gmkPilihan.id} gmkId={gmkPilihan.id} label={gmkPilihan.label} />
                    )}
                    {tampilan.area === 'wali' && tampilan.halaman === 'dashboard' && (
                        <WaliBeranda
                            onBuka={(kelasId, label) => {
                                setKelasWaliPilihan({ id: kelasId, label });
                                setTampilan({ area: 'wali', halaman: 'data-siswa' });
                            }}
                        />
                    )}
                    {tampilan.area === 'wali' && tampilan.halaman !== 'dashboard' && !kelasWaliPilihan && (
                        <div className="rounded-md border border-slate-300 bg-white p-4 text-sm text-slate-600">
                            Belum ada kelas wali untuk akun ini.
                        </div>
                    )}
                    {tampilan.area === 'wali' && tampilan.halaman !== 'dashboard' && kelasWaliPilihan && (
                        <WaliKelas
                            key={`${kelasWaliPilihan.id}-${tampilan.halaman}`}
                            kelasId={kelasWaliPilihan.id}
                            label={kelasWaliPilihan.label}
                            halaman={tampilan.halaman}
                        />
                    )}
                </main>
            </div>
            <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-samping pb-[env(safe-area-inset-bottom)] shadow-lg lg:hidden">
                <div className="flex">
                    {jalanPintasBawah.map((j) => (
                        <button
                            key={j.label}
                            className={`flex flex-1 flex-col items-center gap-0.5 px-1 py-2 text-[11px] transition-colors ${
                                j.aktif ? 'font-semibold text-white' : 'text-slate-300'
                            }`}
                            onClick={j.onClick}
                        >
                            <span
                                className={`flex items-center justify-center rounded-full px-4 py-0.5 ${
                                    j.aktif ? 'bg-blue-600 text-white shadow' : ''
                                }`}
                            >
                                <j.ikon className="h-5 w-5 shrink-0" />
                            </span>
                            {j.label}
                        </button>
                    ))}
                    <button
                        className={`flex flex-1 flex-col items-center gap-0.5 px-1 py-2 text-[11px] transition-colors ${
                            menuBawahAktif ? 'font-semibold text-white' : 'text-slate-300'
                        }`}
                        onClick={() => setSidebarBuka(!sidebarBuka)}
                    >
                        <span
                            className={`flex items-center justify-center rounded-full px-4 py-0.5 ${
                                menuBawahAktif ? 'bg-blue-600 text-white shadow' : ''
                            }`}
                        >
                            <Ikon.Menu className="h-5 w-5 shrink-0" />
                        </span>
                        Menu
                    </button>
                </div>
            </nav>
            {elemen}
        </div>
    );
}
