import { useEffect, useState } from 'react';
import { Bar, Doughnut } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Tooltip,
  Legend,
} from 'chart.js';
import {
  FiSun,
  FiBriefcase,
  FiFeather,
  FiMapPin,
  FiPieChart,
  FiUsers,
  FiAlertTriangle,
  FiCheckCircle,
  FiClock,
  FiCreditCard,
} from 'react-icons/fi';
import client from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { card, cardTitle, helperText, pill, pillActive, pillInactive, tableWrap, th, td, btnSecondary, btnInline } from '../../styles/ui';

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend);

const LEVELS = ['district', 'block', 'gp', 'village', 'shg', 'member'];
const START_INDEX = { state_admin: 0, district_admin: 1, block_admin: 2 };
const LEVEL_LABEL = { district: 'District', block: 'Block', gp: 'Gram Panchayat', village: 'Village', shg: 'SHG', member: 'Member' };
const PARENT_PARAM = { block: 'district_id', gp: 'block_id', village: 'panchayat_id', shg: 'village_id', member: 'shg_code' };

export default function Dashboard() {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [impact, setImpact] = useState(null);
  const [path, setPath] = useState([]); // [{level, id, label}]
  const [rows, setRows] = useState([]);
  const [loadingRows, setLoadingRows] = useState(true);

  const startIndex = START_INDEX[user.role] ?? 0;
  const currentLevel = LEVELS[startIndex + path.length];

  useEffect(() => {
    const summaryParams = {};
    for (const p of path) {
      if (p.level === 'district') summaryParams.district_id = p.id;
      if (p.level === 'block') summaryParams.block_id = p.id;
    }
    client.get('/dashboard/summary', { params: summaryParams }).then((r) => setSummary(r.data));
  }, [path]);

  // Headline flood-impact totals. Scoped server-side to flood_status=1
  // districts (and the caller's own district/block), so unlike the drill-down
  // below these don't change as you navigate — fetched once.
  useEffect(() => {
    client.get('/dashboard/flood-impact').then((r) => setImpact(r.data));
  }, []);

  useEffect(() => {
    if (!currentLevel) return;
    setLoadingRows(true);
    const params = {};
    if (path.length > 0) params[PARENT_PARAM[currentLevel]] = path[path.length - 1].id;
    client
      .get('/dashboard/drilldown', { params: { level: currentLevel, ...params } })
      .then((r) => setRows(r.data))
      .finally(() => setLoadingRows(false));
  }, [currentLevel, path]);

  if (!summary) return <div className={helperText}>Loading dashboard…</div>;

  const t = summary.totals;
  const livestockLost = sumOr0(t.livestock_cow, t.livestock_pig, t.livestock_goat, t.livestock_backyard_chicken, t.livestock_broiler);

  function drillInto(row) {
    setPath([...path, { level: currentLevel, id: row.id, label: row.label }]);
  }

  function jumpTo(index) {
    setPath(path.slice(0, index + 1));
  }

  const impactChartData = {
    labels: ['Agriculture Affected', 'Enterprise Affected', 'Livestock Lost'],
    datasets: [
      {
        data: [Number(t.agriculture_affected) || 0, Number(t.enterprise_affected) || 0, livestockLost],
        backgroundColor: ['#0d6ea8', '#7c3aed', '#f59e0b'],
        borderWidth: 0,
      },
    ],
  };

  const levelChartData =
    currentLevel !== 'member'
      ? {
          labels: rows.map((r) => r.label),
          datasets: [{ label: 'Surveys', data: rows.map((r) => r.count), backgroundColor: '#0d6ea8', borderRadius: 4 }],
        }
      : null;

  return (
    <div>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat icon={FiUsers} label="Total Members" value={count(impact?.total_members)} />
        <Stat icon={FiAlertTriangle} label="Total Affected Members" value={count(impact?.affected_members)} accent="danger" />
        <Stat icon={FiCheckCircle} label="Total Affected Survey Completed" value={count(impact?.affected_survey_completed)} />
        <Stat icon={FiClock} label="Total Affected Survey Not Completed" value={count(impact?.affected_survey_not_completed)} accent="danger" />
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat icon={FiSun} label="Total Agriculture Loss (₹)" value={money(impact?.agriculture_total_loss)} />
        <Stat icon={FiBriefcase} label="Total Enterprise Loss (₹)" value={money(impact?.enterprise_total_loss)} />
        <Stat icon={FiFeather} label="Total Livestock Loss (₹)" value={money(impact?.livestock_total_loss)} />
        <Stat icon={FiCreditCard} label="Total Outstanding Loans (₹)" value={money(impact?.total_outstanding_loan)} />
      </div>

      <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className={card + ' mb-0'}>
          <div className={cardTitle}><FiPieChart /> Impact Overview</div>
          {t.total_surveys > 0 ? (
            <div className="mx-auto h-64 max-w-xs">
              <Doughnut data={impactChartData} options={{ maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } } }} />
            </div>
          ) : (
            <div className={helperText}>No survey data yet.</div>
          )}
        </div>

        <div className={card + ' mb-0'}>
          <div className={cardTitle}><FiMapPin /> {LEVEL_LABEL[currentLevel]}-wise Surveys</div>
          {levelChartData && levelChartData.labels.length > 0 ? (
            <div style={{ height: Math.max(220, Math.min(levelChartData.labels.length, 12) * 30) }}>
              <Bar
                data={levelChartData}
                options={{
                  indexAxis: 'y',
                  maintainAspectRatio: false,
                  plugins: { legend: { display: false } },
                  scales: { x: { beginAtZero: true, ticks: { precision: 0 } } },
                }}
              />
            </div>
          ) : (
            <div className={helperText}>No survey data at this level yet.</div>
          )}
        </div>
      </div>

      <div className={card}>
        <div className={cardTitle}>Survey Drill-Down</div>
        <div className="mb-3 flex flex-wrap gap-2">
          <button className={path.length === 0 ? pillActive : pillInactive} onClick={() => jumpTo(-1)}>
            {LEVEL_LABEL[LEVELS[startIndex]]}s
          </button>
          {path.map((p, i) => (
            <button key={i} className={i === path.length - 1 ? pillActive : pillInactive} onClick={() => jumpTo(i)}>
              {p.label}
            </button>
          ))}
        </div>

        {loadingRows ? (
          <div className={helperText}>Loading…</div>
        ) : currentLevel === 'member' ? (
          <MemberRows rows={rows} />
        ) : currentLevel === 'district' ? (
          <DistrictRows rows={rows} onSelect={drillInto} />
        ) : (
          <CountRows rows={rows} levelLabel={LEVEL_LABEL[currentLevel]} onSelect={drillInto} />
        )}
      </div>

      <div className={card}>
        <div className={cardTitle}>Loan Exposure Summary</div>
        <div className="flex flex-col">
          <LoanRow label="Outstanding SHG Loans" value={t.shg_loan_outstanding} />
          <LoanRow label="Outstanding Bank Loans" value={t.bank_loan_outstanding} />
          <LoanRow label="Outstanding PMFME Loans" value={t.pmfme_outstanding} />
          <LoanRow label="Outstanding CEF Loans" value={t.cef_outstanding} />
          <LoanRow label="Outstanding AGEY Loans" value={t.agey_outstanding} />
        </div>
      </div>
    </div>
  );
}

