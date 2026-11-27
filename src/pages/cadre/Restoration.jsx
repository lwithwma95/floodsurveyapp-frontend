import { useEffect, useMemo, useState } from 'react';
import { FiChevronRight, FiCheckCircle, FiArrowLeft } from 'react-icons/fi';
import client from '../../api/client';
import {
  card, cardTitle, input, label, btnPrimary, btnSecondary, btnInline,
  helperText, errorText, badgeSuccess, badgeMuted,
} from '../../styles/ui';

const n = (v) => Number(v) || 0;
const money = (v) => n(v).toLocaleString('en-IN', { maximumFractionDigits: 2 });

/**
 * The entered fields, grouped exactly as the source workbook groups them
 * (Docs/Post_Flood_Rabi_Livestock_Fishery_Data_Collection.xlsx).
 *
 * [field, label, kind, lookupKey]
 *   kind: 'num' | 'int' | 'text' | 'select' | 'rabi'
 *
 * Every one is mandatory. Derived fields are NOT here — they render read-only
 * from the member payload and are never posted, so the client cannot set them.
 */
const SECTIONS = [
  ['A. Household Identification (ঘৰুৱা চিনাক্তকৰণ)', [
    ['primary_occupation', 'Primary Occupation', 'select', 'primary_occupation'],
    ['total_landholding_bigha', 'Total Landholding (Bigha)', 'num'],
    // BPL Status, Family Size, Working Adults, Flood Inundation Depth and
    // Flood Duration were all dropped from the form and the table entirely
    // (migrations 033 and 034). Nothing in this section is optional any more.
  ]],
  ['B. Agriculture & Rabi Season Planning (কৃষি আৰু ৰবি ঋতু পৰিকল্পনা)', [
    ['cultivable_land_bigha', 'Cultivable Land (Bigha)', 'num'],
    ['land_damage_type', 'Land Damage Type', 'select', 'land_damage_type'],
    // Renamed on screen to "Seed Required" — same column, same Yes/No values,
    // it just now also decides whether the five crop slots below are asked at
    // all (see seedLocked).
    ['seed_stock_available', 'Seed Required', 'select', 'seed_stock_available'],
    ['proposed_rabi_area_bigha', 'Proposed Rabi Area (Bigha)', 'num'],
    // Estimated Agri Loss is derived from the survey — rendered read-only below
    // the inputs, not typed, so it cannot disagree with the damage report.
    //
    // Irrigation Source Functional, Standing Crop Lost - Type/Area, Land
    // Reclamation Cost and Rabi Input Cost were dropped from the form and the
    // table entirely (migration 033) rather than just made optional.
    //
    // The five crop slots are NOT here — they, and the quantity that goes with
    // each, are custom-rendered as their own 3-column block (crop, Qty (Gram),
    // and a read-only computed Qty (Kg)) right after this section's generic
    // fields. Folding three related cells into one flat 2-column grid does not
    // lay out sensibly, so this group owns its own render, validation and
    // load/save handling — see CROP_SLOTS, kgFor(), cropSlotsMissing().
  ]],
  // Fish Stock Lost and a rupee restocking estimate are replaced by a
  // quantity — how much fish, in whichever unit the cadre records it in.
  ['D. Fishery (মীনপালন)', [
    ['pond_damage_type', 'Pond Damage Type', 'select', 'pond_damage_type'],
    ['pond_repair_cost', 'Pond Repair Cost Est. (₹)', 'num'],
    ['fishery_restocking_unit', 'Restocking Unit - Fishery', 'select', 'fishery_restocking_unit'],
    ['fishery_restocking_qty', 'Restocking Quantity - Fishery', 'num'],
  ]],
];

// Fields still on the form but no longer mandatory — a blank is a valid
// answer and is posted (and stored) as NULL. Kept in OPTIONAL_FIELDS rather
// than removed from SECTIONS so the cadre can still record them when known.
//
// Empty: every A./B. field that was ever optional has since been dropped from
// the form and the table outright (migrations 033, 034). Kept as a Set,
// rather than removed, so every place that reads it keeps working unchanged
// if a future section reintroduces an optional field.
const OPTIONAL_FIELDS = new Set();

// The crop slots each take "N/A" as a real answer, so "nothing planned for
// slot 5" is recorded deliberately rather than left blank.
const NOT_APPLICABLE = 'N/A';

const CROP_SLOTS = [
  'proposed_rabi_crop_1', 'proposed_rabi_crop_2', 'proposed_rabi_crop_3',
  'proposed_rabi_crop_4', 'proposed_rabi_crop_5',
];

/**
 * The quantity a crop slot is typed in vs. what gets stored.
 *
 * The cadre still types grams — a seed packet's own unit — into
 * `${slot}_qty_gram`, a client-only field that has never been posted or
 * stored under that name. What is stored (migration 036) is the kilogram
 * equivalent, in `${slot}_qty_kg`: computed live by kgFor() for the read-only
 * Qty (Kg) column, and again right before POST — see save().
 */
const CROP_QTY_FIELDS = CROP_SLOTS.map((f) => `${f}_qty_gram`);
const GRAM_PER_KG = 1000;

