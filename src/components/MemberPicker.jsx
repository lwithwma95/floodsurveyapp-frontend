import { useEffect, useRef, useState } from 'react';
import { FiSearch, FiUserCheck, FiRefreshCw, FiAlertTriangle, FiCheck, FiArrowLeft, FiArrowRight, FiRotateCcw } from 'react-icons/fi';
import client from '../api/client';
import Modal from './Modal';
import { input, label, btnPrimary, btnSecondary, btnInline, helperText, tableWrap, th, td } from '../styles/ui';

// survey_status (set once a member's survey has actually been opened/started
// via "Proceed") takes priority over the plain flood_affected tag for the
// badge text.
function statusLabel(m) {
  const status = Number(m.survey_status);
  if (status === 1) return 'Survey Completed';
  if (status === 2) return 'Survey Under Process';
  const fa = Number(m.flood_affected);
  if (fa === 1) return 'Affected';
  if (fa === 2) return 'Not Affected';
  return 'Not Survey';
}

// The Affected Member List's Action button only ever distinguishes "nothing
// started yet" from "a survey record already exists" — the Status column
// carries the completed/not-completed distinction, so the button doesn't
// need to.
function actionLabel(m) {
  if (isValidated(m)) return 'Validated';
  return m.survey_status ? 'Edit Survey' : 'New Survey';
}

// A survey the Block Admin has Approved (1) or Rejected (2) is frozen. The API
// enforces this on PUT /surveys/:id; showing it here means the cadre sees a
// disabled button rather than tapping through and hitting the error.
function isValidated(m) {
  return Number(m.validate) === 1 || Number(m.validate) === 2;
}

function actionButtonClass(m) {
  if (isValidated(m)) {
    return 'inline-flex cursor-not-allowed items-center gap-1.5 rounded-md bg-slate-200 px-4 py-2 text-xs font-bold text-slate-500';
  }
  return m.survey_status
    ? 'inline-flex items-center gap-1.5 rounded-md bg-amber-500 px-4 py-2 text-xs font-bold text-white hover:bg-amber-600'
    : 'inline-flex items-center gap-1.5 rounded-md bg-brand-600 px-4 py-2 text-xs font-bold text-white hover:bg-brand-700';
}

function completionLabel(m) {
  return Number(m.survey_status) === 1 ? 'Survey Completed' : 'Not Survey Yet';
}

function completionBadgeClass(m) {
  return Number(m.survey_status) === 1
    ? 'rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700'
    : 'rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-500';
}

function cardTone(flood_affected) {
  if (Number(flood_affected) === 1) return 'border-red-200 bg-red-50';
  if (Number(flood_affected) === 2) return 'border-emerald-200 bg-emerald-50';
  return 'border-slate-200 bg-white';
}

function badgeTone(m) {
  const status = Number(m.survey_status);
  if (status === 1) return 'bg-emerald-100 text-emerald-700';
  if (status === 2) return 'bg-amber-100 text-amber-700';
  const fa = Number(m.flood_affected);
  if (fa === 1) return 'bg-red-100 text-red-700';
  if (fa === 2) return 'bg-emerald-100 text-emerald-700';
  return 'bg-slate-200 text-slate-500';
}

/**
 * Given a shg_code, lets the cadre triage every member in the SHG as
 * Affected/Not Affected (confirmed via a dialog, saved straight to
 * members.flood_affected) without leaving this list — tagging never jumps
 * into the survey wizard by itself. Once tagged (either way), a Reset button
 * clears the tag back to untouched so both Affected/Not Affected reappear.
 * Once at least one member is tagged Affected, a "Proceed for Survey" button
 * switches to a second, tabular view (Sl.No / Member Name / Member Code /
 * Phone Number / Status / Action) listing only the Affected members; Status
 * shows Survey Completed / Not Survey Yet, and the Action button is New
 * Survey (brand blue, no survey record yet) or Edit Survey (amber, a draft or
 * completed survey already exists) — that button is the only thing that
 * actually selects a member into the wizard (onSelect).
 *
 * Once a member is selected, the search/list is hidden in favor of a compact
 * summary + "Change Member" button. The parent (SurveyForm) only actually
 * renders this component while on the General step, so it fully unmounts and
 * remounts every time the cadre navigates away and back — after a submit, the
 * parent passes initialView="proceed" (plus a bumped refreshKey) so the
 * remount lands back on the Affected Member List with fresh Status/Action
 * data instead of resetting to the tagging list.
 */
