import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FiTool, FiEye, FiSearch, FiDownload } from 'react-icons/fi';
import client from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import Modal from '../../components/Modal';
import { downloadCsv } from '../../utils/csv';
import {
  input,
  label,
  card,
  cardTitle,
  helperText,
  btnSecondary,
  btnInline,
  btnCompact,
  tableWrap,
  th,
  td,
  pillActive,
  pillInactive,
  badgeSuccess,
  badgeWarning,
  badgeMuted,
} from '../../styles/ui';

// Restoration plans, admin-facing and read-only.
//
// Built as the same drilldown as /records — District > Block > GP > Village >
// SHG > Member, one level per screen, with the URL carrying the whole path —
// rather than as its own idiom. An admin already knows how to move around
// /records, and the URL being the single source of truth is what makes the
// breadcrumb, the browser Back button and a page refresh all work without any
// extra state.
//
// Each role starts at its own level: State on district, District on block,
// Block on GP. The API forces that scope from the token regardless of what the
// URL asks for, so what is drawn here decides convenience, never access.

const PARAM_TO_QUERY = {
  districtId: 'district_id',
  blockId: 'block_id',
  gpId: 'panchayat_id',
  villageId: 'village_id',
  shgId: 'shg_code',
};

const LEVEL_LABEL = {
  district: 'District',
  block: 'Block',
  gp: 'Gram Panchayat',
  village: 'Village',
  shg: 'SHG',
  member: 'Member',
};

// The five levels that carry the aggregate. Below them is the member list,
// where one row is one person and these counts have no meaning.
const AGG_LEVELS = ['district', 'block', 'gp', 'village', 'shg'];

/**
 * The four columns, shared by the on-screen table and the Excel export so the
 * two cannot drift apart.
 *
 * They read left to right as a funnel — everyone, then the flood-affected, then
 * those whose survey is approved (the pool ELIGIBLE for a plan), then those who
 * actually have one. The gap between the last two is the outstanding work, and
 * it is visible without opening anything.
 */
const AGG_COLUMNS = [
  { header: 'Total Members', key: 'total_members' },
  { header: 'Affected Members', key: 'affected_members' },
  { header: 'Survey Approved', key: 'survey_approved' },
  { header: 'Restoration Count', key: 'restoration_count' },
];

// SUM() comes back from mysql2 as a string and COUNT() as a number, so every
// cell goes through Number() — otherwise the footer concatenates instead of
// adding.
const aggTotals = (rows) =>
  AGG_COLUMNS.map((c) => rows.reduce((a, r) => a + Number(r[c.key] || 0), 0));

const num = (v) => Number(v || 0).toLocaleString('en-IN');
const linkCell = 'cursor-pointer font-semibold text-brand-600 hover:underline';

