import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FiSearch, FiDownload, FiFilter } from 'react-icons/fi';
import client from '../../api/client';
import { downloadCsv } from '../../utils/csv';
import { useAuth } from '../../context/AuthContext';
import { input, label, card, cardTitle, helperText, pill, pillActive, pillInactive, tableWrap, th, td, btnSecondary, btnInline, badgeSuccess, badgeWarning, badgeMuted } from '../../styles/ui';

const PARAM_TO_QUERY = {
  districtId: 'district_id',
  blockId: 'block_id',
  gpId: 'panchayat_id',
  villageId: 'village_id',
  shgId: 'shg_code',
  memberCode: 'member_code',
};

const LEVEL_LABEL = { district: 'District', block: 'Block', gp: 'Gram Panchayat', village: 'Village', shg: 'SHG', member: 'Member' };

// The three levels that carry the flood-impact aggregate (member counts +
// money totals). These are also the landing view for each admin role —
// State Admin lands on district, District Admin on block, Block Admin on GP.
// Village and SHG keep the older livestock/surveyed breakdown below them.
const IMPACT_LEVELS = ['district', 'block', 'gp', 'village', 'shg'];

// Column definitions shared by the on-screen table and the Excel export, so the
// two can't drift apart. `money` picks the ₹ formatting for both.
const IMPACT_COLUMNS = [
  { header: 'Total Members', key: 'total_members' },
  { header: 'Not Affected', key: 'not_affected_members' },
  { header: 'Affected Members', key: 'affected_members' },
  { header: 'Affected Survey Completed', key: 'affected_survey_completed' },
  { header: 'Validation', key: 'validated_count' },
  { header: 'Affected Survey Not Completed', key: 'affected_survey_not_completed' },
  { header: 'Pending Survey', key: 'pending_survey' },
  { header: 'Total Agriculture Loss (₹)', key: 'agriculture_total_loss', money: true },
  { header: 'Total Enterprise Loss (₹)', key: 'enterprise_total_loss', money: true },
  { header: 'Total Livestock Loss (₹)', key: 'livestock_total_loss', money: true },
  { header: 'Total Outstanding Loans (₹)', key: 'total_outstanding_loan', money: true },
  { header: 'MMUA Grant Received', key: 'received_mmua_grant' },
  { header: 'MMUA Grant Not Received', key: 'not_received_mmua_grant' },
  // Surveys an admin has settled — surveys.validate 1 (Approved) or 2
  // (Rejected), counted together. 3 ("Need Correction by Admin") is excluded:
  // it goes back to the cadre rather than being finished, so including it would
  // overstate review progress. Appended at the end so every column above keeps
  // the position on-screen and in the Excel export that readers already know.
  
];

