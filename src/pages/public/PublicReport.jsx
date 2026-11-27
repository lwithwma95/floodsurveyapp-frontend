import { Fragment, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Pie } from "react-chartjs-2";
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from "chart.js";
import { FiDownload, FiRefreshCw, FiTool } from "react-icons/fi";
import client from "../../api/client";
import Header from "../../components/Header";
import Footer from "../../components/Footer";
import {
  card,
  cardTitle,
  helperText,
  tableWrap,
  btnSecondary,
  btnInline,
  errorText,
  pillActive,
  pillInactive,
} from "../../styles/ui";

ChartJS.register(ArcElement, Tooltip, Legend);

// Matches the Survey Progress pie: untagged members are "Pending" until a cadre
// marks them Affected or Not Affected.
const PIE_COLOURS = ["#f6fa02", "#f0020a", "#249608"];

// This report reads as a printed grid, so every cell is ruled — unlike the
// app's usual borderless tables. Defined locally on purpose: the shared th/td
// are used by the admin screens, which should keep their existing look.
const gridCell = "border border-slate-300 px-3 py-2.5 whitespace-nowrap";
const gridHead = `${gridCell} bg-slate-100 text-left text-xs font-bold text-slate-600`;
const gridBody = `${gridCell} text-sm`;

// Heavier rules at the edges of the "Affected Survey" group so its three child
// columns read as one block instead of three unrelated columns.
const groupL = "border-l-2 border-l-slate-500";
const groupR = "border-r-2 border-r-slate-500";

// The particular-breakdown tabs. Each entry is one grouped column pair:
// [heading, members-field, amount-field]. Driving the tables from config keeps
// the header, body and Grand Total footer in step automatically.
const AGRICULTURE_PARTS = [
  ["Paddy", "ag_paddy_members", "ag_paddy_amount"],
  ["Vegetables", "ag_vegetables_members", "ag_vegetables_amount"],
  ["Horticulture", "ag_horticulture_members", "ag_horticulture_amount"],
  ["Bee", "ag_bee_members", "ag_bee_amount"],
  ["Fishery", "ag_fishery_members", "ag_fishery_amount"],
];
const ENTERPRISE_PARTS = [
  ["Handloom", "ep_handloom_members", "ep_handloom_amount"],
  ["Food Processing", "ep_food_processing_members", "ep_food_processing_amount"],
  ["Shop/Tent/House", "ep_shop_members", "ep_shop_amount"],
  ["AGEY", "ep_agey_members", "ep_agey_amount"],
  ["Sakhi Express", "ep_sakhi_express_members", "ep_sakhi_express_amount"],
];
const LIVESTOCK_PARTS = [
  ["Cow/Buffalo", "ls_cow_members", "ls_cow_amount"],
  ["Pig", "ls_pig_members", "ls_pig_amount"],
  ["Goat", "ls_goat_members", "ls_goat_amount"],
  ["Poultry", "ls_poultry_members", "ls_poultry_amount"],
  ["Broiler", "ls_broiler_members", "ls_broiler_amount"],
];
// Loss Average tab. Each category contributes three adjacent columns —
// affected members, amount, then the average those two produce — so the
// arithmetic reads left to right within one category instead of the reader
// having to pair a count on the left with an average six columns away.
// [heading, members-field, amount-field, average-field]
const CATEGORY_COLUMNS = [
  ["Agriculture", "ag_total_members", "ag_total_amount", "avg_agriculture_loss"],
  ["EP", "ep_total_members", "ep_total_amount", "avg_enterprise_loss"],
  ["Livestock", "ls_total_members", "ls_total_amount", "avg_livestock_loss"],
];

const TABS = [
  { key: "progress", label: "District Wise Survey Progress" },
  { key: "agriculture", label: "Agriculture Affected" },
  { key: "enterprise", label: "Enterprise Affected" },
  { key: "livestock", label: "Livestock Affected" },
  { key: "average", label: "Loss Average" },
  { key: "loans", label: "Loans Details" },
];