const money = (v) =>
  v === null || v === undefined || v === ''
    ? '—'
    : `₹${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** A stored NULL means the question was not applicable — say so, don't show 0. */
const plain = (v) => (v === null || v === undefined || v === '' ? '—' : String(v));

const date = (v) => (v ? String(v).slice(0, 10) : '—');

/**
 * Which of the three states a member is in.
 *
 * "Survey Not Approved" is a state in its own right rather than an absence: it
 * is the reason no plan exists, and hiding those members would make an
 * incomplete SHG look finished.
 */
function planState(r) {
  if (r.restoration_id) return { text: 'Planned', cls: badgeSuccess };
  if (Number(r.survey_validated) === 1) return { text: 'Not Planned', cls: badgeWarning };
  return { text: 'Survey Not Approved', cls: badgeMuted };
}

/**
 * The export's columns as [header, key], in the order the server returns them.
 *
 * The keys must match server/src/config/restorationExport.js exactly — e2e67
 * asserts both directions, so a column added on one side without the other
 * fails a test rather than shipping an unlabelled or missing column.
 */
const EXPORT_COLUMNS = [
  ['District', 'district_name'],
  ['Block', 'block_name'],
  ['Gram Panchayat', 'panchayat_name'],
  ['Village', 'village_name'],
  ['SHG Code', 'shg_code'],
  ['SHG Name', 'shg_name'],
  ['Member Code', 'member_code'],
  ['Member Name', 'member_name'],
  ['Guardian Name', 'guardian_name'],
  ['Phone', 'phone_no'],
  ['Primary Occupation', 'primary_occupation'],
  ['Total Landholding (Bigha)', 'total_landholding_bigha'],
  ['Cultivable Land (Bigha)', 'cultivable_land_bigha'],
  ['Land Damage Type', 'land_damage_type'],
  ['Seed Stock Available', 'seed_stock_available'],
  ['Estimated Agri Loss (INR)', 'estimated_agri_loss'],
  ['Proposed Rabi Crop 1', 'proposed_rabi_crop_1'],
  ['Proposed Rabi Crop 1 - Qty (Kg)', 'proposed_rabi_crop_1_qty_kg'],
  ['Proposed Rabi Crop 2', 'proposed_rabi_crop_2'],
  ['Proposed Rabi Crop 2 - Qty (Kg)', 'proposed_rabi_crop_2_qty_kg'],
  ['Proposed Rabi Crop 3', 'proposed_rabi_crop_3'],
  ['Proposed Rabi Crop 3 - Qty (Kg)', 'proposed_rabi_crop_3_qty_kg'],
  ['Proposed Rabi Crop 4', 'proposed_rabi_crop_4'],
  ['Proposed Rabi Crop 4 - Qty (Kg)', 'proposed_rabi_crop_4_qty_kg'],
  ['Proposed Rabi Crop 5', 'proposed_rabi_crop_5'],
  ['Proposed Rabi Crop 5 - Qty (Kg)', 'proposed_rabi_crop_5_qty_kg'],
  ['Proposed Rabi Crops (Combined)', 'proposed_rabi_crop'],
  ['Proposed Rabi Area (Bigha)', 'proposed_rabi_area_bigha'],
  ['Shed/Shelter Damage', 'shed_shelter_damage'],
  ['Shed Repair Cost Est. (INR)', 'shed_repair_cost'],
  ['Pond Damage Type', 'pond_damage_type'],
  ['Pond Repair Cost Est. (INR)', 'pond_repair_cost'],
  ['Restocking Unit - Fishery', 'fishery_restocking_unit'],
  ['Restocking Quantity - Fishery', 'fishery_restocking_qty'],
  ['Planned By', 'planned_by_name'],
  ['Planned On', 'created_at'],
  ['Last Updated', 'updated_at'],
];

// Dates export as YYYY-MM-DD; money goes out as a plain number so Excel treats
// the cell as numeric — the currency lives in the column header instead, the
// same convention the survey export uses.
const DATE_KEYS = new Set(['created_at', 'updated_at']);
const exportCell = (key, v) => {
  if (v === null || v === undefined) return '';
  return DATE_KEYS.has(key) ? String(v).slice(0, 10) : v;
};

export default function RestorationRecords() {
  const { user } = useAuth();
  const params = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [viewing, setViewing] = useState(null);

  const urlSegments = [params.districtId, params.blockId, params.gpId, params.villageId, params.shgId].filter(Boolean);

  useEffect(() => {
    // `stale` guards against an out-of-order response. The district and block
    // aggregates take seconds, so clicking down two levels quickly leaves the
    // slower request from the level above still in flight — and when it landed
    // it both overwrote the newer rows AND, through the URL sync below, threw
    // the page back to the level it belonged to. Dropping a response whose
    // request is no longer the current one is the whole fix; without it the
    // drilldown appeared to randomly bounce back to the district list.
    let stale = false;
    setLoading(true);
    setError('');
    setSearch('');
    const query = {};
    for (const [paramKey, queryKey] of Object.entries(PARAM_TO_QUERY)) {
      if (params[paramKey]) query[queryKey] = params[paramKey];
    }
    client
      .get('/restoration-records/browse', { params: query })
      .then((r) => {
        if (stale) return;
        setData(r.data);
        // Sync the URL to the server-resolved scope — a district or block
        // admin's own geography is forced server-side even when the URL did not
        // name it yet, so the address bar should show where you actually are.
        const resolved = r.data.breadcrumb.map((b) => b.id);
        if (resolved.join('/') !== urlSegments.join('/')) {
          navigate('/restoration-plans/' + resolved.join('/'), { replace: true });
        }
      })
      .catch((err) => {
        if (stale) return;
        // Clear the stale rows rather than leaving the previous level on screen:
        // otherwise a failed drilldown looks like the click was ignored, and
        // clicking again appends the id a second time and builds a bogus URL.
        setData(null);
        setError(err.response?.data?.error || 'Could not load restoration records for this level. Please try again.');
      })
      .finally(() => {
        if (!stale) setLoading(false);
      });
    return () => {
      stale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.districtId, params.blockId, params.gpId, params.villageId, params.shgId]);

  function drillInto(row) {
    navigate('/restoration-plans/' + [...urlSegments, row.id].join('/'));
  }

  function jumpTo(index) {
    if (index < 0) {
      navigate('/restoration-plans');
      return;
    }
    const ids = data.breadcrumb.slice(0, index + 1).map((b) => b.id);
    navigate('/restoration-plans/' + ids.join('/'));
  }

  /**
   * Every plan the caller is allowed to see.
   *
   * Scope is the server's decision, taken from the role — this is the same
   * button for all three, and there is no parameter here that could widen it.
   */
  async function downloadFullDetails() {
    setDownloading(true);
    setError('');
    try {
      // Bypass the response cache: an explicit export must reflect the database
      // now, not up to a few minutes ago.
      const r = await client.get('/restoration-records/full-export', { cache: false });
      const rows = r.data.rows || [];
      if (rows.length === 0) {
        window.alert('No restoration plans have been saved in your scope yet.');
        return;
      }
      // The server names its own scope — an admin's token has ids but no names.
      downloadCsv(
        `${(r.data.scope_name || 'restoration').replace(/[^\w-]+/g, '_')}_restoration_full_details.csv`,
        ['Sl.No', ...EXPORT_COLUMNS.map(([h]) => h)],
        rows.map((row, i) => [i + 1, ...EXPORT_COLUMNS.map(([, k]) => exportCell(k, row[k]))])
      );
    } catch (err) {
      setError(err.response?.data?.error || 'Could not download the restoration details. Please try again.');
    } finally {
      setDownloading(false);
    }
  }

  const scopeCaption =
    user.role === 'state_admin'
      ? 'Every restoration plan in the state.'
      : user.role === 'block_admin'
        ? 'Every restoration plan in your block.'
        : 'Every restoration plan in your district.';

  // Heading and jump-to selector, drawn in every state including loading. The
  // district and block aggregates take seconds, and hiding the chrome behind
  // `loading` makes the page flash empty on every navigation — precisely when
  // someone wants to pick the next level. It reads only the URL, so it is valid
  // before the data lands.
  const chrome = (
    <>
      <h2 className="mb-4 text-xl font-extrabold text-slate-800">Restoration Plans</h2>
      <LevelPicker params={params} navigate={navigate} role={user.role} />
    </>
  );

  if (loading || (!error && !data)) {
    return (
      <div>
        {chrome}
        <div className={card}>
          <div className={helperText}>Loading…</div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        {chrome}
        <div className={card}>
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>
          <button className={`${btnSecondary} ${btnInline} mt-3`} onClick={() => navigate('/restoration-plans')}>
            Back to start
          </button>
        </div>
      </div>
    );
  }

  const scopeName = data.breadcrumb.length ? data.breadcrumb[data.breadcrumb.length - 1].label : 'State';
  const filteredRows = search.trim()
    ? data.rows.filter((r) => String(r.label).toLowerCase().includes(search.trim().toLowerCase()))
    : data.rows;

  /** The level currently on screen, as a spreadsheet. */
  function exportCurrentLevel() {
    if (data.level === 'member') {
      downloadCsv(
        `${scopeName}_restoration_members.csv`,
        ['Sl.No', 'Member Name', 'Phone', 'Status'],
        filteredRows.map((r, i) => [i + 1, r.label, r.phone_no || '', planState(r).text])
      );
      return;
    }
    const totals = aggTotals(filteredRows);
    downloadCsv(
      `${scopeName}_${LEVEL_LABEL[data.level]}_restoration_progress.csv`,
      ['Sl.No', `${LEVEL_LABEL[data.level]} Name`, ...AGG_COLUMNS.map((c) => c.header)],
      [
        ...filteredRows.map((r, i) => [i + 1, r.label, ...AGG_COLUMNS.map((c) => Number(r[c.key] || 0))]),
        // Grand Total closes the sheet, matching the on-screen footer. Sl.No is
        // left blank so it reads as a summary line, not another entity.
        ['', 'Grand Total', ...totals],
      ]
    );
  }

  return (
    <div>
      {chrome}

      <div className={card}>
        <div className="mb-3 flex flex-wrap gap-2">
          <button className={data.breadcrumb.length === 0 ? pillActive : pillInactive} onClick={() => jumpTo(-1)}>
            Home
          </button>
          {data.breadcrumb.map((b, i) => (
            <button key={i} className={i === data.breadcrumb.length - 1 ? pillActive : pillInactive} onClick={() => jumpTo(i)}>
              {b.label}
            </button>
          ))}
        </div>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="relative max-w-sm flex-1">
            <FiSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              className={`${input} pl-9`}
              placeholder={`Search ${LEVEL_LABEL[data.level] || 'rows'}…`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {filteredRows.length > 0 && (
              <button type="button" className={`${btnSecondary} ${btnInline}`} onClick={exportCurrentLevel}>
                <FiDownload /> Export to Excel
              </button>
            )}
            <button
              type="button"
              className={`${btnSecondary} ${btnInline}`}
              onClick={downloadFullDetails}
              disabled={downloading}
            >
              <FiDownload /> {downloading ? 'Preparing…' : 'Download Full Details'}
            </button>
          </div>
        </div>
        <div className={`${helperText} mb-3`}>
          {scopeCaption} One row per household, every field of the plan. No row limit.
        </div>

        {AGG_LEVELS.includes(data.level) && (
          <AggregateRows rows={filteredRows} levelLabel={LEVEL_LABEL[data.level]} onSelect={drillInto} />
        )}
        {data.level === 'member' && <MemberRows rows={filteredRows} onView={setViewing} />}
      </div>

      {viewing && (
        <PlanDialog memberCode={viewing.id} memberName={viewing.label} onClose={() => setViewing(null)} />
      )}
    </div>
  );
}

/**
 * The aggregate table: one row per district / block / GP / village / SHG, with
 * the four progress columns and a Grand Total.
 */
function AggregateRows({ rows, levelLabel, onSelect }) {
  if (rows.length === 0) return <div className={helperText}>No {levelLabel.toLowerCase()}s found.</div>;
  return (
    <div className={tableWrap}>
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th className={th}>Sl.No</th>
            <th className={th}>{levelLabel} Name</th>
            {AGG_COLUMNS.map((c) => (
              <th key={c.key} className={`${th} whitespace-nowrap`}>{c.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id} className="hover:bg-slate-50">
              <td className={td}>{i + 1}</td>
              <td className={`${td} ${linkCell} whitespace-nowrap`} onClick={() => onSelect(r)}>{r.label}</td>
              {AGG_COLUMNS.map((c) => (
                <td key={c.key} className={`${td} whitespace-nowrap`}>{num(r[c.key])}</td>
              ))}
            </tr>
          ))}
        </tbody>
        {/* Totals the rows actually on screen, so the search filter narrows the
            total too rather than silently disagreeing with what is listed. The
            Excel export runs the same aggTotals() over the same rows. */}
        <tfoot>
          <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold">
            <td className={`${td} whitespace-nowrap`} colSpan={2}>Grand Total</td>
            {aggTotals(rows).map((total, i) => (
              <td key={AGG_COLUMNS[i].key} className={`${td} whitespace-nowrap`}>{total.toLocaleString('en-IN')}</td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/**
 * Member level: one row per person, so the aggregates above have no meaning
 * here. This is the state of each household's plan instead.
 */
function MemberRows({ rows, onView }) {
  if (rows.length === 0) return <div className={helperText}>No flood-affected members in this SHG.</div>;
  return (
    <div className={tableWrap}>
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th className={th}>Sl.No</th>
            <th className={th}>Member Name</th>
            <th className={th}>Phone</th>
            <th className={th}>Status</th>
            <th className={th}>Action</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const state = planState(r);
            return (
              <tr key={r.id} className="hover:bg-slate-50">
                <td className={td}>{i + 1}</td>
                {/* The name opens the plan for a household that has one. For one
                    that does not there is nothing behind it, so it stays plain
                    text rather than a link that goes nowhere. */}
                <td
                  className={`${td} ${r.restoration_id ? linkCell : ''} whitespace-nowrap`}
                  onClick={() => r.restoration_id && onView(r)}
                >
                  {r.label}
                </td>
                <td className={td}>{r.phone_no || '—'}</td>
                <td className={td}><span className={state.cls}>{state.text}</span></td>
                <td className={td}>
                  <button type="button" className={btnCompact} disabled={!r.restoration_id} onClick={() => onView(r)}>
                    <FiEye /> View
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Cascading District -> Block -> GP -> Village -> SHG selector that drives the
 * same drilldown the table rows do.
 *
 * Clicking a row is usually quicker; this exists for the case the row list does
 * not serve — jumping straight to a known GP or SHG in a block with hundreds of
 * them, without paging down to find it.
 *
 * It holds no state beyond the fetched option lists: the URL is the single
 * source of truth, so selecting a value navigates and the selects re-render
 * from the new params. Back and the breadcrumb pills therefore keep the
 * dropdowns in step for free.
 *
 * Levels above the user's own are omitted — the API forces a district admin's
 * district and a block admin's block onto every request regardless — so a Block
 * Admin starts at GP, which is their landing level.
 */
function LevelPicker({ params, navigate, role }) {
  const { districtId, blockId, gpId, villageId, shgId } = params;
  const [districts, setDistricts] = useState([]);
  const [blocks, setBlocks] = useState([]);
  const [gps, setGps] = useState([]);
  const [villages, setVillages] = useState([]);
  const [shgs, setShgs] = useState([]);

  const showDistrict = role === 'state_admin';
  const showBlock = role === 'state_admin' || role === 'district_admin';

  useEffect(() => {
    if (showDistrict) client.get('/lookups/districts').then((r) => setDistricts(r.data)).catch(() => {});
  }, [showDistrict]);

  useEffect(() => {
    setBlocks([]);
    if (districtId) {
      client.get('/lookups/blocks', { params: { district_id: districtId } }).then((r) => setBlocks(r.data)).catch(() => {});
    }
  }, [districtId]);

  useEffect(() => {
    setGps([]);
    if (blockId) {
      client.get('/lookups/panchayats', { params: { block_id: blockId } }).then((r) => setGps(r.data)).catch(() => {});
    }
  }, [blockId]);

  useEffect(() => {
    setVillages([]);
    if (gpId) {
      client.get('/lookups/villages', { params: { panchayat_id: gpId } }).then((r) => setVillages(r.data)).catch(() => {});
    }
  }, [gpId]);

  useEffect(() => {
    setShgs([]);
    if (villageId) {
      client.get('/lookups/shg', { params: { village_id: villageId } }).then((r) => setShgs(r.data)).catch(() => {});
    }
  }, [villageId]);

  // Choosing a level truncates the path at that level and appends the chosen
  // id; clearing it truncates and stops there.
  const go = (depth, value) => {
    const ids = [districtId, blockId, gpId, villageId, shgId].slice(0, depth).filter(Boolean);
    navigate('/restoration-plans/' + [...ids, value].filter(Boolean).join('/'));
  };

  const Select = ({ text, value, depth, options, valueKey, labelKey, disabled, placeholder }) => (
    <div>
      <label className={label} htmlFor={`rp-${text}`}>{text}</label>
      <select
        id={`rp-${text}`}
        className={`${input} mt-1`}
        value={value || ''}
        disabled={disabled}
        onChange={(e) => go(depth, e.target.value)}
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o[valueKey]} value={o[valueKey]}>{o[labelKey]}</option>
        ))}
      </select>
    </div>
  );

  return (
    <div className={card}>
      <div className={cardTitle}>
        <FiTool /> Jump to
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {showDistrict && (
          <Select text="District" value={districtId} depth={0} options={districts}
            valueKey="district_id" labelKey="district_name" placeholder="Select District" />
        )}
        {showBlock && (
          <Select text="Block" value={blockId} depth={1} options={blocks}
            valueKey="block_id" labelKey="block_name" disabled={!districtId}
            placeholder={districtId ? 'Select Block' : 'Select a District first'} />
        )}
        <Select text="Gram Panchayat" value={gpId} depth={2} options={gps}
          valueKey="panchayat_id" labelKey="panchayat_name" disabled={!blockId}
          placeholder={blockId ? 'Select GP' : 'Select a Block first'} />
        <Select text="Village" value={villageId} depth={3} options={villages}
          valueKey="village_id" labelKey="village_name" disabled={!gpId}
          placeholder={gpId ? 'Select Village' : 'Select a GP first'} />
        <Select text="SHG" value={shgId} depth={4}
          options={shgs.map((x) => ({ shg_code: x.shg_code, display: `${x.shg_name} (${x.shg_code})` }))}
          valueKey="shg_code" labelKey="display" disabled={!villageId}
          placeholder={villageId ? 'Select SHG' : 'Select a Village first'} />
      </div>
    </div>
  );
}

/** One labelled value inside the dialog. */
function Row({ k, v }) {
  return (
    <div className="flex justify-between gap-3 border-b border-slate-100 py-1.5 text-sm">
      <span className="text-slate-500">{k}</span>
      <span className="text-right font-semibold text-slate-800">{v}</span>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div className="mb-4">
      <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-brand-700">{title}</div>
      {children}
    </div>
  );
}

/** One money line in the summary. `rule` marks a figure that is a total of
 *  the lines above it, so a subtotal reads differently from a plain amount. */
function SumRow({ k, hint, v, rule, strong }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-1.5 ${rule ? 'mt-1 border-t border-slate-300' : 'border-b border-slate-100'}`}>
      <span className="min-w-0">
        <span className={`block text-sm ${strong ? 'font-bold text-slate-800' : 'text-slate-600'}`}>{k}</span>
        {hint && <span className="text-[11px] text-slate-400">{hint}</span>}
      </span>
      <span className={`shrink-0 ${strong ? 'text-base font-extrabold text-brand-700' : 'text-sm font-semibold text-slate-800'}`}>{v}</span>
    </div>
  );
}

