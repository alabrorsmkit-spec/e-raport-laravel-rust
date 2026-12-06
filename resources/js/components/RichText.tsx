import Quill from 'quill';
import 'quill/dist/quill.snow.css';
import { useEffect, useRef } from 'react';

export default function RichText({
    value,
    onChange,
    placeholder,
}: {
    value: string;
    onChange: (html: string) => void;
    placeholder?: string;
}) {
    const wadah = useRef<HTMLDivElement>(null);
    const quill = useRef<Quill | null>(null);
    const terakhir = useRef<string>('');

    useEffect(() => {
        if (!wadah.current || quill.current) return;
        const q = new Quill(wadah.current, {
            theme: 'snow',
            placeholder: placeholder ?? '',
            modules: {
                toolbar: [['bold', 'italic', 'underline'], [{ list: 'ordered' }, { list: 'bullet' }], ['clean']],
            },
        });
        quill.current = q;
        terakhir.current = value || '';
        q.root.innerHTML = terakhir.current;
        q.on('text-change', () => {
            const html = q.root.innerHTML === '<p><br></p>' ? '' : q.root.innerHTML;
            terakhir.current = html;
            onChange(html);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (quill.current && value !== terakhir.current) {
            terakhir.current = value || '';
            quill.current.root.innerHTML = terakhir.current;
        }
    }, [value]);

    return <div ref={wadah} className="bg-white [&_.ql-editor]:min-h-28" />;
}
