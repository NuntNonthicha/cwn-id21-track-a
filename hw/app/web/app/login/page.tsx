// web/app/login/page.tsx — หน้า /login (ทุกคนเข้าได้) · DESIGN.md §7 ส่วนที่ 4

import Header from '../_components/Header';
import { currentAccount } from '../_lib/session';
import LoginForm from './LoginForm';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const user = await currentAccount();
  return (
    <>
      <Header user={user} />
      <main style={{ padding: '24px 20px' }}>
        <h1 style={{ marginTop: 0 }}>เข้าสู่ระบบ</h1>
        {user ? (
          <p style={{ color: '#475569' }}>
            ขณะนี้เข้าสู่ระบบเป็น {user.username} · เข้าสู่ระบบใหม่เพื่อสลับบัญชี
          </p>
        ) : null}
        <LoginForm />
      </main>
    </>
  );
}
