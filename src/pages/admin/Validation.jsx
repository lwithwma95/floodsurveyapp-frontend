import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FiShield, FiEye, FiRotateCcw, FiSearch, FiX, FiEdit3, FiCheckCircle } from 'react-icons/fi';
import client from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import Modal from '../../components/Modal';
import SurveyDetail from '../../components/SurveyDetail';
import {
  input,
  label,
  card,
  cardTitle,
  helperText,
  errorText,
  btnPrimary,
  btnPrimaryInline,
  btnSecondary,
  btnInline,
  btnCompact,
  tableWrap,
  th,
  td,
  badgeSuccess,
  badgeDanger,
  badgeWarning,
  badgeMuted,
} from '../../styles/ui';

// Survey validation.
//
// One page for all three admin roles; they differ only in where the drilldown
// starts and what may be done at the end of it:
//
//   block_admin     GP -> Village -> SHG, Approve / Reject
//   district_admin  Block -> GP -> Village -> SHG, Reset
//   state_admin     District -> Block -> GP -> Village -> SHG, read-only
//
// The levels above a user's own are simply not rendered, since the API forces
// their own district/block onto every request regardless of what is asked for.
// Every permission here is re-checked server-side — this only decides what to
// draw.

const REJECT_REMARKS = ['Not Affected', 'Inactive Member'];

const VALIDATION_STATES = {
  1: { text: 'Approved', cls: badgeSuccess },
  2: { text: 'Rejected', cls: badgeDanger },
  // Not a finished decision — the Block Admin is correcting the record and will
  // Approve it afterwards, so this stays re-decidable (see FINAL_STATES).
  3: { text: 'Need Correction', cls: badgeWarning },
};

// The two that lock a survey. 3 is deliberately absent.
const FINAL_STATES = [1, 2];

function validationBadge(validate) {
  return VALIDATION_STATES[Number(validate)] || { text: 'Not Validated', cls: badgeMuted };
}

function memberStatus(row) {
  if (Number(row.survey_status) === 1) return 'Survey Completed';
  if (Number(row.survey_status) === 2) return 'Survey Under Process';
  return 'Not Survey Yet';
}

