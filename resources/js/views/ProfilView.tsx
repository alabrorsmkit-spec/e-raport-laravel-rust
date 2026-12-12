import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import {
    Ikon,
    InputSandi,
    PanelDatar,
    PesanGalat,
    kelasInput,
    kelasTombol,
    kelasTombolKedua,
    usePopupKonfirmasi,
} from '../components/ui';

interface Profil {
    id: number;
    name: string;
    username: string | null;
    email: string;
    roles: string[];
    guru: {
        nama: string;
        nik: string;
        nip: string | null;
        telepon: string | null;
        status_kepegawaian: string | null;
    } | null;
}

export default function ProfilView({
    onKembali,
    onNamaBerubah,
}: {
    onKembali?: () => void;
    onNamaBerubah?: (nama: string) => void;
}) {
    const [profil, setProfil] = useState<Profil | null>(null);
    const [nama, setNama] = useState('');
    const [email, setEmail] = useState('');
    const [galat, setGalat] = useState<string | null>(null);
    const [info, setInfo] = useState<string | null>(null);
    const [sandiLama, setSandiLama] = useState('');
    const [sandiBaru, setSandiBaru] = useState('');
    const [sandiUlang, setSandiUlang] = useState('');
    const { tanya, elemen } = usePopupKonfirmasi();

    useEffect(() => {
        api.get<Profil>('/auth/profil')
            .then((p) => {
                setProfil(p);
                setNama(p.name);
                setEmail(p.email);
            })
            .catch((e) => setGalat(e instanceof Error ? e.message : 'Gagal memuat profil.'));
    }, []);

    const [menyimpan, setMenyimpan] = useState(false);

    async function simpanProfil() {
        if (menyimpan) return;
        setMenyimpan(true);
        setGalat(null);
        setInfo(null);
        try {
            const segar = await api.put<{ id: number; name: string; username: string | null; email: string }>(
                '/auth/profil',
                { name: nama, email },
            );
            // Profil setempat langsung memakai data terbaru dari respons server.
            setProfil((lama) => (lama ? { ...lama, name: segar.name, email: segar.email } : lama));
            setNama(segar.name);
            setEmail(segar.email);
            onNamaBerubah?.(segar.name);
            setInfo('Profil tersimpan.');
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan profil.');
        } finally {
            setMenyimpan(false);
        }
    }

    async function gantiSandi() {
        if (menyimpan) return;
        setGalat(null);
        setInfo(null);
        if (sandiBaru !== sandiUlang) {
            setGalat('Kata sandi baru dan ulangi kata sandi tidak sama.');
            return;
        }
        setMenyimpan(true);
        try {
            await api.put('/auth/password', { sandi_lama: sandiLama, sandi_baru: sandiBaru });
            setInfo('Kata sandi berhasil diubah. Sesi lain telah dicabut.');
            setSandiLama('');
            setSandiBaru('');
            setSandiUlang('');
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal mengubah kata sandi.');
        } finally {
            setMenyimpan(false);
        }
    }

    return (
        <div>
            {onKembali && (
                <button className={`${kelasTombolKedua} mb-4`} onClick={onKembali}>
                    <Ikon.Kembali className="h-4 w-4 shrink-0" /> Kembali
                </button>
            )}
            <h2 className="mb-4 border-l-4 border-hijau-rdm pl-3 text-xl font-bold text-slate-800">Profil Saya</h2>
            <PesanGalat teks={galat} />
            {info && <div className="mb-3 rounded-md border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">{info}</div>}
            <div className="grid items-start gap-6 lg:grid-cols-2">
            <PanelDatar>
                <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                        <div className="text-slate-500">Username</div>
                        <div className="font-medium text-slate-800">{profil?.username ?? profil?.guru?.nik ?? '-'}</div>
                    </div>
                    <div>
                        <div className="text-slate-500">Peran</div>
                        <div className="font-medium text-slate-800 capitalize">{profil?.roles.join(', ') || (profil?.guru ? 'guru' : '-')}</div>
                    </div>
                    {profil?.guru && (
                        <>
                            <div>
                                <div className="text-slate-500">NIK</div>
                                <div className="font-medium text-slate-800">{profil.guru.nik}</div>
                            </div>
                            <div>
                                <div className="text-slate-500">NIP</div>
                                <div className="font-medium text-slate-800">{profil.guru.nip ?? '-'}</div>
                            </div>
                        </>
                    )}
                </div>
                <label className="block">
                    <span className="mb-1 block text-sm font-medium text-slate-700">Nama</span>
                    <input className={kelasInput} value={nama} onChange={(e) => setNama(e.target.value)} />
                </label>
                <label className="block">
                    <span className="mb-1 block text-sm font-medium text-slate-700">Email</span>
                    <input className={kelasInput} value={email} onChange={(e) => setEmail(e.target.value)} />
                </label>
                <button
                    className={kelasTombol}
                    disabled={menyimpan}
                    onClick={() => tanya('Simpan Data', 'Simpan profil ini?', 'Simpan', () => void simpanProfil())}
                >
                    <Ikon.Simpan className="h-4 w-4 shrink-0" /> {menyimpan ? 'Menyimpan…' : 'Simpan Profil'}
                </button>
                </div>
            </PanelDatar>

            <PanelDatar judul="Ganti Kata Sandi">
                <div className="space-y-3">
                <label className="block">
                    <span className="mb-1 block text-sm font-medium text-slate-700">Kata Sandi Lama</span>
                    <InputSandi value={sandiLama} onChange={(e) => setSandiLama(e.target.value)} />
                </label>
                <label className="block">
                    <span className="mb-1 block text-sm font-medium text-slate-700">Kata Sandi Baru (min. 6 karakter)</span>
                    <InputSandi value={sandiBaru} onChange={(e) => setSandiBaru(e.target.value)} />
                </label>
                <label className="block">
                    <span className="mb-1 block text-sm font-medium text-slate-700">Ulangi Kata Sandi Baru</span>
                    <InputSandi value={sandiUlang} onChange={(e) => setSandiUlang(e.target.value)} />
                </label>
                <button
                    className={kelasTombol}
                    disabled={menyimpan}
                    onClick={() => tanya('Simpan Data', 'Ganti kata sandi sekarang?', 'Simpan', () => void gantiSandi())}
                >
                    <Ikon.KunciSandi className="h-4 w-4 shrink-0" /> {menyimpan ? 'Menyimpan…' : 'Ganti Kata Sandi'}
                </button>
                </div>
            </PanelDatar>
            </div>
            {elemen}
        </div>
    );
}
