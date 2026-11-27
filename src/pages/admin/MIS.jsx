import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FiPlus, FiEdit2, FiSearch, FiChevronRight } from 'react-icons/fi';
import client from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import Modal from '../../components/Modal';
import {
  input, label, card, cardTitle, helperText, errorText,
  btnPrimary, btnInline, btnCompact, tableWrap, th, td,
} from '../../styles/ui';

/**
 * MIS — geography drilldown: District > Block > GP > Village > SHG > Member.
 *
 * The URL carries the whole path as ids, matching the spec's
 * /mis/4008/40047/400299/4002738/04000366234. Level is derived from WHICH ids
 * are present rather than from how many URL segments there are, because the
 * starting level differs by role: a District Admin's landing page is the block
 * list, so their district id comes from their token rather than the URL. Once
 * those two sources are merged the level falls out of the same expression for
 * everyone, and a shared childPath() keeps deep links well-formed regardless of
 * where the user started.
 */

const DESIGNATIONS = ['Member', 'President', 'Secretary', 'Treasurer'];

// [key, label] for each level's own name column. The two count columns are
// identical everywhere they appear, so only the name column varies.
const LEVELS = {
  districts: {
    title: 'Districts', nameKey: 'district_name', nameLabel: 'District Name',
    idKey: 'district_id', counts: true,
  },
  blocks: {
    title: 'Blocks', nameKey: 'block_name', nameLabel: 'Block Name',
    idKey: 'block_id', counts: true, addLabel: 'Add Block', editLabel: 'Block',
  },
  panchayats: {
    title: 'Gram Panchayats', nameKey: 'panchayat_name', nameLabel: 'GP Name',
    idKey: 'panchayat_id', counts: true, addLabel: 'Add GP', editLabel: 'GP',
  },
  villages: {
    title: 'Villages', nameKey: 'village_name', nameLabel: 'Village Name',
    idKey: 'village_id', counts: true, addLabel: 'Add Village', editLabel: 'Village',
  },
  shgs: {
    title: 'SHGs', nameKey: 'shg_name', nameLabel: 'SHG Name',
    idKey: 'shg_code', counts: 'members', addLabel: 'Add SHG', editLabel: 'SHG',
  },
  members: {
    title: 'Members', nameKey: 'member_name', nameLabel: 'Member Name',
    idKey: 'member_code', addLabel: 'Add Member', editLabel: 'Member',
  },
};

/** DATE columns arrive as YYYY-MM-DD (pool runs with dateStrings). */
function displayDate(v) {
  if (!v) return '';
  const [y, m, d] = String(v).slice(0, 10).split('-');
  return y && m && d ? `${d}-${m}-${y}` : String(v);
}

