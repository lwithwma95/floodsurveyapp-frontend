import { useEffect, useState } from 'react';
import { FiEye, FiEdit2, FiX, FiCheck, FiSearch } from 'react-icons/fi';
import client from '../../api/client';
import Modal from '../../components/Modal';
import {
  card,
  helperText,
  btnPrimary,
  btnDanger,
  pillActive,
  pillInactive,
  tableWrap,
  th,
  td,
  badgeSuccess,
  badgeMuted,
  badgeDanger,
  input,
  label,
  errorText,
} from '../../styles/ui';

const STATUS_TABS = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
];

const STATUS_BADGE = { pending: badgeMuted, approved: badgeSuccess, rejected: badgeDanger };
const PAGE_SIZE = 15;

// Compact variants of the shared buttons — the default btnSecondary/btnDanger
// are sized for full-width mobile forms (min-h-[48px] px-5 py-2.5), which
// looks oversized packed three-per-row inside a dense table cell.
const smallBtn = 'inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50';
const smallBtnSecondary = `${smallBtn} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`;
const smallBtnDanger = `${smallBtn} bg-red-600 text-white hover:bg-red-700`;
const smallBtnPrimary = `${smallBtn} bg-brand-600 text-white hover:bg-brand-700`;

/** "Krishi Sakhi (KS)", or just whichever half exists. */
function roleWithAcronym(name, acronym) {
  if (!name) return acronym || '';
  return acronym ? `${name} (${acronym})` : name;
}

function formatDate(v) {
  return v ? String(v).slice(0, 10) : '—';
}

