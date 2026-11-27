import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  FiCalendar,
  FiMapPin,
  FiUserCheck,
  FiPhone,
  FiSun,
  FiBriefcase,
  FiFeather,
  FiCheckSquare,
  FiChevronLeft,
  FiChevronRight,
} from "react-icons/fi";
import { FaRupeeSign } from "react-icons/fa";
import client from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import MemberPicker from "../../components/MemberPicker";
import {
  input,
  label,
  btnPrimary,
  btnSecondary,
  errorText,
  helperText,
  card,
  cardTitle,
  pill,
  pillActive,
  pillInactive,
  pillDone,
} from "../../styles/ui";

const STEPS = [
  { name: "General", icon: FiMapPin },
  { name: "Agriculture", icon: FiSun },
  { name: "Enterprise", icon: FiBriefcase },
  { name: "Livestock", icon: FiFeather },
  { name: "Loans", icon: FaRupeeSign },
  { name: "Review", icon: FiCheckSquare },
];

const POND_AREAS = ["0.5", "1.0", "1.5", "2.0", "2.5", "3.0"];
const EP_TYPES = ["SVEP", "OSF", "MED", "General"];

function rangeOptions(max) {
  return Array.from({ length: max }, (_, i) => i + 1);
}

const smallInput =
  "min-h-[40px] rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/40 disabled:bg-slate-100 disabled:text-slate-400";

const smallLabel = "block text-[11px] font-semibold text-slate-500";
const subCard =
  "rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-colors";
const subCardActive = "border-brand-300 bg-brand-50/40";

const AGRICULTURE_ITEMS = [
  {
    label: "Paddy",
    checkedName: "agriculture_paddy_affected",
    amountName: "agriculture_paddy_loss_amount",
    percentName: "agriculture_paddy_loss_percent",
  },
  {
    label: "Vegetables",
    checkedName: "agriculture_vegetables_affected",
    amountName: "agriculture_vegetables_loss_amount",
    percentName: "agriculture_vegetables_loss_percent",
  },
  {
    label: "Horticulture",
    checkedName: "agriculture_horticulture_affected",
    amountName: "agriculture_horticulture_loss_amount",
    percentName: "agriculture_horticulture_loss_percent",
  },
  {
    label: "Bee Keeping",
    checkedName: "agriculture_bee_keeping_affected",
    amountName: "agriculture_bee_keeping_loss_amount",
    percentName: "agriculture_bee_keeping_loss_percent",
  },
];

const ENTERPRISE_TWO_AMOUNT_ITEMS = [
  {
    label: "Handloom / Textile / Tailor",
    checkedName: "enterprise_handloom_affected",
    epTypeName: "enterprise_handloom_ep_type",
    productName: "enterprise_handloom_product_loss_amount",
    machineryName: "enterprise_handloom_machinery_loss_amount",
  },
  {
    label: "Food Processing",
    checkedName: "enterprise_food_processing_affected",
    epTypeName: "enterprise_food_processing_ep_type",
    productName: "enterprise_food_processing_product_loss_amount",
    machineryName: "enterprise_food_processing_machinery_loss_amount",
  },
  {
    label: "Shop / Beauty Parlour / Tent",
    checkedName: "enterprise_shop_affected",
    epTypeName: "enterprise_shop_ep_type",
    productName: "enterprise_shop_product_loss_amount",
    machineryName: "enterprise_shop_machinery_loss_amount",
    productLabel: "Items Amount (₹)",
    machineryLabel: "Furniture Amount (₹)",
  },
];

const ENTERPRISE_ONE_AMOUNT_ITEMS = [
  {
    label: "AGEY Vehicle",
    checkedName: "enterprise_agey_vehicle_affected",
    amountName: "enterprise_agey_vehicle_loss_amount",
  },
  {
    label: "Sakhi Express",
    checkedName: "enterprise_sakhi_express_affected",
    amountName: "enterprise_sakhi_express_loss_amount",
  },
];

const LIVESTOCK_TYPES = [
  { label: "Cow/Buffalo", base: "livestock_cow", beforeFloodMax: 30 },
  { label: "Pig", base: "livestock_pig", beforeFloodMax: 100 },
  { label: "Goat", base: "livestock_goat", beforeFloodMax: 50 },
  {
    label: "Poultry",
    base: "livestock_backyard_chicken",
    beforeFloodMax: 500,
  },
  { label: "Broiler", base: "livestock_broiler", beforeFloodMax: 500 },
];

function currency(n) {
  return Number(n || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

// MySQL silently coerces an empty string '' sent for a DECIMAL column into
// 0.00 (and for an ENUM column into an invalid non-NULL empty value) instead
// of leaving it NULL — so every untouched money/percent/enum field must be
// sent as null, never '', or it looks "filled in" with a zero after reload.
function cleanPayload(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) out[k] = v === "" ? null : v;
  return out;
}

// Inverse of cleanPayload — a survey fetched back from the server has null
// for every untouched field; merging that straight into form would hand a
// controlled <input> a null value, so map it back to '' first.
function denullify(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) out[k] = v === null ? "" : v;
  return out;
}

function statusLabel(f) {
  const status = Number(f.survey_status);
  if (status === 1) return "Survey Completed";
  if (status === 2) return "Survey Under Process";
  const fa = Number(f.flood_affected);
  if (fa === 1) return "Affected";
  if (fa === 2) return "Not Affected";
  return "Not Survey";
}

function agricultureTotal(f) {
  return (
    (parseFloat(f.agriculture_paddy_loss_amount) || 0) +
    (parseFloat(f.agriculture_vegetables_loss_amount) || 0) +
    (parseFloat(f.agriculture_horticulture_loss_amount) || 0) +
    (parseFloat(f.agriculture_bee_keeping_loss_amount) || 0) +
    (parseFloat(f.agriculture_fishery_loss_amount) || 0)
  );
}

// function agricultureAvgPercent(f) {
//   const sum =
//     (parseFloat(f.agriculture_paddy_loss_percent) || 0) +
//     (parseFloat(f.agriculture_vegetables_loss_percent) || 0) +
//     (parseFloat(f.agriculture_horticulture_loss_percent) || 0) +
//     (parseFloat(f.agriculture_bee_keeping_loss_percent) || 0) +
//     (parseFloat(f.agriculture_fishery_loss_percent) || 0);
//   return sum / 5;
// }

function agricultureAvgPercent(f) {
  const values = [
    parseFloat(f.agriculture_paddy_loss_percent) || 0,
    parseFloat(f.agriculture_vegetables_loss_percent) || 0,
    parseFloat(f.agriculture_horticulture_loss_percent) || 0,
    parseFloat(f.agriculture_bee_keeping_loss_percent) || 0,
    parseFloat(f.agriculture_fishery_loss_percent) || 0,
  ].filter(value => value > 0);

  if (values.length === 0) return 0;

  const sum = values.reduce((total, value) => total + value, 0);
  return sum / values.length;
}


function enterpriseTotal(f) {
  return (
    (f.enterprise_handloom_affected
      ? (parseFloat(f.enterprise_handloom_product_loss_amount) || 0) +
        (parseFloat(f.enterprise_handloom_machinery_loss_amount) || 0)
      : 0) +
    (f.enterprise_food_processing_affected
      ? (parseFloat(f.enterprise_food_processing_product_loss_amount) || 0) +
        (parseFloat(f.enterprise_food_processing_machinery_loss_amount) || 0)
      : 0) +
    (f.enterprise_shop_affected
      ? (parseFloat(f.enterprise_shop_product_loss_amount) || 0) +
        (parseFloat(f.enterprise_shop_machinery_loss_amount) || 0)
      : 0) +
    (f.enterprise_agey_vehicle_affected
      ? parseFloat(f.enterprise_agey_vehicle_loss_amount) || 0
      : 0) +
    (f.enterprise_sakhi_express_affected
      ? parseFloat(f.enterprise_sakhi_express_loss_amount) || 0
      : 0)
  );
}

function livestockTotal(f) {
  return LIVESTOCK_TYPES.reduce(
    (sum, t) => sum + (parseFloat(f[`${t.base}_loss_amount`]) || 0),
    0,
  );
}

function livestockLossPercent(f) {
  let totalBefore = 0;
  let totalLoss = 0;
  for (const t of LIVESTOCK_TYPES) {
    totalBefore += parseFloat(f[`${t.base}_before_flood`]) || 0;
    totalLoss += parseFloat(f[t.base]) || 0;
  }
  if (totalBefore <= 0) return 0;
  return (totalLoss / totalBefore) * 100;
}

