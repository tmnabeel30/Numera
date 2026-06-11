import { useEffect, useState, FormEvent } from 'react';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { useToast } from './Toast';

type Mode = 'login' | 'signup' | 'reset';

export default function AuthModal() {
  const { isAuthOpen, closeAuth, signIn, signUp } = useAuth();
  const toast = useToast();
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isAuthOpen) {
      setMode('login');
      setError('');
      setNotice('');
      setPassword('');
    }
  }, [isAuthOpen]);

  useEffect(() => {
    if (!isAuthOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') closeAuth();
    }
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [isAuthOpen, closeAuth]);

  if (!isAuthOpen) return null;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    if (mode === 'signup' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'login') {
        await signIn(email, password);
        toast('Welcome back!');
        closeAuth();
      } else if (mode === 'reset') {
        const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin + '/reset-password',
        });
        if (resetErr) throw new Error('Could not send the reset email. Please try again.');
        setNotice('Password reset link sent — check your email.');
      } else {
        const live = await signUp(name, email, password);
        if (live) {
          toast('Account created — welcome!');
          closeAuth();
        } else {
          setNotice('Almost done! Check your email for a confirmation link, then log in here.');
          setMode('login');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="modal is-open"
      role="dialog"
      aria-modal="true"
      aria-label={
        mode === 'login' ? 'Log in' : mode === 'signup' ? 'Create account' : 'Reset password'
      }
      onClick={(e) => {
        if (e.target === e.currentTarget) closeAuth();
      }}
    >
      <div className="modal-panel auth-panel">
        <button className="modal-close" aria-label="Close" onClick={closeAuth}>
          ✕
        </button>
        <div className="auth-body">
          <h3 className="modal-name">
            {mode === 'login'
              ? 'Welcome back'
              : mode === 'signup'
                ? 'Create your account'
                : 'Reset your password'}
          </h3>
          <p className="auth-sub">
            {mode === 'login'
              ? 'Log in to see your orders and check out faster.'
              : mode === 'signup'
                ? 'Track your orders and skip typing your address every time.'
                : 'Enter your email and we will send you a link to set a new password.'}
          </p>

          <form onSubmit={onSubmit} className="auth-form">
            {mode === 'signup' && (
              <label>
                Your name
                <input
                  type="text"
                  required
                  maxLength={80}
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
            )}
            <label>
              Email
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            {mode !== 'reset' && (
              <label>
                Password
                <input
                  type="password"
                  required
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
            )}
            {mode === 'login' && (
              <button type="button" className="auth-forgot" onClick={() => setMode('reset')}>
                Forgot password?
              </button>
            )}
            {error && <p className="form-error">{error}</p>}
            {notice && <p className="form-ok">{notice}</p>}
            <button type="submit" className="btn-main" disabled={busy}>
              {busy
                ? 'Please wait…'
                : mode === 'login'
                  ? 'Log in'
                  : mode === 'signup'
                    ? 'Create account'
                    : 'Send reset link'}
            </button>
          </form>

          <p className="auth-switch">
            {mode === 'login' ? (
              <>
                New here?{' '}
                <button type="button" onClick={() => setMode('signup')}>
                  Create an account
                </button>
              </>
            ) : mode === 'signup' ? (
              <>
                Already have an account?{' '}
                <button type="button" onClick={() => setMode('login')}>
                  Log in
                </button>
              </>
            ) : (
              <>
                Remembered it?{' '}
                <button type="button" onClick={() => setMode('login')}>
                  Back to log in
                </button>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
