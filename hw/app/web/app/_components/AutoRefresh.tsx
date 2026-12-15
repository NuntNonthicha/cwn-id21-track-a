'use client';
// web/app/_components/AutoRefresh.tsx — เรียก router.refresh() เป็นระยะ (ข้อมูล server component ใหม่โดยไม่รีโหลดหน้า)

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function AutoRefresh({ intervalMs = 3000 }: { intervalMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh();
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [router, intervalMs]);
  return null;
}
