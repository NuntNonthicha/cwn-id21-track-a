// web/app/_components/Header.tsx — logo + navigation by role (F3)

import { canSubmit, canViewReport, canViewResults, canViewTelemetry } from '../../lib/rules';
import { logoutAction } from '../_lib/actions';
import type { Account } from '../_lib/session';

const ROLE_LABEL: Record<string, string> = {
  staff: 'ผู้ส่งงาน',
  reviewer: 'ผู้ตรวจทาน',
  admin: 'ผู้ดูแลระบบ',
};

export default function Header({ user }: { user: Account | null }) {
  const links: Array<[string, string]> = [];
  if (canSubmit(user)) links.push(['/submit', 'ส่งงาน']);
  if (canViewResults(user)) links.push(['/results', 'ผล']);
  if (canViewReport(user)) links.push(['/report', 'รายงานรายวัน']);
  if (canViewTelemetry(user)) links.push(['/telemetry', 'สถานะระบบ']);

  return (
    <header
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 16,
        padding: '10px 20px',
        borderBottom: '1px solid #e2e8f0',
        background: '#f8fafc',
        flexWrap: 'wrap',
      }}
    >
      <a href="/" style={{ display: 'flex', alignItems: 'center', gap: 8, textDecoration: 'none', color: 'inherit' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img data-testid="logo" src="/logo.png" alt="SiteGate" height={36} style={{ height: 36, width: 'auto' }} />
        <strong style={{ fontSize: 18 }}>SiteGate</strong>
      </a>
      <nav style={{ display: 'flex', gap: 14 }}>
        {links.map(([href, label]) => (
          <a key={href} href={href}>
            {label}
          </a>
        ))}
      </nav>
      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}>
        {user ? (
          <>
            <span data-testid="current-user">
              {user.username} · {ROLE_LABEL[user.role] ?? user.role}
              {user.unit_code ? ` · ${user.unit_code}` : ''}
            </span>
            <form action={logoutAction}>
              <button type="submit" data-testid="logout">
                ออกจากระบบ
              </button>
            </form>
          </>
        ) : (
          <a href="/login">เข้าสู่ระบบ</a>
        )}
      </div>
    </header>
  );
}
