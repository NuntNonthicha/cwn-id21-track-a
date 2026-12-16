import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { readFileSync } from 'node:fs';

// build-stamp carries the server's current UTC time, so render per request.
export const dynamic = 'force-dynamic';

/** Short commit for build-stamp: GIT_COMMIT if set, else read the repo's .git mounted read-only at /repo-git. */
function gitCommit(dir = '/repo-git'): string {
  if (process.env.GIT_COMMIT) return process.env.GIT_COMMIT.slice(0, 7);
  try {
    const head = readFileSync(`${dir}/HEAD`, 'utf8').trim();
    if (!head.startsWith('ref: ')) return head.slice(0, 7);
    const ref = head.slice(5);
    let sha = '';
    try { sha = readFileSync(`${dir}/${ref}`, 'utf8').trim(); } catch {
      sha = readFileSync(`${dir}/packed-refs`, 'utf8').split('\n').find((l) => l.endsWith(` ${ref}`))?.split(' ')[0] ?? '';
    }
    return sha.slice(0, 7) || 'unknown';
  } catch { return 'unknown'; }
}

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
          <span data-testid="build-stamp">{[process.env.STUDENT_TAG || 'hw-21a-49ym0p', process.env.AI_MODE || 'mock', gitCommit(), process.env.VAST_INSTANCE_ID, new Date().toISOString()].filter(Boolean).join(' · ')}</span>
        </footer>
      </body>
    </html>
  );
}
