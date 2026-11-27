import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { FiLogIn } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext';
import Header from '../components/Header';
import Footer from '../components/Footer';
import PasswordInput from '../components/PasswordInput';
import { input, label, btnPrimary, errorText, helperText, pillActive, pillInactive } from '../styles/ui';

export default function Login() {
  const { user, login, cadreLogin } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState('admin');

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const [phone, setPhone] = useState('');
  const [dob, setDob] = useState('');

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/" replace />;

  async function submitAdmin(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(username, password);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  async function submitCadre(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await cadreLogin(phone, dob);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 text-center">
            <div className="text-xl font-extrabold text-brand-700">Assam Flood Affected Assessment</div>
            <div className={helperText}>ASRLMS Cadre Survey &amp; Monitoring Platform</div>
          </div>

          <div className="mb-5 flex gap-2">
            <button type="button" className={tab === 'admin' ? pillActive : pillInactive} onClick={() => { setTab('admin'); setError(''); }}>
              Admin Login
            </button>
            <button type="button" className={tab === 'cadre' ? pillActive : pillInactive} onClick={() => { setTab('cadre'); setError(''); }}>
              Cadre Login
            </button>
          </div>

          {tab === 'admin' && (
            <form className="flex flex-col gap-4" onSubmit={submitAdmin}>
              <div className="flex flex-col gap-1">
                <label className={label}>Username</label>
                <input className={input} value={username} onChange={(e) => setUsername(e.target.value)} autoFocus required />
              </div>
              <div className="flex flex-col gap-1">
                <label className={label}>Password</label>
                <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} required />
              </div>
              {error && <div className={errorText}>{error}</div>}
              <button className={btnPrimary} disabled={loading} type="submit">
                <FiLogIn /> {loading ? 'Signing in…' : 'Sign In'}
              </button>
            </form>
          )}

          {tab === 'cadre' && (
            <form className="flex flex-col gap-4" onSubmit={submitCadre}>
              <div className="flex flex-col gap-1">
                <label className={label}>Phone Number</label>
                <input className={input} value={phone} onChange={(e) => setPhone(e.target.value)} required />
              </div>
              <div className="flex flex-col gap-1">
                <label className={label}>Date of Birth</label>
                <input className={input} type="date" value={dob} onChange={(e) => setDob(e.target.value)} required />
              </div>
              {error && <div className={errorText}>{error}</div>}
              <button className={btnPrimary} disabled={loading} type="submit">
                <FiLogIn /> {loading ? 'Signing in…' : 'Sign In'}
              </button>
              <Link to="/register" className={`${helperText} text-center hover:text-brand-600`}>
                New cadre? Register here
              </Link>
            </form>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
