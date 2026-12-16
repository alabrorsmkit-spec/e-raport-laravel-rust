import { useCallback, useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export function Modal({
    judul,
    onTutup,
    children,
    lebar = 'max-w-lg',
}: {
    judul: string;
    onTutup: () => void;
    children: ReactNode;
    lebar?: string;
}) {
    return (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-2 sm:p-4">
            <div className={`flex max-h-[calc(100dvh-1rem)] w-full ${lebar} my-2 flex-col rounded-md border border-slate-300 bg-white shadow-lg sm:my-8 sm:max-h-[calc(100dvh-4rem)]`}>
                <div className="flex shrink-0 items-center justify-between gap-3 rounded-t-md border-b border-slate-200 bg-slate-50 px-4 py-2.5 sm:px-5">
                    <h3 className="font-semibold text-slate-800">{judul}</h3>
                    <button onClick={onTutup} className="-mr-2 grid h-10 w-10 shrink-0 place-items-center rounded-md text-slate-500 hover:bg-slate-200 hover:text-slate-700" aria-label="Tutup">
                        ✕
                    </button>
                </div>
                <div className="min-h-0 overflow-x-auto overflow-y-auto px-4 py-4 sm:px-5">{children}</div>
            </div>
        </div>
    );
}

export function PesanGalat({ teks }: { teks: string | null }) {
    if (!teks) return null;
    return <div className="mb-3 rounded-md border border-red-300 bg-red-50 px-4 py-2.5 text-sm text-red-700" role="alert">{teks}</div>;
}

export interface MintaKonfirmasi {
    judul: string;
    pesan: string;
    teksYa: string;
    aksi: () => void;
}

/** Popup konfirmasi bersama (modal datar): pesan satu baris + tombol Ya/Batal. */
function ikonKonfirmasi(teksYa: string): ReactNode {
    const kelas = 'h-4 w-4 shrink-0';
    if (teksYa.startsWith('Simpan')) return <Ikon.Simpan className={kelas} />;
    if (teksYa.startsWith('Hapus')) return <Ikon.Sampah className={kelas} />;
    if (teksYa.startsWith('Keluar')) return <Ikon.Keluar className={kelas} />;
    if (teksYa.startsWith('Kirim')) return <Ikon.Kirim className={kelas} />;
    if (teksYa.startsWith('Terapkan')) return <Ikon.Terapkan className={kelas} />;
    return <Ikon.Centang className={kelas} />;
}

export function PopupKonfirmasi({ minta, onTutup }: { minta: MintaKonfirmasi; onTutup: () => void }) {
    return (
        <Modal judul={minta.judul} onTutup={onTutup} lebar="max-w-sm">
            <p className="text-sm text-slate-600">{minta.pesan}</p>
            <div className="mt-4 flex justify-end gap-2">
                <button className={kelasTombolKedua} onClick={onTutup}>
                    <Ikon.Batal className="h-4 w-4 shrink-0" /> Batal
                </button>
                <button
                    className={kelasTombol}
                    onClick={() => {
                        onTutup();
                        minta.aksi();
                    }}
                >
                    {ikonKonfirmasi(minta.teksYa)} {minta.teksYa}
                </button>
            </div>
        </Modal>
    );
}

/** State popup konfirmasi untuk satu komponen: panggil tanya(...) dari tombol
 *  Simpan/Hapus/Keluar, lalu render `elemen` di akhir JSX komponen. */
export function usePopupKonfirmasi() {
    const [minta, setMinta] = useState<MintaKonfirmasi | null>(null);
    const tanya = (judul: string, pesan: string, teksYa: string, aksi: () => void) =>
        setMinta({ judul, pesan, teksYa, aksi });
    const elemen = minta ? <PopupKonfirmasi minta={minta} onTutup={() => setMinta(null)} /> : null;
    return { tanya, elemen };
}

/** Data tampilan bisa berubah dari sesi/peran lain selagi halaman terbuka;
 *  muat ulang saat jendela/tab kembali fokus agar tidak basi. Pemanggil
 *  yang punya isian formulir wajib menjaga sendiri agar tidak menimpa
 *  ketikan pengguna (mis. lewati bila ada perubahan belum tersimpan). */
/** Status pengampu berubah dari halaman guru (Kirim/Batal Kirim): sidebar
 *  menyegarkan ceklis Terkirimnya tanpa menunggu tab kembali fokus. */
export const EVENT_STATUS_PENGAMPU = 'erapor:status-pengampu';

export function siarkanStatusPengampu() {
    window.dispatchEvent(new Event(EVENT_STATUS_PENGAMPU));
}

export function useSegarSaatFokus(muat: () => void) {
    useEffect(() => {
        const segarkan = () => {
            if (document.visibilityState === 'visible') muat();
        };
        window.addEventListener('focus', segarkan);
        document.addEventListener('visibilitychange', segarkan);
        return () => {
            window.removeEventListener('focus', segarkan);
            document.removeEventListener('visibilitychange', segarkan);
        };
    }, [muat]);
}

export const kelasInput =
    'min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm transition-colors placeholder:text-slate-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500';
export const kelasTombol =
    'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-blue-700 active:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50';
export const kelasTombolHijau =
    'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-green-700 active:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50';
export const kelasTombolMerah =
    'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-red-700 active:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50';
export const kelasTombolKedua =
    'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 active:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50';

/** Ikon garis sederhana (gaya feather) untuk menu & kartu. */
function buatIkon(jalur: ReactNode) {
    return function IkonSvg({ className = 'h-5 w-5' }: { className?: string }) {
        return (
            <svg
                className={className}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
            >
                {jalur}
            </svg>
        );
    };
}

export const Ikon = {
    Beranda: buatIkon(
        <>
            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            <path d="M9 22V12h6v10" />
        </>,
    ),
    Kalender: buatIkon(
        <>
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <path d="M16 2v4M8 2v4M3 10h18" />
        </>,
    ),
    Lapisan: buatIkon(
        <>
            <path d="M12 2 2 7l10 5 10-5-10-5z" />
            <path d="m2 17 10 5 10-5" />
            <path d="m2 12 10 5 10-5" />
        </>,
    ),
    Buku: buatIkon(
        <>
            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
        </>,
    ),
    Pengguna: buatIkon(
        <>
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
        </>,
    ),
    ParaPengguna: buatIkon(
        <>
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </>,
    ),
    Kotak: buatIkon(
        <>
            <rect x="3" y="3" width="7" height="7" rx="1" />
            <rect x="14" y="3" width="7" height="7" rx="1" />
            <rect x="14" y="14" width="7" height="7" rx="1" />
            <rect x="3" y="14" width="7" height="7" rx="1" />
        </>,
    ),
    Tautan: buatIkon(
        <>
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </>,
    ),
    Pengaturan: buatIkon(
        <>
            <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3" />
            <path d="M1 14h6M9 8h6M17 16h6" />
        </>,
    ),
    Daftar: buatIkon(
        <>
            <path d="M8 6h13M8 12h13M8 18h13" />
            <path d="M3 6h.01M3 12h.01M3 18h.01" />
        </>,
    ),
    Papan: buatIkon(
        <>
            <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
            <rect x="8" y="2" width="8" height="4" rx="1" />
        </>,
    ),
    Perisai: buatIkon(<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />),
    Keluar: buatIkon(
        <>
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <path d="m16 17 5-5-5-5" />
            <path d="M21 12H9" />
        </>,
    ),
    Piala: buatIkon(
        <>
            <path d="M8 21h8M12 17v4M7 4h10v6a5 5 0 0 1-10 0V4z" />
            <path d="M7 6H4a1 1 0 0 0-1 1c0 2 1.5 3.5 4 3.5M17 6h3a1 1 0 0 1 1 1c0 2-1.5 3.5-4 3.5" />
        </>,
    ),
    Pensil: buatIkon(
        <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />,
    ),
    Sampah: buatIkon(
        <>
            <path d="M3 6h18" />
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
            <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            <path d="M10 11v6M14 11v6" />
        </>,
    ),
    PutarUlang: buatIkon(
        <>
            <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
            <path d="M3 3v5h5" />
        </>,
    ),
    Berkas: buatIkon(
        <>
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <path d="M14 2v6h6" />
            <path d="M16 13H8M16 17H8M10 9H8" />
        </>,
    ),
    Printer: buatIkon(
        <>
            <path d="M6 9V2h12v7" />
            <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
            <rect x="6" y="14" width="12" height="8" />
        </>,
    ),
    Centang: buatIkon(<path d="M20 6 9 17l-5-5" />),
    PanahBawah: buatIkon(<path d="m6 9 6 6 6-6" />),
    Menu: buatIkon(
        <>
            <path d="M4 6h16" />
            <path d="M4 12h16" />
            <path d="M4 18h16" />
        </>,
    ),
    Mata: buatIkon(
        <>
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
        </>,
    ),
    Simpan: buatIkon(
        <>
            <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
            <path d="M17 21v-8H7v8" />
            <path d="M7 3v5h8" />
        </>,
    ),
    Batal: buatIkon(
        <>
            <circle cx="12" cy="12" r="10" />
            <path d="m15 9-6 6" />
            <path d="m9 9 6 6" />
        </>,
    ),
    Tutup: buatIkon(
        <>
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
        </>,
    ),
    Tambah: buatIkon(
        <>
            <path d="M12 5v14" />
            <path d="M5 12h14" />
        </>,
    ),
    Kirim: buatIkon(
        <>
            <path d="m22 2-7 20-4-9-9-4Z" />
            <path d="M22 2 11 13" />
        </>,
    ),
    BatalKirim: buatIkon(
        <>
            <path d="M9 14 4 9l5-5" />
            <path d="M20 20v-7a4 4 0 0 0-4-4H4" />
        </>,
    ),
    Unggah: buatIkon(
        <>
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <path d="m17 8-5-5-5 5" />
            <path d="M12 3v12" />
        </>,
    ),
    Unduh: buatIkon(
        <>
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <path d="m7 10 5 5 5-5" />
            <path d="M12 15V3" />
        </>,
    ),
    Kembali: buatIkon(
        <>
            <path d="M19 12H5" />
            <path d="m12 19-7-7 7-7" />
        </>,
    ),
    Masuk: buatIkon(
        <>
            <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
            <path d="m10 17 5-5-5-5" />
            <path d="M15 12H3" />
        </>,
    ),
    Kunci: buatIkon(
        <>
            <rect x="3" y="11" width="18" height="11" rx="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </>,
    ),
    BukaKunci: buatIkon(
        <>
            <rect x="3" y="11" width="18" height="11" rx="2" />
            <path d="M7 11V7a5 5 0 0 1 9.9-1" />
        </>,
    ),
    Terapkan: buatIkon(
        <>
            <circle cx="12" cy="12" r="10" />
            <path d="m9 12 2 2 4-4" />
        </>,
    ),
    KunciSandi: buatIkon(
        <>
            <circle cx="8" cy="16" r="5" />
            <path d="m11.5 12.5 8-8" />
            <path d="m16 5 3 3" />
        </>,
    ),
    Salin: buatIkon(
        <>
            <rect x="9" y="9" width="13" height="13" rx="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </>,
    ),
    Target: buatIkon(
        <>
            <circle cx="12" cy="12" r="10" />
            <circle cx="12" cy="12" r="6" />
            <circle cx="12" cy="12" r="2" />
        </>,
    ),
    Tabel: buatIkon(
        <>
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <path d="M3 9h18" />
            <path d="M3 15h18" />
            <path d="M9 3v18" />
            <path d="M15 3v18" />
        </>,
    ),
    Nilai: buatIkon(
        <>
            <rect x="8" y="2" width="8" height="4" rx="1" />
            <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
            <path d="m9 14 2 2 4-4" />
        </>,
    ),
    BukuTerbuka: buatIkon(
        <>
            <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
            <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
        </>,
    ),
    KartuId: buatIkon(
        <>
            <rect x="2" y="5" width="20" height="14" rx="2" />
            <circle cx="8" cy="11" r="2" />
            <path d="M5.5 16c.5-1.2 1.4-2 2.5-2s2 .8 2.5 2" />
            <path d="M14 10h5" />
            <path d="M14 14h5" />
        </>,
    ),
    Naik: buatIkon(
        <>
            <path d="m22 7-8.5 8.5-5-5L2 17" />
            <path d="M16 7h6v6" />
        </>,
    ),
    Putar: buatIkon(<path d="m6 3 14 9-14 9z" />),
    PanahKanan: buatIkon(<path d="m9 18 6-6-6-6" />),
    PanahKiri: buatIkon(<path d="m15 18-6-6 6-6" />),
    Larangan: buatIkon(
        <>
            <circle cx="12" cy="12" r="10" />
            <path d="m4.9 4.9 14.2 14.2" />
        </>,
    ),
    Cadangan: buatIkon(
        <>
            <ellipse cx="12" cy="5" rx="9" ry="3" />
            <path d="M3 5v14a9 3 0 0 0 18 0V5" />
            <path d="M3 12a9 3 0 0 0 18 0" />
        </>,
    ),
    MataTertutup: buatIkon(
        <>
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
            <path d="m1 1 22 22" />
        </>,
    ),
};

/** Input kata sandi bersama dengan tombol mata di dalam field: klik mata
 *  menukar tampil/sembunyi (password ↔ text) tanpa mengubah nilai. */
export function InputSandi({
    value,
    onChange,
    onKeyDown,
    placeholder,
    autoComplete,
    autoFocus,
    disabled,
    className = '',
}: {
    value: string;
    onChange: (e: ChangeEvent<HTMLInputElement>) => void;
    onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
    placeholder?: string;
    autoComplete?: string;
    autoFocus?: boolean;
    disabled?: boolean;
    className?: string;
}) {
    const [tampil, setTampil] = useState(false);
    return (
        <div className={`relative ${className}`}>
            <input
                type={tampil ? 'text' : 'password'}
                className={`${kelasInput} pr-10`}
                value={value}
                onChange={onChange}
                onKeyDown={onKeyDown}
                placeholder={placeholder}
                autoComplete={autoComplete}
                autoFocus={autoFocus}
                disabled={disabled}
            />
            <button
                type="button"
                tabIndex={-1}
                onClick={() => setTampil((t) => !t)}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-slate-500 hover:text-slate-700"
                aria-label={tampil ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                title={tampil ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
            >
                {tampil ? <Ikon.MataTertutup className="h-5 w-5" /> : <Ikon.Mata className="h-5 w-5" />}
            </button>
        </div>
    );
}

/** Tombol aksi kecil berwarna di dalam tabel — target klik besar, ada ikon. */
const dasarAksi =
    'inline-flex min-h-9 items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-8';
export const aksiUbah = `${dasarAksi} bg-amber-500 text-white hover:bg-amber-600`;
export const aksiHapus = `${dasarAksi} bg-red-600 text-white hover:bg-red-700`;
export const aksiBiru = `${dasarAksi} bg-blue-600 text-white hover:bg-blue-700`;
export const aksiHijau = `${dasarAksi} bg-emerald-600 text-white hover:bg-emerald-700`;
export const aksiUngu = `${dasarAksi} bg-violet-600 text-white hover:bg-violet-700`;
export const aksiAbu = `${dasarAksi} bg-slate-600 text-white hover:bg-slate-700`;

export type WarnaAksi = 'biru' | 'kuning' | 'merah' | 'hijau' | 'abu' | 'ungu' | 'langit' | 'merahTerang';

const WARNA_AKSI: Record<WarnaAksi, { tombol: string; menu: string }> = {
    biru: { tombol: aksiBiru, menu: 'text-blue-700' },
    kuning: { tombol: aksiUbah, menu: 'text-amber-700' },
    merah: { tombol: aksiHapus, menu: 'text-red-600' },
    hijau: { tombol: aksiHijau, menu: 'text-emerald-700' },
    abu: { tombol: aksiAbu, menu: 'text-slate-700' },
    ungu: { tombol: aksiUngu, menu: 'text-violet-700' },
    langit: { tombol: `${dasarAksi} bg-sky-500 text-white hover:bg-sky-600`, menu: 'text-sky-700' },
    merahTerang: { tombol: `${dasarAksi} bg-red-500 text-white hover:bg-red-600`, menu: 'text-red-600' },
};

export interface ItemMenuAksi {
    label: string;
    ikon?: ReactNode;
    warna: WarnaAksi;
    onClick: () => void;
    disabled?: boolean;
}

/** Aksi baris tabel: di desktop tombol-tombol berjejer seperti biasa; di HP
 *  (<640px) satu tombol titik tiga membuka menu melayang berisi aksi yang
 *  sama. Menu dirender lewat portal agar tidak terpotong wadah tabel yang
 *  bisa digeser horizontal. */
export function MenuAksi({ items }: { items: ItemMenuAksi[] }) {
    const [buka, setBuka] = useState(false);
    const [posisi, setPosisi] = useState<{ top: number; right: number } | null>(null);
    const tombolRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    function alih() {
        if (buka) {
            setBuka(false);
            return;
        }
        const r = tombolRef.current?.getBoundingClientRect();
        if (!r) return;
        const tinggiMenu = items.length * 44 + 8;
        const top =
            r.bottom + 4 + tinggiMenu > window.innerHeight
                ? Math.max(8, r.top - tinggiMenu - 4)
                : r.bottom + 4;
        setPosisi({ top, right: Math.max(8, window.innerWidth - r.right) });
        setBuka(true);
    }

    useEffect(() => {
        if (!buka) return;
        const tutupLuar = (e: PointerEvent) => {
            const target = e.target as Node;
            if (!menuRef.current?.contains(target) && !tombolRef.current?.contains(target)) setBuka(false);
        };
        const tutupEsc = (e: globalThis.KeyboardEvent) => {
            if (e.key === 'Escape') setBuka(false);
        };
        const tutupGeser = () => setBuka(false);
        document.addEventListener('pointerdown', tutupLuar);
        document.addEventListener('keydown', tutupEsc);
        window.addEventListener('scroll', tutupGeser, true);
        window.addEventListener('resize', tutupGeser);
        return () => {
            document.removeEventListener('pointerdown', tutupLuar);
            document.removeEventListener('keydown', tutupEsc);
            window.removeEventListener('scroll', tutupGeser, true);
            window.removeEventListener('resize', tutupGeser);
        };
    }, [buka]);

    if (items.length === 0) return null;
    return (
        <>
            <div className="hidden flex-wrap items-center gap-1.5 sm:flex">
                {items.map((item) => (
                    <button
                        key={item.label}
                        className={WARNA_AKSI[item.warna].tombol}
                        disabled={item.disabled}
                        onClick={item.onClick}
                    >
                        {item.ikon}
                        {item.label}
                    </button>
                ))}
            </div>
            <div className="sm:hidden">
                <button
                    ref={tombolRef}
                    aria-label="Aksi"
                    aria-haspopup="menu"
                    aria-expanded={buka}
                    className="flex h-10 w-10 items-center justify-center rounded-md border border-slate-300 bg-white text-xl leading-none font-bold text-slate-600 shadow-sm hover:bg-slate-50 active:bg-slate-100"
                    onClick={alih}
                >
                    ⋮
                </button>
            </div>
            {buka &&
                posisi &&
                createPortal(
                    <div
                        ref={menuRef}
                        role="menu"
                        className="fixed z-[60] min-w-44 rounded-md border border-slate-300 bg-white py-1 shadow-lg"
                        style={{ top: posisi.top, right: posisi.right }}
                    >
                        {items.map((item) => (
                            <button
                                key={item.label}
                                role="menuitem"
                                disabled={item.disabled}
                                className={`flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm font-medium hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 ${WARNA_AKSI[item.warna].menu}`}
                                onClick={() => {
                                    setBuka(false);
                                    item.onClick();
                                }}
                            >
                                {item.ikon}
                                {item.label}
                            </button>
                        ))}
                    </div>,
                    document.body,
                )}
        </>
    );
}

/** Kartu statistik datar ala RDM: kartu putih berbatas tegas, ikon dalam kotak warna solid. */
export function KartuStatistik({
    label,
    nilai,
    warna,
    ikon,
}: {
    label: string;
    nilai: number | string;
    warna: string;
    ikon: ReactNode;
}) {
    return (
        <div className="flex h-full items-center gap-3 rounded-md border border-slate-300 bg-white px-4 py-3">
            <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded ${warna}`}>{ikon}</div>
            <div className="min-w-0">
                <div className="truncate text-2xl leading-tight font-bold text-slate-800">{nilai}</div>
                <div className="text-sm text-slate-500">{label}</div>
            </div>
        </div>
    );
}

/** Panel datar ala RDM untuk dashboard: bingkai tegas + kepala panel sederhana. */
export function PanelDatar({
    judul,
    kanan,
    children,
    className = '',
}: {
    judul?: string;
    kanan?: ReactNode;
    children: ReactNode;
    className?: string;
}) {
    return (
        <section className={`rounded-md border border-slate-300 bg-white ${className}`}>
            {(judul || kanan) && (
                <header className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 sm:px-4">
                    {judul ? <h3 className="text-sm font-bold text-slate-700">{judul}</h3> : <span />}
                    {kanan}
                </header>
            )}
            <div className="overflow-x-auto p-3 sm:p-4">{children}</div>
        </section>
    );
}

/** Tingkat kelas dalam romawi: 10 -> X, 11 -> XI, 12 -> XII.
 *  Tingkat di luar 10-12 tampil apa adanya. */
export function romawi(tingkat: number | string): string {
    const n = Number(tingkat);
    if (n === 10) return 'X';
    if (n === 11) return 'XI';
    if (n === 12) return 'XII';
    return String(tingkat);
}

/** Label kelas untuk tampilan: romawi saja, tanpa nama/singkatan jurusan.
 *  Menerima label dari API ("X") maupun label lama ("10 ...") dan
 *  mengembalikan "Kelas X". */
export function labelKelasPendek(label: string): string {
    const bagian = label.trim().split(/\s+/).filter(Boolean);
    if (bagian.length === 0) return 'Kelas —';
    return `Kelas ${romawi(bagian[0])}`;
}

export interface KolomForm {
    kunci: string;
    label: string;
    tipe?: 'text' | 'number' | 'select' | 'textarea' | 'date' | 'password';
    opsi?: { nilai: string | number; label: string }[];
    wajib?: boolean;
    /** Nilai awal yang sudah terisi saat membuat data baru (form Tambah). */
    bawaan?: string;
    /** Hanya tampil dan terkirim pada form Tambah; tidak muncul di form Ubah. */
    hanyaTambah?: boolean;
}

export interface KolomTabel<T> {
    label: string;
    isi: (baris: T) => ReactNode;
}

/** Alat yang diberikan ke aksiBaris agar aksi khusus (aktifkan, alih status
 *  akun, dsb.) dapat menyinkronkan tabel setempat dari hasil aksinya —
 *  tanpa memuat ulang seluruh daftar. muatUlang tetap tersedia sebagai
 *  jalan terakhir. */
export interface AlatBaris<T> {
    muatUlang: () => void;
    /** Gabungkan sebagian field ke baris ber-id tertentu. */
    perbarui: (id: number, ubah: Partial<T>) => void;
    /** Ubah seluruh daftar baris sekaligus (mis. satu baris aktif → lainnya nonaktif). */
    gantiSemua: (ubah: (lama: T[]) => T[]) => void;
}

export function CrudPage<T extends { id: number }>({
    judul,
    muat,
    kolom,
    kolomForm,
    simpan,
    hapus,
    aksiBaris,
    muatUlangSinyal,
    tambalan,
}: {
    judul: string;
    muat: () => Promise<T[]>;
    kolom: KolomTabel<T>[];
    kolomForm: KolomForm[];
    simpan: (id: number | null, data: Record<string, unknown>) => Promise<unknown>;
    hapus?: (id: number) => Promise<unknown>;
    aksiBaris?: (baris: T, alat: AlatBaris<T>) => ItemMenuAksi[];
    muatUlangSinyal?: number;
    /** Tambalan baris dari luar komponen (mis. hasil simpan modal Anggota
     *  mengubah jumlah_siswa kelas): digabungkan ke baris ber-id sama. */
    tambalan?: { id: number; data: Record<string, unknown> } | null;
}) {
    const [baris, setBaris] = useState<T[]>([]);
    const [galat, setGalat] = useState<string | null>(null);
    const [form, setForm] = useState<{ id: number | null; data: Record<string, string> } | null>(null);
    const [detail, setDetail] = useState<T | null>(null);
    const [sibuk, setSibuk] = useState(false);
    const [sibukHapus, setSibukHapus] = useState<number | null>(null);
    const { tanya, elemen } = usePopupKonfirmasi();

    const muatUlang = useCallback(async () => {
        try {
            setBaris(await muat());
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal memuat data.');
        }
    }, [muat]);

    useEffect(() => {
        void muatUlang();
    }, [muatUlang, muatUlangSinyal]);

    // Segarkan daftar saat tab kembali fokus, kecuali modal form/detail
    // sedang terbuka (isian pengguna tidak boleh tertimpa).
    const segarkanDaftar = useCallback(() => {
        if (!form && !detail) void muatUlang();
    }, [form, detail, muatUlang]);
    useSegarSaatFokus(segarkanDaftar);

    useEffect(() => {
        if (!tambalan) return;
        setBaris((lama) =>
            lama.map((b) => (b.id === tambalan.id ? { ...b, ...(tambalan.data as Partial<T>) } : b)),
        );
    }, [tambalan]);

    function kolomAktif(untukUbah: boolean): KolomForm[] {
        return kolomForm.filter((k) => !(k.hanyaTambah && untukUbah));
    }

    function bukaForm(awal: T | null) {
        const data: Record<string, string> = {};
        for (const k of kolomAktif(awal !== null)) {
            const nilai = awal ? (awal as unknown as Record<string, unknown>)[k.kunci] : undefined;
            data[k.kunci] = nilai === null || nilai === undefined ? (awal ? '' : (k.bawaan ?? '')) : String(nilai);
        }
        setForm({ id: awal ? awal.id : null, data });
    }

    function kirimForm() {
        if (!form) return;
        setGalat(null);
        const kurang = kolomAktif(form.id !== null).find((k) => k.wajib && (form.data[k.kunci] ?? '').trim() === '');
        if (kurang) {
            setGalat(`${kurang.label} wajib diisi.`);
            return;
        }
        tanya('Simpan Data', 'Simpan data ini?', 'Simpan', () => void simpanForm());
    }

    async function simpanForm() {
        if (!form) return;
        setSibuk(true);
        setGalat(null);
        try {
            const data: Record<string, unknown> = {};
            for (const k of kolomAktif(form.id !== null)) {
                const mentah = form.data[k.kunci] ?? '';
                if (mentah === '') {
                    data[k.kunci] = k.wajib ? '' : null;
                } else if (k.tipe === 'number') {
                    data[k.kunci] = Number(mentah);
                } else {
                    data[k.kunci] = mentah;
                }
            }
            const hasil = await simpan(form.id, data);
            const idForm = form.id;
            setForm(null);
            // Sinkron seketika dari record yang dikembalikan server; muat ulang
            // penuh hanya bila endpoint tidak mengembalikan record-nya.
            if (hasil && typeof hasil === 'object' && 'id' in (hasil as Record<string, unknown>)) {
                const rekaman = hasil as T;
                setBaris((lama) =>
                    idForm
                        ? lama.map((b) => (b.id === idForm ? { ...b, ...rekaman } : b))
                        : [...lama, rekaman],
                );
            } else {
                await muatUlang();
            }
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan.');
        } finally {
            setSibuk(false);
        }
    }

    /** Daftar label–nilai untuk modal Detail: dari definisi form (field sandi
     *  tidak pernah ditampilkan), dilengkapi kolom tabel yang belum tercakup. */
    function daftarDetail(b: T): { label: string; nilai: ReactNode }[] {
        const hasil: { label: string; nilai: ReactNode }[] = [];
        const sudah = new Set<string>();
        for (const k of kolomForm) {
            if (k.tipe === 'password') continue;
            const mentah = (b as unknown as Record<string, unknown>)[k.kunci];
            let nilai: ReactNode = '—';
            if (mentah !== null && mentah !== undefined && mentah !== '') {
                nilai =
                    k.tipe === 'select'
                        ? (k.opsi?.find((o) => String(o.nilai) === String(mentah))?.label ?? String(mentah))
                        : String(mentah);
            }
            hasil.push({ label: k.label, nilai });
            sudah.add(k.label);
        }
        for (const k of kolom) {
            if (sudah.has(k.label)) continue;
            const v = k.isi(b);
            hasil.push({ label: k.label, nilai: v === null || v === undefined || v === '' ? '—' : v });
            sudah.add(k.label);
        }
        return hasil;
    }

    function hapusBaris(b: T) {
        if (!hapus) return;
        tanya('Hapus Data', 'Hapus data ini? Tindakan ini tidak dapat dibatalkan.', 'Hapus', () => void lakukanHapus(b));
    }

    async function lakukanHapus(b: T) {
        if (!hapus || sibukHapus !== null) return;
        setSibukHapus(b.id);
        try {
            await hapus(b.id);
            setBaris((lama) => lama.filter((x) => x.id !== b.id));
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menghapus.');
        } finally {
            setSibukHapus(null);
        }
    }

    return (
        <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="border-l-4 border-hijau-rdm pl-3 text-xl font-bold text-slate-800">{judul}</h2>
                <button className={kelasTombol} onClick={() => bukaForm(null)}>
                    <Ikon.Tambah className="h-4 w-4 shrink-0" /> Tambah
                </button>
            </div>
            <PesanGalat teks={galat} />
            <div className="max-h-[72vh] overflow-auto rounded-md border border-slate-300 bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-left text-slate-600">
                            <th className="w-14 px-4 py-3 text-center text-xs font-semibold tracking-wider uppercase">No</th>
                            {kolom.map((k) => (
                                <th key={k.label} className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">
                                    {k.label}
                                </th>
                            ))}
                            <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>
                        {baris.map((b, i) => (
                            <tr
                                key={b.id}
                                className="border-b border-slate-100 odd:bg-white even:bg-slate-50 hover:bg-slate-100 last:border-0"
                            >
                                <td className="px-4 py-3 text-center text-slate-500 tabular-nums">{i + 1}</td>
                                {kolom.map((k) => (
                                    <td key={k.label} className="px-4 py-3 text-slate-700">
                                        {k.isi(b)}
                                    </td>
                                ))}
                                <td className="px-4 py-3 whitespace-nowrap">
                                    <MenuAksi
                                        items={[
                                            {
                                                label: 'Detail',
                                                ikon: <Ikon.Mata className="h-3.5 w-3.5" />,
                                                warna: 'biru',
                                                onClick: () => setDetail(b),
                                            },
                                            {
                                                label: 'Ubah',
                                                ikon: <Ikon.Pensil className="h-3.5 w-3.5" />,
                                                warna: 'kuning',
                                                onClick: () => bukaForm(b),
                                            },
                                            ...(aksiBaris?.(b, {
                                                muatUlang: () => void muatUlang(),
                                                perbarui: (id, ubah) =>
                                                    setBaris((lama) =>
                                                        lama.map((x) => (x.id === id ? { ...x, ...ubah } : x)),
                                                    ),
                                                gantiSemua: (ubah) => setBaris((lama) => ubah(lama)),
                                            }) ?? []),
                                            ...(hapus
                                                ? [
                                                      {
                                                          label: 'Hapus',
                                                          ikon: <Ikon.Sampah className="h-3.5 w-3.5" />,
                                                          warna: 'merah' as const,
                                                          disabled: sibukHapus === b.id,
                                                          onClick: () => void hapusBaris(b),
                                                      },
                                                  ]
                                                : []),
                                        ]}
                                    />
                                </td>
                            </tr>
                        ))}
                        {baris.length === 0 && (
                            <tr>
                                <td colSpan={kolom.length + 2} className="px-4 py-8 text-center text-slate-500">
                                    Belum ada data.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {form && (
                <Modal judul={form.id ? `Ubah ${judul}` : `Tambah ${judul}`} onTutup={() => setForm(null)} lebar="max-w-2xl">
                    <div className="grid gap-3 sm:grid-cols-2">
                        {kolomAktif(form.id !== null).map((k) => (
                            <label key={k.kunci} className={`block ${k.tipe === 'textarea' ? 'sm:col-span-2' : ''}`}>
                                <span className="mb-1 block text-sm font-medium text-slate-700">
                                    {k.label}
                                    {k.wajib ? ' *' : ''}
                                </span>
                                {k.tipe === 'select' ? (
                                    <select
                                        className={kelasInput}
                                        value={form.data[k.kunci]}
                                        onChange={(e) => setForm({ ...form, data: { ...form.data, [k.kunci]: e.target.value } })}
                                    >
                                        <option value="">— pilih —</option>
                                        {/* Nilai lama di luar daftar pilihan tetap ditampilkan agar tidak hilang. */}
                                        {form.data[k.kunci] &&
                                        !(k.opsi ?? []).some((o) => String(o.nilai) === String(form.data[k.kunci])) ? (
                                            <option value={String(form.data[k.kunci])}>{String(form.data[k.kunci])}</option>
                                        ) : null}
                                        {(k.opsi ?? []).map((o) => (
                                            <option key={String(o.nilai)} value={String(o.nilai)}>
                                                {o.label}
                                            </option>
                                        ))}
                                    </select>
                                ) : k.tipe === 'textarea' ? (
                                    <textarea
                                        className={kelasInput}
                                        rows={3}
                                        value={form.data[k.kunci]}
                                        onChange={(e) => setForm({ ...form, data: { ...form.data, [k.kunci]: e.target.value } })}
                                    />
                                ) : k.tipe === 'password' ? (
                                    <InputSandi
                                        autoComplete="new-password"
                                        value={form.data[k.kunci]}
                                        onChange={(e) => setForm({ ...form, data: { ...form.data, [k.kunci]: e.target.value } })}
                                    />
                                ) : (
                                    <input
                                        className={kelasInput}
                                        type={k.tipe === 'number' ? 'number' : k.tipe === 'date' ? 'date' : 'text'}
                                        value={form.data[k.kunci]}
                                        onChange={(e) => setForm({ ...form, data: { ...form.data, [k.kunci]: e.target.value } })}
                                    />
                                )}
                            </label>
                        ))}
                        <div className="flex flex-wrap justify-end gap-2 pt-2 sm:col-span-2">
                            <button className={kelasTombolKedua} onClick={() => setForm(null)}>
                                <Ikon.Batal className="h-4 w-4 shrink-0" /> Batal
                            </button>
                            <button className={kelasTombol} disabled={sibuk} onClick={() => void kirimForm()}>
                                <Ikon.Simpan className="h-4 w-4 shrink-0" /> Simpan
                            </button>
                        </div>
                    </div>
                </Modal>
            )}

            {detail && (
                <Modal judul={`Detail ${judul}`} onTutup={() => setDetail(null)}>
                    <dl className="grid gap-x-6 sm:grid-cols-2">
                        {daftarDetail(detail).map((d) => (
                            <div key={d.label} className="flex gap-3 border-b border-slate-100 py-2 last:border-0">
                                <dt className="w-32 shrink-0 text-sm font-medium text-slate-500">{d.label}</dt>
                                <dd className="text-sm text-slate-800">{d.nilai}</dd>
                            </div>
                        ))}
                    </dl>
                    <div className="flex justify-end pt-3">
                        <button className={kelasTombolKedua} onClick={() => setDetail(null)}>
                            <Ikon.Tutup className="h-4 w-4 shrink-0" /> Tutup
                        </button>
                    </div>
                </Modal>
            )}
            {elemen}
        </div>
    );
}