export default function MemberPicker({ shgCode, value, onSelect, onClear, refreshKey, initialView }) {
  const [members, setMembers] = useState([]);
  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [confirmTarget, setConfirmTarget] = useState(null); // { member, choice }
  // '' (Select), '1' (Yes) or '2' (No) — only collected on the Not Affected
  // path, where Confirm stays disabled until one of Yes/No is picked.
  const [mmuaGrant, setMmuaGrant] = useState('');
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState(initialView || 'list'); // 'list' | 'proceed'
  // Captured once at first render (useRef's argument is ignored on re-renders)
  // so the reset-on-change effect below can tell "shgCode genuinely changed"
  // apart from "this is the initial mount" — a plain "have I run once" ref
  // flag isn't safe here since React StrictMode double-invokes effects in dev.
  const prevShgCode = useRef(shgCode);

  // refreshKey lets the parent force a refetch (e.g. right after a survey is
  // submitted) without resetting which view (list/proceed) is showing — only
  // the shgCode change below resets that.
  useEffect(() => {
    if (shgCode) client.get('/lookups/members', { params: { shg_code: shgCode } }).then((r) => setMembers(r.data));
    else setMembers([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shgCode, refreshKey]);

  // Only reset the view when shgCode actually changes while this component
  // stays mounted (e.g. the cadre picks a different SHG) — not on the initial
  // mount, which needs to respect the initialView prop instead.
  useEffect(() => {
    if (prevShgCode.current !== shgCode) {
      setView('list');
      setSearch('');
      setSearchResults(null);
      prevShgCode.current = shgCode;
    }
  }, [shgCode]);

  function doSearch() {
    if (!search.trim()) {
      setSearchResults(null);
      return;
    }
    client.get('/lookups/members', { params: { search: search.trim() } }).then((r) => setSearchResults(r.data));
  }

  function updateLocalMember(member_code, patch) {
    setMembers((prev) => prev.map((r) => (r.member_code === member_code ? { ...r, ...patch } : r)));
    setSearchResults((prev) => (prev ? prev.map((r) => (r.member_code === member_code ? { ...r, ...patch } : r)) : prev));
  }

  function memberPayload(m) {
    return {
      member_code: m.member_code,
      member_name: m.member_name,
      member_id: m.member_id,
      mobile_number: m.phone_no,
      shg_code: m.shg_code,
      shg_name: m.shg_name,
      clf_code: m.clf_code,
      vo_code: m.vo_code,
      district_id: m.district_id,
      block_id: m.block_id,
      panchayat_id: m.panchayat_id,
      village_id: m.village_id,
      _panchayat_name: m.panchayat_name,
      _village_name: m.village_name,
      _clf_name: m.clf_name,
      _vo_name: m.vo_name,
      flood_affected: m.flood_affected,
      // 0 means "not asked" in the DB; the Loans-step dropdown uses "" for that
      // so it renders as "Select" rather than a bogus option.
      mmua_grant: m.mmua_grant ? String(m.mmua_grant) : "",
    };
  }

  // Tagging Affected/Not Affected only ever updates members.flood_affected (and
  // members.mmua_grant on the Not Affected path) — it never selects the member
  // into the survey wizard by itself anymore.
  async function confirmChoice() {
    if (!confirmTarget) return;
    const { member: m, choice } = confirmTarget;
    const payload = { flood_affected: choice };
    if (choice === 2) payload.mmua_grant = Number(mmuaGrant);
    setSaving(true);
    try {
      await client.put(`/lookups/members/${m.member_code}/flood-affected`, payload);
      updateLocalMember(m.member_code, {
        flood_affected: choice,
        ...(choice === 2 ? { mmua_grant: Number(mmuaGrant) } : {}),
      });
    } finally {
      setSaving(false);
      setConfirmTarget(null);
      setMmuaGrant('');
    }
  }

  function openConfirm(member, choice) {
    // Prefill from whatever is already stored so re-tagging a member shows
    // their previous answer rather than resetting to "Select".
    setMmuaGrant(choice === 2 && member.mmua_grant ? String(member.mmua_grant) : '');
    setConfirmTarget({ member, choice });
  }

  // Reset undoes a Not-Affected tag immediately, no confirmation needed —
  // it's a low-stakes correction, not a destructive action.
  async function resetMember(m) {
    await client.put(`/lookups/members/${m.member_code}/flood-affected`, { flood_affected: null });
    // Mirrors the server, which clears mmua_grant alongside the flood tag.
    updateLocalMember(m.member_code, { flood_affected: null, mmua_grant: 0 });
  }

  const list = searchResults !== null ? searchResults : members;
  const selected = value && value.member_code;
  const affectedMembers = members.filter((m) => Number(m.flood_affected) === 1);

  if (selected) {
    return (
      <div className={`flex items-center justify-between gap-2 rounded-xl border p-3 ${cardTone(value.flood_affected)}`}>
        <div className="flex items-center gap-2">
          <FiUserCheck className="shrink-0 text-lg text-brand-600" />
          <div>
            <div className="flex items-center gap-2 font-bold">
              {value.member_name}
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${badgeTone(value)}`}>{statusLabel(value)}</span>
            </div>
            <div className={helperText}>Member ID: {value.member_id || '—'} · {value.mobile_number || 'No phone'}</div>
          </div>
        </div>
        <button type="button" className={`${btnSecondary} ${btnInline} shrink-0`} onClick={onClear}>
          <FiRefreshCw /> Change Member
        </button>
      </div>
    );
  }

  if (view === 'proceed') {
    return (
      <div className="flex flex-col gap-4">
        <button type="button" className={`${btnSecondary} ${btnInline} self-start`} onClick={() => setView('list')}>
          <FiArrowLeft /> Back to Member List
        </button>

        {affectedMembers.length === 0 ? (
          <div className={helperText}>No members marked Affected yet. Go back and tag members first.</div>
        ) : (
          <div className={tableWrap}>
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className={th}>Sl.No</th>
                  <th className={th}>Member Name</th>
                  <th className={th}>Member Code</th>
                  <th className={th}>Phone Number</th>
                  <th className={th}>Status</th>
                  <th className={th}>Action</th>
                </tr>
              </thead>
              <tbody>
                {affectedMembers.map((m, i) => (
                  <tr key={m.member_code} className="hover:bg-slate-50">
                    <td className={td}>{i + 1}</td>
                    <td className={td}>{m.member_name}</td>
                    <td className={td}>{m.member_code}</td>
                    <td className={td}>{m.phone_no || '—'}</td>
                    <td className={td}>
                      <span className={completionBadgeClass(m)}>{completionLabel(m)}</span>
                    </td>
                    <td className={td}>
                      <button
                        type="button"
                        className={actionButtonClass(m)}
                        disabled={isValidated(m)}
                        title={isValidated(m) ? 'Validated by the Block Admin — this survey can no longer be edited' : undefined}
                        onClick={() => onSelect(memberPayload(m))}
                      >
                        {actionLabel(m)} {!isValidated(m) && <FiArrowRight />}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label className={label}>Find Member (name / phone / member ID)</label>
        <div className="flex gap-2">
          <input className={input} value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && doSearch()} placeholder="Type to search" />
          <button type="button" className={`${btnSecondary} ${btnInline}`} onClick={doSearch}>
            <FiSearch />
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {list.length === 0 && (
          <div className={helperText}>{shgCode ? 'No members found for this SHG yet.' : 'Select an SHG above, or search by name/phone.'}</div>
        )}
        {list.map((m) => (
          <div key={m.member_code} className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 ${cardTone(m.flood_affected)}`}>
            <div>
              <div className="flex items-center gap-2 font-bold">
                {m.member_name}
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${badgeTone(m)}`}>{statusLabel(m)}</span>
              </div>
              <div className={helperText}>{m.gender || ''} · {m.phone_no || 'No phone'} · {m.member_code}</div>
            </div>
            <div className="flex shrink-0 gap-2">
              {!m.flood_affected && (
                <>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 rounded-md bg-red-50 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-100"
                    onClick={() => openConfirm(m, 1)}
                  >
                    <FiAlertTriangle /> Affected
                  </button>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-600 hover:bg-emerald-100"
                    onClick={() => openConfirm(m, 2)}
                  >
                    <FiCheck /> Not Affected
                  </button>
                </>
              )}
              {/* Reset clears the flood tag (and the MMUA answer with it). Once
                  the Block Admin has validated the member's survey that tag is
                  part of what they signed off, so the button is withheld rather
                  than disabled — there is nothing the cadre can do about it, and
                  a greyed-out control just invites the question. */}
              {!!m.flood_affected && !isValidated(m) && (
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200"
                  onClick={() => resetMember(m)}
                >
                  <FiRotateCcw /> Reset
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {searchResults === null && shgCode && (
        <button
          type="button"
          className={btnPrimary}
          disabled={affectedMembers.length === 0}
          onClick={() => setView('proceed')}
        >
          Proceed for Survey {affectedMembers.length > 0 ? `(${affectedMembers.length})` : ''}
        </button>
      )}

      {confirmTarget && (
        <Modal
          title="Confirm Status"
          onClose={() => {
            if (saving) return;
            setConfirmTarget(null);
            setMmuaGrant('');
          }}
        >
          <p className="mb-4 text-sm text-slate-700">
            Do you want to mark <span className="font-bold">{confirmTarget.member.member_name}</span> as{' '}
            <span className="font-bold">{confirmTarget.choice === 1 ? 'affected' : 'not affected'}</span>?
          </p>

          {/* Asked only on the Not Affected path — these members never reach the
              survey form, so this dialog is the one place their MMUA status can
              be captured. Confirm stays disabled until Yes or No is chosen. */}
          {confirmTarget.choice === 2 && (
            <div className="mb-4 flex flex-col gap-1">
              <label className={label} htmlFor="mmua-grant">MMUA Beneficiary *</label>
              <select
                id="mmua-grant"
                className={input}
                value={mmuaGrant}
                disabled={saving}
                onChange={(e) => setMmuaGrant(e.target.value)}
              >
                <option value="">Select</option>
                <option value="1">Yes</option>
                <option value="2">No</option>
              </select>
            </div>
          )}

          <div className="flex gap-3">
            <button
              type="button"
              className={btnSecondary}
              disabled={saving}
              onClick={() => {
                setConfirmTarget(null);
                setMmuaGrant('');
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className={btnPrimary}
              disabled={saving || (confirmTarget.choice === 2 && !mmuaGrant)}
              onClick={confirmChoice}
            >
              {saving ? 'Saving…' : 'Confirm'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