/**
 * What the plan intends to SPEND, by category.
 *
 * Deliberately built from the plan's own cost fields only. The survey's loss
 * figures — what the flood DESTROYED — are a different question from what the
 * household means to spend putting it right, and folding the two together
 * would roughly double every requirement.
 *
 * A field switched off by its "None" gate is stored NULL and counts as 0 here,
 * which is correct: an undamaged shed has no repair to pay for.
 *
 * Relief/Compensation is no longer collected (sections E and F were retired
 * from the form and dropped from the table), so there is nothing left to net
 * this total against — it IS the bottom line.
 *
 * The same arithmetic the cadre sees on the form's preview, so the two screens
 * cannot disagree about a household's requirement.
 */
function RestorationSummary({ plan }) {
  const n = (v) => Number(v || 0);
  // Agriculture has no cost field left to sum — Land Reclamation Cost and
  // Rabi Input Cost were dropped from the form and the table (migration 033)
  // — so there is no "Agriculture" line here any more.
  const livestock = n(plan.shed_repair_cost);
  const fishery = n(plan.pond_repair_cost);
  const grandTotal = livestock + fishery;

  return (
    <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-brand-700">
        Summary of Restoration
      </div>
      <div className="mb-2 text-[11px] text-slate-500">
        What this plan intends to spend. Survey loss figures are not part of it.
      </div>

      <SumRow k="Livestock" hint="shed repair" v={money(livestock)} />
      <SumRow k="Fishery" hint="pond repair" v={money(fishery)} />

      <div className="mt-3 rounded-lg bg-brand-50 p-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-extrabold uppercase tracking-wide text-brand-800">
            Total Intended Amount
          </span>
          <span className="text-xl font-extrabold text-brand-700">{money(grandTotal)}</span>
        </div>
      </div>
    </div>
  );
}

