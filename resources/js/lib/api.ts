export interface Sesi {
    token: string;
    user: { id: number; name: string; username: string | null };
    roles: string[];
    konteks: { tahun_ajaran_id: number; semester: string };
}

const KUNCI = 'lr-session';

export function ambilSesi(): Sesi | null {
    try {
        const mentah = localStorage.getItem(KUNCI);
        return mentah ? (JSON.parse(mentah) as Sesi) : null;
    } catch {
        return null;
    }
}

export function simpanSesi(sesi: Sesi | null) {
    if (sesi) localStorage.setItem(KUNCI, JSON.stringify(sesi));
    else localStorage.removeItem(KUNCI);
}

async function minta<T>(metode: string, path: string, body?: unknown): Promise<T> {
    const sesi = ambilSesi();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (sesi) {
        headers['Authorization'] = `Bearer ${sesi.token}`;
        headers['X-Tahun-Ajaran-Id'] = String(sesi.konteks.tahun_ajaran_id);
        headers['X-Semester'] = sesi.konteks.semester;
    }
    const respons = await fetch(`/api${path}`, {
        method: metode,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = (await respons.json().catch(() => ({}))) as {
        data?: T;
        message?: string;
        errors?: Record<string, string[] | unknown>;
    };
    if (!respons.ok) {
        let pesan = json.message ?? `Permintaan gagal (${respons.status}).`;
        if (json.errors) {
            const detail = Object.values(json.errors)
                .flatMap((v) => (Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))) : []))
                .join(' ');
            if (detail) pesan = `${pesan} ${detail}`;
        }
        throw new Error(pesan);
    }
    return json.data as T;
}

export const api = {
    get: <T>(path: string) => minta<T>('GET', path),
    post: <T>(path: string, body?: unknown) => minta<T>('POST', path, body ?? {}),
    put: <T>(path: string, body?: unknown) => minta<T>('PUT', path, body ?? {}),
    del: <T>(path: string) => minta<T>('DELETE', path),
};

function headerSesi(): Record<string, string> {
    const sesi = ambilSesi();
    const headers: Record<string, string> = {};
    if (sesi) {
        headers['Authorization'] = `Bearer ${sesi.token}`;
        headers['X-Tahun-Ajaran-Id'] = String(sesi.konteks.tahun_ajaran_id);
        headers['X-Semester'] = sesi.konteks.semester;
    }
    return headers;
}

export async function ambilBlob(path: string): Promise<Blob> {
    const respons = await fetch(`/api${path}`, { headers: headerSesi() });
    if (!respons.ok) {
        const json = (await respons.json().catch(() => ({}))) as { message?: string };
        throw new Error(json.message ?? `Permintaan gagal (${respons.status}).`);
    }
    return respons.blob();
}

/** Buka dokumen PDF di tab browser baru (toolbar bawaan browser untuk
 *  unduh/print). Tab kosong dibuka sinkron saat klik agar tidak kena
 *  pemblokir popup; dokumen dicek dulu — bila terkunci/gagal, tab
 *  ditutup dan galat dilempar agar pesan tampil di halaman asal. */
export async function bukaPdfTabBaru(path: string, namaFile: string): Promise<void> {
    const tab = window.open('', '_blank');
    try {
        const blob = await ambilBlob(`${path}?pratinjau=1`);
        const berkas = new File([blob], namaFile, { type: 'application/pdf' });
        const url = URL.createObjectURL(berkas);
        if (tab) {
            tab.location.href = url;
        } else if (!window.open(url, '_blank')) {
            URL.revokeObjectURL(url);
            throw new Error('Tab baru diblokir browser. Izinkan popup untuk situs ini lalu coba lagi.');
        }
    } catch (e) {
        tab?.close();
        throw e;
    }
}

export async function unduh(path: string, namaFile: string): Promise<void> {
    const blob = await ambilBlob(path);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = namaFile;
    a.click();
    URL.revokeObjectURL(url);
}

export async function unggah<T>(path: string, file: File): Promise<T> {
    const form = new FormData();
    form.append('file', file);
    const respons = await fetch(`/api${path}`, { method: 'POST', headers: headerSesi(), body: form });
    const json = (await respons.json().catch(() => ({}))) as { data?: T; message?: string };
    if (!respons.ok) throw new Error(json.message ?? `Unggahan gagal (${respons.status}).`);
    return json.data as T;
}

export function formatNilai(n: number | null | undefined): string {
    if (n === null || n === undefined) return '—';
    return Math.round(n).toLocaleString('id-ID', { maximumFractionDigits: 0 });
}