// Asked only when Pond Damage Type is something other than "None".
// fishery_restocking_qty is NOT here — it has its own, narrower gate (see
// fisheryQtyLocked): a unit has to be picked before there is anything to put
// a quantity against.
const FISHERY_CONDITIONAL = ['pond_repair_cost', 'fishery_restocking_unit'];

/**
 * The cost fields each section contributes to the plan's intended spend, keyed
 * by the section's prefix.
 *
 * Loss figures are deliberately absent. Estimated Agri Loss records what the
 * flood DESTROYED; these record what the household intends to SPEND putting it
 * right. Adding the two together would double-count the damage.
 *
 * A field switched off by its "None" gate is blank, so it contributes 0 —
 * which is correct: an undamaged pond has no repair to pay for.
 * fishery_restocking_qty is deliberately absent here too — it's a quantity of
 * fish, not a rupee figure, so it does not belong in a cost total.
 *
 * No 'B.' entry: Land Reclamation Cost and Rabi Input Cost, the only two
 * agriculture cost fields the form ever had, were dropped entirely (migration
 * 033). No 'C.' entry: the Livestock section was removed from the form, so
 * shed repair is no longer planned or costed.
 */
const INTENDED_COST_FIELDS = {
  'D.': ['pond_repair_cost'],
};

const ALL_FIELDS = SECTIONS.flatMap(([, fs]) => fs);

/**
 * Restoration planning, cadre-facing.
 *
 * GP -> Village -> SHG -> Member, then the household planning form. Only
 * members with flood_affected = 1 AND an APPROVED survey (validate = 1) appear
 * anywhere in it; the API applies that rule and re-checks it on save.
 */