export default function CadreApprovals() {
  const [status, setStatus] = useState('pending');
  const [rows, setRows] = useState([]);
  const [roles, setRoles] = useState([]);
  const [viewing, setViewing] = useState(null);
  const [editing, setEditing] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');

  function load() {
    client.get('/cadre/pending', { params: { status } }).then((r) => setRows(r.data));
  }

  useEffect(load, [status]);
  useEffect(() => {
    client.get('/cadre/roles').then((r) => setRoles(r.data));
  }, []);
  // Back to page 1 whenever the visible set changes, or a search that matches
  // three people would leave the pager sitting on page 4 of nothing.
  useEffect(() => setPage(1), [status, search]);

  /**
   * Name, mobile or designation, matched on whichever the admin typed.
   *
   * Filtered here rather than in the API: the list is one block's cadres, which
   * is already loaded in full for the pager, so a round trip per keystroke
   * would buy nothing. Digits are matched with the separators stripped, so
   * "9101" finds "91014 90081" and a number pasted from a phone still hits.
   */
  const query = search.trim().toLowerCase();
  const digits = query.replace(/\D/g, '');
  const filtered = !query
    ? rows
    : rows.filter((c) => {
      const name = String(c.name || '').toLowerCase();
      // Both forms: the column shows the acronym, so someone reading it will
      // type KS, while someone who knows the role will type Krishi Sakhi.
      const role = `${c.primary_role_name || ''} ${c.primary_role_acronym || ''}`.toLowerCase();
      const phone = String(c.phone || '').replace(/\D/g, '');
      return name.includes(query)
        || role.includes(query)
        || (digits.length > 0 && phone.includes(digits));
    });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);
  const pagedRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  async function act(id, action) {
    setBusyId(id);
    try {
      await client.put(`/cadre/${id}/${action}`);
      setViewing(null);
      load();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <h2 className="mb-4 text-xl font-extrabold text-slate-800">Cadre Approvals</h2>

      <div className="mb-4 flex gap-2">
        {STATUS_TABS.map((t) => (
          <button key={t.value} className={status === t.value ? pillActive : pillInactive} onClick={() => setStatus(t.value)}>
            {t.label}
          </button>
        ))}
      </div>

      <div className={card}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="relative w-full max-w-sm">
            <FiSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              className={`${input} pl-9`}
              placeholder="Search by name, mobile or designation…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <span className={helperText}>
            {query
              ? `${filtered.length} of ${rows.length} ${status} cadre${rows.length === 1 ? '' : 's'}`
              : `${rows.length} ${status} cadre${rows.length === 1 ? '' : 's'}`}
          </span>
        </div>

        {rows.length === 0 ? (
          <div className={helperText}>No {status} registrations.</div>
        ) : filtered.length === 0 ? (
          <div className={helperText}>
            No {status} cadre matches “{search.trim()}”.
          </div>
        ) : (
          <>
            <div className={tableWrap}>
              <table className="w-full text-sm">
                {status === 'approved' ? (
                  <>
                    <thead>
                      <tr>
                        <th className={th}>Sl.No</th>
                        <th className={th}>Cadre Name</th>
                        <th className={th}>Phone Number</th>
                        <th className={th}>Designation</th>
                        <th className={th}>Email</th>
                        <th className={th}>Date of Birth</th>
                        <th className={th}>Status</th>
                        <th className={th}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedRows.map((c, i) => (
                        <tr key={c.cadre_id} className="hover:bg-slate-50">
                          <td className={td}>{(page - 1) * PAGE_SIZE + i + 1}</td>
                          <td className={td}>{c.name}</td>
                          <td className={td}>{c.phone}</td>
                          <td className={td} title={c.primary_role_name || ''}>
                            {c.primary_role_acronym || c.primary_role_name || '—'}
                          </td>
                          <td className={td}>{c.email || '—'}</td>
                          <td className={td}>{formatDate(c.date_of_birth)}</td>
                          <td className={td}><span className={STATUS_BADGE[c.status]}>{c.status}</span></td>
                          <td className={td}>
                            <div className="flex flex-wrap gap-1.5">
                              <button className={smallBtnSecondary} onClick={() => setViewing(c)}>
                                <FiEye /> View
                              </button>
                              <button className={smallBtnSecondary} onClick={() => setEditing(c)}>
                                <FiEdit2 /> Edit
                              </button>
                              <button
                                className={smallBtnDanger}
                                disabled={busyId === c.cadre_id}
                                onClick={() => act(c.cadre_id, 'reject')}
                              >
                                <FiX /> Reject
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                ) : (
                  <>
                    <thead>
                      <tr>
                        <th className={th}>Sl.No</th>
                        <th className={th}>Name</th>
                        <th className={th}>Phone</th>
                        <th className={th}>Designation</th>
                        <th className={th}>Status</th>
                        <th className={th}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedRows.map((c, i) => (
                        <tr key={c.cadre_id} className="hover:bg-slate-50">
                          <td className={td}>{(page - 1) * PAGE_SIZE + i + 1}</td>
                          <td className={td}>{c.name}</td>
                          <td className={td}>{c.phone}</td>
                          <td className={td} title={c.primary_role_name || ''}>
                            {c.primary_role_acronym || c.primary_role_name || '—'}
                          </td>
                          <td className={td}><span className={STATUS_BADGE[c.status]}>{c.status}</span></td>
                          <td className={td}>
                            <div className="flex flex-wrap gap-1.5">
                              <button className={smallBtnSecondary} onClick={() => setViewing(c)}>
                                <FiEye /> View
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}
              </table>
            </div>

            {filtered.length > PAGE_SIZE && (
              <div className="mt-3 flex items-center justify-between">
                <button className={smallBtnSecondary} disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </button>
                <span className={helperText}>
                  Page {page} of {totalPages} ({filtered.length} total)
                </span>
                <button className={smallBtnSecondary} disabled={page === totalPages} onClick={() => setPage((p) => p + 1)}>
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {viewing && (
        <Modal title={viewing.name} onClose={() => setViewing(null)}>
          <div>
            <DetailRow label="Guardian Name" value={viewing.guardian_name} />
            <DetailRow label="Phone" value={viewing.phone} />
            <DetailRow label="Email" value={viewing.email} />
            <DetailRow label="Date of Birth" value={viewing.date_of_birth} />
            <DetailRow label="Gender" value={viewing.gender} />
            <DetailRow label="Member Code" value={viewing.member_code} />
            {/* The dialog has room for the full name, so it shows that with
                the acronym beside it rather than the abbreviation alone. */}
            <DetailRow label="Designation"
              value={roleWithAcronym(viewing.primary_role_name, viewing.primary_role_acronym)} />
            <DetailRow label="Secondary Designation"
              value={roleWithAcronym(viewing.secondary_role_name, viewing.secondary_role_acronym)} />
            <DetailRow label="CLF Code" value={viewing.clf_code} />
            <DetailRow label="VO Code" value={viewing.vo_code} />
            <DetailRow label="Registered" value={viewing.created_at} />
            {viewing.status === 'pending' && (
              <div className="mt-4 flex gap-3">
                <button className={btnDanger} disabled={busyId === viewing.cadre_id} onClick={() => act(viewing.cadre_id, 'reject')}>
                  <FiX /> Reject
                </button>
                <button className={btnPrimary} disabled={busyId === viewing.cadre_id} onClick={() => act(viewing.cadre_id, 'approve')}>
                  <FiCheck /> Approve
                </button>
              </div>
            )}
          </div>
        </Modal>
      )}

      {editing && (
        <EditCadreModal
          cadre={editing}
          roles={roles}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function DetailRow({ label: text, value }) {
  return (
    <div className="flex items-center justify-between border-b border-slate-100 py-2.5 last:border-b-0">
      <span className="text-sm font-semibold">{text}</span>
      <span>{value || '—'}</span>
    </div>
  );
}

function EditCadreModal({ cadre, roles, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: cadre.name || '',
    guardian_name: cadre.guardian_name || '',
    phone: cadre.phone || '',
    email: cadre.email || '',
    date_of_birth: (cadre.date_of_birth || '').slice(0, 10),
    gender: cadre.gender || '',
    primary_role_id: cadre.primary_role_id || '',
    secondary_role_id: cadre.secondary_role_id || '',
    member_code: cadre.member_code || '',
    clf_code: cadre.clf_code || '',
    vo_code: cadre.vo_code || '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function set(patch) {
    setForm((f) => ({ ...f, ...patch }));
  }

  async function save(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await client.put(`/cadre/${cadre.cadre_id}`, form);
      onSaved();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={`Edit ${cadre.name}`} onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={save}>
        <div className="flex flex-col gap-1">
          <label className={label}>Full Name *</label>
          <input className={input} value={form.name} onChange={(e) => set({ name: e.target.value })} required />
        </div>
        <div className="flex flex-col gap-1">
          <label className={label}>Guardian Name</label>
          <input className={input} value={form.guardian_name} onChange={(e) => set({ guardian_name: e.target.value })} />
        </div>
        <div className="flex flex-col gap-1">
          <label className={label}>Phone *</label>
          <input
            className={input}
            value={form.phone}
            inputMode="numeric"
            maxLength={10}
            onChange={(e) => set({ phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
            required
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className={label}>Email</label>
          <input className={input} type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} />
        </div>
        <div className="flex flex-col gap-1">
          <label className={label}>Date of Birth *</label>
          <input className={input} type="date" value={form.date_of_birth} onChange={(e) => set({ date_of_birth: e.target.value })} required />
        </div>
        <div className="flex flex-col gap-1">
          <label className={label}>Gender</label>
          <select className={input} value={form.gender} onChange={(e) => set({ gender: e.target.value })}>
            <option value="">Select</option>
            <option value="female">Female</option>
            <option value="male">Male</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className={label}>Primary Role *</label>
          <select
            className={input}
            value={form.primary_role_id}
            onChange={(e) => set({ primary_role_id: e.target.value, secondary_role_id: form.secondary_role_id === e.target.value ? '' : form.secondary_role_id })}
            required
          >
            <option value="">Select role</option>
            {roles.map((r) => <option key={r.role_id} value={r.role_id}>{r.role_name}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className={label}>Secondary Role</label>
          <select className={input} value={form.secondary_role_id} onChange={(e) => set({ secondary_role_id: e.target.value })}>
            <option value="">None</option>
            {roles.map((r) => (
              <option key={r.role_id} value={r.role_id} disabled={String(r.role_id) === String(form.primary_role_id)}>
                {r.role_name}
              </option>
            ))}
          </select>
        </div>
        {error && <div className={errorText}>{error}</div>}
        <button className={btnPrimary} disabled={saving} type="submit">{saving ? 'Saving…' : 'Save Changes'}</button>
      </form>
    </Modal>
  );
}