function CountRows({ rows, levelLabel, onSelect }) {
  if (rows.length === 0) return <div className={helperText}>No survey data at this level yet.</div>;
  return (
    <div className={tableWrap}>
      <table className="w-full text-sm">
        <thead><tr><th className={th}>{levelLabel}</th><th className={th}>Surveys</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} onClick={() => onSelect(r)} className="cursor-pointer hover:bg-slate-50">
              <td className={td}>{r.label}</td>
              <td className={td}>{r.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DistrictRows({ rows, onSelect }) {
  if (rows.length === 0) return <div className={helperText}>No survey data at this level yet.</div>;
  return (
    <div className={tableWrap}>
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th className={th}>Sl.No</th>
            <th className={th}>District Name</th>
            <th className={th}>Total Live Stock</th>
            <th className={th}>Live Stock Missing</th>
            <th className={th}>Action/View</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id} className="hover:bg-slate-50">
              <td className={td}>{i + 1}</td>
              <td className={td}>{r.label}</td>
              <td className={td}>{r.total_livestock}</td>
              <td className={td}>{r.total_livestock_missing}</td>
              <td className={td}><button className={`${btnSecondary} ${btnInline}`} onClick={() => onSelect(r)}>View</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MemberRows({ rows }) {
  if (rows.length === 0) return <div className={helperText}>No surveys for this SHG yet.</div>;
  return (
    <div className="flex flex-col gap-2">
      {rows.map((s) => (
        <div key={s.survey_id} className="rounded-lg border border-slate-200 p-3">
          <div className="font-bold">{s.member_name} <span className={helperText}>— {s.survey_date}</span></div>
          <div className={`${helperText} mt-1 flex flex-wrap items-center gap-1.5`}>
            {s.mobile_number || 'no phone'} · surveyed by {s.surveyor_name || 'unknown'}
            {s.agriculture_affected ? <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-500">Agri Loss</span> : null}
            {s.enterprise_affected ? <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-500">Enterprise Loss</span> : null}
          </div>
        </div>
      ))}
    </div>
  );
}

function sumOr0(...vals) {
  return vals.reduce((a, b) => a + (Number(b) || 0), 0);
}

// The impact totals load independently of the summary, so show an em dash
// rather than a placeholder 0 that would briefly read as real data.
function count(v) {
  if (v === null || v === undefined) return '—';
  return Number(v).toLocaleString('en-IN');
}

// Whole rupees with Indian digit grouping — paise would push these past the
// width of a stat tile without adding anything at this scale.
function money(v) {
  if (v === null || v === undefined) return '—';
  return `₹${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

function Stat({ icon: Icon, label, value, accent }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className={`mb-1 text-lg ${accent === 'danger' ? 'text-red-500' : 'text-brand-500'}`}><Icon /></div>
      <div className={`wrap-break-word text-xl font-extrabold sm:text-2xl ${accent === 'danger' ? 'text-red-600' : 'text-brand-700'}`}>{value ?? 0}</div>
      <div className={helperText}>{label}</div>
    </div>
  );
}

function LoanRow({ label, value }) {
  return (
    <div className="flex items-center justify-between border-b border-slate-100 py-2.5 last:border-b-0">
      <span className="text-sm font-semibold">{label}</span>
      <span>₹{Number(value || 0).toLocaleString('en-IN')}</span>
    </div>
  );
}