// Geography the cadre picks from the cascading dropdowns. A member row is not
// a reliable source for these: ~342k members (9% of the table) have a NULL
// village_id, and some have no panchayat_id either.
const GEO_KEYS = [
  "district_id",
  "block_id",
  "panchayat_id",
  "village_id",
  "shg_code",
];

// Selecting a member merges their record over the form. Left unguarded, a NULL
// on the member row overwrote the GP/Village the cadre had just chosen — the
// draft POST and the final submit then both failed server validation with
// "district_id, block_id, panchayat_id, village_id, ... are required", which is
// baffling from the cadre's side because the dropdowns visibly *are* filled in.
// Only let the member record supply geography it actually has; otherwise keep
// what was selected.
function withGeoFallback(form, member) {
  const out = { ...member };
  for (const k of GEO_KEYS) {
    if (out[k] === null || out[k] === undefined || out[k] === "") out[k] = form[k];
  }
  return out;
}

// The API returns members.mmua_grant as a number where 0 means "not asked";
// the Loans-step <select> is string-valued and uses "" for that, so 0/null has
// to become "" or the dropdown falls back to showing nothing selected.
function mmuaFromApi(data) {
  return { mmua_grant: data && data.mmua_grant ? String(data.mmua_grant) : "" };
}

/**
 * Turning a toggle on is a claim that there was a loss of that kind, so the
 * fields it reveals have to be filled before the step can be left. Leaving them
 * blank stored a claimed loss with no value behind it, which then showed up as
 * ₹0 in every report while still counting the member as affected.
 *
 * Driven off the same config arrays the form renders from (AGRICULTURE_ITEMS,
 * ENTERPRISE_*), so a particular added there is validated automatically rather
 * than needing a second list kept in step by hand.
 *
 * "0" is a legitimate answer and passes; only "" / null / undefined fail. The
 * cards already blank their fields when unticked, so an untouched toggle can
 * never leave a stale value behind to satisfy this by accident.
 */
function isBlank(v) {
  return v === undefined || v === null || String(v).trim() === '';
}

function stepErrors(step, form) {
  const missing = [];
  const need = (cond, value, label) => {
    if (cond && isBlank(value)) missing.push(label);
  };

  if (step === 1 && form.agriculture_affected) {
    need(true, form.area_affected_bigha, 'Area Affected (Bigha)');
    // Area Affected alone is not a loss record. Declaring agriculture affected
    // has to be backed by at least one crop, otherwise the survey stores an
    // affected member with ₹0 of agricultural damage against them.
    const anyCrop =
      AGRICULTURE_ITEMS.some((it) => form[it.checkedName]) || form.agriculture_fishery_affected;
    if (!anyCrop) {
      missing.push('at least one crop (Paddy / Vegetables / Horticulture / Bee Keeping / Fishery)');
    }
    for (const it of AGRICULTURE_ITEMS) {
      need(form[it.checkedName], form[it.percentName], `${it.label} — damage %`);
      need(form[it.checkedName], form[it.amountName], `${it.label} — loss amount`);
    }
    const fish = form.agriculture_fishery_affected;
    need(fish, form.agriculture_fishery_loss_percent, 'Fishery — damage %');
    need(fish, form.agriculture_fishery_pond_area_bigha, 'Fishery — pond area');
    need(fish, form.agriculture_fishery_loss_amount, 'Fishery — loss amount');
  }

  if (step === 2 && form.enterprise_affected) {
    // Same rule as agriculture: the toggle is a claim, an item is the evidence.
    const anyItem =
      ENTERPRISE_TWO_AMOUNT_ITEMS.some((it) => form[it.checkedName]) ||
      ENTERPRISE_ONE_AMOUNT_ITEMS.some((it) => form[it.checkedName]);
    if (!anyItem) {
      missing.push('at least one enterprise particular');
    }
    for (const it of ENTERPRISE_TWO_AMOUNT_ITEMS) {
      const on = form[it.checkedName];
      need(on, form[it.epTypeName], `${it.label} — EP Type`);
      need(on, form[it.productName], `${it.label} — ${it.productLabel || 'product amount'}`);
      need(on, form[it.machineryName], `${it.label} — ${it.machineryLabel || 'machinery amount'}`);
    }
    for (const it of ENTERPRISE_ONE_AMOUNT_ITEMS) {
      need(form[it.checkedName], form[it.amountName], `${it.label} — loss amount`);
    }
  }

  // Livestock has no toggle — picking a Before Flood (Count) is the equivalent
  // claim, so it carries the same obligation: say how many were lost, and what
  // that cost. Each animal is independent; leaving a card entirely untouched is
  // fine.
  if (step === 3) {
    for (const t of LIVESTOCK_TYPES) {
      const before = form[`${t.base}_before_flood`];
      const lossCount = form[t.base];
      need(!isBlank(before), lossCount, `${t.label} — Loss (Count)`);
      // Only demand an amount once a loss count actually exists; asking for it
      // while the count is still blank would surface two errors for one gap.
      need(!isBlank(before) && !isBlank(lossCount), form[`${t.base}_loss_amount`], `${t.label} — Loss Amount (₹)`);
    }
  }

  if (step === 4) {
    need(form.shg_loan_individual, form.shg_loan_outstanding, 'Outstanding SHG Loan');
    need(form.bank_loan_individual, form.bank_name, 'Bank Loan — Bank Name');
    need(form.bank_loan_individual, form.bank_loan_outstanding, 'Outstanding Bank Loan');
    need(form.pmfme_loan, form.pmfme_bank_name, 'PMFME — Bank Name');
    need(form.pmfme_loan, form.pmfme_outstanding, 'Outstanding PMFME Loan');
    need(form.cef_loan, form.cef_outstanding, 'Outstanding CEF Loan');
    need(form.agey_loan, form.agey_outstanding, 'Outstanding AGEY Loan');
  }

  return missing;
}

const EMPTY = {
  survey_date: new Date().toISOString().slice(0, 10),
  district_id: "",
  block_id: "",
  panchayat_id: "",
  village_id: "",
  clf_code: "",
  vo_code: "",
  shg_code: "",
  shg_name: "",
  member_code: "",
  member_name: "",
  member_id: "",
  mobile_number: "",
  flood_affected: null,
  survey_status: null,
  // Lives on members, not surveys — saved separately on submit. "" = unanswered.
  mmua_grant: "",
  surveyor_contact: "",
  designation: "",

  agriculture_affected: false,
  area_affected_bigha: "",
  agriculture_paddy_affected: false,
  agriculture_paddy_loss_amount: "",
  agriculture_paddy_loss_percent: "",
  agriculture_vegetables_affected: false,
  agriculture_vegetables_loss_amount: "",
  agriculture_vegetables_loss_percent: "",
  agriculture_horticulture_affected: false,
  agriculture_horticulture_loss_amount: "",
  agriculture_horticulture_loss_percent: "",
  agriculture_bee_keeping_affected: false,
  agriculture_bee_keeping_loss_amount: "",
  agriculture_bee_keeping_loss_percent: "",
  agriculture_fishery_affected: false,
  agriculture_fishery_pond_area_bigha: "",
  agriculture_fishery_loss_amount: "",
  agriculture_fishery_loss_percent: "",
  agriculture_total_loss_amount: "",
  agriculture_avg_loss_percent: "",

  enterprise_affected: false,
  enterprise_handloom_affected: false,
  enterprise_handloom_ep_type: "",
  enterprise_handloom_product_loss_amount: "",
  enterprise_handloom_machinery_loss_amount: "",
  enterprise_food_processing_affected: false,
  enterprise_food_processing_ep_type: "",
  enterprise_food_processing_product_loss_amount: "",
  enterprise_food_processing_machinery_loss_amount: "",
  enterprise_shop_affected: false,
  enterprise_shop_ep_type: "",
  enterprise_shop_product_loss_amount: "",
  enterprise_shop_machinery_loss_amount: "",
  enterprise_agey_vehicle_affected: false,
  enterprise_agey_vehicle_loss_amount: "",
  enterprise_sakhi_express_affected: false,
  enterprise_sakhi_express_loss_amount: "",
  enterprise_total_loss_amount: "",

  livestock_cow: "",
  livestock_cow_before_flood: "",
  livestock_cow_loss_amount: "",
  livestock_pig: "",
  livestock_pig_before_flood: "",
  livestock_pig_loss_amount: "",
  livestock_goat: "",
  livestock_goat_before_flood: "",
  livestock_goat_loss_amount: "",
  livestock_backyard_chicken: "",
  livestock_backyard_chicken_before_flood: "",
  livestock_backyard_chicken_loss_amount: "",
  livestock_broiler: "",
  livestock_broiler_before_flood: "",
  livestock_broiler_loss_amount: "",
  livestock_total_loss_amount: "",
  livestock_loss_percent: "",

  shg_loan_individual: false,
  shg_loan_outstanding: "",
  bank_loan_individual: false,
  bank_name: "",
  bank_loan_outstanding: "",
  pmfme_loan: false,
  pmfme_outstanding: "",
  pmfme_bank_name: "",
  cef_loan: false,
  cef_outstanding: "",
  agey_loan: false,
  agey_outstanding: "",
};