// "Download Full Details" spreadsheet layout: [header, row key]. Kept in this
// explicit order so the file's columns stay stable for whoever consumes it,
// independent of the order the API happens to return fields in.
const FULL_EXPORT_COLUMNS = [
  ['District Name', 'district_name'],
  ['Block Name', 'block_name'],
  ['GP Name', 'panchayat_name'],
  ['Village Name', 'village_name'],
  ['Member Name', 'member_name'],
  ['Member Code', 'member_code'],
  ['Member Guardian Name', 'guardian_name'],
  ['Phone No', 'phone_no'],
  ['SHG Name', 'member_shg_name'],
  ['Survey Date', 'survey_date'],
  ['SHG Code', 'shg_code'],
  ['SHG Name (Survey)', 'shg_name'],
  ['Surveyor Name', 'surveyor_name'],
  ['Surveyor Contact', 'surveyor_contact'],
  ['Agriculture Affected', 'agriculture_affected'],
  ['Area Affected (Bigha)', 'area_affected_bigha'],
  ['Paddy Affected', 'agriculture_paddy_affected'],
  ['Paddy Loss Amount', 'agriculture_paddy_loss_amount'],
  ['Paddy Loss %', 'agriculture_paddy_loss_percent'],
  ['Vegetables Affected', 'agriculture_vegetables_affected'],
  ['Vegetables Loss Amount', 'agriculture_vegetables_loss_amount'],
  ['Vegetables Loss %', 'agriculture_vegetables_loss_percent'],
  ['Horticulture Affected', 'agriculture_horticulture_affected'],
  ['Horticulture Loss Amount', 'agriculture_horticulture_loss_amount'],
  ['Horticulture Loss %', 'agriculture_horticulture_loss_percent'],
  ['Bee Keeping Affected', 'agriculture_bee_keeping_affected'],
  ['Bee Keeping Loss Amount', 'agriculture_bee_keeping_loss_amount'],
  ['Bee Keeping Loss %', 'agriculture_bee_keeping_loss_percent'],
  ['Fishery Affected', 'agriculture_fishery_affected'],
  ['Fishery Pond Area (Bigha)', 'agriculture_fishery_pond_area_bigha'],
  ['Fishery Loss Amount', 'agriculture_fishery_loss_amount'],
  ['Fishery Loss %', 'agriculture_fishery_loss_percent'],
  ['Agriculture Total Loss Amount', 'agriculture_total_loss_amount'],
  ['Agriculture Avg Loss %', 'agriculture_avg_loss_percent'],
  ['Enterprise Affected', 'enterprise_affected'],
  ['Handloom Affected', 'enterprise_handloom_affected'],
  ['Handloom EP Type', 'enterprise_handloom_ep_type'],
  ['Handloom Product Loss Amount', 'enterprise_handloom_product_loss_amount'],
  ['Handloom Machinery Loss Amount', 'enterprise_handloom_machinery_loss_amount'],
  ['Food Processing Affected', 'enterprise_food_processing_affected'],
  ['Food Processing EP Type', 'enterprise_food_processing_ep_type'],
  ['Food Processing Product Loss Amount', 'enterprise_food_processing_product_loss_amount'],
  ['Food Processing Machinery Loss Amount', 'enterprise_food_processing_machinery_loss_amount'],
  ['Shop Affected', 'enterprise_shop_affected'],
  ['Shop EP Type', 'enterprise_shop_ep_type'],
  ['Shop Product Loss Amount', 'enterprise_shop_product_loss_amount'],
  ['Shop Machinery Loss Amount', 'enterprise_shop_machinery_loss_amount'],
  ['AGEY Vehicle Affected', 'enterprise_agey_vehicle_affected'],
  ['AGEY Vehicle Loss Amount', 'enterprise_agey_vehicle_loss_amount'],
  ['Sakhi Express Affected', 'enterprise_sakhi_express_affected'],
  ['Sakhi Express Loss Amount', 'enterprise_sakhi_express_loss_amount'],
  ['Enterprise Total Loss Amount', 'enterprise_total_loss_amount'],
  ['Cow Before Flood', 'livestock_cow_before_flood'],
  ['Cow Loss', 'livestock_cow'],
  ['Cow Loss Amount', 'livestock_cow_loss_amount'],
  ['Pig Before Flood', 'livestock_pig_before_flood'],
  ['Pig Loss', 'livestock_pig'],
  ['Pig Loss Amount', 'livestock_pig_loss_amount'],
  ['Goat Before Flood', 'livestock_goat_before_flood'],
  ['Goat Loss', 'livestock_goat'],
  ['Goat Loss Amount', 'livestock_goat_loss_amount'],
  ['Backyard Chicken Before Flood', 'livestock_backyard_chicken_before_flood'],
  ['Backyard Chicken Loss', 'livestock_backyard_chicken'],
  ['Backyard Chicken Loss Amount', 'livestock_backyard_chicken_loss_amount'],
  ['Broiler Before Flood', 'livestock_broiler_before_flood'],
  ['Broiler Loss', 'livestock_broiler'],
  ['Broiler Loss Amount', 'livestock_broiler_loss_amount'],
  ['Livestock Total Loss Amount', 'livestock_total_loss_amount'],
  ['Livestock Loss %', 'livestock_loss_percent'],
  ['SHG Loan (Individual)', 'shg_loan_individual'],
  ['SHG Loan Outstanding', 'shg_loan_outstanding'],
  ['Bank Loan (Individual)', 'bank_loan_individual'],
  ['Bank Name', 'bank_name'],
  ['Bank Loan Outstanding', 'bank_loan_outstanding'],
  ['PMFME Loan', 'pmfme_loan'],
  ['PMFME Outstanding', 'pmfme_outstanding'],
  ['PMFME Bank Name', 'pmfme_bank_name'],
  ['CEF Loan', 'cef_loan'],
  ['CEF Outstanding', 'cef_outstanding'],
  ['AGEY Loan', 'agey_loan'],
  ['AGEY Outstanding', 'agey_outstanding'],
  // Comes from members.mmua_grant, not the survey — placed after the loans to
  // mirror the survey form, where Grant Details follows Loan Details.
  ['MMUA Beneficiary', 'mmua_grant'],
  ['Survey Status', 'survey_status'],
  // The member's own bank account, from bank_details joined on member_code.
  // Appended at the end rather than grouped with the member columns above, so
  // every existing column keeps the position consumers already read.
  //
  // "Member Bank ..." throughout, because the 'Bank Name' column above is a
  // different thing entirely — the bank behind their individual loan. Member
  // Account No is the real number: the bank_details copy is masked at source
  // ("XXXXXXXXX8202"), so the server sources that one column from `members`.
  ['Member Bank Name', 'member_bank_name'],
  ['Member Bank Branch', 'member_branch'],
  ['Member Account No', 'member_account_no'],
  ['Member IFSC', 'member_ifsc'],
  // Admin verification of the survey. Appended at the end for the same reason
  // as the bank columns above — every existing column keeps the position
  // consumers already read.
  ['Validation Status', 'validate'],
  ['Remarks', 'remarks'],
  ['Loan Moratorium', 'moratorium'],
];

