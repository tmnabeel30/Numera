import { useEffect, useState, FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';

type Stage = 'checking' | 'form' | 'done' | 'invalid';

export default function ResetPassword() {
  const navigate = useNavigate();
  const { openAuth } = useAuth();
  const [stage, setStage] = useState<Stage>('checking');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const prev = document.title;
    document.title = 'Reset password - Numera';
    return () => {
      document.title = prev;
    };
  }, []);

  // The recovery link logs the user in via the URL hash; give supabase-js a
  // moment to pick that session up before declaring the link dead.
  useEffect(() => {
    const showForm = () => setStage((s) => (s === 'done' ? s : 'form'));
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) showForm();
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) showForm();
    });
    // Generous deadline — the PKCE exchange can take a while on slow mobile
    // connections, and flashing "link expired" at a valid link is worse.
    const timer = setTimeout(() => {
      setStage((s) => (s === 'checking' ? 'invalid' : s));
    }, 8000);
    return () => {
      sub.subscription.unsubscribe();
      clearTimeout(timer);
    };
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (password.length < 6) return setError('Password must be at least 6 characters.');
    if (password !== confirm) return setError('The passwords do not match.');
    setBusy(true);
    try {
      const { error: updateErr } = await supabase.auth.updateUser({ password });
      if (updateErr) throw new Error(updateErr.message);
      setStage('done');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not update the password. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="checkout-shell">
      <header className="site-header">
        <div className="wrap">
          <Link className="brand" to="/">
            Numera<small>Batla House · Delhi</small>
          </Link>
        </div>
      </header>

      <main className="wrap checkout-wrap">
        <section className="checkout-panel reset-panel">
          {stage === 'checking' ? (
            <p className="reset-wait">Checking your reset link…</p>
          ) : stage === 'invalid' ? (
            <>
              <h1>Link expired</h1>
              <p className="checkout-sub">
                This reset link is invalid or has expired. Request a new one from the login screen.
              </p>
              <button
                className="btn btn-gold"
                onClick={() => {
                  navigate('/');
                  openAuth();
                }}
              >
                Back to log in
              </button>
            </>
          ) : stage === 'done' ? (
            <>
              <h1>Password updated</h1>
              <p className="checkout-sub">You are logged in — your new password is active.</p>
              <Link className="btn btn-gold" to="/">
                Back to the collection
              </Link>
            </>
          ) : (
            <>
              <h1>Set a new password</h1>
              <p className="checkout-sub">Choose a new password for your Numera account.</p>
              <form onSubmit={submit} noValidate>
                <label>
                  New password <small>At least 6 characters</small>
                  <input
                    type="password"
                    required
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>
                <label>
                  Confirm new password
                  <input
                    type="password"
                    required
                    autoComplete="new-password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                  />
                </label>
                {error && <p className="form-error">{error}</p>}
                <button type="submit" className="btn-main" disabled={busy}>
                  {busy ? 'Saving…' : 'Update password'}
                </button>
              </form>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