// Loans Details tab. Each loan type contributes an adjacent member-count and
// amount pair, so the arithmetic reads left to right within one loan rather
// than the reader pairing a count with an amount five columns away — the same
// grouping the Loss Average tab uses.
// [heading, members-field, amount-field]
// The 4th element marks the group that also carries the moratorium consent
// columns. Only Bank Loan does: the moratorium is offered to bank-loan holders
// alone, so the three counts belong inside that group — between its Members
// count and its Outstanding total — where they add up to the Members figure
// immediately to their left.
const LOAN_COLUMNS = [
  ["SHG Loan", "loan_shg_members", "loan_shg_amount"],
  ["Bank Loan", "loan_bank_members", "loan_bank_amount", true],
  ["PMFME", "loan_pmfme_members", "loan_pmfme_amount"],
  ["CEF", "loan_cef_members", "loan_cef_amount"],
  ["AGEY", "loan_agey_members", "loan_agey_amount"],
];

// [heading, field]. NULL consent means the member was never asked.
const MORATORIUM_COLUMNS = [
  ["Moratorium Yes", "moratorium_yes"],
  ["Moratorium No", "moratorium_no"],
  ["Not Answered", "moratorium_pending"],
];

function n(v) {
  return Number(v) || 0;
}

function fmt(v) {
  return n(v).toLocaleString("en-IN");
}