/**
 * The saved plan in full, read-only.
 *
 * Grouped the way the form groups it, so an admin comparing this against what
 * the cadre filled in reads the two in the same order. Fields that were not
 * applicable are stored NULL and render as "—" rather than 0 — the distinction
 * is the whole reason they are NULLable.
 *
 * Wide: six sections of label/value rows is a document, not a form, and it
 * wraps badly at the default width — the same call the validation dialog makes
 * for the same reason.
 */
function PlanDialog({ memberCode, memberName, onClose }) {
  const [plan, setPlan] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    client
      .get(`/restoration-records/plan/${encodeURIComponent(memberCode)}`)
      .then((r) => setPlan(r.data))
      .catch((err) => setError(err.response?.data?.error || 'Could not load this plan.'));
  }, [memberCode]);

  return (
    <Modal title={`Restoration Plan — ${memberName}`} onClose={onClose} size="wide">
      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {!plan && !error && <div className={helperText}>Loading…</div>}
      {plan && (
        <div>
          <div className="mb-4 rounded-lg bg-slate-50 p-3">
            <div className={helperText}>
              {[plan.district_name, plan.block_name, plan.panchayat_name, plan.village_name].filter(Boolean).join(' › ')}
            </div>
            <div className="mt-1 text-sm font-bold text-slate-800">
              {plan.member_name} · {plan.member_code}
            </div>
            <div className={helperText}>
              {plan.shg_name} · planned by {plan.planned_by_name || 'unknown'} on {date(plan.created_at)}
            </div>
          </div>

          <Section title="A. Household Identification">
            <Row k="Primary Occupation" v={plain(plan.primary_occupation)} />
            <Row k="Total Landholding (Bigha)" v={plain(plan.total_landholding_bigha)} />
          </Section>

          <Section title="B. Agriculture & Rabi Season Planning">
            <Row k="Cultivable Land (Bigha)" v={plain(plan.cultivable_land_bigha)} />
            <Row k="Land Damage Type" v={plain(plan.land_damage_type)} />
            <Row k="Seed Stock Available" v={plain(plan.seed_stock_available)} />
            <Row k="Estimated Agri Loss" v={money(plan.estimated_agri_loss)} />
            <Row k="Proposed Rabi Crop 1" v={plain(plan.proposed_rabi_crop_1)} />
            <Row k="Proposed Rabi Crop 1 - Qty (Kg)" v={plain(plan.proposed_rabi_crop_1_qty_kg)} />
            <Row k="Proposed Rabi Crop 2" v={plain(plan.proposed_rabi_crop_2)} />
            <Row k="Proposed Rabi Crop 2 - Qty (Kg)" v={plain(plan.proposed_rabi_crop_2_qty_kg)} />
            <Row k="Proposed Rabi Crop 3" v={plain(plan.proposed_rabi_crop_3)} />
            <Row k="Proposed Rabi Crop 3 - Qty (Kg)" v={plain(plan.proposed_rabi_crop_3_qty_kg)} />
            <Row k="Proposed Rabi Crop 4" v={plain(plan.proposed_rabi_crop_4)} />
            <Row k="Proposed Rabi Crop 4 - Qty (Kg)" v={plain(plan.proposed_rabi_crop_4_qty_kg)} />
            <Row k="Proposed Rabi Crop 5" v={plain(plan.proposed_rabi_crop_5)} />
            <Row k="Proposed Rabi Crop 5 - Qty (Kg)" v={plain(plan.proposed_rabi_crop_5_qty_kg)} />
            <Row k="Proposed Rabi Area (Bigha)" v={plain(plan.proposed_rabi_area_bigha)} />
          </Section>

          <Section title="C. Livestock">
            <Row k="Shed/Shelter Damage" v={plain(plan.shed_shelter_damage)} />
            <Row k="Shed Repair Cost Est." v={plan.shed_repair_cost === null ? '—' : money(plan.shed_repair_cost)} />
          </Section>

          <Section title="D. Fishery">
            <Row k="Pond Damage Type" v={plain(plan.pond_damage_type)} />
            <Row k="Pond Repair Cost Est." v={plan.pond_repair_cost === null ? '—' : money(plan.pond_repair_cost)} />
            <Row k="Restocking Unit - Fishery" v={plain(plan.fishery_restocking_unit)} />
            <Row k="Restocking Quantity - Fishery" v={plain(plan.fishery_restocking_qty)} />
          </Section>

          {/* Sections E (Economic / Financial Summary) and F (Support &
              Priority) are retired from the form and gone from the table
              entirely — there is nothing left here to show. Existing Debt
              still appears, in the summary below, since it comes from the
              survey rather than from either of those sections. */}

          <RestorationSummary plan={plan} />
        </div>
      )}
    </Modal>
  );
}
