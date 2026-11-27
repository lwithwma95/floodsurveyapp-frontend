import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiCheckCircle, FiUserPlus, FiSearch, FiEdit2, FiUserCheck } from 'react-icons/fi';
import client from '../api/client';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { input, label, btnPrimary, btnSecondary, btnInline, errorText, helperText, card, cardTitle } from '../styles/ui';

const EMPTY = {
  member_code: '',
  name: '',
  guardian_name: '',
  phone: '',
  email: '',
  date_of_birth: '',
  gender: '',
  primary_role_id: '',
  secondary_role_id: '',
  district_id: '',
  block_id: '',
  clf_code: '',
  vo_code: '',
};

export default function CadreRegister() {
  const [roles, setRoles] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  const [memberCodeInput, setMemberCodeInput] = useState('');
  const [lookupStatus, setLookupStatus] = useState('idle'); // idle | loading | found | not_found

  const lookedUp = lookupStatus === 'found';

  useEffect(() => {
    client.get('/cadre/roles').then((r) => setRoles(r.data));
  }, []);

  function set(patch) {
    setForm((f) => ({ ...f, ...patch }));
  }

  function setPrimaryRole(roleId) {
    // A cadre can't hold the same designation as both primary and secondary —
    // clear the secondary selection if it now matches the new primary role.
    setForm((f) => ({
      ...f,
      primary_role_id: roleId,
      secondary_role_id: f.secondary_role_id === roleId ? '' : f.secondary_role_id,
    }));
  }

  async function lookupMember(e) {
    e.preventDefault();
    if (!memberCodeInput.trim()) return;
    setLookupStatus('loading');
    setError('');
    try {
      const { data } = await client.get('/lookups/member-by-code', { params: { member_code: memberCodeInput.trim() } });
      if (!data) {
        setLookupStatus('not_found');
        return;
      }
      setForm((f) => ({
        ...f,
        member_code: data.member_code,
        name: data.member_name || '',
        guardian_name: data.guardian_name || '',
        phone: data.phone_no || '',
        gender: (data.gender || '').toLowerCase(),
        district_id: data.district_id || '',
        block_id: data.block_id || '',
        clf_code: data.clf_code || '',
        vo_code: data.vo_code || '',
        _district_name: data.district_name,
        _block_name: data.block_name,
        _panchayat_name: data.panchayat_name,
        _village_name: data.village_name,
        _shg_name: data.shg_name,
      }));
      setLookupStatus('found');
    } catch (err) {
      setLookupStatus('not_found');
    }
  }

  function resetLookup() {
    setForm(EMPTY);
    setMemberCodeInput('');
    setLookupStatus('idle');
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!form.name || !form.phone || !form.date_of_birth || !form.primary_role_id || !form.district_id || !form.block_id) {
      setError('Please fill all required fields (marked *).');
      return;
    }
    setSaving(true);
    try {
      await client.post('/cadre/register', form);
      setSubmitted(true);
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed');
    } finally {
      setSaving(false);
    }
  }

  if (submitted) {
    return (
      <div className="flex min-h-screen flex-col">
        <Header />
        <main className="flex flex-1 items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <FiCheckCircle className="mx-auto mb-2 text-4xl text-emerald-500" />
            <div className="mb-2 text-lg font-bold text-brand-700">Registration Submitted</div>
            <p className={helperText}>
              Your registration is pending approval by your Block Admin. You'll be able to log in with your phone
              number and date of birth once approved.
            </p>
            <Link to="/login" className={`${btnPrimary} mt-4`}>Back to Login</Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const showManualFields = lookedUp;

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex flex-1 justify-center p-4">
        <div className="w-full max-w-xl">
          <div className={card}>
            <div className="mb-4 text-center">
              <div className={cardTitle + ' justify-center text-lg'}><FiUserPlus /> Cadre Registration</div>
              <div className={helperText}>Submit your details for Block Admin approval</div>
            </div>

            {!lookedUp && (
              <form className="mb-4 flex flex-col gap-2" onSubmit={lookupMember}>
                <label className={label}>SHG Member Code</label>
                <div className="flex gap-2">
                  <input
                    className={input}
                    value={memberCodeInput}
                    onChange={(e) => setMemberCodeInput(e.target.value)}
                    placeholder="Enter your member code to auto-fill your details"
                  />
                  <button type="submit" className={`${btnPrimary} ${btnInline}`} disabled={lookupStatus === 'loading'}>
                    <FiSearch /> {lookupStatus === 'loading' ? 'Looking up…' : 'Lookup'}
                  </button>
                </div>
                {lookupStatus === 'not_found' && (
                  <div className={errorText}>No SHG member found with that code. Please check the code and try again.</div>
                )}
              </form>
            )}

            {lookedUp && (
              <div className="mb-4 rounded-xl bg-emerald-50 p-3">
                <div className="mb-2 flex items-center gap-2 font-bold text-emerald-700">
                  <FiUserCheck /> Member Found — details auto-filled
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm text-slate-700">
                  <div><span className="text-slate-500">Name:</span> {form.name}</div>
                  <div><span className="text-slate-500">Guardian:</span> {form.guardian_name || '—'}</div>
                  <div><span className="text-slate-500">Phone:</span> {form.phone || '—'}</div>
                  <div><span className="text-slate-500">Gender:</span> {form.gender || '—'}</div>
                  <div><span className="text-slate-500">Village:</span> {form._village_name || '—'}</div>
                  <div><span className="text-slate-500">GP:</span> {form._panchayat_name || '—'}</div>
                  <div><span className="text-slate-500">SHG:</span> {form._shg_name || '—'}</div>
                  <div><span className="text-slate-500">District:</span> {form._district_name || '—'}</div>
                  <div><span className="text-slate-500">Block:</span> {form._block_name || '—'}</div>
                </div>
                <button type="button" className={`${btnSecondary} ${btnInline} mt-3`} onClick={resetLookup}>
                  <FiEdit2 /> Not you? Look up a different member
                </button>
              </div>
            )}

            {showManualFields && (
              <form className="flex flex-col gap-4" onSubmit={submit}>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <label className={label}>Phone Number *</label>
                    <input className={input} value={form.phone} onChange={(e) => set({ phone: e.target.value })} required />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className={label}>Email</label>
                    <input className={input} type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} />
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <label className={label}>Date of Birth *</label>
                  <input className={input} type="date" value={form.date_of_birth} onChange={(e) => set({ date_of_birth: e.target.value })} required />
                  <span className={helperText}>You'll use this + your phone number to log in.</span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <label className={label}>Primary Role / Designation *</label>
                    <select className={input} value={form.primary_role_id} onChange={(e) => setPrimaryRole(e.target.value)} required>
                      <option value="">Select role</option>
                      {roles.map((r) => <option key={r.role_id} value={r.role_id}>{r.role_name}</option>)}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className={label}>Secondary Role / Designation</label>
                    <select className={input} value={form.secondary_role_id} onChange={(e) => set({ secondary_role_id: e.target.value })}>
                      <option value="">None</option>
                      {roles.map((r) => (
                        <option key={r.role_id} value={r.role_id} disabled={String(r.role_id) === String(form.primary_role_id)}>
                          {r.role_name}
                        </option>
                      ))}
                    </select>
                    <span className={helperText}>Can't be the same as the primary role.</span>
                  </div>
                </div>

                {error && <div className={errorText}>{error}</div>}
                <button className={btnPrimary} disabled={saving} type="submit">
                  {saving ? 'Submitting…' : 'Submit Registration'}
                </button>
                <Link to="/login" className={`${helperText} text-center hover:text-brand-600`}>Already registered? Log in</Link>
              </form>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
