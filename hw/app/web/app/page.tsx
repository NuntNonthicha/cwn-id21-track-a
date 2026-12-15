// web/app/page.tsx — หน้าแรก: ล็อกอินแล้วไปหน้าตามบทบาท · ยังไม่ล็อกอินแสดงหน้าต้อนรับ

import { redirect } from 'next/navigation';

import { homePath } from '../lib/rules';
import Header from './_components/Header';
import { currentAccount } from './_lib/session';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const user = await currentAccount();
  if (user) redirect(homePath(user));

  return (
    <>
      <Header user={null} />
      <main style={{ padding: '32px 20px', maxWidth: 720 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="SiteGate" style={{ height: 96, width: 'auto' }} />
        <h1>SiteGate · ตรวจอุปกรณ์ความปลอดภัยหน้าประตูไซต์</h1>
        <p style={{ color: '#475569' }}>
          ตรวจจับ Person · NO-Hardhat · NO-Mask · NO-Safety Vest จากรูปหน้าประตูไซต์ แล้วสรุปสถานะ OK / WARN / ALERT / INVALID
        </p>
        <a data-testid="home-login" href="/login">
          เข้าสู่ระบบ
        </a>
      </main>
    </>
  );
}