export default function MIS() {
  const { user } = useAuth();
  const params = useParams();
  const navigate = useNavigate();

  // URL first, then the caller's own scope. A District Admin has no district
  // segment in the URL at their landing level but is still firmly inside one.
  const districtId = params.districtId || (user.role !== 'state_admin' ? user.district_id : undefined);
  const blockId = params.blockId || (user.role === 'block_admin' ? user.block_id : undefined);
  const gpId = params.gpId;
  const villageId = params.villageId;
  const shgId = params.shgId;

  const level = shgId ? 'members'
    : villageId ? 'shgs'
    : gpId ? 'villages'
    : blockId ? 'panchayats'
    : districtId ? 'blocks'
    : 'districts';
  const cfg = LEVELS[level];

  const [rows, setRows] = useState([]);
  const [names, setNames] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null); // null | {} (add) | row (edit)

  // The ids that identify the current path, in order. Also the basis for every
  // child link, so a District Admin clicking from /mis still produces a full
  // /mis/<district>/<block> URL that deep-links correctly.
  const pathIds = [districtId, blockId, gpId, villageId, shgId].filter(Boolean);
  const childPath = (id) => `/mis/${[...pathIds, id].join('/')}`;
  const upToPath = (n) => (n === 0 ? '/mis' : `/mis/${pathIds.slice(0, n).join('/')}`);

  const query = useMemo(() => {
    if (level === 'blocks') return { district_id: districtId };
    if (level === 'panchayats') return { block_id: blockId };
    if (level === 'villages') return { panchayat_id: gpId };
    if (level === 'shgs') return { village_id: villageId };
    if (level === 'members') return { shg_code: shgId };
    return {};
  }, [level, districtId, blockId, gpId, villageId, shgId]);

  // Cached like every other GET. This used to opt out with cache:false for fear
  // of the Add/Edit modals re-reading a stale list, but that cannot happen: the
  // response interceptor flushes the whole cache on any write, and the modal
  // awaits its POST/PUT before calling load(), so the flush has already
  // happened by the time this runs. Opting out meant every drill-down step and
  // every back-navigation re-queried counts over the 3.86M-row members table.
  const load = useCallback(() => {
    setLoading(true);
    setError('');
    client
      .get(`/mis/${level}`, { params: query })
      .then((r) => setRows(r.data))
      .catch((err) => setError(err.response?.data?.error || 'Could not load this list.'))
      .finally(() => setLoading(false));
  }, [level, query]);

  useEffect(() => {
    load();
    setSearch('');
    // One call resolves every name in the trail; the URL carries only ids.
    const bc = {};
    if (districtId) bc.district_id = districtId;
    if (blockId) bc.block_id = blockId;
    if (gpId) bc.panchayat_id = gpId;
    if (villageId) bc.village_id = villageId;
    if (shgId) bc.shg_code = shgId;
    if (Object.keys(bc).length === 0) return setNames({});
    client.get('/mis/breadcrumb', { params: bc }).then((r) => setNames(r.data)).catch(() => setNames({}));
  }, [load, districtId, blockId, gpId, villageId, shgId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      String(r[cfg.nameKey] || '').toLowerCase().includes(q) ||
      String(r[cfg.idKey] || '').toLowerCase().includes(q)
    );
  }, [rows, search, cfg]);

  // "Add Block" is State Admin only; every other level's Add is open to any
  // admin who can already see that level, since scope is enforced server-side.
  // Adding geography or membership is State Admin only, at every level —
  // District and Block Admins browse and correct existing rows but do not
  // create new ones. Districts have no Add at all. The matching requireRole on
  // each POST in mis.routes.js is the actual enforcement; this only decides
  // what the UI offers. Edit is deliberately left available to all admins.
  const canAdd = level !== 'districts' && user.role === 'state_admin';

  // The root crumb names whatever that role's landing level actually is — a
  // District Admin starts on their block list, not on a list of districts, so
  // "All Districts" would be both wrong and unreachable for them. Without this
  // they had no way back to their own root except the sidebar link.
  const rootCrumb = { state_admin: 'All Districts', district_admin: 'All Blocks' }[user.role] || 'All GPs';

  const crumbs = [
    { label: rootCrumb, to: '/mis', show: true },
    // Only a State Admin has a district list above this; for everyone else the
    // district is their whole world and the root crumb already covers it.
    { label: names.district_name, to: upToPath(1), show: !!districtId && user.role === 'state_admin' },
    { label: names.block_name, to: upToPath(2), show: !!blockId },
    { label: names.panchayat_name, to: upToPath(3), show: !!gpId },
    { label: names.village_name, to: upToPath(4), show: !!villageId },
    { label: names.shg_name, to: upToPath(5), show: !!shgId },
  ].filter((c) => c.show);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-slate-800">MIS — {cfg.title}</h2>
          {crumbs.length > 0 && (
            <div className="mt-1 flex flex-wrap items-center gap-1 text-sm text-slate-500">
              {crumbs.map((c, i) => (
                <span key={c.to} className="flex items-center gap-1">
                  {i > 0 && <FiChevronRight className="text-slate-300" />}
                  {i === crumbs.length - 1 ? (
                    <span className="font-semibold text-slate-700">{c.label || '…'}</span>
                  ) : (
                    <button type="button" className="hover:text-brand-600 hover:underline" onClick={() => navigate(c.to)}>
                      {c.label || '…'}
                    </button>
                  )}
                </span>
              ))}
            </div>
          )}
        </div>
        {canAdd && (
          <button
            className="inline-flex items-center gap-1.5 rounded-md bg-brand-600 px-3 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
            onClick={() => setEditing({})}
          >
            <FiPlus /> {cfg.addLabel}
          </button>
        )}
      </div>

      <div className={card}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className={cardTitle}>{cfg.title} ({filtered.length})</div>
          <div className="relative">
            <FiSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              className={`${input} min-h-0 py-1.5 pl-9 text-sm`}
              placeholder={`Search ${cfg.nameLabel}…`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {error && <div className={`${errorText} mb-2`}>{error}</div>}
        {loading ? (
          <div className={helperText}>Loading…</div>
        ) : filtered.length === 0 ? (
          <div className={helperText}>Nothing to show here yet.</div>
        ) : (
          <div className={tableWrap}>
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className={th}>Sl.No.</th>
                  <th className={th}>{cfg.nameLabel}</th>
                  {level === 'members' ? (
                    <>
                      <th className={th}>Guardian Name</th>
                      <th className={th}>Designation</th>
                      <th className={th}>Date of Birth</th>
                      <th className={th}>Mobile No</th>
                    </>
                  ) : (
                    <>
                      {cfg.counts === true && <th className={th}>Total No of SHG</th>}
                      <th className={th}>Total No. of Members</th>
                    </>
                  )}
                  {cfg.editLabel && <th className={th}>Action</th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map((r, i) => (
                  <tr key={r[cfg.idKey]} className="hover:bg-slate-50">
                    <td className={td}>{i + 1}</td>
                    <td className={td}>
                      {level === 'members' ? (
                        <span className="font-medium">{r.member_name}</span>
                      ) : (
                        <button
                          type="button"
                          className="cursor-pointer font-semibold text-brand-600 hover:underline"
                          onClick={() => navigate(childPath(r[cfg.idKey]))}
                        >
                          {r[cfg.nameKey] || r[cfg.idKey]}
                        </button>
                      )}
                    </td>
                    {level === 'members' ? (
                      <>
                        <td className={td}>{r.guardian_name || '—'}</td>
                        <td className={td}>{r.designation || '—'}</td>
                        <td className={td}>{displayDate(r.dob) || '—'}</td>
                        <td className={td}>{r.phone_no || '—'}</td>
                      </>
                    ) : (
                      <>
                        {cfg.counts === true && <td className={td}>{Number(r.shg_count).toLocaleString('en-IN')}</td>}
                        <td className={td}>{Number(r.member_count).toLocaleString('en-IN')}</td>
                      </>
                    )}
                    {cfg.editLabel && (
                      <td className={td}>
                        <button className={btnCompact} onClick={() => setEditing(r)}>
                          <FiEdit2 /> Edit
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <RowForm
          level={level}
          cfg={cfg}
          row={editing}
          parentIds={{ districtId, blockId, gpId, villageId, shgId }}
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

/* ---------------------------------------------------------------- */

/**
 * One modal for both Add and Edit at every level — `row` empty means Add.
 *
 * Only the code field differs between the two: a code identifies the row
 * everywhere else in the system, so Edit shows it read-only rather than letting
 * a rename silently orphan the members hanging off it.
 */
function RowForm({ level, cfg, row, parentIds, onClose, onSaved }) {
  const isEdit = Boolean(row && row[cfg.idKey]);
  const [form, setForm] = useState(() => ({
    code: row?.[cfg.idKey] || '',
    name: row?.[cfg.nameKey] || '',
    formation_date: row?.formation_date ? String(row.formation_date).slice(0, 10) : '',
    guardian_name: row?.guardian_name || '',
    dob: row?.dob ? String(row.dob).slice(0, 10) : '',
    designation: row?.designation || '',
    phone_no: row?.phone_no || '',
    account_no: row?.account_no || '',
    bank_name: row?.bank_name || '',
    ifsc: row?.ifsc || '',
    branch: row?.branch || '',
  }));
  // Bank list for the dropdown. Only fetched for the member form — the other
  // levels have no bank fields.
  const [banks, setBanks] = useState([]);
  useEffect(() => {
    if (level !== 'members') return;
    client.get('/lookups/banks').then((r) => setBanks(r.data)).catch(() => setBanks([]));
  }, [level]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const CODE_LABEL = {
    blocks: 'Block Code', panchayats: 'GP Code', villages: 'Village Code',
    shgs: 'SHG Code', members: 'Member Code',
  }[level];

  async function submit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      // Parent ids ride along from the URL; the server re-derives the rest of
      // the geography from whichever parent row they name.
      const payload = {
        blocks: { block_id: form.code, block_name: form.name, district_id: parentIds.districtId },
        panchayats: { panchayat_id: form.code, panchayat_name: form.name, block_id: parentIds.blockId },
        villages: { village_id: form.code, village_name: form.name, panchayat_id: parentIds.gpId },
        shgs: {
          shg_code: form.code, shg_name: form.name,
          village_id: parentIds.villageId, formation_date: form.formation_date,
        },
        members: {
          member_code: form.code, member_name: form.name, shg_code: parentIds.shgId,
          guardian_name: form.guardian_name, dob: form.dob, designation: form.designation,
          phone_no: form.phone_no, account_no: form.account_no,
          bank_name: form.bank_name, ifsc: form.ifsc, branch: form.branch,
        },
      }[level];

      if (isEdit) await client.put(`/mis/${level}/${encodeURIComponent(row[cfg.idKey])}`, payload);
      else await client.post(`/mis/${level}`, payload);
      onSaved();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={`${isEdit ? 'Edit' : 'Add'} ${cfg.editLabel}`} onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <div className="flex flex-col gap-1">
          <label className={label}>{CODE_LABEL} *</label>
          <input className={input} value={form.code} onChange={set('code')} disabled={isEdit} required autoFocus={!isEdit} />
          {isEdit && <div className={helperText}>The code cannot be changed once created.</div>}
        </div>

        <div className="flex flex-col gap-1">
          <label className={label}>{cfg.nameLabel} *</label>
          <input className={input} value={form.name} onChange={set('name')} required autoFocus={isEdit} />
        </div>

        {level === 'shgs' && (
          <div className="flex flex-col gap-1">
            <label className={label}>Date of Formation</label>
            <input className={input} type="date" value={form.formation_date} onChange={set('formation_date')} />
          </div>
        )}

        {level === 'members' && (
          <>
            <div className="flex flex-col gap-1">
              <label className={label}>Guardian Name</label>
              <input className={input} value={form.guardian_name} onChange={set('guardian_name')} />
            </div>
            <div className="flex flex-col gap-1">
              <label className={label}>Date of Birth</label>
              <input className={input} type="date" value={form.dob} onChange={set('dob')} />
            </div>
            <div className="flex flex-col gap-1">
              <label className={label}>Designation</label>
              <select className={input} value={form.designation} onChange={set('designation')}>
                <option value="">Select designation</option>
                {DESIGNATIONS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className={label}>Mobile No</label>
              <input
                className={input}
                value={form.phone_no}
                inputMode="numeric"
                maxLength={10}
                onChange={(e) => setForm({ ...form, phone_no: e.target.value.replace(/\D/g, '').slice(0, 10) })}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className={label}>Bank Name</label>
              <select className={input} value={form.bank_name} onChange={set('bank_name')}>
                <option value="">Select bank</option>
                {/* A member imported earlier may carry a bank that is not in
                    the banks table; keep it selectable so opening Edit and
                    saving does not silently blank it. */}
                {form.bank_name && !banks.some((b) => b.bank_name === form.bank_name) && (
                  <option value={form.bank_name}>{form.bank_name}</option>
                )}
                {banks.map((b) => (
                  <option key={b.bank_id} value={b.bank_name}>{b.bank_name}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className={label}>Bank Account Number</label>
              <input
                className={input}
                value={form.account_no}
                inputMode="numeric"
                onChange={(e) => setForm({ ...form, account_no: e.target.value.replace(/\s/g, '') })}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className={label}>IFSC Code</label>
              <input
                className={input}
                value={form.ifsc}
                maxLength={11}
                placeholder="e.g. SBIN0001234"
                onChange={(e) =>
                  setForm({ ...form, ifsc: e.target.value.toUpperCase().replace(/\s/g, '') })
                }
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className={label}>Branch</label>
              <input className={input} value={form.branch} onChange={set('branch')} />
            </div>
          </>
        )}

        {error && <div className={errorText}>{error}</div>}
        <button className={btnPrimary} type="submit" disabled={saving}>
          {saving ? 'Saving…' : isEdit ? 'Save Changes' : `Add ${cfg.editLabel}`}
        </button>
      </form>
    </Modal>
  );
}
