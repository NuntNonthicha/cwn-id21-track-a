'use client';
// web/app/submit/SubmitForm.tsx — submit-files · submit-urgent · submit-send · submit-error
// ส่ง multipart/form-data ไป POST /api/submit (files + urgent) · ถูกปฏิเสธ (400/403/429) -> แสดงใน submit-error

import { useRef, useState, type FormEvent } from 'react';

interface Props {
  maxBatch: number;
  maxUrgentBatch: number;
  maxBytes: number;
}

interface SubmitOk {
  count?: number;
  urgent?: boolean;
}

export default function SubmitForm({ maxBatch, maxUrgentBatch, maxBytes }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending) return;
    const form = e.currentTarget;
    const input = form.elements.namedItem('files') as HTMLInputElement | null;
    const urgentBox = form.elements.namedItem('urgent') as HTMLInputElement | null;
    const files = Array.from(input?.files ?? []);
    const urgent = !!urgentBox?.checked;

    setError(null);
    setDone(null);
    if (files.length === 0) {
      setError('กรุณาเลือกรูปอย่างน้อย 1 รูป');
      return;
    }

    const body = new FormData();
    for (const f of files) body.append('files', f, f.name);
    body.append('urgent', urgent ? 'true' : 'false');

    setSending(true);
    try {
      const res = await fetch('/api/submit', { method: 'POST', body, credentials: 'same-origin' });
      let data: unknown = null;
      try {
        data = await res.json();
      } catch {
        /* non-JSON body */
      }
      if (res.status === 401) {
        window.location.href = '/login';
        return;
      }
      if (!res.ok) {
        const d = (data ?? {}) as { error?: unknown; retry_after?: unknown };
        let msg = typeof d.error === 'string' && d.error ? d.error : `ส่งงานไม่สำเร็จ (HTTP ${res.status})`;
        if (res.status === 429 && !/\d/.test(msg)) {
          const ra = typeof d.retry_after === 'number' ? d.retry_after : res.headers.get('Retry-After');
          if (ra) msg += ` ลองใหม่ใน ${ra} วินาที`;
        }
        setError(msg);
        return;
      }
      const ok = (data ?? {}) as SubmitOk;
      setDone(`ส่งแล้ว ${ok.count ?? files.length} รูป${(ok.urgent ?? urgent) ? ' (ด่วน)' : ''} · ดูสถานะที่หน้า ผล`);
      formRef.current?.reset();
    } catch {
      setError('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง');
    } finally {
      setSending(false);
    }
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} style={{ display: 'grid', gap: 14, maxWidth: 520 }}>
      <label style={{ display: 'grid', gap: 4 }}>
        รูปหน้าประตูไซต์ (JPEG/PNG · ชุดละ 1–{maxBatch} รูป · รูปละไม่เกิน {(maxBytes / 1024 / 1024).toFixed(0)} MB)
        <input data-testid="submit-files" name="files" type="file" multiple accept=".jpg,.jpeg,.png" />
      </label>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input data-testid="submit-urgent" name="urgent" type="checkbox" value="true" />
        ชุดด่วน (ไม่เกิน {maxUrgentBatch} รูป)
      </label>
      {error ? (
        <p data-testid="submit-error" role="alert" style={{ color: '#b91c1c', margin: 0 }}>
          {error}
        </p>
      ) : null}
      {done ? (
        <p data-testid="submit-ok" role="status" style={{ color: '#15803d', margin: 0 }}>
          {done} <a href="/results">ไปหน้าผล</a>
        </p>
      ) : null}
      <div>
        <button type="submit" data-testid="submit-send" disabled={sending}>
          {sending ? 'กำลังส่ง…' : 'ส่งงาน'}
        </button>
      </div>
    </form>
  );
}
