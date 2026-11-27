import { useEffect, useMemo, useState } from 'react';
import { FiChevronRight, FiSearch, FiX, FiArrowLeft } from 'react-icons/fi';
import client from '../../api/client';
import {
  card, cardTitle, input, label, btnPrimary, btnSecondary, btnInline,
  helperText, errorText, badgeSuccess, badgeMuted,
} from '../../styles/ui';

const n = (v) => Number(v) || 0;
const money = (v) => n(v).toLocaleString('en-IN', { maximumFractionDigits: 2 });

// Slider positions, left to right. `value` is what gets stored:
//   1 = Yes, 0 = Default (nobody has answered), 2 = No
// Default sits in the middle so the knob starts centred and an untouched row is
// visibly undecided rather than silently reading as a No.
const POSITIONS = [
  { value: 1, label: 'Yes', tone: 'bg-emerald-600' },
  { value: 0, label: 'Default', tone: 'bg-slate-400' },
  { value: 2, label: 'No', tone: 'bg-red-600' },
];
const indexOfValue = (v) => Math.max(0, POSITIONS.findIndex((p) => p.value === n(v)));

/** Three-position slider. The knob slides; the whole track is tappable. */
function ConsentSlider({ value, onChange }) {
  const i = indexOfValue(value);
  return (
    <div className="relative h-9 w-[168px] shrink-0 select-none rounded-full bg-slate-100 p-0.5">
      {/* Knob. Positioned by index so it animates between the three stops. */}
      <div
        className={`pointer-events-none absolute top-0.5 h-8 w-[54px] rounded-full ${POSITIONS[i].tone} transition-all duration-150`}
        style={{ left: `calc(${i} * 54px + 2px)` }}
      />
      <div className="relative flex h-full">
        {POSITIONS.map((p, idx) => (
          <button
            key={p.value}
            type="button"
            aria-pressed={idx === i}
            className={`w-[54px] rounded-full text-xs font-semibold transition-colors ${
              idx === i ? 'text-white' : 'text-slate-500'
            }`}
            onClick={() => onChange(p.value)}
          >
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Loan moratorium consent, cadre-facing.
 *
 * Two ways in — search an SHG directly, or drill GP -> Village -> SHG — both
 * landing on the same member list. Only members whose latest survey is APPROVED
 * and carries an outstanding bank loan appear; the API applies that rule.
 *
 * Consent is collected for the whole SHG and submitted in one array, so a cadre
 * sets every slider then presses Submit once rather than saving row by row.
 */
export default function Moratorium() {
  const [mode, setMode] = useState('browse'); // 'browse' | 'search'
  const [gps, setGps] = useState([]);
  const [villages, setVillages] = useState([]);
  const [shgs, setShgs] = useState([]);
  const [members, setMembers] = useState([]);

  const [gp, setGp] = useState('');
  const [village, setVillage] = useState('');
  const [shg, setShg] = useState(null);

  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);

  const [consent, setConsent] = useState({}); // member_code -> 0 | 1 | 2
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');

  useEffect(() => {
    setLoading(true);
    client.get('/moratorium/gps')
      .then((r) => setGps(r.data))
      .catch(() => setError('Could not load Gram Panchayats. Please try again.'))
      .finally(() => setLoading(false));
  }, []);

  // Each selection clears everything below it.
  function pickGp(v) {
    setGp(v); setVillage(''); setShg(null); setVillages([]); setShgs([]); setMembers([]);
    if (!v) return;
    setLoading(true);
    client.get('/moratorium/villages', { params: { panchayat_id: v } })
      .then((r) => setVillages(r.data)).catch(() => setError('Could not load villages.'))
      .finally(() => setLoading(false));
  }
  function pickVillage(v) {
    setVillage(v); setShg(null); setShgs([]); setMembers([]);
    if (!v) return;
    setLoading(true);
    client.get('/moratorium/shgs', { params: { village_id: v } })
      .then((r) => setShgs(r.data)).catch(() => setError('Could not load SHGs.'))
      .finally(() => setLoading(false));
  }

  function openShg(s) {
    setShg(s); setMembers([]); setError(''); setSaved('');
    setLoading(true);
    client.get('/moratorium/members', { params: { shg_code: s.shg_code } })
      .then((r) => {
        setMembers(r.data);
        // Seed from whatever was saved before; unanswered rows start at 0.
        setConsent(Object.fromEntries(r.data.map((m) => [m.member_code, n(m.consent)])));
      })
      .catch(() => setError('Could not load members.'))
      .finally(() => setLoading(false));
  }

  async function search(e) {
    e?.preventDefault();
    const term = q.trim();
    if (term.length < 2) { setError('Enter at least 2 characters to search.'); return; }
    setError(''); setLoading(true); setResults(null);
    try {
      const r = await client.get('/moratorium/shg-search', { params: { q: term } });
      setResults(r.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Search failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  const counts = useMemo(() => {
    const c = { yes: 0, no: 0, pending: 0 };
    for (const m of members) {
      const v = n(consent[m.member_code]);
      if (v === 1) c.yes += 1; else if (v === 2) c.no += 1; else c.pending += 1;
    }
    return c;
  }, [members, consent]);

  async function submitAll() {
    setError(''); setSaved(''); setSaving(true);
    try {
      const records = members.map((m) => ({
        member_code: m.member_code,
        consent: n(consent[m.member_code]),
      }));
      const r = await client.post('/moratorium', { records });
      setSaved(`Submitted ${r.data.saved} records — ${r.data.yes} Yes, ${r.data.no} No, ${r.data.pending} Default`);
      openShgQuiet(shg);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not submit. Please try again.');
    } finally {
      setSaving(false);
    }
  }
  function openShgQuiet(s) {
    client.get('/moratorium/members', { params: { shg_code: s.shg_code } })
      .then((r) => setMembers(r.data)).catch(() => {});
  }

  // ---------------- member list + sliders ----------------
  if (shg) {
    return (
      <div>
        <button className={`${btnSecondary} ${btnInline} mb-3`} onClick={() => { setShg(null); setMembers([]); }}>
          <FiArrowLeft /> Back
        </button>

        <div className={card}>
          <div className={cardTitle}>{shg.shg_name || shg.shg_code}</div>
          <div className={helperText}>
            {shg.shg_code}
            {shg.village_name ? ` · ${shg.village_name}` : ''}
            {' · '}{members.length} member{members.length === 1 ? '' : 's'} with an outstanding bank loan
          </div>
        </div>

        {loading && <div className={helperText}>Loading…</div>}

        {!loading && members.length === 0 && (
          <div className={card}>
            <div className={helperText}>No eligible members in this SHG.</div>
          </div>
        )}

        {members.length > 0 && (
          <>
            <div className={card}>
              {members.map((m, i) => (
                <div
                  key={m.member_code}
                  className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 py-3 last:border-b-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-slate-800">
                      {i + 1}. {m.member_name}
                    </div>
                    <div className={helperText}>
                      {m.member_code} · Outstanding ₹{money(m.bank_loan_outstanding)}
                    </div>
                  </div>
                  <ConsentSlider
                    value={consent[m.member_code]}
                    onChange={(v) => setConsent((c) => ({ ...c, [m.member_code]: v }))}
                  />
                </div>
              ))}
            </div>

            <div className={card}>
              <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
                <span className={badgeSuccess}>{counts.yes} Yes</span>
                <span className={badgeMuted}>{counts.pending} Default</span>
                <span className="inline-flex items-center rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">
                  {counts.no} No
                </span>
              </div>
              {error && <div className={`${errorText} mb-2`}>{error}</div>}
              {saved && <div className="mb-2 text-sm font-semibold text-emerald-700">{saved}</div>}
              {/* Submits every row, Defaults included — the list is the record,
                  so a Default is an answer of "not yet decided", not a gap. */}
              <button className={btnPrimary} onClick={submitAll} disabled={saving}>
                {saving ? 'Submitting…' : `Final Submit (${members.length} records)`}
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  // ---------------- pick an SHG ----------------
  const shgRow = (s, extra) => (
    <button
      key={s.shg_code}
      type="button"
      className="mb-2 flex w-full items-center justify-between rounded-md border border-slate-200 px-3 py-2.5 text-left hover:bg-slate-50"
      onClick={() => openShg(s)}
    >
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-slate-800">{s.shg_name || s.shg_code}</span>
        <span className={helperText}>{s.shg_code}{extra}</span>
      </span>
      <span className="ml-2 flex shrink-0 items-center gap-2">
        <span className={badgeMuted}>{s.eligible_members} with loan</span>
        {s.answered_members > 0 && <span className={badgeSuccess}>{s.answered_members} answered</span>}
        <FiChevronRight className="text-slate-400" />
      </span>
    </button>
  );

  return (
    <div>
      <h2 className="mb-1 text-xl font-extrabold text-slate-800">Loan Moratorium</h2>
      <div className={`${helperText} mb-4`}>
        Members with an approved survey and an outstanding bank loan.
      </div>

      <div className="mb-3 flex gap-2">
        {[['browse', 'Browse GP → Village → SHG'], ['search', 'Search SHG']].map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            className={`rounded-md px-3 py-1.5 text-sm font-semibold ${
              mode === k ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
            onClick={() => { setMode(k); setError(''); }}
          >
            {lbl}
          </button>
        ))}
      </div>

      {mode === 'search' ? (
        <div className={card}>
          <form onSubmit={search} className="flex gap-2">
            <div className="relative flex-1">
              <FiSearch className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                className={`${input} pl-8`}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="SHG name or code (start of)"
              />
              {q && (
                <button type="button" aria-label="Clear search"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400"
                        onClick={() => { setQ(''); setResults(null); }}>
                  <FiX />
                </button>
              )}
            </div>
            <button className={`${btnSecondary} ${btnInline}`} type="submit">Search</button>
          </form>
          {results && (
            <div className="mt-3">
              <div className={`${helperText} mb-2`}>{results.length} SHG{results.length === 1 ? '' : 's'} found</div>
              {results.map((s) => shgRow(s, s.village_name ? ` · ${s.village_name}` : ''))}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* An empty dropdown reads as a broken page. Two conditions have to
              hold before anyone appears here, and only one of them is under the
              cadre's control, so say which is missing rather than leaving a
              blank list. */}
          {!loading && gps.length === 0 ? (
            <div className={card}>
              <div className="mb-1 font-semibold text-slate-700">No members are eligible yet</div>
              <div className={helperText}>
                A member appears here only when <b>both</b> are true:
                <ul className="ml-4 mt-1 list-disc">
                  <li>their flood survey has been <b>Approved</b> by an admin, and</li>
                  <li>the survey records an <b>outstanding bank loan</b> above ₹0.</li>
                </ul>
                <div className="mt-2">
                  Nothing in your block meets both yet. Approvals are done by the Block Admin
                  on the Validation screen.
                </div>
              </div>
            </div>
          ) : (
          <div className={card}>
            <label className={label}>Gram Panchayat *</label>
            <select className={input} value={gp} onChange={(e) => pickGp(e.target.value)}>
              <option value="">Select Gram Panchayat</option>
              {gps.map((g) => (
                <option key={g.panchayat_id} value={g.panchayat_id}>
                  {g.panchayat_name || g.panchayat_id} ({g.eligible_members})
                </option>
              ))}
            </select>

            {gp && (
              <>
                <label className={`${label} mt-3 block`}>Village *</label>
                <select className={input} value={village} onChange={(e) => pickVillage(e.target.value)}>
                  <option value="">Select Village</option>
                  {villages.map((v) => (
                    <option key={v.village_id} value={v.village_id}>
                      {v.village_name || v.village_id} ({v.eligible_members})
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
          )}

          {village && (
            <div className={card}>
              <div className={cardTitle}>Select SHG ({shgs.length})</div>
              {shgs.length === 0 && !loading && (
                <div className={helperText}>No SHGs here have eligible members.</div>
              )}
              {shgs.map((s) => shgRow(s, ''))}
            </div>
          )}
        </>
      )}

      {loading && <div className={helperText}>Loading…</div>}
      {error && <div className={errorText}>{error}</div>}
    </div>
  );
}