/** A labelled <select>; renders nothing at all until its options arrive. */
function Picker({ text, value, onChange, options, valueKey, labelKey, disabled, placeholder }) {
  return (
    <div>
      <label className={label} htmlFor={`pick-${text}`}>
        {text}
      </label>
      <select
        id={`pick-${text}`}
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

export default function Validation() {
  const { user } = useAuth();
  const isState = user.role === 'state_admin';
  const isDistrict = user.role === 'district_admin';
  const isBlock = user.role === 'block_admin';

  // A district/block admin's own ids seed the chain so their first visible
  // dropdown is already populated; the API ignores these and uses the token.
  const [districtId, setDistrictId] = useState(isState ? '' : user.district_id || '');
  const [blockId, setBlockId] = useState(isBlock ? user.block_id || '' : '');
  const [gpId, setGpId] = useState('');
  const [villageId, setVillageId] = useState('');
  const [shgCode, setShgCode] = useState('');

  const [districts, setDistricts] = useState([]);
  const [blocks, setBlocks] = useState([]);
  const [gps, setGps] = useState([]);
  const [villages, setVillages] = useState([]);
  const [shgs, setShgs] = useState([]);

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [viewing, setViewing] = useState(null);

  // "Search by SHG Code" jumps straight to a member list, bypassing the
  // dropdowns. `searched` holds the resolved SHG so the table can show which
  // village it belongs to — a search result otherwise arrives with none of the
  // context the drilldown gives for free.
  const [codeInput, setCodeInput] = useState('');
  const [searched, setSearched] = useState(null);
  const [searching, setSearching] = useState(false);

  // One-shot confirmation handed over by SurveyForm after a correction is
  // saved. Read once into state and then stripped from history, so a refresh
  // (or a later Back) does not resurrect a message about work already done.
  const location = useLocation();
  const navigate = useNavigate();
  // Captured once at mount — the effect below wipes location.state immediately,
  // so this must not re-read it.
  const [notice] = useState(location.state?.notice || '');
  useEffect(() => {
    if (location.state?.notice) navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);

  useEffect(() => {
    if (isState) client.get('/lookups/districts').then((r) => setDistricts(r.data));
  }, [isState]);

  // Each level clears everything below it, so a half-changed path can never be
  // submitted — picking a new GP while an SHG from the old one is still
  // selected would otherwise leave a member list from the wrong place on screen.
  useEffect(() => {
    setBlocks([]);
    if (!isBlock) setBlockId('');
    if (districtId && !isBlock) client.get('/lookups/blocks', { params: { district_id: districtId } }).then((r) => setBlocks(r.data));
  }, [districtId, isBlock]);

  useEffect(() => {
    setGps([]);
    setGpId('');
    if (blockId) client.get('/lookups/panchayats', { params: { block_id: blockId } }).then((r) => setGps(r.data));
  }, [blockId]);

  useEffect(() => {
    setVillages([]);
    setVillageId('');
    if (gpId) client.get('/lookups/villages', { params: { panchayat_id: gpId } }).then((r) => setVillages(r.data));
  }, [gpId]);

  useEffect(() => {
    setShgs([]);
    setShgCode('');
    if (villageId) client.get('/validation/shgs', { params: { village_id: villageId } }).then((r) => setShgs(r.data));
  }, [villageId]);

  // A searched SHG wins over the dropdown pick, and the two clear each other,
  // so exactly one of them is ever driving the table.
  const activeShgCode = searched ? searched.shg_code : shgCode;
  // The same SHG as an object, whichever way it was chosen — the search result
  // already carries name and counts, and the dropdown's own option row has them
  // too, so the header above the table needs no extra request either way.
  const activeShg = searched || shgs.find((s) => s.shg_code === shgCode) || null;

  const loadMembers = useCallback(() => {
    if (!activeShgCode) {
      setRows([]);
      return;
    }
    setLoading(true);
    setError('');
    client
      .get('/validation/members', { params: { shg_code: activeShgCode } })
      .then((r) => setRows(r.data))
      .catch((err) => {
        setRows([]);
        setError(err.response?.data?.error || 'Could not load members for this SHG.');
      })
      .finally(() => setLoading(false));
  }, [activeShgCode]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  async function onSearch(e) {
    e.preventDefault();
    const code = codeInput.trim();
    if (!code) return;
    setSearching(true);
    setError('');
    try {
      const { data } = await client.get('/validation/shg', { params: { shg_code: code } });
      setShgCode('');
      setSearched(data);
    } catch (err) {
      setSearched(null);
      setRows([]);
      setError(err.response?.data?.error || 'Could not find that SHG code.');
    } finally {
      setSearching(false);
    }
  }

  function clearSearch() {
    setSearched(null);
    setCodeInput('');
    setError('');
  }

  /** Any dropdown change abandons a search result, and vice versa. */
  function pickFromDropdown(setter) {
    return (v) => {
      setSearched(null);
      setter(v);
    };
  }

  async function onReset(row) {
    setError('');
    try {
      await client.delete(`/validation/survey/${row.survey_id}`);
      loadMembers();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not reset this validation.');
    }
  }

  return (
    <div>
      <h2 className="mb-4 text-xl font-extrabold text-slate-800">Survey Validation</h2>

      <div className={card}>
        <div className={cardTitle}>
          <FiSearch /> Search by SHG Code
        </div>
        <form className="flex flex-wrap items-end gap-2" onSubmit={onSearch}>
          <div className="w-full sm:w-80">
            <label className={label} htmlFor="shg-code-search">
              SHG Code
            </label>
            <input
              id="shg-code-search"
              className={`${input} mt-1`}
              value={codeInput}
              placeholder="e.g. 04003273524"
              onChange={(e) => setCodeInput(e.target.value)}
            />
          </div>
          <button type="submit" className={btnPrimaryInline} disabled={searching || !codeInput.trim()}>
            <FiSearch /> {searching ? 'Searching…' : 'Search'}
          </button>
          {searched && (
            <button type="button" className={`${btnSecondary} ${btnInline}`} onClick={clearSearch}>
              <FiX /> Clear
            </button>
          )}
        </form>
        <div className={`${helperText} mt-2`}>
          Enter a full SHG code to go straight to its affected members, or use the dropdowns below.
        </div>
        {searched && (
          <div className="mt-3 rounded-lg bg-brand-50 p-3 text-sm text-brand-800">
            <span className="font-bold">{searched.shg_name}</span>{' '}
            <span className="font-semibold">
              ({searched.affected_members}/{searched.total_members})
            </span>
            <div className={`${helperText} mt-0.5`}>
              {[searched.district_name, searched.block_name, searched.panchayat_name, searched.village_name]
                .filter(Boolean)
                .join(' › ')}
            </div>
          </div>
        )}
      </div>

      <div className={card}>
        <div className={cardTitle}>
          <FiShield /> Select SHG
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {isState && (
            <Picker
              text="District"
              value={districtId}
              onChange={pickFromDropdown(setDistrictId)}
              options={districts}
              valueKey="district_id"
              labelKey="district_name"
              placeholder="Select District"
            />
          )}
          {!isBlock && (
            <Picker
              text="Block"
              value={blockId}
              onChange={pickFromDropdown(setBlockId)}
              options={blocks}
              valueKey="block_id"
              labelKey="block_name"
              disabled={!districtId}
              placeholder={districtId ? 'Select Block' : 'Select a District first'}
            />
          )}
          <Picker
            text="Gram Panchayat"
            value={gpId}
            onChange={pickFromDropdown(setGpId)}
            options={gps}
            valueKey="panchayat_id"
            labelKey="panchayat_name"
            disabled={!blockId}
            placeholder={blockId ? 'Select GP' : 'Select a Block first'}
          />
          <Picker
            text="Village"
            value={villageId}
            onChange={pickFromDropdown(setVillageId)}
            options={villages}
            valueKey="village_id"
            labelKey="village_name"
            disabled={!gpId}
            placeholder={gpId ? 'Select Village' : 'Select a GP first'}
          />
          {/* Affected/Total rides in the option text itself: a plain <select>
              cannot render two columns, and the count is what tells the admin
              which SHGs are worth opening. */}
          <Picker
            text="SHG (Affected / Total Members)"
            value={shgCode}
            onChange={pickFromDropdown(setShgCode)}
            options={shgs.map((s) => ({
              shg_code: s.shg_code,
              display: `${s.shg_name} (${s.affected_members}/${s.total_members})`,
            }))}
            valueKey="shg_code"
            labelKey="display"
            disabled={!villageId}
            placeholder={villageId ? 'Select SHG' : 'Select a Village first'}
          />
        </div>
      </div>

      {notice && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          <FiCheckCircle className="mt-0.5 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      {activeShgCode && (
        <div className={card}>
          <div className={cardTitle}>
            <FiShield /> Affected Members
          </div>

          {/* Which SHG this list belongs to, stated once above the table rather
              than repeated down a column. It is the only place the code appears
              on screen after a dropdown pick, and the admin needs it to match
              the list against a paper roster. */}
          {activeShg && (
            <div className="mb-3 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
              <div>
                <div className={helperText}>SHG Name</div>
                <div className="text-sm font-bold text-slate-800">{activeShg.shg_name}</div>
              </div>
              <div>
                <div className={helperText}>SHG Code</div>
                <div className="text-sm font-bold text-slate-800">{activeShg.shg_code}</div>
              </div>
              <div>
                <div className={helperText}>Affected / Total Members</div>
                <div className="text-sm font-bold text-slate-800">
                  {activeShg.affected_members}/{activeShg.total_members}
                </div>
              </div>
            </div>
          )}

          {loading ? (
            <div className={helperText}>Loading…</div>
          ) : rows.length === 0 ? (
            <div className={helperText}>No flood-affected members in this SHG.</div>
          ) : (
            <div className={tableWrap}>
              <table className="w-full border-collapse">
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
                    const badge = validationBadge(r.validate);
                    return (
                      <tr key={r.member_code}>
                        <td className={td}>{i + 1}</td>
                        <td className={td}>{r.member_name}</td>
                        <td className={td}>{r.phone_no || '—'}</td>
                        <td className={td}>
                          <div className="flex items-center gap-2">
                            <span>{memberStatus(r)}</span>
                            <span className={badge.cls}>{badge.text}</span>
                          </div>
                        </td>
                        <td className={td}>
                          <div className="flex items-center gap-2">
                            {/* No survey row means nothing to look at or decide
                                on — the member is tagged Affected but has not
                                been surveyed yet. */}
                            <button
                              type="button"
                              className={btnCompact}
                              disabled={!r.survey_id}
                              onClick={() => setViewing(r)}
                            >
                              <FiEye /> View
                            </button>
                            {isDistrict && (
                              <button
                                type="button"
                                className={btnCompact}
                                disabled={!r.survey_id || Number(r.validate) === 0}
                                onClick={() => onReset(r)}
                              >
                                <FiRotateCcw /> Reset
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {viewing && (
        <ValidationDialog
          surveyId={viewing.survey_id}
          memberName={viewing.member_name}
          canDecide={isBlock}
          onClose={() => setViewing(null)}
          onSaved={() => {
            setViewing(null);
            loadMembers();
          }}
        />
      )}
    </div>
  );
}

/**
 * The View dialog: the full survey, then the decision controls beneath it.
 *
 * Only a Block Admin sees the Approve/Reject radios; everyone else gets the
 * same survey with a read-only summary of whatever decision has been made.
 */
function ValidationDialog({ surveyId, memberName, canDecide, onClose, onSaved }) {
  const navigate = useNavigate();
  const [survey, setSurvey] = useState(null);
  const [decision, setDecision] = useState('');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    client
      .get(`/validation/survey/${surveyId}`)
      .then((r) => setSurvey(r.data))
      .catch((err) => setError(err.response?.data?.error || 'Could not load this survey.'));
  }, [surveyId]);

  /**
   * Record the decision. `correction` additionally hands the Block Admin
   * straight to the survey form to make the fix.
   *
   * The stamp is written BEFORE navigating rather than after the edit is saved:
   * the moment they leave this dialog the survey is in their hands, and an
   * abandoned correction would otherwise leave no trace of who took it or when.
   * validate = 3 is not final, so the Approve they make afterwards still lands.
   */
  async function submit(chosen) {
    setError('');
    if (!chosen) return setError('Select Approved, Rejected or Need Correction.');
    if (chosen === 'reject' && !remarks) return setError('Select a remark for the rejection.');
    setSaving(true);
    try {
      await client.post(`/validation/survey/${surveyId}`, {
        decision: chosen,
        remarks: chosen === 'reject' ? remarks : null,
      });
      if (chosen === 'correction') {
        navigate(`/validation/survey/${surveyId}/correct`);
        return;
      }
      onSaved();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save this decision.');
    } finally {
      setSaving(false);
    }
  }

  const badge = survey ? validationBadge(survey.validate) : null;
  // Approve and Reject are final: once validate is 1 or 2 the radios and buttons
  // go away entirely — not merely disabled — so a Block Admin cannot overwrite
  // their own (or a colleague's) earlier call. The API returns 409 on the same
  // condition; only a District Admin's Reset re-opens it.
  //
  // Need Correction (3) is not in FINAL_STATES, so a survey flagged for
  // correction still shows the controls and can be Approved once fixed.
  const alreadyDecided = survey ? FINAL_STATES.includes(Number(survey.validate)) : false;
  const showDecisionForm = canDecide && !alreadyDecided;

  return (
    <Modal title={`Survey — ${memberName}`} onClose={onClose} size="wide">
      {!survey ? (
        <div className={helperText}>{error || 'Loading…'}</div>
      ) : (
        <div>
          <SurveyDetail survey={survey} variant="validation" />

          <div className={card}>
            <div className={cardTitle}>
              <FiShield /> Validation
            </div>

            <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold text-slate-600">Current status:</span>
              <span className={badge.cls}>{badge.text}</span>
              {survey.verified_by_name && (
                <span className={helperText}>
                  by {survey.verified_by_name}
                  {survey.validationdate ? ` on ${new Date(survey.validationdate).toLocaleString('en-IN')}` : ''}
                </span>
              )}
              {survey.remarks && (
                <span className={helperText}>— {survey.remarks}</span>
              )}
            </div>

            {showDecisionForm ? (
              <div>
                <div className="flex flex-wrap gap-4">
                  <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                    <input
                      type="radio"
                      name="decision"
                      value="approve"
                      checked={decision === 'approve'}
                      onChange={() => {
                        setDecision('approve');
                        // Drop any remark typed against a rejection that is
                        // being changed to an approval — an approved survey
                        // must not keep a rejection reason.
                        setRemarks('');
                      }}
                    />
                    Approved
                  </label>
                  <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                    <input
                      type="radio"
                      name="decision"
                      value="reject"
                      checked={decision === 'reject'}
                      onChange={() => setDecision('reject')}
                    />
                    Rejected
                  </label>
                  <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                    <input
                      type="radio"
                      name="decision"
                      value="correction"
                      checked={decision === 'correction'}
                      onChange={() => {
                        setDecision('correction');
                        setRemarks('');
                      }}
                    />
                    Need Correction
                  </label>
                </div>

                <div className="mt-3 max-w-sm">
                  <label className={label} htmlFor="reject-remarks">
                    Remarks
                  </label>
                  <select
                    id="reject-remarks"
                    className={`${input} mt-1`}
                    value={remarks}
                    disabled={decision !== 'reject'}
                    onChange={(e) => setRemarks(e.target.value)}
                  >
                    <option value="">Select Remarks</option>
                    {REJECT_REMARKS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  <div className={`${helperText} mt-1`}>Required when rejecting; disabled otherwise.</div>
                </div>

                {error && <div className={`${errorText} mt-3`}>{error}</div>}

                <div className="mt-4 flex flex-wrap gap-2">
                  {/* Need Correction leads somewhere rather than just saving, so
                      it gets its own button and wording — "Save Validation"
                      would misdescribe what the click actually does. */}
                  {decision === 'correction' ? (
                    <button
                      type="button"
                      className={`${btnPrimary} ${btnInline}`}
                      disabled={saving}
                      onClick={() => submit('correction')}
                    >
                      <FiEdit3 /> {saving ? 'Opening…' : 'Proceed for Correction'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={`${btnPrimary} ${btnInline}`}
                      disabled={saving}
                      onClick={() => submit(decision)}
                    >
                      {saving ? 'Saving…' : 'Save Validation'}
                    </button>
                  )}
                  <button type="button" className={`${btnSecondary} ${btnInline}`} onClick={onClose}>
                    Cancel
                  </button>
                </div>
                {decision === 'correction' && (
                  <div className={`${helperText} mt-2`}>
                    This records Need Correction against the survey and opens it for editing. Saving the corrected
                    survey marks it Approved, with the remark "Corrected by Block Admin".
                  </div>
                )}
              </div>
            ) : alreadyDecided ? (
              <div className={helperText}>
                This survey has already been {Number(survey.validate) === 1 ? 'Approved' : 'Rejected'} and cannot be
                validated again. A District Admin can Reset it if the decision needs to change.
              </div>
            ) : (
              <div className={helperText}>
                Validation decisions are recorded by the Block Admin. This view is read-only.
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
