'use client';
// web/app/login/LoginForm.tsx — login-username · login-password · login-submit · login-error

import { useActionState } from 'react';

import { loginAction, type LoginState } from '../_lib/actions';

const initial: LoginState = { error: null, username: '' };

export default function LoginForm() {
  const [state, formAction, pending] = useActionState(loginAction, initial);

  return (
    <form action={formAction} style={{ display: 'grid', gap: 12, maxWidth: 340 }}>
      <label style={{ display: 'grid', gap: 4 }}>
        ชื่อผู้ใช้
        <input
          data-testid="login-username"
          name="username"
          autoComplete="username"
          defaultValue={state.username}
          required
        />
      </label>
      <label style={{ display: 'grid', gap: 4 }}>
        รหัสผ่าน
        <input
          data-testid="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </label>
      {state.error ? (
        <p data-testid="login-error" role="alert" style={{ color: '#b91c1c', margin: 0 }}>
          {state.error}
        </p>
      ) : null}
      <button type="submit" data-testid="login-submit" disabled={pending}>
        {pending ? 'กำลังเข้าสู่ระบบ…' : 'เข้าสู่ระบบ'}
      </button>
    </form>
  );
}