function money(v) {
  return n(v).toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

// Avg. Loss = Amount / Member No. Used for both a district row and the Grand
// Total, so the total's average is the true overall average rather than a mean
// of district averages (which would weight a small district like a large one).
function perMember(amount, members) {
  const m = n(members);
  return m === 0 ? 0 : n(amount) / m;
}

// A member counts as surveyed once a cadre has triaged them either way; the
// rest are still Pending. Derived rather than stored so it can never disagree
// with the two columns it is built from.
function surveyedOf(r) {
  return n(r.not_affected) + n(r.affected);
}

function pct(part, whole) {
  const w = n(whole);
  if (w === 0) return "0.0%";
  return `${((n(part) / w) * 100).toFixed(1)}%`;
}

// Sum a column across districts — the Grand Total row and the summary boxes are
// both derived from the same district rows so they can never disagree.
function totalOf(rows, key) {
  return rows.reduce((sum, r) => sum + n(r[key]), 0);
}

function escapeCsv(v) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadCsv(filename, headers, rows) {
  const lines = [
    headers.map(escapeCsv).join(","),
    ...rows.map((r) => r.map(escapeCsv).join(",")),
  ];
  // Leading BOM so Excel reads it as UTF-8.
  const blob = new Blob(["﻿" + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function PublicReport() {
  const [rows, setRows] = useState(null);
  const [generatedAt, setGeneratedAt] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("progress");
  // Highest-loss table. The API always sends the top 100; topN just slices it,
  // so changing the dropdown is instant and costs no request.
  const [topLosses, setTopLosses] = useState([]);
  const [topN, setTopN] = useState(10);

  function load() {
    setLoading(true);
    setError("");
    client
      .get("/records/public-report")
      .then((r) => {
        setRows(r.data.districts || []);
        setTopLosses(r.data.top_losses || []);
        setGeneratedAt(r.data.generated_at || "");
      })
      .catch(() =>
        setError(
          "Could not load the report right now. Please try again in a moment.",
        ),
      )
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  if (loading) {
    return (
      <PageShell>
        <div className={helperText}>Loading report…</div>
      </PageShell>
    );
  }

  if (error) {
    return (
      <PageShell>
        <div className={card}>
          <div className={errorText}>{error}</div>
          <button
            className={`${btnSecondary} ${btnInline} mt-3`}
            onClick={load}
          >
            <FiRefreshCw /> Retry
          </button>
        </div>
      </PageShell>
    );
  }

  const totalMembers = totalOf(rows, "total_members");
  const notAffected = totalOf(rows, "not_affected");
  const affected = totalOf(rows, "affected");
  const pending = totalOf(rows, "pending");
  const completed = totalOf(rows, "survey_completed");
  // Two different rules, so two separate totals:
  //   affectedMmua    = flood_affected 1 AND mmua_grant 1 AND survey completed
  //   notAffectedMmua = flood_affected 2 AND mmua_grant 1 (no survey involved)
  const affectedMmua = totalOf(rows, "affected_mmua");
  const notAffectedMmua = totalOf(rows, "not_affected_mmua");
  const underProgress = totalOf(rows, "under_progress");
  // Members whose completed survey the Block Admin has decided on, Approved
  // or Rejected alike. Surveys still awaiting a decision are not counted.
  const validationCompleted = totalOf(rows, "validation_completed");
  const totalSurveyed = notAffected + affected;

  const pieData = {
    labels: ["Not Affected", "Affected", "Pending"],
    datasets: [
      {
        data: [notAffected, affected, pending],
        backgroundColor: PIE_COLOURS,
        borderWidth: 0,
      },
    ],
  };

  function exportCsv() {
    downloadCsv(
      "district_wise_survey_progress.csv",
      [
        "Sl.No",
        "District",
        "Total Member",
        "Total Surveyed Member",
        "Survey Progress",
        "Not Affected Members",
        "Not Affected MMUA Beneficiary",
        "Affected",
        "Affected Survey Complete",
        "Affected Validation Completed",
        "Affected MMUA Beneficiary",
        "Affected Survey Under Progress",
      ],
      [
        ...rows.map((r, i) => [
          i + 1,
          r.district,
          n(r.total_members),
          surveyedOf(r),
          pct(surveyedOf(r), r.total_members),
          n(r.not_affected),
          n(r.not_affected_mmua),
          n(r.affected),
          n(r.survey_completed),
          n(r.validation_completed),
          n(r.affected_mmua),
          n(r.under_progress),
        ]),
        [
          "",
          "Grand Total",
          totalMembers,
          totalSurveyed,
          pct(totalSurveyed, totalMembers),
          notAffected,
          notAffectedMmua,
          affected,
          completed,
          validationCompleted,
          affectedMmua,
          underProgress,
        ],
      ],
    );
  }

  return (
    <PageShell>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-red-800">
            Flood Survey Progress
          </h1>
          <p className={helperText}>
            Live progress across flood-affected districts of Assam
            {generatedAt
              ? ` · as of ${new Date(generatedAt).toLocaleString("en-IN")}`
              : ""}
          </p>
        </div>
        <div className="flex gap-2">
          {/* The sibling report. Restoration planning is a separate stage
              with its own audience, so it gets its own page rather than
              another tab on this one. */}
          <Link to="/restoration-report" className={`${btnSecondary} ${btnInline}`}>
            <FiTool /> Restoration Progress
          </Link>
          <button
            hidden
            className={`${btnSecondary} ${btnInline}`}
            onClick={load}
          >
            <FiRefreshCw /> Refresh
          </button>
          <button
            hidden
            className={`${btnSecondary} ${btnInline}`}
            onClick={exportCsv}
          >
            <FiDownload /> Export
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className={card}>
          <div className={helperText}>
            No flood-affected districts are currently published.
          </div>
        </div>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Total Members" value={fmt(totalMembers)} />
            <Stat
              label="Not Affected"
              value={fmt(notAffected)}
              tone="text-brand-700"
            />
            <Stat
              label="Affected"
              value={fmt(affected)}
              tone="text-orange-600"
            />
            <Stat
              label="Pending"
              value={fmt(pending)}
              tone="text-emerald-700"
            />
          </div>

          <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className={`${card} mb-0`}>
              <div className={cardTitle}>Survey Progress</div>
              <div className="mx-auto h-72 max-w-sm">
                <Pie
                  data={pieData}
                  options={{
                    maintainAspectRatio: false,
                    plugins: {
                      legend: {
                        position: "bottom",
                        labels: { boxWidth: 12, font: { size: 12 } },
                      },
                      tooltip: {
                        callbacks: {
                          label: (c) =>
                            `${c.label}: ${fmt(c.raw)} (${pct(c.raw, totalMembers)})`,
                        },
                      },
                    },
                  }}
                />
              </div>
            </div>

            <div className={`${card} mb-0`}>
              <div className={cardTitle}>Affected Members</div>
              <SummaryRow
                label="Survey Completed"
                value={completed}
                of={affected}
              />
              <SummaryRow
                label="Affected MMUA Beneficiary"
                value={affectedMmua}
                of={affected}
              />
              <SummaryRow
                label="Survey Not Completed"
                value={underProgress}
                of={affected}
              />
              {/* Not-Affected beneficiaries are a different population, so they
                  are shown against the Not Affected total, not the Affected one. */}
              {/* <SummaryRow
                label="Not Affected MMUA Beneficiary"
                value={notAffectedMmua}
                of={notAffected}
              /> */}
              <div className="mt-3 flex items-center justify-between rounded-lg bg-brand-50 p-3">
                <span className="text-sm font-bold text-brand-700">
                  Total Affected
                </span>
                <span className="text-lg font-extrabold text-brand-700">
                  {fmt(affected)}
                </span>
              </div>
            </div>
          </div>

          <div className={card}>
            <div className={cardTitle}>
              {TABS.find((t) => t.key === tab)?.label}
            </div>
            <div className="mb-3 flex flex-wrap gap-2">
              {TABS.map((t) => (
                <button
                  key={t.key}
                  className={tab === t.key ? pillActive : pillInactive}
                  onClick={() => setTab(t.key)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {/* {tab !== "progress" && (
              <div className={`${helperText} mb-2`}>
                {tab === "average"
                  ? "Mean loss per member who reported that kind of loss, from completed surveys."
                  : "“Member No” is the number of members reporting that item; “Amount” is their combined loss."}
              </div>
            )} */}

            {tab === "agriculture" && <PartsTable rows={rows} parts={AGRICULTURE_PARTS} />}
            {tab === "enterprise" && <PartsTable rows={rows} parts={ENTERPRISE_PARTS} />}
            {tab === "livestock" && <PartsTable rows={rows} parts={LIVESTOCK_PARTS} />}
            {tab === "average" && <AverageTable rows={rows} />}
            {tab === "loans" && <LoansTable rows={rows} />}

            {tab === "progress" && (
            <div className={tableWrap}>
              <table className="w-full border-collapse border border-slate-300 text-sm">
                <thead>
                  {/* Two header rows: "Not Affected" and "Affected Survey" each
                      span their own sub-columns. */}
                  <tr>
                    <th className={gridHead} rowSpan={2}>
                      Sl.No
                    </th>
                    <th className={gridHead} rowSpan={2}>
                      District
                    </th>
                    <th className={gridHead} rowSpan={2}>
                      Total Member
                    </th>
                    <th className={gridHead} rowSpan={2}>
                      Total Surveyed Member
                    </th>
                    <th className={gridHead} rowSpan={2}>
                      Survey Progress
                    </th>
                    <th
                      className={`${gridHead} ${groupL} ${groupR} border-b-2 border-b-slate-500`}
                      colSpan={2}
                      style={{ textAlign: "center", verticalAlign: "middle" }}
                    >
                      Not Affected
                    </th>
                    {/* <th className={gridHead} >
                      Affected
                    </th> */}
                    <th
                      className={`${gridHead} ${groupL} ${groupR} border-b-2 border-b-slate-500`}
                      colSpan={5}
                      style={{ textAlign: "center", verticalAlign: "middle" }}
                    >
                      Affected 
                    </th>
                  </tr>
                  <tr>
                    <th className={`${gridHead} ${groupL}`}>Members</th>
                    <th className={`${gridHead} ${groupR}`}>MMUA Bene</th>
                    <th className={`${gridHead} ${groupL}`}>Members</th>
                    <th className={gridHead}>Survey Completed</th>
                    <th className={gridHead}>Validation Completed</th>
                    <th className={gridHead}>MMUA Bene</th>
                    <th className={`${gridHead} ${groupR}`}>Under Progress</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className={gridBody}>{i + 1}</td>
                      <td className={`${gridBody} font-semibold`}>
                        {r.district}
                      </td>
                      <td className={gridBody}>{fmt(r.total_members)}</td>
                      <td className={gridBody}>{fmt(surveyedOf(r))}</td>
                      <td className={gridBody}>
                        {pct(surveyedOf(r), r.total_members)}
                      </td>
                      <td className={`${gridBody} ${groupL}`}>
                        {fmt(r.not_affected)}
                      </td>
                      <td className={`${gridBody} ${groupR}`}>
                        {fmt(r.not_affected_mmua)}
                      </td>
                      <td className={`${gridBody} ${groupL}`}>{fmt(r.affected)}</td>
                      <td className={`${gridBody}`}>
                        {fmt(r.survey_completed)}
                      </td>
                      <td className={gridBody}>
                        {fmt(r.validation_completed)}
                      </td>
                      <td className={gridBody}>{fmt(r.affected_mmua)}</td>
                      <td className={`${gridBody} ${groupR}`}>
                        {fmt(r.under_progress)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 font-bold">
                    <td
                      className={`${gridBody} border-t-2 border-t-slate-500`}
                      colSpan={2}
                    >
                      Grand Total
                    </td>
                    <td className={`${gridBody} border-t-2 border-t-slate-500`}>
                      {fmt(totalMembers)}
                    </td>
                    <td className={`${gridBody} border-t-2 border-t-slate-500`}>
                      {fmt(totalSurveyed)}
                    </td>
                    <td className={`${gridBody} border-t-2 border-t-slate-500`}>
                      {pct(totalSurveyed, totalMembers)}
                    </td>
                    <td
                      className={`${gridBody} ${groupL} border-t-2 border-t-slate-500`}
                    >
                      {fmt(notAffected)}
                    </td>
                    <td
                      className={`${gridBody} ${groupR} border-t-2 border-t-slate-500`}
                    >
                      {fmt(notAffectedMmua)}
                    </td>
                    <td className={`${gridBody} ${groupL} border-t-2 border-t-slate-500`}>
                      {fmt(affected)}
                    </td>
                    <td
                      className={`${gridBody} border-t-2 border-t-slate-500`}
                    >
                      {fmt(completed)}
                    </td>
                    <td className={`${gridBody} border-t-2 border-t-slate-500`}>
                      {fmt(validationCompleted)}
                    </td>
                    <td className={`${gridBody} border-t-2 border-t-slate-500`}>
                      {fmt(affectedMmua)}
                    </td>
                    <td
                      className={`${gridBody} ${groupR} border-t-2 border-t-slate-500`}
                    >
                      {fmt(underProgress)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
            )}
          </div>

          <TopLossCard rows={topLosses} topN={topN} onTopN={setTopN} />
        </>
      )}
    </PageShell>
  );
}

const TOP_N_OPTIONS = [10, 25, 50, 100];

// Worst-hit individual members, ranked by combined agriculture + enterprise +
// livestock loss. Sits below the District Wise Survey Progress card.
function TopLossCard({ rows, topN, onTopN }) {
  const shown = rows.slice(0, topN);
  const total = shown.reduce((a, r) => a + n(r.total_loss), 0);
  return (
    <div className={card}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className={cardTitle} style={{ marginBottom: 0 }}>
          Highest Loss — Top {topN} Members
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          Show
          <select
            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm font-semibold text-slate-700"
            value={topN}
            onChange={(e) => onTopN(Number(e.target.value))}
          >
            {TOP_N_OPTIONS.map((v) => (
              <option key={v} value={v}>
                Top {v}
              </option>
            ))}
          </select>
        </label>
      </div>

      {shown.length === 0 ? (
        <div className={helperText}>No completed surveys with a recorded loss yet.</div>
      ) : (
        <div className={tableWrap}>
          <table className="w-full border-collapse border border-slate-300 text-sm">
            <thead>
              <tr>
                <th className={gridHead}>Sl.No</th>
                <th className={gridHead}>District</th>
                <th className={gridHead}>Block</th>
                <th className={gridHead}>Gram Panchayat</th>
                <th className={gridHead}>Village</th>
                <th className={gridHead}>SHG</th>
                <th className={gridHead}>Member</th>
                <th className={gridHead}>Total Loss (₹)</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r, i) => (
                <tr key={`${r.member_name}-${i}`} className="hover:bg-slate-50">
                  <td className={gridBody}>{i + 1}</td>
                  <td className={`${gridBody} font-semibold`}>{r.district_name || "—"}</td>
                  <td className={gridBody}>{r.block_name || "—"}</td>
                  <td className={gridBody}>{r.panchayat_name || "—"}</td>
                  <td className={gridBody}>{r.village_name || "—"}</td>
                  <td className={gridBody}>{r.shg_name || "—"}</td>
                  <td className={gridBody}>{r.member_name || "—"}</td>
                  <td className={`${gridBody} font-semibold`}>₹{money(r.total_loss)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-bold">
                <td className={`${gridBody} border-t-2 border-t-slate-500`} colSpan={7}>
                  Total of these {shown.length}
                </td>
                <td className={`${gridBody} border-t-2 border-t-slate-500`}>₹{money(total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}

// Loans Details. Outstanding loan burden per district, by loan type.
//
// "Members" is the number of members carrying that loan with a balance above
// zero — not a count of loans — so a member with an SHG and a bank loan appears
// in both columns but only once in the Total. That is why the Total members
// column is its own aggregate rather than the sum of the five to its left, and
// it will normally read lower than that sum.
function LoansTable({ rows }) {
  const totalMembers = totalOf(rows, "loan_any_members");
  const totalAmount = totalOf(rows, "loan_total_amount");
  return (
    <div className={tableWrap}>
      <table className="w-full border-collapse border border-slate-300 text-sm">
        <thead>
          <tr>
            <th className={gridHead}>Sl.No</th>
            <th className={gridHead}>District</th>
             
            {LOAN_COLUMNS.map(([lbl, , , withMoratorium]) => (
              <Fragment key={lbl}>
                <th className={`${gridHead} ${groupL}`}>{lbl} Members</th>
                {withMoratorium &&
                  MORATORIUM_COLUMNS.map(([heading]) => (
                    <th key={heading} className={gridHead}>
                      {heading}
                    </th>
                  ))}
                <th className={`${gridHead} ${groupR}`}>{lbl} Outstanding (₹)</th>
              </Fragment>
            ))}
            <th className={`${gridHead} ${groupL}`}>Total Members</th>
            <th className={`${gridHead} ${groupR}`}>Total Outstanding (₹)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id} className="hover:bg-slate-50">
              <td className={gridBody}>{i + 1}</td>
              <td className={`${gridBody} font-semibold`}>{r.district}</td>
              {LOAN_COLUMNS.map(([lbl, mKey, aKey, withMoratorium]) => (
                <Fragment key={lbl}>
                  <td className={`${gridBody} ${groupL}`}>{fmt(r[mKey])}</td>
                  {withMoratorium &&
                    MORATORIUM_COLUMNS.map(([heading, key]) => (
                      <td key={heading} className={gridBody}>
                        {fmt(r[key])}
                      </td>
                    ))}
                  <td className={`${gridBody} ${groupR}`}>₹{money(r[aKey])}</td>
                </Fragment>
              ))}
              <td className={`${gridBody} ${groupL} font-semibold`}>{fmt(r.loan_any_members)}</td>
              <td className={`${gridBody} ${groupR} font-semibold`}>₹{money(r.loan_total_amount)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="bg-slate-100 font-bold">
            <td className={`${gridBody} border-t-2 border-t-slate-500`} colSpan={2}>
              Grand Total
            </td>
            {LOAN_COLUMNS.map(([lbl, mKey, aKey, withMoratorium]) => (
              <Fragment key={lbl}>
                <td className={`${gridBody} ${groupL} border-t-2 border-t-slate-500`}>{fmt(totalOf(rows, mKey))}</td>
                {withMoratorium &&
                  MORATORIUM_COLUMNS.map(([heading, key]) => (
                    <td key={heading} className={`${gridBody} border-t-2 border-t-slate-500`}>
                      {fmt(totalOf(rows, key))}
                    </td>
                  ))}
                <td className={`${gridBody} ${groupR} border-t-2 border-t-slate-500`}>₹{money(totalOf(rows, aKey))}</td>
              </Fragment>
            ))}
            <td className={`${gridBody} ${groupL} border-t-2 border-t-slate-500`}>{fmt(totalMembers)}</td>
            <td className={`${gridBody} ${groupR} border-t-2 border-t-slate-500`}>₹{money(totalAmount)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

// Agriculture / Enterprise / Livestock Affected. Each particular is a grouped
// header spanning its "Member No" and "Amount" columns, bounded by the same
// heavy rules used on the progress tab, with a Grand Total footer.
function PartsTable({ rows, parts }) {
  const totals = parts.map(([, mKey, aKey]) => ({
    members: rows.reduce((s, r) => s + n(r[mKey]), 0),
    amount: rows.reduce((s, r) => s + n(r[aKey]), 0),
  }));
  return (
    <div className={tableWrap}>
      <table className="w-full border-collapse border border-slate-300 text-sm">
        <thead>
          <tr>
            <th className={gridHead} rowSpan={2}>Sl.No</th>
            <th className={gridHead} rowSpan={2}>District</th>
            {parts.map(([label]) => (
              <th
                key={label}
                className={`${gridHead} ${groupL} ${groupR} border-b-2 border-b-slate-500`}
                colSpan={3}
                style={{ textAlign: "center", verticalAlign: "middle" }}
              >
                {label}
              </th>
            ))}
          </tr>
          <tr>
            {parts.map(([label]) => (
              <Fragment key={label}>
                <th className={`${gridHead} ${groupL}`}>Member No</th>
                <th className={gridHead}>Amount</th>
                <th className={`${gridHead} ${groupR}`}>Avg. Loss</th>
              </Fragment>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id} className="hover:bg-slate-50">
              <td className={gridBody}>{i + 1}</td>
              <td className={`${gridBody} font-semibold`}>{r.district}</td>
              {parts.map(([label, mKey, aKey]) => (
                <Fragment key={label}>
                  <td className={`${gridBody} ${groupL}`}>{fmt(r[mKey])}</td>
                  <td className={gridBody}>₹{money(r[aKey])}</td>
                  <td className={`${gridBody} ${groupR}`}>₹{money(perMember(r[aKey], r[mKey]))}</td>
                </Fragment>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="bg-slate-100 font-bold">
            <td className={`${gridBody} border-t-2 border-t-slate-500`} colSpan={2}>
              Grand Total
            </td>
            {totals.map((t, i) => (
              <Fragment key={parts[i][0]}>
                <td className={`${gridBody} ${groupL} border-t-2 border-t-slate-500`}>{fmt(t.members)}</td>
                <td className={`${gridBody} border-t-2 border-t-slate-500`}>₹{money(t.amount)}</td>
                <td className={`${gridBody} ${groupR} border-t-2 border-t-slate-500`}>₹{money(perMember(t.amount, t.members))}</td>
              </Fragment>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

// Average loss per affected member from the PREVIOUS assessment, supplied as a
// fixed reference so this year's figure can be read against it.
//
// Hardcoded rather than fetched: it is historical data from an assessment this
// system did not run, so there is no table to read it from and nothing to keep
// it in step with. Keyed by district_name as the API returns it, matched
// case-insensitively so a change of casing upstream shows a dash rather than
// silently pairing the wrong number with a district.
const PREVIOUS_AVG_LOSS = {
  CHARAIDEO: 16479,
  GOLAGHAT: 26448,
  JORHAT: 22077,
  SIVASAGAR: 24271,
};

function previousAvgLoss(district) {
  if (!district) return null;
  const key = String(district).trim().toUpperCase();
  return Object.prototype.hasOwnProperty.call(PREVIOUS_AVG_LOSS, key)
    ? PREVIOUS_AVG_LOSS[key]
    : null;
}

// Loss Average. The footer is the mean across districts that actually reported
// a loss of that kind — averaging the district averages including zeros would
// understate it.
function AverageTable({ rows }) {
  const totalLossMembers = totalOf(rows, "loss_members");
  const totalLossAmount = totalOf(rows, "total_loss_amount");
  return (
    <div className={tableWrap}>
      <table className="w-full border-collapse border border-slate-300 text-sm">
        <thead>
          <tr>
            <th className={gridHead}>Sl.No</th>
            <th className={gridHead}>District</th>
            {CATEGORY_COLUMNS.map(([label]) => (
              <Fragment key={label}>
                <th className={`${gridHead} ${groupL}`}>Total {label} Affected Member</th>
                <th className={gridHead}>Total {label} Amount (₹)</th>
                <th className={`${gridHead} ${groupR}`}>{label} Average Loss (₹)</th>
              </Fragment>
            ))}
            <th className={`${gridHead} ${groupL}`}>Total Member Affected</th>
            <th className={gridHead}>Total Loss Amount (₹)</th>
            <th className={`${gridHead} ${groupR}`}>Avg. Loss Amount (₹)</th>
            <th className={`${gridHead} ${groupR}`}>Prev. Avg Loss Amount (₹)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id} className="hover:bg-slate-50">
              <td className={gridBody}>{i + 1}</td>
              <td className={`${gridBody} font-semibold`}>{r.district}</td>
              {CATEGORY_COLUMNS.map(([label, mKey, aKey, avgKey]) => (
                <Fragment key={label}>
                  <td className={`${gridBody} ${groupL}`}>{fmt(r[mKey])}</td>
                  <td className={gridBody}>₹{money(r[aKey])}</td>
                  <td className={`${gridBody} ${groupR}`}>₹{money(r[avgKey])}</td>
                </Fragment>
              ))}
              <td className={`${gridBody} ${groupL}`}>{fmt(r.loss_members)}</td>
              <td className={gridBody}>₹{money(r.total_loss_amount)}</td>
              <td className={`${gridBody} ${groupR}`}>
                ₹{money(perMember(r.total_loss_amount, r.loss_members))}
              </td>
              <td className={`${gridBody} ${groupR}`}>
                {previousAvgLoss(r.district) === null
                  ? "—"
                  : `₹${money(previousAvgLoss(r.district))}`}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          {/* Every footer average is total amount / total members, matching the
              two cells immediately to its left. Averaging the district averages
              instead would let a 3-member district weigh as much as a 3,000-
              member one, and would visibly disagree with its own neighbours. */}
          <tr className="bg-slate-100 font-bold">
            <td className={`${gridBody} border-t-2 border-t-slate-500`} colSpan={2}>
              Grand Total
            </td>
            {CATEGORY_COLUMNS.map(([label, mKey, aKey]) => {
              const members = totalOf(rows, mKey);
              const amount = totalOf(rows, aKey);
              return (
                <Fragment key={label}>
                  <td className={`${gridBody} ${groupL} border-t-2 border-t-slate-500`}>{fmt(members)}</td>
                  <td className={`${gridBody} border-t-2 border-t-slate-500`}>₹{money(amount)}</td>
                  <td className={`${gridBody} ${groupR} border-t-2 border-t-slate-500`}>
                    ₹{money(perMember(amount, members))}
                  </td>
                </Fragment>
              );
            })}
            <td className={`${gridBody} ${groupL} border-t-2 border-t-slate-500`}>
              {fmt(totalLossMembers)}
            </td>
            <td className={`${gridBody} border-t-2 border-t-slate-500`}>
              ₹{money(totalLossAmount)}
            </td>
            <td className={`${gridBody} ${groupR} border-t-2 border-t-slate-500`}>
              ₹{money(perMember(totalLossAmount, totalLossMembers))}
            </td>
            {/* No grand total for the previous figure. Every other average in
                this footer is total amount / total members; the previous data
                is averages only, with no member counts behind them, so the same
                calculation is not available. A plain mean of four district
                averages would weight a small district like a large one — the
                very thing the note above warns against — so it is left blank
                rather than shown as a number that cannot be reconciled. */}
            <td className={`${gridBody} ${groupR} border-t-2 border-t-slate-500`}>₹22,930  </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function PageShell({ children }) {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-6xl flex-1 p-4">{children}</main>
      <Footer />
    </div>
  );
}

function Stat({ label, value, tone }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <div
        className={`wrap-break-word text-xl font-extrabold sm:text-2xl ${tone || "text-slate-800"}`}
      >
        {value}
      </div>
      <div className={helperText}>{label}</div>
    </div>
  );
}

function SummaryRow({ label, value, of }) {
  return (
    <div className="flex items-center justify-between border-b border-slate-100 py-2.5 last:border-b-0">
      <span className="text-sm font-semibold">{label}</span>
      <span className="text-sm">
        {fmt(value)} <span className={helperText}>({pct(value, of)})</span>
      </span>
    </div>
  );
}
