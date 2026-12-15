// web/app/submit/page.tsx — หน้า /submit (เฉพาะผู้ส่งงาน · G12) · DESIGN.md §6.1–6.2 · §7 ส่วนที่ 4

import { MAX_BATCH, MAX_BYTES, MAX_URGENT_BATCH, canSubmit } from '../../lib/rules';
import Header from '../_components/Header';
import { requireAccount } from '../_lib/session';
import SubmitForm from './SubmitForm';

export const dynamic = 'force-dynamic';

export default async function SubmitPage() {
  const user = await requireAccount(canSubmit);
  return (
    <>
      <Header user={user} />
      <main style={{ padding: '24px 20px' }}>
        <h1 style={{ marginTop: 0 }}>ส่งงาน · ไซต์ {user.unit_code}</h1>
        <SubmitForm maxBatch={MAX_BATCH} maxUrgentBatch={MAX_URGENT_BATCH} maxBytes={MAX_BYTES} />
      </main>
    </>
  );
}
