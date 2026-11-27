import { useEffect, useState } from 'react';
import { FiPlus, FiSearch, FiX } from 'react-icons/fi';
import client from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import Modal from '../../components/Modal';
import PasswordInput from '../../components/PasswordInput';
import { input, label, btnPrimary, btnCompact, errorText, card, cardTitle, tableWrap, tableScroll, tableHeadSticky, th, td, badgeSuccess, badgeMuted } from '../../styles/ui';

const EMPTY_FORM = { username: '', password: '', name: '', district_id: '', block_id: '', phone: '' };

/**
 * Create/list accounts one tier below the logged-in admin:
 * State Admin -> District Admins, District Admin -> Block Admins.
 */
export default function AdminAccounts({ targetRole, title }) {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [blocks, setBlocks] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  // Edit is a separate piece of state from create: it carries the row being
  // edited, so `editing` doubles as the "is the edit modal open" flag.
  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState({ username: '', phone: '' });
  const [editError, setEditError] = useState('');
  const [search, setSearch] = useState('');

  // Creation is one tier down only, mirroring canCreate() in user.routes.js:
  // State Admin -> District Admins, District Admin -> Block Admins. A State
  // Admin can VIEW and EDIT block admins through the Admins tabs but not create
  // them, so the button is hidden there rather than left to 403 on submit.
  const canCreate =
    (user.role === 'state_admin' && targetRole === 'district_admin') ||
    (user.role === 'district_admin' && targetRole === 'block_admin');

  const needsDistrictSelect = canCreate && targetRole === 'district_admin'; // state_admin picks a district for the new district admin
  const needsBlockSelect = canCreate && targetRole === 'block_admin'; // district_admin picks a block (within their own district) for the new block admin

  function loadUsers() {
    // ?role= is what lets a State Admin switch between the District Admins and
    // Block Admins tabs; without it the API returns only its default tier.
    client.get('/users', { params: { role: targetRole } }).then((r) => setUsers(r.data));
  }

  useEffect(() => {
    loadUsers();
    if (needsDistrictSelect) client.get('/lookups/districts').then((r) => setDistricts(r.data));
    if (needsBlockSelect) client.get('/lookups/blocks', { params: { district_id: user.district_id } }).then((r) => setBlocks(r.data));
  }, [targetRole]);

  function openModal() {
    setForm(EMPTY_FORM);
    setError('');
    setModalOpen(true);
  }

  async function createUser(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await client.post('/users', { ...form, role: targetRole });
      setModalOpen(false);
      loadUsers();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create user');
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(u) {
    const newStatus = u.status === 'active' ? 'inactive' : 'active';
    await client.put(`/users/${u.user_id}/status`, { status: newStatus });
    loadUsers();
  }

  function openEdit(u) {
    setEditing(u);
    setEditForm({ username: u.username || '', phone: u.phone || '' });
    setEditError('');
  }

  async function saveEdit(e) {
    e.preventDefault();
    setEditError('');
    setSaving(true);
    try {
      await client.put(`/users/${editing.user_id}`, editForm);
      setEditing(null);
      loadUsers();
    } catch (err) {
      setEditError(err.response?.data?.error || 'Failed to save changes');
    } finally {
      setSaving(false);
    }
  }

  // 7 base columns; Block Admins add a Block column between District and Status.
  const colCount = targetRole === 'block_admin' ? 8 : 7;

  // Filtered client-side: the list is one tier of admin accounts (tens, not
  // thousands), it is already in memory and cached, so filtering here is instant
  // and costs no request. Matches Block Name, District Name, Email and Phone.
  const term = search.trim().toLowerCase();
  const visibleUsers = !term
    ? users
    : users.filter((u) =>
        [u.block_name, u.district_name, u.username, u.phone]
          .some((v) => String(v || '').toLowerCase().includes(term))
      );

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-extrabold text-slate-800">{title}</h2>
        {canCreate && (
          <button
            className="inline-flex items-center gap-1.5 rounded-md bg-brand-600 px-3 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
            onClick={openModal}
          >
            <FiPlus /> Create {title.slice(0, -1)}
          </button>
        )}
      </div>

      <div className={card}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className={cardTitle} style={{ marginBottom: 0 }}>
            {title} ({term ? `${visibleUsers.length} of ${users.length}` : users.length})
          </div>
          <div className="relative">
            <FiSearch className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              className="w-72 max-w-full rounded-md border border-slate-300 py-1.5 pl-8 pr-8 text-sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                targetRole === 'block_admin'
                  ? 'Search block, district, email or phone'
                  : 'Search district, email or phone'
              }
            />
            {search && (
              <button
                type="button"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                onClick={() => setSearch('')}
                aria-label="Clear search"
              >
                <FiX />
              </button>
            )}
          </div>
        </div>
        {/* tableWrap gives horizontal scroll, tableScroll caps the height so the
            list scrolls vertically once it passes ~15 rows. */}
        <div className={`${tableWrap} ${tableScroll}`}>
          <table className="w-full text-sm">
            <thead className={tableHeadSticky}>
              <tr>
                <th className={th}>Sl.No</th>
                <th className={th}>Name</th>
                <th className={th}>Email (Username)</th>
                <th className={th}>Phone</th>
                <th className={th}>District</th>
                {/* Block Admins belong to a block within a district, so both are
                    shown. District Admins have no block. */}
                {targetRole === 'block_admin' && <th className={th}>Block</th>}
                <th className={th}>Status</th>
                <th className={th}></th>
              </tr>
            </thead>
            <tbody>
              {users.length === 0 && (
                <tr><td className={td} colSpan={colCount}>No accounts yet.</td></tr>
              )}
              {users.length > 0 && visibleUsers.length === 0 && (
                <tr><td className={td} colSpan={colCount}>No accounts match “{search.trim()}”.</td></tr>
              )}
              {/* Numbered against the FILTERED list, so a search always reads
                  1..n rather than showing the gaps of the unfiltered order. */}
              {visibleUsers.map((u, i) => (
                <tr key={u.user_id} className="hover:bg-slate-50">
                  <td className={td}>{i + 1}</td>
                  <td className={td}>{u.name}</td>
                  <td className={td}>{u.username}</td>
                  <td className={td}>{u.phone || '—'}</td>
                  <td className={td}>{u.district_name || '—'}</td>
                  {targetRole === 'block_admin' && <td className={td}>{u.block_name || '—'}</td>}
                  <td className={td}><span className={u.status === 'active' ? badgeSuccess : badgeMuted}>{u.status}</span></td>
                  <td className={td}>
                    <div className="flex gap-1.5">
                      <button className={btnCompact} onClick={() => openEdit(u)}>
                        Edit
                      </button>
                      <button className={btnCompact} onClick={() => toggleStatus(u)}>
                        {u.status === 'active' ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <Modal title={`Create ${title.slice(0, -1)}`} onClose={() => setModalOpen(false)}>
          <form className="flex flex-col gap-4" onSubmit={createUser}>
            <div className="flex flex-col gap-1">
              <label className={label}>Full Name *</label>
              <input className={input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus required />
            </div>
            <div className="flex flex-col gap-1">
              <label className={label}>Phone</label>
              <input
                className={input}
                value={form.phone}
                inputMode="numeric"
                maxLength={10}
                onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className={label}>Email (used as username) *</label>
              <input
                className={input}
                type="email"
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                required
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className={label}>Password *</label>
              <PasswordInput value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
            </div>
            {needsDistrictSelect && (
              <div className="flex flex-col gap-1">
                <label className={label}>District *</label>
                <select className={input} value={form.district_id} onChange={(e) => setForm({ ...form, district_id: e.target.value })} required>
                  <option value="">Select district</option>
                  {districts.map((d) => <option key={d.district_id} value={d.district_id}>{d.district_name}</option>)}
                </select>
              </div>
            )}
            {needsBlockSelect && (
              <div className="flex flex-col gap-1">
                <label className={label}>Block *</label>
                <select className={input} value={form.block_id} onChange={(e) => setForm({ ...form, block_id: e.target.value })} required>
                  <option value="">Select block</option>
                  {blocks.map((b) => <option key={b.block_id} value={b.block_id}>{b.block_name}</option>)}
                </select>
              </div>
            )}
            {error && <div className={errorText}>{error}</div>}
            <button className={btnPrimary} disabled={saving} type="submit">{saving ? 'Creating…' : 'Create Account'}</button>
          </form>
        </Modal>
      )}

      {editing && (
        <Modal title={`Edit ${editing.name}`} onClose={() => setEditing(null)}>
          <form className="flex flex-col gap-4" onSubmit={saveEdit}>
            <div className="flex flex-col gap-1">
              <label className={label}>Email (used as username) *</label>
              <input
                className={input}
                type="email"
                value={editForm.username}
                onChange={(e) => setEditForm({ ...editForm, username: e.target.value })}
                autoFocus
                required
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className={label}>Phone Number</label>
              <input
                className={input}
                value={editForm.phone}
                inputMode="numeric"
                maxLength={10}
                placeholder="10 digits"
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
              />
            </div>
            {editError && <div className={errorText}>{editError}</div>}
            <button className={btnPrimary} disabled={saving} type="submit">
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
