import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiSearch, FiClipboard } from 'react-icons/fi';
import client from '../../api/client';
import {
  input,
  btnSecondary,
  btnInline,
  card,
  cardTitle,
  helperText,
  badgeSuccess,
  badgeWarning,
  badgeMuted,
  pillActive,
  pillInactive,
  tableWrap,
  th,
  td,
} from '../../styles/ui';

const PAGE_SIZE = 15;
const TABS = [
  { value: 'pending', label: 'Pending Survey Members' },
  { value: 'surveys', label: 'Survey List' },
];

// Compact pagination buttons — same trimmed-down sizing used in
// CadreApprovals.jsx for dense list footers.
const smallBtn = 'inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50';
const smallBtnSecondary = `${smallBtn} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`;

function pendingStatus(r) {
  return Number(r.survey_status) === 2
    ? { label: 'Survey Under Process', cls: badgeWarning }
    : { label: 'Not Survey Yet', cls: badgeMuted };
}

function Pagination({ page, setPage, total }) {
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (total <= PAGE_SIZE) return null;
  return (
    <div className="mt-3 flex items-center justify-between">
      <button className={smallBtnSecondary} disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
        Previous
      </button>
      <span className={helperText}>
        Page {page} of {totalPages} ({total} total)
      </span>
      <button className={smallBtnSecondary} disabled={page === totalPages} onClick={() => setPage((p) => p + 1)}>
        Next
      </button>
    </div>
  );
}

// The Affected members still needing a completed survey, scoped to the
// cadre's own block by the backend. Flat + paginated (no timestamp exists on
// members to sort "latest", so it's alphabetical) — replaces the old
// GP->Village->SHG drilldown with GP/Village/SHG shown as plain context
// columns instead of a navigation hierarchy.
function PendingMembersTab() {
  const [data, setData] = useState({ rows: [], total: 0 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    client
      .get('/records/pending-members', { params: { page, page_size: PAGE_SIZE } })
      .then((r) => setData(r.data))
      .finally(() => setLoading(false));
  }, [page]);

  if (loading) return <div className={helperText}>Loading…</div>;
  if (data.rows.length === 0) return <div className={helperText}>No pending affected members — everyone has been surveyed.</div>;

  return (
    <>
      <div className={tableWrap}>
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className={th}>Sl.No</th>
              <th className={th}>Member Name</th>
              <th className={th}>Member Code</th>
              <th className={th}>Phone Number</th>
              <th className={th}>GP</th>
              <th className={th}>Village</th>
              <th className={th}>SHG</th>
              <th className={th}>Status</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r, i) => {
              const status = pendingStatus(r);
              return (
                <tr key={r.member_code} className="hover:bg-slate-50">
                  <td className={td}>{(page - 1) * PAGE_SIZE + i + 1}</td>
                  <td className={td}>{r.member_name}</td>
                  <td className={td}>{r.member_code}</td>
                  <td className={td}>{r.phone_no || '—'}</td>
                  <td className={td}>{r.panchayat_name || '—'}</td>
                  <td className={td}>{r.village_name || '—'}</td>
                  <td className={td}>{r.shg_name || '—'}</td>
                  <td className={td}><span className={status.cls}>{status.label}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pagination page={page} setPage={setPage} total={data.total} />
    </>
  );
}

// Every survey the cadre has submitted, latest first (surveys already carries
// created_at/survey_date, so /api/surveys' ORDER BY survey_id DESC is a real
// "latest" sort, unlike the pending list above).
function SurveyListTab() {
  const [data, setData] = useState({ rows: [], total: 0 });
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);
  const navigate = useNavigate();

  useEffect(() => {
    client
      .get('/surveys', { params: { search: appliedSearch || undefined, page, page_size: PAGE_SIZE } })
      .then((r) => setData(r.data));
  }, [page, appliedSearch]);

  function runSearch() {
    setPage(1);
    setAppliedSearch(search);
  }

  return (
    <>
      <div className="mb-3 flex gap-2">
        <input
          className={input}
          placeholder="Search by member, SHG, or phone"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && runSearch()}
        />
        <button className={`${btnSecondary} ${btnInline}`} onClick={runSearch}>
          <FiSearch />
        </button>
      </div>

      {data.rows.length === 0 && <div className={helperText}>No surveys submitted yet. Tap "New Survey" to get started.</div>}

      <div className="flex flex-col gap-2">
        {data.rows.map((s) => (
          <div
            key={s.survey_id}
            className="cursor-pointer rounded-lg border border-slate-200 bg-white p-3 hover:border-brand-400"
            onClick={() => navigate(`/survey/${s.survey_id}/view`)}
          >
            <div className="font-bold">{s.member_name}</div>
            <div className={`${helperText} mt-1 flex flex-wrap items-center gap-2`}>
              {s.shg_name} · {s.survey_date}
              {Number(s.survey_status) === 1 && <span className={badgeSuccess}>Survey Completed</span>}
              {Number(s.survey_status) === 2 && <span className={badgeWarning}>Survey Under Process</span>}
            </div>
          </div>
        ))}
      </div>
      <Pagination page={page} setPage={setPage} total={data.total} />
    </>
  );
}

export default function MySurveys() {
  const [tab, setTab] = useState('pending');

  return (
    <div>
      <div className={card}>
        <div className={cardTitle}><FiClipboard /> My Surveys</div>
        <div className="mb-3 flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button key={t.value} className={tab === t.value ? pillActive : pillInactive} onClick={() => setTab(t.value)}>
              {t.label}
            </button>
          ))}
        </div>
        {tab === 'pending' ? <PendingMembersTab /> : <SurveyListTab />}
      </div>
    </div>
  );
}
