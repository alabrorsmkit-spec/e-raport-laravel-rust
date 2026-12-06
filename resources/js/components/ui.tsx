import { useCallback, useEffect, useState, type ReactNode } from 'react';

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
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4">
            <div className={`w-full ${lebar} my-8 rounded-xl bg-white shadow-xl`}>
                <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
                    <h3 className="font-semibold text-slate-800">{judul}</h3>
                    <button onClick={onTutup} className="text-slate-400 hover:text-slate-600" aria-label="Tutup">
                        ✕
                    </button>
                </div>
                <div className="px-5 py-4">{children}</div>
            </div>
        </div>
    );
}

export function PesanGalat({ teks }: { teks: string | null }) {
    if (!teks) return null;
    return <div className="mb-3 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{teks}</div>;
}

export const kelasInput =
    'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none';
export const kelasTombol =
    'rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50';
export const kelasTombolKedua =
    'rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50';

export interface KolomForm {
    kunci: string;
    label: string;
    tipe?: 'text' | 'number' | 'select' | 'textarea';
    opsi?: { nilai: string | number; label: string }[];
    wajib?: boolean;
}

export interface KolomTabel<T> {
    label: string;
    isi: (baris: T) => ReactNode;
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
}: {
    judul: string;
    muat: () => Promise<T[]>;
    kolom: KolomTabel<T>[];
    kolomForm: KolomForm[];
    simpan: (id: number | null, data: Record<string, unknown>) => Promise<unknown>;
    hapus?: (id: number) => Promise<unknown>;
    aksiBaris?: (baris: T, muatUlang: () => void) => ReactNode;
    muatUlangSinyal?: number;
}) {
    const [baris, setBaris] = useState<T[]>([]);
    const [galat, setGalat] = useState<string | null>(null);
    const [form, setForm] = useState<{ id: number | null; data: Record<string, string> } | null>(null);
    const [sibuk, setSibuk] = useState(false);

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

    function bukaForm(awal: T | null) {
        const data: Record<string, string> = {};
        for (const k of kolomForm) {
            const nilai = awal ? (awal as unknown as Record<string, unknown>)[k.kunci] : undefined;
            data[k.kunci] = nilai === null || nilai === undefined ? '' : String(nilai);
        }
        setForm({ id: awal ? awal.id : null, data });
    }

    async function kirimForm() {
        if (!form) return;
        setSibuk(true);
        setGalat(null);
        try {
            const data: Record<string, unknown> = {};
            for (const k of kolomForm) {
                const mentah = form.data[k.kunci] ?? '';
                if (mentah === '') {
                    data[k.kunci] = k.wajib ? '' : null;
                } else if (k.tipe === 'number') {
                    data[k.kunci] = Number(mentah);
                } else {
                    data[k.kunci] = mentah;
                }
            }
            await simpan(form.id, data);
            setForm(null);
            await muatUlang();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menyimpan.');
        } finally {
            setSibuk(false);
        }
    }

    async function hapusBaris(b: T) {
        if (!hapus || !window.confirm('Hapus data ini?')) return;
        try {
            await hapus(b.id);
            await muatUlang();
        } catch (e) {
            setGalat(e instanceof Error ? e.message : 'Gagal menghapus.');
        }
    }

    return (
        <div>
            <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-800">{judul}</h2>
                <button className={kelasTombol} onClick={() => bukaForm(null)}>
                    + Tambah
                </button>
            </div>
            <PesanGalat teks={galat} />
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-left text-slate-600">
                            {kolom.map((k) => (
                                <th key={k.label} className="px-4 py-2 font-medium">
                                    {k.label}
                                </th>
                            ))}
                            <th className="px-4 py-2 font-medium">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>
                        {baris.map((b) => (
                            <tr key={b.id} className="border-b border-slate-100 last:border-0">
                                {kolom.map((k) => (
                                    <td key={k.label} className="px-4 py-2 text-slate-700">
                                        {k.isi(b)}
                                    </td>
                                ))}
                                <td className="px-4 py-2 whitespace-nowrap">
                                    <button className="mr-2 text-blue-700 hover:underline" onClick={() => bukaForm(b)}>
                                        Ubah
                                    </button>
                                    {hapus && (
                                        <button className="mr-2 text-red-600 hover:underline" onClick={() => void hapusBaris(b)}>
                                            Hapus
                                        </button>
                                    )}
                                    {aksiBaris?.(b, () => void muatUlang())}
                                </td>
                            </tr>
                        ))}
                        {baris.length === 0 && (
                            <tr>
                                <td colSpan={kolom.length + 1} className="px-4 py-6 text-center text-slate-400">
                                    Belum ada data.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {form && (
                <Modal judul={form.id ? `Ubah ${judul}` : `Tambah ${judul}`} onTutup={() => setForm(null)}>
                    <div className="space-y-3">
                        {kolomForm.map((k) => (
                            <label key={k.kunci} className="block">
                                <span className="mb-1 block text-sm font-medium text-slate-600">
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
                                ) : (
                                    <input
                                        className={kelasInput}
                                        type={k.tipe === 'number' ? 'number' : 'text'}
                                        value={form.data[k.kunci]}
                                        onChange={(e) => setForm({ ...form, data: { ...form.data, [k.kunci]: e.target.value } })}
                                    />
                                )}
                            </label>
                        ))}
                        <div className="flex justify-end gap-2 pt-2">
                            <button className={kelasTombolKedua} onClick={() => setForm(null)}>
                                Batal
                            </button>
                            <button className={kelasTombol} disabled={sibuk} onClick={() => void kirimForm()}>
                                Simpan
                            </button>
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}