// 0/1 tinyint flags read as meaningless numbers in a spreadsheet; survey_status
// uses its own vocabulary (1 = completed, 2 = in progress, blank = not started).
const BOOLEAN_EXPORT_KEYS = new Set(
  FULL_EXPORT_COLUMNS.map(([, k]) => k).filter((k) => k.endsWith('_affected') || k.endsWith('_individual') || ['shg_loan_individual', 'bank_loan_individual', 'pmfme_loan', 'cef_loan', 'agey_loan'].includes(k))
);

// Column totals for the impact levels, in IMPACT_COLUMNS order. Shared by the
// on-screen footer and the Excel export so the two can never disagree — both
// are handed the same already-filtered rows.
function impactTotals(rows) {
  return IMPACT_COLUMNS.map((c) => rows.reduce((sum, r) => sum + (Number(r[c.key]) || 0), 0));
}

// members.mmua_grant: 1 = Yes, 2 = No, 0/null = the cadre never answered.
function mmuaLabel(v) {
  const n = Number(v);
  if (n === 1) return 'Yes';
  if (n === 2) return 'No';
  return 'Not Marked';
}

// surveys.validate: the admin's verdict on a submitted survey. NULL/0 means it
// has not been reviewed yet, which exports blank rather than as a made-up
// status — "Pending" would imply a review queue the app does not have.
function validateLabel(v) {
  const n = Number(v);
  if (n === 1) return 'Approved';
  if (n === 2) return 'Rejected';
  if (n === 3) return 'Need Correction by Admin';
  return '';
}

// surveys.moratorium: the cadre's moratorium decision. NULL/0 means they have
// not answered — deliberately not shown as "No", which is a real answer.
function moratoriumLabel(v) {
  const n = Number(v);
  if (n === 1) return 'Yes';
  if (n === 2) return 'No';
  return 'Not answered';
}

function fullExportCell(key, value) {
  if (key === 'mmua_grant') return mmuaLabel(value);
  if (key === 'validate') return validateLabel(value);
  if (key === 'moratorium') return moratoriumLabel(value);
  if (key === 'survey_status') {
    const n = Number(value);
    if (n === 1) return 'Survey Completed';
    if (n === 2) return 'Survey Under Process';
    return 'Not Surveyed';
  }
  if (BOOLEAN_EXPORT_KEYS.has(key)) {
    if (value === null || value === undefined || value === '') return '';
    return Number(value) === 1 ? 'Yes' : 'No';
  }
  return value ?? '';
}

const linkCell = 'cursor-pointer font-semibold text-brand-600 hover:underline';

const LIVESTOCK_TYPES = [
  { label: 'Cow', base: 'livestock_cow' },
  { label: 'Pig', base: 'livestock_pig' },
  { label: 'Goat', base: 'livestock_goat' },
  { label: 'Backyard Chicken', base: 'livestock_backyard_chicken' },
  { label: 'Broiler', base: 'livestock_broiler' },
];