export default function SurveyForm() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { id } = useParams();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(() =>
    user.role === "cadre"
      ? {
          ...EMPTY,
          district_id: user.district_id,
          block_id: user.block_id,
          surveyor_contact: user.phone || "",
          designation: user.designation || "",
        }
      : EMPTY,
  );
  const [existingId, setExistingId] = useState(null);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [creatingDraft, setCreatingDraft] = useState(false);
  const [error, setError] = useState("");
  // Highest step index unlocked so far — Agriculture stays inaccessible until
  // General is filled in and "Next" is pressed, Enterprise until Agriculture
  // has been passed, and so on through Review. Editing an existing survey
  // (whether via a direct /survey/:id link or resuming one through "Proceed")
  // unlocks every step immediately since the data may already span all of them.
  const [maxStep, setMaxStep] = useState(0);
  // Bumped after every successful submit so MemberPicker refetches the SHG
  // roster (picking up the just-completed survey's new Status/Action) without
  // resetting back to the tagging list view.
  const [memberListVersion, setMemberListVersion] = useState(0);
  // GeneralStep (and the MemberPicker inside it) only renders while step===0,
  // so it fully unmounts/remounts on every trip away and back — this tells a
  // fresh mount which of MemberPicker's two views to land on. Stays 'list'
  // until the first submit, then 'proceed' for the rest of the session.
  const [memberPickerView, setMemberPickerView] = useState('list');
  // Free-text note the Block Admin must write when saving a correction. Held
  // outside `form` because it is not a survey column — it rides along on the PUT
  // and the server folds it into surveys.remarks.
  const [correctionRemarks, setCorrectionRemarks] = useState("");

  useEffect(() => {
    if (id) {
      client.get(`/surveys/${id}`).then((r) => {
        setForm({ ...EMPTY, ...denullify(r.data), ...mmuaFromApi(r.data) });
        setExistingId(Number(id));
        setMaxStep(STEPS.length - 1);
      });
    }
  }, [id]);

  function set(patch) {
    setForm((f) => ({ ...f, ...patch }));
  }

  // Only reached via MemberPicker's "Proceed" button now (tagging Affected/Not
  // Affected on the list no longer jumps here by itself) — so this always
  // means the cadre is actually starting or resuming this member's survey.
  // A fresh member gets a new draft row created immediately (survey_status=2);
  // a member with an existing survey (in-progress or already completed) has
  // that row flipped back to "Under Process" while it's being (re)filled.
  async function onMemberSelect(selected) {
    const m = withGeoFallback(form, selected);
    const merged = { ...form, ...m };
    set(m);
    if (!id) {
      setCreatingDraft(true);
      setError("");
      try {
        const { data: existing } = await client.get("/surveys/existing", {
          params: { member_code: m.member_code },
        });
        if (existing) {
          const { data: updated } = await client.put(
            `/surveys/${existing.survey_id}`,
            { survey_status: 2 },
          );
          setForm((f) => ({ ...EMPTY, ...f, ...denullify(updated) }));
          setExistingId(existing.survey_id);
          setNotice(
            "This member already has a survey on record — you are now editing it.",
          );
          setMaxStep(STEPS.length - 1);
        } else {
          const { data: created } = await client.post(
            "/surveys",
            cleanPayload({ ...merged, survey_status: 2 }),
          );
          setForm((f) => ({ ...EMPTY, ...f, ...denullify(created) }));
          setExistingId(created.survey_id);
          setNotice("");
          setMaxStep(0);
        }
      } catch (err) {
        setError(err.response?.data?.error || "Failed to start survey");
      } finally {
        setCreatingDraft(false);
      }
    }
  }

  function clearMember() {
    // "Change Member" only clears the member — the SHG stays selected, so the
    // member list for that same SHG reappears for picking someone else.
    set({
      member_code: "",
      member_name: "",
      member_id: "",
      mobile_number: "",
      flood_affected: null,
      survey_status: null,
    });
    setExistingId(null);
    setNotice("");
    setMaxStep(0);
  }

  // Mirrors exactly what POST /surveys requires. panchayat_id and village_id
  // used to be omitted here, so a member whose record lacked them could be
  // carried all the way to Review before the server rejected the submit.
  function validateGeneral() {
    return (
      form.district_id &&
      form.block_id &&
      form.panchayat_id &&
      form.village_id &&
      form.shg_code &&
      form.member_code &&
      form.member_name
    );
  }

  // MMUA Beneficiary is mandatory — "" (Select) blocks leaving the Loans step.
  // The loan toggles are checked by stepErrors() alongside every other toggle.
  function validateLoans() {
    return form.mmua_grant === "1" || form.mmua_grant === "2";
  }

  const stepIssues = stepErrors(step, form);
  // This form is opened for correction only from Validation, against a survey
  // the Block Admin flagged as Need Correction (3). Read off the loaded row
  // rather than the URL so a survey that has since been reset or approved
  // elsewhere stops asking for a correction note.
  const correcting = user.role === "block_admin" && Number(form.validate) === 3;
  const missingCorrectionRemarks = correcting && !correctionRemarks.trim();

  async function submit() {
    // Editing a saved survey unlocks every step pill, so Review can be reached
    // without passing through any single step's guard — re-check them all here.
    for (const s of [1, 2, 3, 4]) {
      const issues = stepErrors(s, form);
      if (issues.length > 0) {
        setStep(s);
        setError(`${STEPS[s].name}: fill in ${issues.join(", ")} before submitting.`);
        return;
      }
    }
    if (!validateLoans()) {
      setStep(4);
      setError("MMUA Beneficiary is required. Select Yes or No before submitting.");
      return;
    }
    if (missingCorrectionRemarks) {
      setStep(5);
      setError("Correction Remarks are required before updating this survey.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const payload = cleanPayload({
        ...form,
        agriculture_total_loss_amount: agricultureTotal(form)
          ? agricultureTotal(form).toFixed(2)
          : "",
        agriculture_avg_loss_percent: agricultureAvgPercent(form)
          ? agricultureAvgPercent(form).toFixed(2)
          : "",
        enterprise_total_loss_amount: enterpriseTotal(form)
          ? enterpriseTotal(form).toFixed(2)
          : "",
        livestock_total_loss_amount: livestockTotal(form)
          ? livestockTotal(form).toFixed(2)
          : "",
        livestock_loss_percent: livestockLossPercent(form)
          ? livestockLossPercent(form).toFixed(2)
          : "",
        survey_status: 1,
      });
      // The PUT echoes the saved row back, including the validation columns the
      // server may have just stamped — that response is how this form knows a
      // Block Admin's edit was accepted as a correction, rather than guessing
      // from the role.
      let saved = null;
      if (existingId) {
        ({ data: saved } = await client.put(`/surveys/${existingId}`, {
          ...payload,
          ...(correcting ? { correction_remarks: correctionRemarks.trim() } : {}),
        }));
      } else {
        await client.post("/surveys", payload);
      }
      // MMUA is a grant stored on the member, not a survey column, so it saves
      // on its own call. Only sent when actually answered, so an untouched
      // dropdown never overwrites a value set earlier from the member picker.
      if (form.member_code && form.mmua_grant !== "" && form.mmua_grant !== null) {
        await client.put(`/lookups/members/${form.member_code}/mmua-grant`, {
          mmua_grant: Number(form.mmua_grant),
        });
      }
      if (!id && user.role === "cadre" && form.shg_code) {
        // Back to this SHG's Affected Member List instead of leaving the SHG
        // entirely, so the cadre can go straight on to the next member.
        const surveyedName = form.member_name;
        set({
          member_code: "",
          member_name: "",
          member_id: "",
          mobile_number: "",
          flood_affected: null,
          survey_status: null,
        });
        setExistingId(null);
        setMaxStep(0);
        setStep(0);
        setMemberListVersion((v) => v + 1);
        setMemberPickerView("proceed");
        setNotice(`Survey for ${surveyedName} submitted. Pick the next Affected member below.`);
      } else {
        // A Block Admin reaches this form through Validation's "Proceed for
        // Correction", and /my-surveys is cadre-only — sending them there would
        // bounce them out to the dashboard the moment they saved the fix.
        if (user.role === "cadre") {
          navigate("/my-surveys");
        } else {
          // Carry the outcome to /validation so the admin lands on a
          // confirmation rather than an unchanged-looking table. Router state
          // rather than a query string: it survives the redirect without
          // leaving a stale message in a URL that might be bookmarked.
          const corrected =
            saved && String(saved.remarks || "").startsWith("Corrected by Block Admin");
          navigate("/validation", {
            state: corrected
              ? {
                  notice: `Survey for ${form.member_name} has been updated with Block Admin correction and marked Approved.`,
                }
              : undefined,
          });
        }
      }
    } catch (err) {
      setError(err.response?.data?.error || "Failed to save survey");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        {STEPS.map((s, i) => (
          <button
            key={s.name}
            type="button"
            disabled={i > maxStep}
            className={`${pill} flex items-center gap-1.5 ${i === step ? pillActive : i < step ? pillDone : pillInactive} ${i > maxStep ? "cursor-not-allowed opacity-40" : ""}`}
            onClick={() => i <= maxStep && setStep(i)}
          >
            <s.icon /> {i + 1}. {s.name}
          </button>
        ))}
      </div>

      {notice && (
        <div className={`${card} bg-brand-50 text-sm text-brand-800`}>
          {notice}
        </div>
      )}

      {step === 0 && (
        <GeneralStep
          form={form}
          set={set}
          onMemberSelect={onMemberSelect}
          onClearMember={clearMember}
          isEditing={!!id}
          memberListVersion={memberListVersion}
          memberPickerView={memberPickerView}
        />
      )}
      {step === 1 && <AgricultureStep form={form} set={set} />}
      {step === 2 && <EnterpriseStep form={form} set={set} />}
      {step === 3 && <LivestockStep form={form} set={set} />}
      {step === 4 && (
        <>
          <LoanStep form={form} set={set} />
          <MmuaGrantStep form={form} set={set} />
        </>
      )}
      {step === 5 && (
        <ReviewStep
          form={form}
          correcting={correcting}
          correctionRemarks={correctionRemarks}
          setCorrectionRemarks={setCorrectionRemarks}
        />
      )}

      {error && <div className={errorText}>{error}</div>}

      {/* Named so the cadre knows exactly which toggled-on entry is incomplete,
          rather than just finding the button disabled. */}
      {stepIssues.length > 0 && (
        <div className={`${errorText} mt-2`}>
          Fill in these before continuing:
          <ul className="mt-1 list-inside list-disc">
            {stepIssues.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 flex gap-3">
        {step > 0 && (
          <button className={btnSecondary} onClick={() => setStep(step - 1)}>
            <FiChevronLeft /> Back
          </button>
        )}
        {step < STEPS.length - 1 && (
          <button
            className={btnPrimary}
            hidden={step === 0 && (!validateGeneral() || creatingDraft)}
            // Blocked either by an incomplete toggled-on section, or (on the
            // Loans step) by MMUA still being unanswered. Disabled rather than
            // hidden so the reason listed above it makes sense.
            disabled={stepIssues.length > 0 || (step === 4 && !validateLoans())}
            onClick={() => {
              const next = step + 1;
              setStep(next);
              setMaxStep((m) => Math.max(m, next));
            }}
          >
            {step === 0 && creatingDraft ? (
              "Starting survey…"
            ) : (
              <>
                To Next <FiChevronRight />
              </>
            )}
          </button>
        )}
        {step === STEPS.length - 1 && (
          <button
            className={btnPrimary}
            disabled={saving || missingCorrectionRemarks}
            onClick={submit}
          >
            {saving
              ? "Submitting…"
              : existingId
                ? "Update Survey"
                : "Submit Survey"}
          </button>
        )}
      </div>
    </div>
  );
}

function Field({ label: text, children }) {
  return (
    <div className="flex flex-col gap-1">
      <label className={label}>{text}</label>
      {children}
    </div>
  );
}

function NumberField({ label: text, name, form, set, integer, disabled, max }) {
  function handleChange(raw) {
    let v = integer ? raw.split(".")[0].replace(/[^\d]/g, "") : raw;
    if (max !== undefined && max !== "" && v !== "" && Number(v) > Number(max)) {
      v = String(max);
    }
    set({ [name]: v });
  }
  return (
    <Field label={text}>
      <input
        className={input}
        type="number"
        min="0"
        max={max}
        step={integer ? "1" : "any"}
        disabled={disabled}
        value={form[name]}
        onChange={(e) => handleChange(e.target.value)}
      />
    </Field>
  );
}

function Toggle({ label: text, name, form, set, children }) {
  return (
    <>
      <div className="flex items-center justify-between border-b border-slate-100 py-3 last:border-b-0">
        <span className="text-sm font-semibold">{text}</span>
        <label className="switch">
          <input
            type="checkbox"
            checked={!!form[name]}
            onChange={(e) => set({ [name]: e.target.checked })}
          />
          <span className="track"></span>
        </label>
      </div>
      {/* !! coerces first — a boolean column MySQL hands back as the number 0
          (rather than JS false) would otherwise render the literal text "0"
          here, since JSX only special-cases false/null/undefined, not 0. */}
      {!!form[name] && children}
    </>
  );
}

function Row2({ children, className = "" }) {
  return (
    <div className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${className}`}>
      {children}
    </div>
  );
}

// Bank Name field: a dropdown of banks fetched from the banks table, plus an
// "Other" option that reveals a free-text box for anything not on the list.
function BankNameField({ label: text, name, form, set, banks }) {
  const current = form[name] || "";
  const bankNames = banks.map((b) => b.bank_name);
  const [otherMode, setOtherMode] = useState(
    current !== "" && !bankNames.includes(current),
  );
  useEffect(() => {
    if (current !== "" && !bankNames.includes(current)) setOtherMode(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);
  return (
    <Field label={text}>
      <select
        className={input}
        value={otherMode ? "Other" : current}
        onChange={(e) => {
          if (e.target.value === "Other") {
            setOtherMode(true);
            set({ [name]: "" });
          } else {
            setOtherMode(false);
            set({ [name]: e.target.value });
          }
        }}
      >
        <option value="">Select Bank</option>
        {banks.map((b) => (
          <option key={b.bank_id} value={b.bank_name}>
            {b.bank_name}
          </option>
        ))}
        {/* <option value="Other">Other</option> */}
      </select>
      {otherMode && (
        <input
          className={`${input} mt-2`}
          placeholder="Enter bank name"
          value={current}
          onChange={(e) => set({ [name]: e.target.value })}
        />
      )}
    </Field>
  );
}

function DamageSlider({ percent, disabled, onChange }) {
  const pct = disabled ? 0 : percent;
  return (
    <div className="mb-3">
      <div className="mb-1 flex items-center justify-between">
        <span className={smallLabel}>Damage (%)</span>
        <span
          className={`text-sm font-bold ${disabled ? "text-slate-400" : "text-brand-700"}`}
        >
          {pct}%
        </span>
      </div>
      <input
        type="range"
        min="0"
        max="100"
        disabled={disabled}
        className="range-slider"
        style={{
          backgroundImage: `linear-gradient(to right, var(--color-brand-500) ${pct}%, #e2e8f0 ${pct}%)`,
        }}
        value={pct}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

// One crop's own card: a checkbox that gates everything else, then a 0-100
// damage slider, then a loss amount — nothing in the card is editable until
// the checkbox is ticked (unticking clears the slider/amount so a stale
// figure never gets submitted for a crop that wasn't actually affected).
function CropCard({
  label: text,
  checkedName,
  percentName,
  amountName,
  form,
  set,
}) {
  const checked = !!form[checkedName];
  const percent = Number(form[percentName]) || 0;
  function toggle(v) {
    set({
      [checkedName]: v,
      ...(v ? {} : { [percentName]: "", [amountName]: "" }),
    });
  }
  return (
    <div className={`${subCard} ${checked ? subCardActive : ""}`}>
      <label className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-700">
        <input
          type="checkbox"
          className="h-5 w-5 shrink-0 accent-brand-600"
          checked={checked}
          onChange={(e) => toggle(e.target.checked)}
        />
        {text}
      </label>
      <DamageSlider
        percent={percent}
        disabled={!checked}
        onChange={(v) => set({ [percentName]: v })}
      />
      <div>
        <span className={smallLabel}>Loss Amount (₹)</span>
        <input
          className={input}
          type="number"
          min="0"
          placeholder="0"
          disabled={!checked}
          value={form[amountName]}
          onChange={(e) => set({ [amountName]: e.target.value })}
        />
      </div>
    </div>
  );
}

// Same as CropCard but with the extra Area of Pond field Fishery needs.
function FisheryCard({ form, set }) {
  const checked = !!form.agriculture_fishery_affected;
  const percent = Number(form.agriculture_fishery_loss_percent) || 0;
  function toggle(v) {
    set({
      agriculture_fishery_affected: v,
      ...(v
        ? {}
        : {
            agriculture_fishery_loss_percent: "",
            agriculture_fishery_pond_area_bigha: "",
            agriculture_fishery_loss_amount: "",
          }),
    });
  }
  return (
    <div className={`${subCard} ${checked ? subCardActive : ""}`}>
      <label className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-700">
        <input
          type="checkbox"
          className="h-5 w-5 shrink-0 accent-brand-600"
          checked={checked}
          onChange={(e) => toggle(e.target.checked)}
        />
        Fishery
      </label>
      <DamageSlider
        percent={percent}
        disabled={!checked}
        onChange={(v) => set({ agriculture_fishery_loss_percent: v })}
      />
      <div className="mb-3">
        <span className={smallLabel}>Area of Pond (Bigha)</span>
        <select
          className={input}
          disabled={!checked}
          value={form.agriculture_fishery_pond_area_bigha}
          onChange={(e) =>
            set({ agriculture_fishery_pond_area_bigha: e.target.value })
          }
        >
          <option value="">Select</option>
          {POND_AREAS.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <div>
        <span className={smallLabel}>Loss Amount (₹)</span>
        <input
          className={input}
          type="number"
          min="0"
          placeholder="0"
          disabled={!checked}
          value={form.agriculture_fishery_loss_amount}
          onChange={(e) =>
            set({ agriculture_fishery_loss_amount: e.target.value })
          }
        />
      </div>
    </div>
  );
}

// A checkbox item whose amount input + EP Type are only enabled once checked
// (unchecking clears them, so stale figures never get submitted). Its own
// card, fields aligned two-per-row, matching the Agriculture/Livestock cards.
function CheckAmountRow({
  label: text,
  checkedName,
  amountName,
  form,
  set,
  amountLabel = "Loss Amount (₹)",
}) {
  const checked = !!form[checkedName];
  function toggle(v) {
    set({
      [checkedName]: v,
      ...(v ? {} : { [amountName]: "" }),
    });
  }
  return (
    <div className={`${subCard} ${checked ? subCardActive : ""}`}>
      <label className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-700">
        <input
          type="checkbox"
          className="h-5 w-5 shrink-0 accent-brand-600"
          checked={checked}
          onChange={(e) => toggle(e.target.checked)}
        />
        {text}
      </label>
      <Field label={amountLabel}>
        <input
          className={input}
          type="number"
          min="0"
          placeholder="0"
          disabled={!checked}
          value={form[amountName]}
          onChange={(e) => set({ [amountName]: e.target.value })}
        />
      </Field>
    </div>
  );
}

// Same as CheckAmountRow but with two labelled amount inputs instead of one
// (used by the Enterprise items that split loss into two figures — normally
// Product/Machinery, but overridable per item, e.g. Items/Furniture for Shop).
function CheckTwoAmountRow({
  label: text,
  checkedName,
  productName,
  machineryName,
  epTypeName,
  form,
  set,
  productLabel = "Product Amount (₹)",
  machineryLabel = "Machinery Amount (₹)",
}) {
  const checked = !!form[checkedName];
  function toggle(v) {
    set({
      [checkedName]: v,
      ...(v
        ? {}
        : { [productName]: "", [machineryName]: "", [epTypeName]: "" }),
    });
  }
  return (
    <div className={`${subCard} ${checked ? subCardActive : ""}`}>
      <label className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-700">
        <input
          type="checkbox"
          className="h-5 w-5 shrink-0 accent-brand-600"
          checked={checked}
          onChange={(e) => toggle(e.target.checked)}
        />
        {text}
      </label>
      <div className="flex flex-col gap-3">
        <Field label="EP Type">
          <select
            className={input}
            disabled={!checked}
            value={form[epTypeName] || ""}
            onChange={(e) => set({ [epTypeName]: e.target.value })}
          >
            <option value="">Select</option>
            {EP_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </Field>
        <Row2>
          <Field label={productLabel}>
            <input
              className={input}
              type="number"
              min="0"
              placeholder="0"
              disabled={!checked}
              value={form[productName]}
              onChange={(e) => set({ [productName]: e.target.value })}
            />
          </Field>
          <Field label={machineryLabel}>
            <input
              className={input}
              type="number"
              min="0"
              placeholder="0"
              disabled={!checked}
              value={form[machineryName]}
              onChange={(e) => set({ [machineryName]: e.target.value })}
            />
          </Field>
        </Row2>
      </div>
    </div>
  );
}

// One livestock type's own card: Before Flood count, Loss Count, Loss Amount.
function LivestockCard({ label: text, base, beforeFloodMax, form, set }) {
  const beforeFlood = form[`${base}_before_flood`];
  function selectBeforeFlood(v) {
    const patch = { [`${base}_before_flood`]: v };
    // Loss (Count) can never exceed Before Flood (Count) — if it was already
    // set higher than the newly picked value, pull it back down too.
    const currentLoss = Number(form[base]) || 0;
    if (v !== "" && currentLoss > Number(v)) patch[base] = v;
    set(patch);
  }
  return (
    <div className={subCard}>
      <div className="mb-3 text-sm font-bold text-slate-700">{text}</div>
      <Row2>
        <Field label="Before Flood (Count)">
          <select
            className={input}
            value={beforeFlood}
            onChange={(e) => selectBeforeFlood(e.target.value)}
          >
            <option value="">Select</option>
            {rangeOptions(beforeFloodMax).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </Field>
        <NumberField
          label="Loss (Count)"
          name={base}
          form={form}
          set={set}
          integer
          max={beforeFlood}
        />
      </Row2>
      <div className="mt-3">
        <NumberField
          label="Loss Amount (₹)"
          name={`${base}_loss_amount`}
          form={form}
          set={set}
        />
      </div>
    </div>
  );
}

function GeneralStep({ form, set, onMemberSelect, onClearMember, isEditing, memberListVersion, memberPickerView }) {
  const [districts, setDistricts] = useState([]);
  const [blocks, setBlocks] = useState([]);
  const [panchayats, setPanchayats] = useState([]);
  const [villages, setVillages] = useState([]);
  const [shgs, setShgs] = useState([]);

  useEffect(() => {
    client.get("/lookups/districts").then((r) => setDistricts(r.data));
  }, []);
  useEffect(() => {
    if (form.district_id)
      client
        .get("/lookups/blocks", { params: { district_id: form.district_id } })
        .then((r) => setBlocks(r.data));
  }, [form.district_id]);
  useEffect(() => {
    if (form.block_id)
      client
        .get("/lookups/panchayats", { params: { block_id: form.block_id } })
        .then((r) => setPanchayats(r.data));
  }, [form.block_id]);
  useEffect(() => {
    if (form.panchayat_id)
      client
        .get("/lookups/villages", {
          params: { panchayat_id: form.panchayat_id },
        })
        .then((r) => setVillages(r.data));
    else setVillages([]);
  }, [form.panchayat_id]);
  useEffect(() => {
    if (form.village_id)
      client
        .get("/lookups/shg", { params: { village_id: form.village_id } })
        .then((r) => setShgs(r.data));
    else setShgs([]);
  }, [form.village_id]);

  const districtName =
    districts.find((d) => d.district_id === form.district_id)?.district_name ||
    form.district_id;
  const blockName =
    blocks.find((b) => b.block_id === form.block_id)?.block_name ||
    form.block_id;
  // _panchayat_name/_village_name are set only when someone picks a GP/Village
  // from the dropdowns in this session. A survey opened for editing — the
  // cadre's /survey/:id/edit or the Block Admin's correction route — is loaded
  // straight from the API, which returns ids and no names, so those fields are
  // undefined and the read-only summary below showed "—" for both. Fall back to
  // the fetched lookups, exactly as District and Block already do.
  const panchayatName =
    form._panchayat_name ||
    panchayats.find((p) => p.panchayat_id === form.panchayat_id)
      ?.panchayat_name ||
    form.panchayat_id;
  const villageName =
    form._village_name ||
    villages.find((v) => v.village_id === form.village_id)?.village_name ||
    form.village_id;

  function selectGp(panchayat_id) {
    set({
      panchayat_id,
      village_id: "",
      shg_code: "",
      shg_name: "",
      member_code: "",
      member_name: "",
      member_id: "",
      mobile_number: "",
      clf_code: "",
      vo_code: "",
      _panchayat_name: panchayats.find((p) => p.panchayat_id === panchayat_id)
        ?.panchayat_name,
      _village_name: "",
      _clf_name: "",
      _vo_name: "",
    });
  }

  function selectVillage(village_id) {
    set({
      village_id,
      shg_code: "",
      shg_name: "",
      member_code: "",
      member_name: "",
      member_id: "",
      mobile_number: "",
      clf_code: "",
      vo_code: "",
      _village_name: villages.find((v) => v.village_id === village_id)
        ?.village_name,
      _clf_name: "",
      _vo_name: "",
    });
  }

  function selectShg(shg_code) {
    const s = shgs.find((x) => x.shg_code === shg_code);
    if (!s) return;
    set({
      shg_code: s.shg_code,
      shg_name: s.shg_name,
      clf_code: s.clf_code,
      vo_code: s.vo_code,
      member_code: "",
      member_name: "",
      member_id: "",
      mobile_number: "",
      _clf_name: s.clf_name,
      _vo_name: s.vo_name,
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className={card}>
        <div className={cardTitle}>
          <FiCalendar /> Survey Info
        </div>
        <Field label="Date of Survey *">
          <input
            className={input}
            type="date"
            value={form.survey_date}
            onChange={(e) => set({ survey_date: e.target.value })}
          />
        </Field>
      </div>

      <div className={card}>
        <div className={cardTitle}>
          <FiMapPin /> Location
        </div>
        <Row2>
          <Field label="District">
            <div className={`${input} bg-slate-100 text-slate-500`}>
              {districtName}
            </div>
          </Field>
          <Field label="Block">
            <div className={`${input} bg-slate-100 text-slate-500`}>
              {blockName}
            </div>
          </Field>
        </Row2>

        {isEditing ? (
          <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 rounded-lg bg-slate-50 p-3 text-sm">
            <div>
              <span className="text-slate-500">SHG:</span> {form.shg_name}
            </div>
            <div>
              <span className="text-slate-500">Village:</span>{" "}
              {villageName || "—"}
            </div>
            <div>
              <span className="text-slate-500">GP:</span>{" "}
              {panchayatName || "—"}
            </div>
          </div>
        ) : (
          <div className="mt-3 flex flex-col gap-3">
            <Row2>
              <Field label="Gram Panchayat *">
                <select
                  className={input}
                  value={form.panchayat_id}
                  onChange={(e) => selectGp(e.target.value)}
                  disabled={!form.block_id}
                >
                  <option value="">Select GP</option>
                  {panchayats.map((p) => (
                    <option key={p.panchayat_id} value={p.panchayat_id}>
                      {p.panchayat_name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Village *">
                <select
                  className={input}
                  value={form.village_id}
                  onChange={(e) => selectVillage(e.target.value)}
                  disabled={!form.panchayat_id}
                >
                  <option value="">Select village</option>
                  {villages.map((v) => (
                    <option key={v.village_id} value={v.village_id}>
                      {v.village_name}
                    </option>
                  ))}
                </select>
              </Field>
            </Row2>
            <Field label="SHG *">
              <select
                className={input}
                value={form.shg_code}
                onChange={(e) => selectShg(e.target.value)}
                disabled={!form.village_id}
              >
                <option value="">Select SHG</option>
                {shgs.map((s) => (
                  <option key={s.shg_code} value={s.shg_code}>
                    {s.shg_name} ({s.shg_code})
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}
      </div>

      {form.shg_code && !isEditing && (
        <div className={card}>
          <div className={cardTitle}>
            <FiUserCheck /> SHG Member Being Surveyed
          </div>
          <MemberPicker
            shgCode={form.shg_code}
            value={form}
            onSelect={onMemberSelect}
            onClear={onClearMember}
            refreshKey={memberListVersion}
            initialView={memberPickerView}
          />
        </div>
      )}
      {isEditing && (
        <div className={card}>
          <div className={cardTitle}>
            <FiUserCheck /> Member
          </div>
          <div className="text-sm">
            <span className="text-slate-500">Name:</span> {form.member_name} —{" "}
            {form.mobile_number || "no phone"}
          </div>
          <div className="text-sm">
            <span className="text-slate-500">Status:</span> {statusLabel(form)}
          </div>
        </div>
      )}

      <div className={card}>
        <div className={cardTitle}>
          <FiPhone /> Surveyor Detail
        </div>
        <Row2>
          <Field label="Surveyor Contact Number">
            <div className={`${input} bg-slate-100 text-slate-500`}>
              {form.surveyor_contact || "—"}
            </div>
          </Field>
          <Field label="Designation">
            <div className={`${input} bg-slate-100 text-slate-500`}>
              {form.designation || "—"}
            </div>
          </Field>
        </Row2>
      </div>
    </div>
  );
}

function AgricultureStep({ form, set }) {
  function setField(patch) {
    const merged = { ...form, ...patch };
    const total = agricultureTotal(merged);
    const avgPercent = agricultureAvgPercent(merged);
    set({
      ...patch,
      agriculture_total_loss_amount: total ? total.toFixed(2) : "",
      agriculture_avg_loss_percent: avgPercent ? avgPercent.toFixed(2) : "",
    });
  }

  return (
    <div className={card}>
      <div className={cardTitle}>
        <FiSun /> Agriculture Loss
      </div>
      <Toggle
        label="Agriculture Affected"
        name="agriculture_affected"
        form={form}
        set={setField}
      >
        <div className="flex flex-col gap-4 pt-3">
          <Field label="Area Affected (Bigha)">
            <select
              className={input}
              value={form.area_affected_bigha}
              onChange={(e) =>
                setField({ area_affected_bigha: e.target.value })
              }
            >
              <option value="">Select</option>
              {Array.from({ length: 10 }, (_, k) => k + 1).map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </Field>

          <div>
            <div className="mb-2 text-sm font-bold text-slate-700">
              Tick each crop that was affected to enter its damage % and loss
              amount
            </div>
            <div className="flex flex-col gap-3">
              {AGRICULTURE_ITEMS.map((it) => (
                <CropCard
                  key={it.checkedName}
                  label={it.label}
                  checkedName={it.checkedName}
                  percentName={it.percentName}
                  amountName={it.amountName}
                  form={form}
                  set={setField}
                />
              ))}
              <FisheryCard form={form} set={setField} />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-brand-50 p-3">
            <span className="font-bold text-brand-800">
              Total Agriculture Loss Amount
            </span>
            <span className="font-bold text-brand-800">
              ₹{currency(form.agriculture_total_loss_amount)}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-amber-50 p-3">
            <span className="font-bold text-amber-800">
              Average Agriculture Loss %
            </span>
            <span className="font-bold text-amber-800">
              {form.agriculture_avg_loss_percent || 0}%
            </span>
          </div>
        </div>
      </Toggle>
    </div>
  );
}

function EnterpriseStep({ form, set }) {
  function setField(patch) {
    const merged = { ...form, ...patch };
    set({
      ...patch,
      enterprise_total_loss_amount: enterpriseTotal(merged)
        ? enterpriseTotal(merged).toFixed(2)
        : "",
    });
  }

  return (
    <div className={card}>
      <div className={cardTitle}>
        <FiBriefcase /> Enterprise / Business Loss
      </div>
      <Toggle
        label="Enterprise Affected"
        name="enterprise_affected"
        form={form}
        set={setField}
      >
        <div className="flex flex-col gap-4 pt-3">
          <div>
            <div className="mb-2 text-sm font-bold text-slate-700">
              Tick each particular that was affected to enter its EP Type and
              loss amount
            </div>
            <div className="flex flex-col gap-3">
              {ENTERPRISE_TWO_AMOUNT_ITEMS.map((it) => (
                <CheckTwoAmountRow
                  key={it.checkedName}
                  label={it.label}
                  checkedName={it.checkedName}
                  productName={it.productName}
                  machineryName={it.machineryName}
                  epTypeName={it.epTypeName}
                  productLabel={it.productLabel}
                  machineryLabel={it.machineryLabel}
                  form={form}
                  set={setField}
                />
              ))}
              {ENTERPRISE_ONE_AMOUNT_ITEMS.map((it) => (
                <CheckAmountRow
                  key={it.checkedName}
                  label={it.label}
                  checkedName={it.checkedName}
                  amountName={it.amountName}
                  form={form}
                  set={setField}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-brand-50 p-3">
            <span className="font-bold text-brand-800">
              Total Enterprise / Business Amount
            </span>
            <span className="font-bold text-brand-800">
              ₹{currency(form.enterprise_total_loss_amount)}
            </span>
          </div>
        </div>
      </Toggle>
    </div>
  );
}

function LivestockStep({ form, set }) {
  function setField(patch) {
    const merged = { ...form, ...patch };
    const total = livestockTotal(merged);
    const percent = livestockLossPercent(merged);
    set({
      ...patch,
      livestock_total_loss_amount: total ? total.toFixed(2) : "",
      livestock_loss_percent: percent ? percent.toFixed(2) : "",
    });
  }

  return (
    <div className={card}>
      <div className={cardTitle}>
        <FiFeather /> Livestock Loss
      </div>
      <div className="flex flex-col gap-3">
        {LIVESTOCK_TYPES.map((t) => (
          <LivestockCard
            key={t.base}
            label={t.label}
            base={t.base}
            beforeFloodMax={t.beforeFloodMax}
            form={form}
            set={setField}
          />
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between rounded-lg bg-brand-50 p-3">
        <span className="font-bold text-brand-800">Grand Total</span>
        <span className="font-bold text-brand-800">
          ₹{currency(form.livestock_total_loss_amount)}
        </span>
      </div>
      <div className="mt-3 flex items-center justify-between rounded-lg bg-amber-50 p-3">
        <span className="font-bold text-amber-800">
          Average Livestock Loss %
        </span>
        <span className="font-bold text-amber-800">
          {form.livestock_loss_percent || 0}%
        </span>
      </div>
    </div>
  );
}

function LoanStep({ form, set }) {
  const [banks, setBanks] = useState([]);
  useEffect(() => {
    client.get("/lookups/banks").then((r) => setBanks(r.data));
  }, []);

  return (
    <div className={card}>
      <div className={cardTitle}>
        <FaRupeeSign /> Loan Details
      </div>
      <div>
        <Toggle
          label="Individual Loan from SHG"
          name="shg_loan_individual"
          form={form}
          set={set}
        >
          <div className="flex flex-col gap-4 pb-3 pt-1">
            <NumberField
              label="Outstanding SHG Loan"
              name="shg_loan_outstanding"
              form={form}
              set={set}
            />
          </div>
        </Toggle>
        <Toggle
          label="Individual Bank Loan"
          name="bank_loan_individual"
          form={form}
          set={set}
        >
          <div className="flex flex-col gap-4 pb-3 pt-1">
            <BankNameField
              label="Bank Name"
              name="bank_name"
              form={form}
              set={set}
              banks={banks}
            />
            <NumberField
              label="Outstanding Bank Loan"
              name="bank_loan_outstanding"
              form={form}
              set={set}
            />
          </div>
        </Toggle>
        <Toggle label="PMFME Loan" name="pmfme_loan" form={form} set={set}>
          <div className="flex flex-col gap-4 pb-3 pt-1">
            <BankNameField
              label="Bank Name"
              name="pmfme_bank_name"
              form={form}
              set={set}
              banks={banks}
            />
            <NumberField
              label="Outstanding PMFME Loan Amount"
              name="pmfme_outstanding"
              form={form}
              set={set}
            />
          </div>
        </Toggle>
        <Toggle label="CEF Loan" name="cef_loan" form={form} set={set}>
          <div className="pb-3 pt-1">
            <NumberField
              label="Outstanding CEF Loan Amount"
              name="cef_outstanding"
              form={form}
              set={set}
            />
          </div>
        </Toggle>
        <Toggle label="AGEY Loan" name="agey_loan" form={form} set={set}>
          <div className="pb-3 pt-1">
            <NumberField
              label="Outstanding AGEY Loan Amount"
              name="agey_outstanding"
              form={form}
              set={set}
            />
          </div>
        </Toggle>
      </div>
    </div>
  );
}

// Deliberately a card of its own, outside "Loan Details" — MMUA is a grant, not
// a loan, so it must not read as another outstanding-loan line. Stored on
// members.mmua_grant (1 = Yes, 2 = No) rather than on the survey row.
function MmuaGrantStep({ form, set }) {
  return (
    <div className={card}>
      <div className={cardTitle}>
        <FaRupeeSign /> Grant Details
      </div>
      <Field label="MMUA Beneficiary *">
        <select
          className={input}
          value={form.mmua_grant ?? ""}
          onChange={(e) => set({ mmua_grant: e.target.value })}
        >
          <option value="">Select</option>
          <option value="1">Yes</option>
          <option value="2">No</option>
        </select>
      </Field>
      <div className={`${helperText} mt-1`}>
        MMUA is a grant, not a loan — recorded separately from the loan details above.
      </div>
      {!(form.mmua_grant === "1" || form.mmua_grant === "2") && (
        <div className={`${errorText} mt-2`}>
          Select Yes or No to continue to Review &amp; Submit.
        </div>
      )}
    </div>
  );
}

function ReviewRows({ rows }) {
  return (
    <div>
      {rows.map(([text, val]) => (
        <div
          key={text}
          className="flex items-center justify-between border-b border-slate-100 py-2.5 last:border-b-0"
        >
          <span className="text-sm font-semibold">{text}</span>
          <span>{val ?? "—"}</span>
        </div>
      ))}
    </div>
  );
}

function ReviewStep({ form, correcting, correctionRemarks, setCorrectionRemarks }) {
  const generalRows = [
    ["Survey Date", form.survey_date],
    ["SHG", `${form.shg_name || ""} (${form.shg_code})`],
    ["Member", form.member_name],
    ["Member ID", form.member_id],
    ["Mobile Number", form.mobile_number],
    ["Member Status", statusLabel(form)],
    ["Surveyor Contact", form.surveyor_contact],
    ["Designation", form.designation],
  ];

  const agriTotal = agricultureTotal(form);
  const agriAvgPercent = agricultureAvgPercent(form);
  const entTotal = enterpriseTotal(form);
  const liveTotal = livestockTotal(form);
  const livePercent = livestockLossPercent(form);
  const combinedTotal = agriTotal + entTotal + liveTotal;

  const lossSummaryRows = [
    ["Total Agriculture Loss (₹)", `₹${currency(agriTotal)}`],
    [
      "Average Agriculture Loss %",
      `${agriAvgPercent.toFixed ? agriAvgPercent.toFixed(2) : agriAvgPercent}%`,
    ],
    ["Total Enterprise / Business Loss (₹)", `₹${currency(entTotal)}`],
    ["Total Livestock Loss (₹)", `₹${currency(liveTotal)}`],
    ["Average Livestock Loss %", `${livePercent.toFixed(2)}%`],
  ];

  const agricultureRows = [
    ["Agriculture Affected", form.agriculture_affected ? "Yes" : "No"],
    ...(form.agriculture_affected
      ? [
          ["Area Affected (Bigha)", form.area_affected_bigha],
          ...AGRICULTURE_ITEMS.flatMap((it) => {
            const percent = form[it.percentName];
            const amount = form[it.amountName];
            if (!percent && !amount) return [];
            return [
              [
                `${it.label} — Damage % / Loss Amount`,
                `${percent || 0}% / ₹${currency(amount)}`,
              ],
            ];
          }),
          ...(form.agriculture_fishery_loss_percent ||
          form.agriculture_fishery_loss_amount
            ? [
                [
                  "Fishery — Damage % / Loss Amount",
                  `${form.agriculture_fishery_loss_percent || 0}% / ₹${currency(form.agriculture_fishery_loss_amount)}`,
                ],
                [
                  "Fishery — Area of Pond (Bigha)",
                  form.agriculture_fishery_pond_area_bigha,
                ],
              ]
            : []),
        ]
      : []),
  ];

  const enterpriseRows = [
    ["Enterprise Affected", form.enterprise_affected ? "Yes" : "No"],
    ...(form.enterprise_affected
      ? [
          ...(form.enterprise_handloom_affected
            ? [
                [
                  "Handloom / Textile / Tailor — EP Type",
                  form.enterprise_handloom_ep_type || "—",
                ],
                [
                  "Handloom / Textile / Tailor — Product Loss (₹)",
                  currency(form.enterprise_handloom_product_loss_amount),
                ],
                [
                  "Handloom / Textile / Tailor — Machinery Loss (₹)",
                  currency(form.enterprise_handloom_machinery_loss_amount),
                ],
              ]
            : []),
          ...(form.enterprise_food_processing_affected
            ? [
                [
                  "Food Processing — EP Type",
                  form.enterprise_food_processing_ep_type || "—",
                ],
                [
                  "Food Processing — Product Loss (₹)",
                  currency(form.enterprise_food_processing_product_loss_amount),
                ],
                [
                  "Food Processing — Machinery Loss (₹)",
                  currency(
                    form.enterprise_food_processing_machinery_loss_amount,
                  ),
                ],
              ]
            : []),
          ...(form.enterprise_shop_affected
            ? [
                [
                  "Shop / Beauty Parlour / Tent — EP Type",
                  form.enterprise_shop_ep_type || "—",
                ],
                [
                  "Shop / Beauty Parlour / Tent — Items Amount (₹)",
                  currency(form.enterprise_shop_product_loss_amount),
                ],
                [
                  "Shop / Beauty Parlour / Tent — Furniture Amount (₹)",
                  currency(form.enterprise_shop_machinery_loss_amount),
                ],
              ]
            : []),
          ...(form.enterprise_agey_vehicle_affected
            ? [
                [
                  "AGEY Vehicle Loss Amount (₹)",
                  currency(form.enterprise_agey_vehicle_loss_amount),
                ],
              ]
            : []),
          ...(form.enterprise_sakhi_express_affected
            ? [
                [
                  "Sakhi Express Loss Amount (₹)",
                  currency(form.enterprise_sakhi_express_loss_amount),
                ],
              ]
            : []),
          ["Total Enterprise / Business Amount (₹)", currency(entTotal)],
        ]
      : []),
  ];

  const livestockRows = LIVESTOCK_TYPES.flatMap((t) => {
    const before = form[`${t.base}_before_flood`];
    const loss = Number(form[t.base]) || 0;
    const amount = Number(form[`${t.base}_loss_amount`]) || 0;
    if (!before && !loss && !amount) return [];
    return [
      [
        `${t.label} (Before Flood / Loss / Amount)`,
        `${before || 0} / ${loss} nos / ₹${currency(amount)}`,
      ],
    ];
  });

  const loanRows = [
    ["Individual Loan from SHG", form.shg_loan_individual ? "Yes" : "No"],
    ...(form.shg_loan_individual
      ? [["Outstanding SHG Loan", form.shg_loan_outstanding]]
      : []),
    ["Individual Bank Loan", form.bank_loan_individual ? "Yes" : "No"],
    ...(form.bank_loan_individual
      ? [
          ["Bank Loan Bank Name", form.bank_name || "—"],
          ["Outstanding Bank Loan", form.bank_loan_outstanding],
        ]
      : []),
    ["PMFME Loan", form.pmfme_loan ? "Yes" : "No"],
    ...(form.pmfme_loan
      ? [
          ["PMFME Loan Bank Name", form.pmfme_bank_name || "—"],
          ["Outstanding PMFME Loan", form.pmfme_outstanding],
        ]
      : []),
    ["CEF Loan", form.cef_loan ? "Yes" : "No"],
    ...(form.cef_loan ? [["Outstanding CEF Loan", form.cef_outstanding]] : []),
    ["AGEY Loan", form.agey_loan ? "Yes" : "No"],
    ...(form.agey_loan
      ? [["Outstanding AGEY Loan", form.agey_outstanding]]
      : []),
  ];

  // Kept out of loanRows on purpose — MMUA is a grant, so it gets its own line
  // rather than sitting in the middle of the loan list.
  const grantRows = [
    [
      "MMUA Beneficiary",
      form.mmua_grant === "1" ? "Yes" : form.mmua_grant === "2" ? "No" : "—",
    ],
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className={card}>
        <div className={cardTitle}>
          <FiCheckSquare /> Review &amp; Submit
        </div>
        <p className={helperText}>
          Please review all sections before submitting. You can go back to any
          step to make changes.
        </p>
      </div>

      <div className={card}>
        <div className={cardTitle}>
          <FiMapPin /> General
        </div>
        <ReviewRows rows={generalRows} />
      </div>
      <div className={card}>
        <div className={cardTitle}>
          <FiSun /> Agriculture Loss
        </div>
        <ReviewRows rows={agricultureRows} />
        <div className="mt-3 flex items-center justify-between rounded-lg bg-brand-50 p-3">
          <span className="font-bold text-brand-800">
            Total Agriculture Loss Amount
          </span>
          <span className="font-bold text-brand-800">₹{currency(agriTotal)}</span>
        </div>
        <div className="mt-3 flex items-center justify-between rounded-lg bg-amber-50 p-3">
          <span className="font-bold text-amber-800">
            Average Agriculture Loss %
          </span>
          <span className="font-bold text-amber-800">{agriAvgPercent.toFixed(2)}%</span>
        </div>
      </div>
      <div className={card}>
        <div className={cardTitle}>
          <FiBriefcase /> Enterprise / Business Loss
        </div>
        <ReviewRows rows={enterpriseRows} />
      </div>
      <div className={card}>
        <div className={cardTitle}>
          <FiFeather /> Livestock Loss
        </div>
        {livestockRows.length === 0 ? (
          <div className={helperText}>No livestock loss recorded.</div>
        ) : (
          <ReviewRows rows={livestockRows} />
        )}
        <div className="mt-3 flex items-center justify-between rounded-lg bg-brand-50 p-3">
          <span className="font-bold text-brand-800">Grand Total</span>
          <span className="font-bold text-brand-800">
            ₹{currency(liveTotal)}
          </span>
        </div>
        <div className="mt-3 flex items-center justify-between rounded-lg bg-amber-50 p-3">
          <span className="font-bold text-amber-800">
            Overall Livestock Loss %
          </span>
          <span className="font-bold text-amber-800">
            {livePercent.toFixed(2)}%
          </span>
        </div>
      </div>
      <div className={card}>
        <div className={cardTitle}>
          <FaRupeeSign /> Loan Details
        </div>
        <ReviewRows rows={loanRows} />
      </div>

      <div className={card}>
        <div className={cardTitle}>
          <FaRupeeSign /> Grant Details
        </div>
        <ReviewRows rows={grantRows} />
      </div>

      <div className={card}>
        <div className={cardTitle}>
          <FaRupeeSign /> Loss Summary
        </div>
        <ReviewRows rows={lossSummaryRows} />
        <div className="mt-3 flex items-center justify-between rounded-lg bg-brand-50 p-3">
          <span className="font-bold text-brand-800">
            Total Loss (All Categories)
          </span>
          <span className="font-bold text-brand-800">
            ₹{currency(combinedTotal)}
          </span>
        </div>
      </div>

      {/* Only on the correction path. The note is mandatory — Update Survey
          stays disabled until something is typed — because a correction
          overwrites what a cadre recorded in the field, and the record should
          say why. It is stored on surveys.remarks alongside the
          "Corrected by Block Admin" marker. */}
      {correcting && (
        <div className={card}>
          <div className={cardTitle}>
            <FiCheckSquare /> Correction Remarks *
          </div>
          <textarea
            id="correction-remarks"
            className={`${input} min-h-27.5 py-2`}
            maxLength={200}
            value={correctionRemarks}
            placeholder="Describe what you corrected and why — e.g. livestock count corrected from 5 to 12 after re-verification with the SHG."
            onChange={(e) => setCorrectionRemarks(e.target.value)}
          />
          <div className={`${helperText} mt-1 flex justify-between gap-3`}>
            <span>
              {correctionRemarks.trim()
                ? "Saved against this survey with your name and the date."
                : "Required — Update Survey stays disabled until this is filled in."}
            </span>
            <span className="shrink-0">{correctionRemarks.length}/200</span>
          </div>
        </div>
      )}
    </div>
  );
}