export default function Restoration() {
  const [lookups, setLookups] = useState(null);
  const [gps, setGps] = useState([]);
  const [villages, setVillages] = useState([]);
  const [shgs, setShgs] = useState([]);
  const [members, setMembers] = useState([]);

  const [gp, setGp] = useState('');
  const [village, setVillage] = useState('');
  const [shg, setShg] = useState('');
  const [member, setMember] = useState(null);   // derived block from the API
  const [detail, setDetail] = useState(null);  // the full survey damage picture
  // No `rank` state: Priority Rank is no longer shown on the form. The member
  // list still badges it, from its own payload.

  const [form, setForm] = useState({});
  // Which wizard step is showing. 0..SECTIONS.length-1 are the sections;
  // SECTIONS.length is the preview. One section per screen keeps a long form
  // usable on a phone, which is the only device a cadre has in the field.
  const [step, setStep] = useState(0);
  // The furthest step reached. Steps up to here stay reachable from the step
  // bar, so fixing something from the preview does not mean walking the whole
  // wizard forwards again.
  const [maxStep, setMaxStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    client.get('/restoration/lookups').then((r) => setLookups(r.data)).catch(() => {});
    setLoading(true);
    client.get('/restoration/gps')
      .then((r) => setGps(r.data))
      .catch(() => setError('Could not load Gram Panchayats. Please try again.'))
      .finally(() => setLoading(false));
  }, []);

  function pickGp(v) {
    setGp(v); setVillage(''); setShg(''); setMember(null);
    setVillages([]); setShgs([]); setMembers([]);
    if (!v) return;
    setLoading(true);
    client.get('/restoration/villages', { params: { panchayat_id: v } })
      .then((r) => setVillages(r.data)).catch(() => setError('Could not load villages.'))
      .finally(() => setLoading(false));
  }
  function pickVillage(v) {
    setVillage(v); setShg(''); setMember(null); setShgs([]); setMembers([]);
    if (!v) return;
    setLoading(true);
    client.get('/restoration/shgs', { params: { village_id: v } })
      .then((r) => setShgs(r.data)).catch(() => setError('Could not load SHGs.'))
      .finally(() => setLoading(false));
  }
  function pickShg(code) {
    setShg(code); setMember(null); setMembers([]);
    if (!code) return;
    setLoading(true);
    client.get('/restoration/members', { params: { shg_code: code } })
      .then((r) => setMembers(r.data)).catch(() => setError('Could not load members.'))
      .finally(() => setLoading(false));
  }

  function openMember(code) {
    setError(''); setSaved(''); setTouched(false); setStep(0); setMaxStep(0); setLoading(true);
    client.get(`/restoration/member/${encodeURIComponent(code)}`)
      .then((r) => {
        setMember(r.data.member);
        setDetail(r.data.survey_detail || null);
        // Seed from a saved plan when there is one; otherwise start blank so
        // every mandatory field is visibly unanswered.
        const d = r.data.restoration || {};
        setForm({
          ...Object.fromEntries(ALL_FIELDS.map(([f]) => [f, d[f] ?? ''])),
          // The crop slots are seeded here rather than through ALL_FIELDS,
          // which no longer lists them (they are custom-rendered — see
          // CROP_SLOTS). The name comes straight off the saved plan; the gram
          // input is derived by reversing the conversion save() applies —
          // what is stored is kg, what the cadre edits is grams.
          ...Object.fromEntries(CROP_SLOTS.flatMap((f) => {
            const kg = d[`${f}_qty_kg`];
            const gram = kg === null || kg === undefined || kg === '' ? '' : n(kg) * GRAM_PER_KG;
            return [[f, d[f] ?? ''], [`${f}_qty_gram`, gram]];
          })),
        });
      })
      .catch((err) => setError(err.response?.data?.error || 'Could not open this member.'))
      .finally(() => setLoading(false));
  }

  const set = (f, v) => setForm((s) => ({ ...s, [f]: v }));

  // An undamaged pond has no repair or restocking to plan.
  const fisheryLocked = form.pond_damage_type === 'None';
  // The quantity has nothing to be a quantity OF until a unit is picked.
  const fisheryQtyLocked = fisheryLocked || String(form.fishery_restocking_unit ?? '').trim() === '';

  // Seed Required = 'No' means there is no cropping plan to record, so all
  // five crop slots — and the quantity that goes with each — are switched off.
  const seedLocked = form.seed_stock_available !== 'Yes';
  /** True when this particular slot's quantity has nothing to record. */
  const cropQtyLocked = (slotField) =>
    seedLocked || String(form[slotField] ?? '').trim() === '' || form[slotField] === NOT_APPLICABLE;

  /** The options a lookup-backed select should show right now. */
  const optionsFor = (field, lookupKey) => lookups?.[lookupKey] || [];

  /** Fields not currently asked, so not counted as missing and not posted. */
  const inactive = new Set([
    ...(seedLocked ? [...CROP_SLOTS, ...CROP_QTY_FIELDS] : CROP_SLOTS.filter(cropQtyLocked).map((f) => `${f}_qty_gram`)),
    ...(fisheryLocked ? FISHERY_CONDITIONAL : []),
    ...(fisheryQtyLocked ? ['fishery_restocking_qty'] : []),
  ]);

  /**
   * Blank anything that has stopped being asked.
   *
   * Switching Shed/Shelter Damage or Pond Damage Type to "None", or Seed
   * Required to "No", used to leave the values already typed sitting in the
   * now-disabled inputs. The server discards them, so the saved plan was right
   * — but the cadre was looking at a repair cost for a shed they had just
   * recorded as undamaged, and the preview said "Not applicable" over a figure
   * still visible on the previous step. Clearing the value makes the form
   * agree with what gets stored.
   *
   * Keyed on the set's contents rather than the set itself, which is rebuilt
   * every render. Returning `s` unchanged when there is nothing stale keeps
   * this from looping.
   */
  const inactiveKey = [...inactive].sort().join(',');
  useEffect(() => {
    setForm((s) => {
      const stale = [...inactive].filter((f) => String(s[f] ?? '').trim() !== '');
      if (stale.length === 0) return s;
      return { ...s, ...Object.fromEntries(stale.map((f) => [f, ''])) };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inactiveKey]);

  /**
   * What this plan intends to spend, by section and in total.
   *
   * Derived on the fly rather than stored: every figure is the sum of fields
   * already saved on the plan, so a report can recompute it at any time and can
   * never disagree with the parts it came from.
   */
  const intendedFor = (prefix) =>
    (INTENDED_COST_FIELDS[prefix] || []).reduce((a, f) => a + n(form[f]), 0);
  const fisheryIntended = intendedFor('D.');
  const totalIntended = fisheryIntended;

  /**
   * Land figures that contradict each other, as readable messages.
   *
   * Cultivable land is a PART of the holding, and both the crop lost and the
   * rabi area are parts of the cultivable land. Checked only once both figures
   * are present, so a half-filled form reports "still to fill" rather than
   * accusing the cadre of an error they have not made yet.
   *
   * Reported per section, so the message appears on the step that owns the
   * offending field: the holding is asked in A and the rest in B.
   */
  function landProblems(prefix) {
    const has = (f) => String(form[f] ?? '').trim() !== '';
    const out = [];
    if (prefix === 'B.') {
      if (has('cultivable_land_bigha') && has('total_landholding_bigha')
        && n(form.cultivable_land_bigha) >= n(form.total_landholding_bigha)) {
        out.push(`Cultivable Land must be less than Total Landholding (${n(form.total_landholding_bigha)} bigha)`);
      }
      if (has('proposed_rabi_area_bigha') && has('cultivable_land_bigha')
        && n(form.proposed_rabi_area_bigha) > n(form.cultivable_land_bigha)) {
        out.push(`Proposed Rabi Area cannot exceed Cultivable Land (${n(form.cultivable_land_bigha)} bigha)`);
      }
    }
    return out;
  }

  /** True when this field is the one a land rule is complaining about. */
  const landInvalid = (f) => {
    const has = (x) => String(form[x] ?? '').trim() !== '';
    if (f === 'cultivable_land_bigha') {
      return has(f) && has('total_landholding_bigha')
        && n(form[f]) >= n(form.total_landholding_bigha);
    }
    if (f === 'proposed_rabi_area_bigha') {
      return has(f) && has('cultivable_land_bigha') && n(form[f]) > n(form.cultivable_land_bigha);
    }
    return false;
  };

  /**
   * The five crop slots and their gram inputs, custom-rendered and so no
   * longer covered by missingIn's generic `fields` filter below — this is
   * that filter's replacement for just this group. Mirrors `inactive`
   * exactly: a slot switched off by Seed Required = 'No' is not missing
   * anything, and a slot's gram input is only required while that slot itself
   * is neither blank nor N/A (see cropQtyLocked).
   */
  function cropSlotsMissing() {
    if (seedLocked) return [];
    const out = [];
    CROP_SLOTS.forEach((f, i) => {
      if (String(form[f] ?? '').trim() === '') out.push(`Proposed Rabi Crop ${i + 1}`);
      const gramField = `${f}_qty_gram`;
      if (!inactive.has(gramField) && String(form[gramField] ?? '').trim() === '') {
        out.push(`Proposed Rabi Crop ${i + 1} - Qty (Gram)`);
      }
    });
    return out;
  }

  /**
   * What is still outstanding in one section — used both to gate its Next
   * button and, summed across sections, to gate the final Save.
   */
  function missingIn([title, fields]) {
    const out = fields
      .filter(([f]) => !inactive.has(f) && !OPTIONAL_FIELDS.has(f)
        && String(form[f] ?? '').trim() === '')
      .map(([, lbl]) => lbl);
    if (title.startsWith('B.')) out.push(...cropSlotsMissing());
    out.push(...landProblems(title.slice(0, 2)));
    return out;
  }

  const missingBySection = useMemo(
    () => SECTIONS.map((sec) => missingIn(sec)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [form, detail]
  );
  const missing = missingBySection.flat();
  const stepMissing = step < SECTIONS.length ? missingBySection[step] : [];

  function goNext() {
    if (stepMissing.length) { setTouched(true); return; }
    setTouched(false);
    setError('');
    setStep((v) => {
      const nxt = Math.min(v + 1, SECTIONS.length);
      setMaxStep((m) => Math.max(m, nxt));
      return nxt;
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function goBack() {
    setTouched(false);
    setError('');
    setStep((v) => Math.max(v - 1, 0));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function save(e) {
    if (e && e.preventDefault) e.preventDefault();
    setTouched(true);
    setError(''); setSaved('');
    if (missing.length) {
      setError(`${missing.length} field${missing.length === 1 ? '' : 's'} still to fill.`);
      return;
    }
    setSaving(true);
    try {
      // The gram inputs ride along in `form` too (harmless — the API validates
      // named fields, not everything it is sent) but the crop quantities
      // actually stored are these, computed here from those same inputs.
      const cropQtyKg = Object.fromEntries(
        CROP_SLOTS.map((f) => [`${f}_qty_kg`, kgFor(`${f}_qty_gram`)])
      );
      await client.post('/restoration', { member_code: member.member_code, ...form, ...cropQtyKg });
      setSaved('Restoration plan saved.');
      client.get('/restoration/members', { params: { shg_code: shg } })
        .then((x) => setMembers(x.data)).catch(() => {});
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  // Crops picked in the OTHER slots, so one crop cannot be chosen twice.
  const cropsTaken = (self) =>
    new Set(CROP_SLOTS
      .filter((c) => c !== self)
      .map((c) => form[c])
      .filter((v) => v && v !== NOT_APPLICABLE));

  const sel = 'w-full rounded-md border border-slate-300 px-2 py-2 text-sm';
  const fieldCls = (f) => {
    const blank = touched && !inactive.has(f) && String(form[f] ?? '').trim() === '';
    // A contradicted land figure is marked as soon as it contradicts, without
    // waiting for a Next: the cadre is looking at the number they just typed.
    return `${sel} ${blank || landInvalid(f) ? 'border-red-500 bg-red-50' : ''}`;
  };

  /**
   * The Kg figure for one crop slot's gram input — live, as the cadre types,
   * and the same number save() posts under `${slot}_qty_kg`. Blank rather
   * than 0 when the gram input is blank: nothing has been typed yet, which is
   * a different thing from a quantity of zero.
   */
  const kgFor = (gramField) => {
    const raw = form[gramField];
    return String(raw ?? '').trim() === '' ? '' : n(raw) / GRAM_PER_KG;
  };

  /**
   * What this household actually reported in their approved survey, shown
   * inside the matching section of the plan.
   *
   * Read-only: the survey is the record of what was lost, and re-typing it here
   * would let the plan drift from it. Rendered as a small table when there are
   * line items, and a caption row for the totals.
   */
  const SurveyPanel = ({ title, empty, cols, rows, totals }) => (
    <div className="mt-3 rounded-md border border-sky-200 bg-sky-50/60 p-3">
      <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-sky-800">
        {title}
      </div>
      {rows && rows.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr>
                {cols.map((c, i) => (
                  <th key={c}
                    className={`border-b border-sky-200 py-1 font-semibold text-slate-600 ${i === 0 ? 'text-left' : 'text-right'}`}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri}>
                  {r.map((cell, ci) => (
                    <td key={ci}
                      className={`py-1 text-slate-700 ${ci === 0 ? 'text-left font-medium' : 'text-right'}`}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="text-xs text-slate-500">{empty}</div>
      )}
      {totals && totals.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 border-t border-sky-200 pt-2">
          {totals.map(([k, v]) => (
            <div key={k} className="text-xs">
              <span className="text-slate-500">{k}: </span>
              <span className="font-bold text-slate-800">{v}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  /** The panel that belongs under a given section heading, or null. */
  function panelFor(title) {
    if (!detail) return null;
    const d = detail;

    if (title.startsWith('A.')) {
      const m = d.meta;
      return (
        <SurveyPanel
          title="From the approved flood survey"
          cols={['Field', 'Value']}
          rows={[
            ['Survey Date', m.survey_date ? String(m.survey_date).slice(0, 10) : '—'],
            ['Survey Status', m.survey_status],
            ['Validation', m.validate_label],
            ['Surveyed By', [m.surveyor_name, m.designation].filter(Boolean).join(' · ') || '—'],
            ['MMUA Beneficiary', n(member.mmua_grant) === 1 ? 'Yes' : n(member.mmua_grant) === 2 ? 'No' : 'Not asked'],
          ]}
        />
      );
    }

    if (title.startsWith('B.')) {
      const a = d.agriculture;
      if (!a.affected && a.items.length === 0) {
        return <SurveyPanel title="Agriculture in the survey" empty="This household did not report agricultural loss." rows={[]} />;
      }
      return (
        <SurveyPanel
          title="Agriculture reported in the survey"
          cols={['Particular', 'Loss (₹)', 'Loss %']}
          rows={a.items.map((x) => [x.label, money(x.amount), `${n(x.percent)}%`])}
          empty="Marked affected, but no particular was itemised."
          totals={[
            ['Area Affected', `${n(a.area_bigha)} bigha`],
            ['Total Agriculture Loss', `₹${money(a.total_amount)}`],
            ['Average Loss', `${n(a.avg_percent)}%`],
          ]}
        />
      );
    }

    if (title.startsWith('D.')) {
      const f = d.fishery;
      if (!f.affected && f.loss_amount === 0 && f.pond_area_bigha === 0) {
        return <SurveyPanel title="Fishery in the survey" empty="This household did not report fishery loss." rows={[]} />;
      }
      return (
        <SurveyPanel
          title="Fishery reported in the survey"
          cols={['Field', 'Value']}
          rows={[
            ['Pond Area', `${n(f.pond_area_bigha)} bigha`],
            ['Fishery Loss', `₹${money(f.loss_amount)}`],
            ['Loss %', `${n(f.loss_percent)}%`],
          ]}
        />
      );
    }

    return null;
  }

  /**
   * One money line in the Computed block. `strong` marks a subtotal, so the
   * lines that are sums of the lines above them read differently from the
   * lines that are simply figures.
   */
  const SumRow = ({ label: lbl, hint, value, strong }) => (
    <div className={`flex items-baseline justify-between gap-3 py-1 ${strong ? 'mt-1 border-t border-slate-200 pt-2' : ''}`}>
      <span className="min-w-0">
        <span className={`block text-sm ${strong ? 'font-bold text-slate-800' : 'text-slate-600'}`}>{lbl}</span>
        {hint && <span className="text-[11px] text-slate-400">{hint}</span>}
      </span>
      <span className={`shrink-0 ${strong ? 'text-base font-extrabold text-brand-700' : 'text-sm font-semibold text-slate-800'}`}>
        ₹{money(value)}
      </span>
    </div>
  );

  /** One label/value line on the preview page. */
  const PreviewRow = ({ label: lbl, value }) => (
    <div className="flex items-baseline justify-between gap-3 border-b border-slate-100 py-1">
      <span className="text-xs text-slate-500">{lbl}</span>
      <span className={`text-sm font-semibold ${
        String(value ?? '').trim() === '' ? 'text-red-600' : 'text-slate-800'}`}>
        {String(value ?? '').trim() === '' ? 'Not filled' : String(value)}
      </span>
    </div>
  );

  const Derived = ({ items }) => (
    <div className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-3">
      {items.map(([lbl, val]) => (
        <div key={lbl}>
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{lbl}</div>
          <div className="text-sm font-semibold text-slate-800">{val || '—'}</div>
        </div>
      ))}
    </div>
  );

  // ---------------- the household planning form ----------------
  if (member) {
    return (
      <div>
        <button className={`${btnSecondary} ${btnInline} mb-3`} onClick={() => { setMember(null); setDetail(null); }}>
          <FiArrowLeft /> Back to members
        </button>

        {/* Derived from members/surveys — read-only on purpose. */}
        <div className={card}>
          <div className={cardTitle}>{member.member_name}</div>
          <Derived items={[
            ['Spouse / HoH', member.spouse_name],
            ['SHG / VO / CLF', member.shg_name || member.shg_code],
            ['Village', member.village_name],
            ['GP', member.panchayat_name],
            ['Block', member.block_name],
            ['District', member.district_name],
            ['Category', member.category],
            ['Flood-Affected Land', `${n(member.flood_affected_land_bigha)} bigha`],
            ['Livestock Type Lost', member.livestock_type_lost],
            ['Number Lost', n(member.livestock_number_lost)],
            ['Est. Value of Livestock Lost', `₹${money(member.livestock_lost_value)}`],
            ['Pond Area', `${n(member.pond_area_bigha)} bigha`],
            ['Est. Value of Fish Loss', `₹${money(member.fish_loss_value)}`],
            ['Existing Debt', `₹${money(member.existing_debt)}`],
          ]} />
          <div className={`${helperText} mt-2`}>
            These come from the member record and their approved survey, and cannot be edited here.
          </div>
        </div>

        {/* Step bar. Completed steps are clickable so a cadre can jump back
            to fix something without walking the whole wizard backwards. */}
        <div className={card}>
          <div className="flex flex-wrap gap-1.5">
            {[...SECTIONS.map(([t]) => t.replace(/^[A-F]\. /, '')), 'Preview'].map((lbl, i) => {
              // Green once visited and complete; amber when visited but still
              // has blanks, so the bar shows where the gaps are at a glance.
              const done = i <= maxStep && i < SECTIONS.length && missingBySection[i].length === 0;
              const here = i === step;
              return (
                <button
                  key={lbl}
                  type="button"
                  disabled={i > maxStep}
                  onClick={() => { setTouched(false); setStep(i); }}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                    here ? 'bg-brand-600 text-white'
                      : done ? 'bg-emerald-100 text-emerald-700'
                        : i <= maxStep ? 'bg-amber-100 text-amber-700'
                          : 'bg-slate-100 text-slate-400'
                  }`}
                >
                  {i + 1}. {lbl}
                </button>
              );
            })}
          </div>
          <div className={`${helperText} mt-2`}>
            Step {Math.min(step + 1, SECTIONS.length + 1)} of {SECTIONS.length + 1}
          </div>
        </div>

        <form onSubmit={(e) => e.preventDefault()}>
          {step < SECTIONS.length ? (
            (() => {
              const [title, fields] = SECTIONS[step];
              return (
                <div className={card}>
                  <div className={cardTitle}>{title}</div>

                  {/* What the survey recorded comes first, so the cadre reads
                      the household's actual losses before filling anything in. */}
                  {panelFor(title)}

                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {fields.map(([f, lbl, kind, lk]) => (
                      <div key={f}>
                        <label className={label}>
                          {lbl}{inactive.has(f) || OPTIONAL_FIELDS.has(f) ? '' : ' *'}
                        </label>
                        {kind === 'select' ? (
                          <select className={fieldCls(f)} value={form[f] ?? ''}
                            disabled={inactive.has(f)}
                            onChange={(e) => set(f, e.target.value)}>
                            <option value="">Select…</option>
                            {optionsFor(f, lk).map((o) => <option key={o} value={o}>{o}</option>)}
                          </select>
                        ) : (
                          <input
                            className={fieldCls(f)}
                            disabled={inactive.has(f)}
                            type={kind === 'text' ? 'text' : 'number'}
                            min={kind === 'text' ? undefined : '0'}
                            step={kind === 'int' ? '1' : kind === 'num' ? '0.01' : undefined}
                            value={form[f] ?? ''}
                            onChange={(e) => set(f, e.target.value)}
                          />
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Seed Required gates the five crop slots below it — no
                      point offering a crop to plant when nothing is required. */}
                  {title.startsWith('B.') && seedLocked && (
                    <div className={`${helperText} mt-3 border-t border-slate-200 pt-3`}>
                      Seed Required is “No”, so the proposed Rabi crops and their quantities do not
                      apply and are left blank.
                    </div>
                  )}

                  {/* Each crop slot as its own three-column row: the crop
                      itself, how much of it the cadre types in grams, and a
                      read-only Kg figure computed from that live — the same
                      number save() posts and the table stores (migration
                      036). A slot's Kg cell is blank, not "0", until its gram
                      input has something in it. */}
                  {title.startsWith('B.') && (
                    <div className="mt-3 grid grid-cols-1 gap-3 border-t border-slate-200 pt-3 sm:grid-cols-[1fr_1fr_7rem]">
                      {CROP_SLOTS.map((f, i) => {
                        const gramField = `${f}_qty_gram`;
                        const kg = kgFor(gramField);
                        return (
                          <div key={f} className="contents">
                            <div>
                              <label className={label}>
                                Proposed Rabi Crop {i + 1}{inactive.has(f) ? '' : ' *'}
                              </label>
                              <select className={fieldCls(f)} value={form[f] ?? ''}
                                disabled={inactive.has(f)}
                                onChange={(e) => set(f, e.target.value)}>
                                <option value="">Select…</option>
                                {/* A real answer meaning "no crop for this slot",
                                    so it can repeat across slots where a crop
                                    cannot. */}
                                <option value={NOT_APPLICABLE}>{NOT_APPLICABLE}</option>
                                {(lookups?.rabi_crops || []).map((g) => (
                                  <optgroup key={g.category} label={g.category}>
                                    {/* A crop already chosen in another slot is
                                        dropped here. The slot's own value stays,
                                        or the select would blank itself. */}
                                    {g.crops
                                      .filter((c) => c.name === form[f] || !cropsTaken(f).has(c.name))
                                      .map((c) => (
                                        <option key={c.name} value={c.name}>{c.name} ({c.assamese || c.local})</option>
                                      ))}
                                  </optgroup>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className={label}>
                                Proposed Rabi Crop {i + 1} - Qty (Gram){inactive.has(gramField) ? '' : ' *'}
                              </label>
                              <input
                                className={fieldCls(gramField)}
                                disabled={inactive.has(gramField)}
                                type="number" min="0" step="0.01"
                                value={form[gramField] ?? ''}
                                onChange={(e) => set(gramField, e.target.value)}
                              />
                            </div>
                            <div>
                              <label className={label}>Crop {i + 1} in (Kg)</label>
                              <input className={`${sel} bg-slate-50 text-slate-700`}
                                type="text" value={kg === '' ? '' : kg.toFixed(2)} readOnly tabIndex={-1} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}


                  {/* Fishery detail only applies to a damaged pond. */}
                  {title.startsWith('D.') && fisheryLocked && (
                    <div className={`${helperText} mt-3 border-t border-slate-200 pt-3`}>
                      Pond Damage Type is “None”, so pond repair and restocking do not apply and are
                      left blank.
                    </div>
                  )}

                  {/* Both figures come straight from the survey — shown here so
                      the cadre plans against them, but never editable. */}
                  {title.startsWith('B.') && (
                    <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-200 pt-3">
                      <div>
                        <div className={helperText}>Flood Affected Area Land</div>
                        <div className="text-base font-extrabold text-slate-800">
                          {n(member.flood_affected_land_bigha)} bigha
                        </div>
                        <div className="text-[11px] text-slate-400">from the survey — not editable</div>
                      </div>
                      <div>
                        <div className={helperText}>Estimated Agri Loss (INR)</div>
                        <div className="text-base font-extrabold text-brand-700">
                          ₹{money(member.survey_agri_loss)}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          paddy + vegetables + horticulture + bee keeping
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()
          ) : (
            /* ---------------- preview ---------------- */
            <div>
              <div className={card}>
                <div className={cardTitle}>Preview — check before submitting</div>
                <div className={helperText}>
                  Nothing has been saved yet. Review every answer below, then submit.
                </div>
              </div>

              {SECTIONS.map(([title, fields], si) => (
                <div className={card} key={title}>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className={cardTitle} style={{ marginBottom: 0 }}>{title}</div>
                    <button type="button" className={`${btnSecondary} ${btnInline}`}
                      onClick={() => { setTouched(false); setStep(si); window.scrollTo({ top: 0 }); }}>
                      Edit
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
                    {fields.map(([f, lbl]) => (
                      <PreviewRow key={f} label={lbl}
                        value={inactive.has(f) ? 'Not applicable' : form[f]} />
                    ))}
                  </div>

                  {/* The crop slots, custom-rendered on the form itself (see
                      above) and so previewed the same way here — each crop
                      alongside the gram figure the cadre typed and the Kg
                      figure that is actually what gets saved. */}
                  {title.startsWith('B.') && (
                    <div className="mt-2 grid grid-cols-1 gap-x-4 sm:grid-cols-2">
                      {CROP_SLOTS.map((f, i) => {
                        const gramField = `${f}_qty_gram`;
                        const kg = kgFor(gramField);
                        return (
                          <div key={f} className="contents">
                            <PreviewRow label={`Proposed Rabi Crop ${i + 1}`}
                              value={inactive.has(f) ? 'Not applicable' : form[f]} />
                            <PreviewRow label={`Proposed Rabi Crop ${i + 1} - Qty (Gram / Kg)`}
                              value={inactive.has(gramField) ? 'Not applicable'
                                : (form[gramField] ? `${form[gramField]} g / ${kg.toFixed(2)} kg` : '')} />
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* What this section alone intends to spend, so the Grand
                      Total below can be traced back to the sections it came
                      from without re-adding the fields by hand. */}
                  {INTENDED_COST_FIELDS[title.slice(0, 2)] && (
                    <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-200 pt-2">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Total Intended Cost
                      </span>
                      <span className="text-base font-extrabold text-brand-700">
                        ₹{money(intendedFor(title.slice(0, 2)))}
                      </span>
                    </div>
                  )}
                </div>
              ))}

              {/* The plan's arithmetic: what each section intends to spend, and
                  the total that comes to. No relief/compensation is collected
                  on this form any more, so there is nothing left to net it
                  against — the total intended cost IS the bottom line. */}
              <div className={card}>
                <div className={cardTitle}>Calculation</div>

                <SumRow label="Fishery Intended Amount" hint="pond repair"
                  value={fisheryIntended} />

                {/* From the survey, not from this plan: what the household
                    already owes. Shown for context and deliberately NOT part of
                    the total above — it is money owed, not money in hand. */}
                <SumRow label="Existing Debt" hint="from survey loans — for reference only"
                  value={n(member.existing_debt)} />

                {/* The bottom line. Set apart rather than added to the list
                    above, because it is the one number this whole page exists
                    to produce. */}
                <div className="mt-4 rounded-lg bg-brand-50 p-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-extrabold uppercase tracking-wide text-brand-800">
                      Total Intended Cost
                    </span>
                    <span className="text-xl font-extrabold text-brand-700">₹{money(totalIntended)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ---------------- navigation ---------------- */}
          {touched && stepMissing.length > 0 && (
            <div className={`${errorText} mb-2`}>
              Still to fill ({stepMissing.length}): {stepMissing.slice(0, 6).join(', ')}
              {stepMissing.length > 6 ? ` and ${stepMissing.length - 6} more` : ''}
            </div>
          )}
          {step >= SECTIONS.length && missing.length > 0 && (
            <div className={`${errorText} mb-2`}>
              {missing.length} field{missing.length === 1 ? '' : 's'} still to fill —
              use Edit above to go back: {missing.slice(0, 4).join(', ')}
              {missing.length > 4 ? ` and ${missing.length - 4} more` : ''}
            </div>
          )}
          {error && <div className={`${errorText} mb-2`}>{error}</div>}
          {saved && <div className="mb-2 text-sm font-semibold text-emerald-700">{saved}</div>}

          <div className="flex items-center gap-2">
            <button type="button" className={btnSecondary} onClick={goBack} disabled={step === 0}>
              <FiArrowLeft className="mr-1 inline" />Previous
            </button>
            {/* Every nav button is type="button", including Save.
                These share one slot, so React replaces the node in place when
                the step changes. A submit button here fired the form's default
                action from the very click that advanced the step — pressing
                "Preview" on the last section saved the plan immediately and
                skipped the preview. Driving Save from onClick instead means no
                default action exists to leak across the swap. */}
            {step < SECTIONS.length ? (
              <button type="button" className={btnPrimary} onClick={goNext}>
                {step === SECTIONS.length - 1 ? 'Preview' : 'Next'}
              </button>
            ) : (
              // Enabled only when every required field on every step is filled.
              <button type="button" className={btnPrimary} onClick={save}
                disabled={saving || missing.length > 0}>
                {saving ? 'Saving…' : 'Save Restoration Plan'}
              </button>
            )}
          </div>
        </form>
      </div>
    );
  }

  // ---------------- selection cascade ----------------
  return (
    <div>
      <h2 className="mb-1 text-xl font-extrabold text-slate-800">Restoration Planning (পুনৰুদ্ধাৰ আঁচনি)</h2>
      <div className={`${helperText} mb-4`}>
        Flood-affected members whose survey has been approved. Choose a Gram Panchayat to begin.
      </div>

      {!loading && gps.length === 0 ? (
        <div className={card}>
          <div className="mb-1 font-semibold text-slate-700">No members are eligible yet</div>
          <div className={helperText}>
            A member appears here only when <b>both</b> are true:
            <ul className="ml-4 mt-1 list-disc">
              <li>they are tagged <b>Flood Affected</b>, and</li>
              <li>their survey has been <b>Approved</b> by an admin.</li>
            </ul>
          </div>
        </div>
      ) : (
        <div className={card}>
          <label className={label}>Gram Panchayat * (গ্ৰাম পঞ্চায়ত)</label>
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
              <label className={`${label} mt-3 block`}>Village * (গাওঁ)</label>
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

      {loading && <div className={helperText}>Loading…</div>}
      {error && <div className={errorText}>{error}</div>}

      {village && !shg && (
        <div className={card}>
          <div className={cardTitle}>Select SHG (আত্মসহায় গোট) ({shgs.length})</div>
          {shgs.length === 0 && !loading && (
            <div className={helperText}>No SHGs here have eligible members.</div>
          )}
          {shgs.map((s) => (
            <button key={s.shg_code} type="button"
              className="mb-2 flex w-full items-center justify-between rounded-md border border-slate-200 px-3 py-2.5 text-left hover:bg-slate-50"
              onClick={() => pickShg(s.shg_code)}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-slate-800">{s.shg_name || s.shg_code}</span>
                <span className={helperText}>{s.shg_code}</span>
              </span>
              <span className="ml-2 flex shrink-0 items-center gap-2">
                <span className={badgeMuted}>{s.eligible_members} eligible</span>
                {s.planned_members > 0 && <span className={badgeSuccess}>{s.planned_members} planned</span>}
                <FiChevronRight className="text-slate-400" />
              </span>
            </button>
          ))}
        </div>
      )}

      {shg && (
        <div className={card}>
          <div className="mb-2 flex items-center justify-between">
            <div className={cardTitle} style={{ marginBottom: 0 }}>Eligible Members (যোগ্য সদস্য) ({members.length})</div>
            <button className={`${btnSecondary} ${btnInline}`} onClick={() => pickShg('')}>Change SHG</button>
          </div>
          {members.length === 0 && !loading && (
            <div className={helperText}>No eligible members in this SHG.</div>
          )}
          {members.map((m) => (
            <button key={m.member_code} type="button"
              className="mb-2 flex w-full items-center justify-between rounded-md border border-slate-200 px-3 py-2.5 text-left hover:bg-slate-50"
              onClick={() => openMember(m.member_code)}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-slate-800">{m.member_name}</span>
                <span className={helperText}>
                  {m.member_code} · {n(m.flood_affected_land_bigha)} bigha · debt ₹{money(m.existing_debt)}
                </span>
              </span>
              <span className="ml-2 flex shrink-0 items-center gap-2">
                {m.restoration_id
                  ? <span className={badgeSuccess}>
                      <FiCheckCircle className="mr-1 inline" />
                      Planned
                    </span>
                  : <span className={badgeMuted}>Not planned</span>}
                <FiChevronRight className="text-slate-400" />
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
