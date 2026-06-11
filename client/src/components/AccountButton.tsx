import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';

export default function AccountButton() {
  const { session, openAuth } = useAuth();
  const navigate = useNavigate();

  return (
    <button
      className="account-btn"
      onClick={() => (session ? navigate('/account') : openAuth())}
      aria-label={session ? 'My account' : 'Log in'}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" />
      </svg>
      <span className="account-label">{session ? 'Account' : 'Login'}</span>
    </button>
  );
}