function currency(n) {
  return Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function lossTotal(survey) {
  return (parseFloat(survey.agriculture_total_loss_amount) || 0) + (parseFloat(survey.enterprise_total_loss_amount) || 0) + (parseFloat(survey.livestock_total_loss_amount) || 0);
}

// survey_status (set once a member is marked Affected and a survey draft
// exists) takes priority over the plain flood_affected tag — mirrors the same
// logic used in the cadre's MemberPicker.
function statusLabel(r) {
  const status = Number(r.survey_status);
  if (status === 1) return 'Survey Completed';
  if (status === 2) return 'Survey Under Process';
  const fa = Number(r.flood_affected);
  if (fa === 1) return 'Affected';
  if (fa === 2) return 'Not Affected';
  return 'Not Survey';
}

function statusBadgeClass(r) {
  const status = Number(r.survey_status);
  if (status === 1) return badgeSuccess;
  if (status === 2) return badgeWarning;
  if (Number(r.flood_affected) === 2) return badgeSuccess;
  return badgeMuted;
}

export default function SurveyRecords() {
  const { user } = useAuth();
  const params = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [downloading, setDownloading] = useState(false);

  const urlSegments = [params.districtId, params.blockId, params.gpId, params.villageId, params.shgId, params.memberCode].filter(Boolean);

  useEffect(() => {
    setLoading(true);
    setError('');
    setSearch('');
    const query = {};
    for (const [paramKey, queryKey] of Object.entries(PARAM_TO_QUERY)) {
      if (params[paramKey]) query[queryKey] = params[paramKey];
    }
    client
      .get('/records/browse', { params: query })
      .then((r) => {
        setData(r.data);
        // Sync the URL to the server-resolved scope (relevant for district/block
        // admins, whose own district/block is forced server-side even if the URL
        // didn't include it yet) so the address bar always reflects where you are.
        const resolvedSegments = r.data.breadcrumb.map((b) => b.id);
        if (resolvedSegments.join('/') !== urlSegments.join('/')) {
          navigate('/records/' + resolvedSegments.join('/'), { replace: true });
        }
      })
      .catch((err) => {
        // Without this the previous level's rows stayed on screen after a failed
        // drill-down, so the page looked like it had simply ignored the click —
        // and clicking the same row again appended its id a second time,
        // producing a bogus URL like /records/4007/40046/40046. Clear the stale
        // rows and say what happened instead.
        setData(null);
        setError(err.response?.data?.error || 'Could not load records for this level. Please try again.');
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.districtId, params.blockId, params.gpId, params.villageId, params.shgId, params.memberCode]);

  function drillInto(row) {
    navigate('/records/' + [...urlSegments, row.id].join('/'));
  }

  function jumpTo(index) {
    if (index < 0) {
      navigate('/records');
      return;
    }
    const ids = data.breadcrumb.slice(0, index + 1).map((b) => b.id);
    navigate('/records/' + ids.join('/'));
  }

  // Heading + level selector, drawn in every state. The district and block
  // aggregates take seconds, and hiding the selector behind `loading` meant it
  // vanished on every single navigation — precisely when someone wants to pick
  // the next level. It reads only the URL, so it is valid before the data lands.
  const chrome = (
    <>
      <h2 className="mb-4 text-xl font-extrabold text-slate-800">Survey Records</h2>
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
          <button className={`${btnSecondary} ${btnInline} mt-3`} onClick={() => navigate('/records')}>
            Back to start
          </button>
        </div>
      </div>
    );
  }

  const searchable = ['district', 'block', 'gp', 'village', 'shg', 'member'].includes(data.level);
  const filteredRows = searchable && search.trim()
    ? data.rows.filter((r) => r.label.toLowerCase().includes(search.trim().toLowerCase()))
    : data.rows;

  const exportable = ['district', 'block', 'gp', 'village', 'shg', 'member'].includes(data.level) && filteredRows.length > 0;
  const scopeName = data.breadcrumb.length ? data.breadcrumb[data.breadcrumb.length - 1].label : 'State';

  // Full survey detail for every affected member in the caller's own scope —
  // the server decides that scope from the role, so this is the same button for
  // State (all flood districts) / District (their district) / Block (their block).
  async function downloadFullDetails() {
    setDownloading(true);
    try {
      // Bypass the response cache: this is an explicit user-initiated export and
      // must reflect the database right now, not up to 3 minutes ago.
      const r = await client.get('/records/full-export', { cache: false });
      const rows = r.data.rows || [];
      if (rows.length === 0) {
        window.alert('No affected members found in your scope yet.');
        return;
      }
      downloadCsv(
        `${scopeName}_full_survey_details.csv`,
        ['Sl.No', ...FULL_EXPORT_COLUMNS.map(([h]) => h)],
        rows.map((row, i) => [i + 1, ...FULL_EXPORT_COLUMNS.map(([, k]) => fullExportCell(k, row[k]))])
      );
      // No truncation warning: the export has no row cap, so every matching
      // record is in the file.
    } catch (err) {
      window.alert(err.response?.data?.error || 'Could not download full details. Please try again.');
    } finally {
      setDownloading(false);
    }
  }

  function exportCurrentLevel() {
    if (data.level === 'member') {
      downloadCsv(
        `${scopeName}_members.csv`,
        ['Sl.No', 'Member Name', 'Phone', 'Status'],
        filteredRows.map((r, i) => [i + 1, r.label, r.phone_no || '', statusLabel(r)])
      );
      return;
    }
    if (IMPACT_LEVELS.includes(data.level)) {
      const totals = impactTotals(filteredRows);
      downloadCsv(
        `${scopeName}_${LEVEL_LABEL[data.level]}_flood_impact.csv`,
        ['Sl.No', `${LEVEL_LABEL[data.level]} Name`, ...IMPACT_COLUMNS.map((c) => c.header)],
        [
          ...filteredRows.map((r, i) => [
            i + 1,
            r.label,
            // Money exports as a plain number so Excel treats the cell as
            // numeric — the ₹ and grouping live in the column header instead.
            ...IMPACT_COLUMNS.map((c) => (c.money ? Number(r[c.key] || 0).toFixed(2) : r[c.key])),
          ]),
          // Grand Total closes the sheet, matching the on-screen footer. Sl.No is
          // left blank so it reads as a summary line rather than another entity.
          ['', 'Grand Total', ...IMPACT_COLUMNS.map((c, i) => (c.money ? totals[i].toFixed(2) : totals[i]))],
        ]
      );
    }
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
          {searchable ? (
            <div className="relative max-w-sm flex-1">
              <FiSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                className={`${input} pl-9`}
                placeholder={`Search ${LEVEL_LABEL[data.level] || 'members'}…`}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          ) : (
            <div />
          )}
          <div className="flex flex-wrap items-center gap-2">
            {exportable && (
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

        {IMPACT_LEVELS.includes(data.level) && (
          <ImpactRows rows={filteredRows} levelLabel={LEVEL_LABEL[data.level]} onSelect={drillInto} />
        )}
        {data.level === 'member' && <MemberListRows rows={filteredRows} onSelect={drillInto} />}
        {data.level === 'detail' && <DetailView member={data.member} survey={data.survey} />}
      </div>
    </div>
  );
}

/**
 * Cascading Block -> GP -> Village -> SHG selector that drives the same
 * drilldown the table rows do.
 *
 * Clicking a row still works and is often quicker; this exists for the case the
 * row list does not serve — jumping straight to a known GP or SHG in a block
 * with hundreds of them, without paging down to find it.
 *
 * It holds no state of its own beyond the fetched option lists: the URL is the
 * single source of truth (that is what the table, the breadcrumb and a page
 * refresh all read), so selecting a value simply navigates and the selects
 * re-render from the new params. That also means Back and the breadcrumb pills
 * keep the dropdowns in step for free.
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
    if (showDistrict) client.get('/lookups/districts').then((r) => setDistricts(r.data));
  }, [showDistrict]);

  useEffect(() => {
    setBlocks([]);
    if (districtId) client.get('/lookups/blocks', { params: { district_id: districtId } }).then((r) => setBlocks(r.data));
  }, [districtId]);

  useEffect(() => {
    setGps([]);
    if (blockId) client.get('/lookups/panchayats', { params: { block_id: blockId } }).then((r) => setGps(r.data));
  }, [blockId]);

  useEffect(() => {
    setVillages([]);
    if (gpId) client.get('/lookups/villages', { params: { panchayat_id: gpId } }).then((r) => setVillages(r.data));
  }, [gpId]);

  useEffect(() => {
    setShgs([]);
    if (villageId) client.get('/lookups/shg', { params: { village_id: villageId } }).then((r) => setShgs(r.data));
  }, [villageId]);

  // Everything below the level being changed is dropped, so the URL can never
  // describe a village that isn't in the selected GP. Choosing the blank option
  // therefore navigates up to the parent level.
  const go = (...ids) => navigate('/records/' + ids.filter(Boolean).join('/'));

  return (
    <div className={card}>
      <div className={cardTitle}>
        <FiFilter /> Go to Block / GP / Village / SHG
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {showDistrict && (
          <PickerSelect
            text="District"
            value={districtId}
            options={districts}
            valueKey="district_id"
            labelKey="district_name"
            placeholder="All Districts"
            onChange={(v) => go(v)}
          />
        )}
        {showBlock && (
          <PickerSelect
            text="Block"
            value={blockId}
            options={blocks}
            valueKey="block_id"
            labelKey="block_name"
            disabled={!districtId}
            placeholder={districtId ? 'All Blocks' : 'Select a District first'}
            onChange={(v) => go(districtId, v)}
          />
        )}
        <PickerSelect
          text="Gram Panchayat"
          value={gpId}
          options={gps}
          valueKey="panchayat_id"
          labelKey="panchayat_name"
          disabled={!blockId}
          placeholder={blockId ? 'All GPs' : 'Select a Block first'}
          onChange={(v) => go(districtId, blockId, v)}
        />
        <PickerSelect
          text="Village"
          value={villageId}
          options={villages}
          valueKey="village_id"
          labelKey="village_name"
          disabled={!gpId}
          placeholder={gpId ? 'All Villages' : 'Select a GP first'}
          onChange={(v) => go(districtId, blockId, gpId, v)}
        />
        <PickerSelect
          text="SHG"
          value={shgId}
          options={shgs.map((s) => ({ shg_code: s.shg_code, display: `${s.shg_name} (${s.shg_code})` }))}
          valueKey="shg_code"
          labelKey="display"
          disabled={!villageId}
          placeholder={villageId ? 'All SHGs' : 'Select a Village first'}
          onChange={(v) => go(districtId, blockId, gpId, villageId, v)}
        />
      </div>
    </div>
  );
}

function PickerSelect({ text, value, options, valueKey, labelKey, disabled, placeholder, onChange }) {
  return (
    <div>
      <label className={label} htmlFor={`records-${text}`}>
        {text}
      </label>
      <select
        id={`records-${text}`}
        className={`${input} mt-1`}
        value={value || ''}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o[valueKey]} value={o[valueKey]}>
            {o[labelKey]}
          </option>
        ))}
      </select>
    </div>
  );
}

// Flood-impact table for the District / Block / GP levels: member triage
// counts plus the money totals from completed surveys. Wide by design — the
// shared tableWrap scrolls horizontally rather than letting the page do it.
function ImpactRows({ rows, levelLabel, onSelect }) {
  if (rows.length === 0) return <div className={helperText}>No {levelLabel.toLowerCase()}s found.</div>;
  return (
    <div className={tableWrap}>
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th className={th}>Sl.No</th>
            <th className={th}>{levelLabel} Name</th>
            {IMPACT_COLUMNS.map((c) => (
              <th key={c.key} className={`${th} whitespace-nowrap`}>{c.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id} className="hover:bg-slate-50">
              <td className={td}>{i + 1}</td>
              <td className={`${td} ${linkCell} whitespace-nowrap`} onClick={() => onSelect(r)}>{r.label}</td>
              {IMPACT_COLUMNS.map((c) => (
                <td key={c.key} className={`${td} whitespace-nowrap`}>
                  {c.money ? `₹${currency(r[c.key])}` : Number(r[c.key] || 0).toLocaleString('en-IN')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {/* Totals the rows actually on screen, so a search filter narrows the
            total too rather than silently disagreeing with what's listed. The
            Excel export runs the same impactTotals() over the same rows. */}
        <tfoot>
          <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold">
            <td className={`${td} whitespace-nowrap`} colSpan={2}>Grand Total</td>
            {impactTotals(rows).map((total, i) => (
              <td key={IMPACT_COLUMNS[i].key} className={`${td} whitespace-nowrap`}>
                {IMPACT_COLUMNS[i].money ? `₹${currency(total)}` : total.toLocaleString('en-IN')}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

// Member level: one row per person, so the geography aggregates above have no
// meaning here. These are their per-member equivalents — the same money figures
// for that individual, plus their own Affected / MMUA / survey status.
function MemberListRows({ rows, onSelect }) {
  if (rows.length === 0) return <div className={helperText}>No members found in this SHG.</div>;
  return (
    <div className={tableWrap}>
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th className={th}>Sl.No</th>
            <th className={th}>Member Name</th>
            <th className={th}>Phone</th>
            <th className={th}>Status</th>
            <th className={`${th} whitespace-nowrap`}>MMUA Beneficiary</th>
            <th className={`${th} whitespace-nowrap`}>Agriculture Loss (₹)</th>
            <th className={`${th} whitespace-nowrap`}>Enterprise Loss (₹)</th>
            <th className={`${th} whitespace-nowrap`}>Livestock Loss (₹)</th>
            <th className={`${th} whitespace-nowrap`}>Outstanding Loans (₹)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id} className="hover:bg-slate-50">
              <td className={td}>{i + 1}</td>
              <td className={`${td} ${linkCell}`} onClick={() => onSelect(r)}>{r.label}</td>
              <td className={td}>{r.phone_no || '—'}</td>
              <td className={td}>
                <span className={statusBadgeClass(r)}>{statusLabel(r)}</span>
              </td>
              <td className={`${td} whitespace-nowrap`}>{mmuaLabel(r.mmua_grant)}</td>
              <td className={`${td} whitespace-nowrap`}>₹{currency(r.agriculture_total_loss)}</td>
              <td className={`${td} whitespace-nowrap`}>₹{currency(r.enterprise_total_loss)}</td>
              <td className={`${td} whitespace-nowrap`}>₹{currency(r.livestock_total_loss)}</td>
              <td className={`${td} whitespace-nowrap`}>₹{currency(r.total_outstanding_loan)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DetailView({ member, survey }) {
  if (!member) return <div className={helperText}>Member not found.</div>;
  if (!survey) {
    return (
      <div>
        <div className={cardTitle}>{member.member_name}</div>
        <p className={helperText}>This member has not been surveyed yet.</p>
      </div>
    );
  }
  const rows = [
    ['Survey Date', survey.survey_date],
    ['SHG', survey.shg_name],
    ['Mobile Number', survey.mobile_number],
    ['Member Status', statusLabel({ flood_affected: member.flood_affected, survey_status: survey.survey_status })],
    ['Surveyed By', survey.surveyor_name],
    ['Total Agriculture Loss (₹)', currency(survey.agriculture_total_loss_amount)],
    ['Average Agriculture Loss %', `${survey.agriculture_avg_loss_percent || 0}%`],
    ['Total Enterprise / Business Loss (₹)', currency(survey.enterprise_total_loss_amount)],
    ['Total Livestock Loss (₹)', currency(survey.livestock_total_loss_amount)],
    ['Overall Livestock Loss %', `${survey.livestock_loss_percent || 0}%`],
    ['Total Loss (All Categories) (₹)', currency(lossTotal(survey))],
    ['Agriculture Affected', survey.agriculture_affected ? 'Yes' : 'No'],
    ['Enterprise Affected', survey.enterprise_affected ? 'Yes' : 'No'],
    ...LIVESTOCK_TYPES.map((t) => [
      `${t.label} (Before Flood / Loss / Amount)`,
      `${survey[`${t.base}_before_flood`] || 0} / ${survey[t.base] || 0} nos / ₹${currency(survey[`${t.base}_loss_amount`])}`,
    ]),
    ['Outstanding SHG Loan', survey.shg_loan_outstanding],
    ['Outstanding Bank Loan', survey.bank_loan_outstanding],
    ['Bank Loan Bank', survey.bank_name || '—'],
    ['Outstanding PMFME Loan', survey.pmfme_outstanding],
    ['PMFME Loan Bank', survey.pmfme_bank_name || '—'],
    // MMUA lives on the member, not the survey — there is no
    // surveys.mmua_beneficiary column, so reading it here silently rendered
    // "No" for everyone regardless of what the cadre actually recorded.
    ['MMUA Beneficiary', mmuaLabel(member.mmua_grant)],
    // Recorded by the cadre on /moratorium, stored on surveys.moratorium.
    // NULL means the cadre has not answered, which is not the same as "No".
    ['Loan Moratorium', moratoriumLabel(survey.moratorium)],
    ['Validation Status', validateLabel(survey.validate) || 'Not reviewed'],
    ['Validation Remarks', survey.remarks || '—'],
  ];
  return (
    <div>
      <div className={cardTitle}>{member.member_name}</div>
      {rows.map(([text, val]) => (
        <div key={text} className="flex items-center justify-between border-b border-slate-100 py-2.5 last:border-b-0">
          <span className="text-sm font-semibold">{text}</span>
          <span>{val ?? '—'}</span>
        </div>
      ))}
    </div>
  );
}
