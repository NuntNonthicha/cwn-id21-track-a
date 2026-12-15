'use client';
// web/app/report/DatePicker.tsx — report-date: เปลี่ยนวันแล้วโหลดรายงานของวันนั้นทันที

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

export default function DatePicker({ value }: { value: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <form method="get" action="/report" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        วันที่
        <input
          data-testid="report-date"
          type="date"
          name="date"
          defaultValue={value}
          key={value}
          onChange={(e) => {
            const v = e.currentTarget.value;
            if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
              startTransition(() => router.replace(`/report?date=${encodeURIComponent(v)}`));
            }
          }}
        />
      </label>
      <button type="submit">ดูรายงาน</button>
      {pending ? <span style={{ color: '#64748b', fontSize: 13 }}>กำลังโหลด…</span> : null}
    </form>
  );
}
