import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'SiteGate',
  description: 'ระบบตรวจสอบความปลอดภัยของไซต์งาน',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="th">
      <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif', color: '#172033' }}>
        {children}
        <footer style={{ padding: '16px 24px', borderTop: '1px solid #e2e8f0', fontSize: 12, color: '#64748b' }}>
          <span data-testid="build-stamp">{process.env.STUDENT_TAG || 'unknown'}</span>
        </footer>
      </body>
    </html>
  );
}
