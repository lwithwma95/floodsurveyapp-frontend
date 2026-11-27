/* eslint-disable react/jsx-key -- The elements below sit in [label, value]
   tuples, not in a rendered array. Rows() maps the tuples and keys each row by
   its label, so React never sees these as siblings that need keys of their own;
   the rule matches on the array literal syntax alone. */
import { FiMapPin, FiUser, FiSun, FiBriefcase, FiFeather } from 'react-icons/fi';
import { FaRupeeSign } from 'react-icons/fa';
import { card, cardTitle } from '../styles/ui';

// Read-only rendering of one survey, shared by the cadre's /survey/:id/view
// page and the admin Validation dialog so the two can never drift apart — the
// admin approving a survey sees exactly the figures the cadre submitted.
//
// `variant` decides how much of it is drawn:
//
//   'full'        every section, including empty ones — the cadre's own view,
//                 where "Agriculture Affected: No" is itself the answer they
//                 recorded and worth seeing.
//   'validation'  the reviewing screen. Location and Loan Details are dropped
//                 (the dialog header and the SHG block above the table already
//                 say where this is), sections with nothing in them are hidden
//                 rather than shown as a row of zeroes, and percentage averages
//                 are dropped in favour of the amounts a decision rests on.
//
// Takes an already-fetched survey object rather than an id: the two callers
// load it from different endpoints (/surveys/:id/detail and
// /validation/survey/:id, the latter carrying the validation columns too).
export default function SurveyDetail({ survey, variant = 'full' }) {
  const review = variant === 'validation';

  return (
    <div>
      {!review && (
        <div className={card}>
          <div className={cardTitle}><FiMapPin /> Location &amp; SHG</div>
          <Rows
            rows={[
              ['Survey Date', survey.survey_date],
              ['District', survey.district_name],
              ['Block', survey.block_name],
              ['Gram Panchayat', survey.panchayat_name],
              ['Village', survey.village_name],
              ['CLF Code', survey.clf_code],
              ['VO Code', survey.vo_code],
              ['SHG', survey.shg_name],
            ]}
          />
        </div>
      )}

      <div className={card}>
        <div className={cardTitle}><FiUser /> Member &amp; Surveyor</div>
        <Rows
          rows={[
            ['Member Name', survey.member_name],
            ['Member Code', survey.member_code],
            ['Mobile Number', survey.mobile_number],
            ['Member Status', statusLabel(survey)],
            ['Surveyor', survey.surveyor_name],
            ['Surveyor Contact', survey.surveyor_contact],
            ['Designation', survey.designation],
          ]}
        />
      </div>

      {(!review || survey.agriculture_affected) && (
        <div className={card}>
          <div className={cardTitle}><FiSun /> Agriculture Loss</div>
          <Rows
            rows={[
              ['Agriculture Affected', yn(survey.agriculture_affected)],
              ['Area Affected (Bigha)', survey.area_affected_bigha],
              ...AGRICULTURE_ITEMS.flatMap((it) => {
                const percent = survey[it.percentName];
                const amount = survey[it.amountName];
                if (!percent && !amount) return [];
                return [[`${it.label} — Damage % / Loss Amount`, <PercentAndAmount review={review} percent={percent} amount={amount} />]];
              }),
              ...(survey.agriculture_fishery_loss_percent || survey.agriculture_fishery_loss_amount
                ? [
                    [
                      'Fishery — Damage % / Loss Amount',
                      <PercentAndAmount
                        review={review}
                        percent={survey.agriculture_fishery_loss_percent}
                        amount={survey.agriculture_fishery_loss_amount}
                      />,
                    ],
                    ['Fishery — Area of Pond (Bigha)', survey.agriculture_fishery_pond_area_bigha],
                  ]
                : []),
            ]}
          />
          <Total review={review} label="Total Agriculture Loss Amount" amount={survey.agriculture_total_loss_amount} />
          {!review && (
            <div className="mt-3 flex items-center justify-between rounded-lg bg-amber-50 p-3">
              <span className="font-bold text-amber-800">Average Agriculture Loss %</span>
              <span className="font-bold text-amber-800">{survey.agriculture_avg_loss_percent || 0}%</span>
            </div>
          )}
        </div>
      )}

      {(!review || survey.enterprise_affected) && (
        <div className={card}>
          <div className={cardTitle}><FiBriefcase /> Enterprise / Business Loss</div>
          <Rows
            rows={[
              ['Enterprise Affected', yn(survey.enterprise_affected)],
              ...(survey.enterprise_handloom_affected
                ? [
                    ['Handloom / Textile / Tailor — EP Type', survey.enterprise_handloom_ep_type || '—'],
                    ['Handloom / Textile / Tailor — Product Loss (₹)', <Amount review={review} value={survey.enterprise_handloom_product_loss_amount} />],
                    ['Handloom / Textile / Tailor — Machinery Loss (₹)', <Amount review={review} value={survey.enterprise_handloom_machinery_loss_amount} />],
                  ]
                : []),
              ...(survey.enterprise_food_processing_affected
                ? [
                    ['Food Processing — EP Type', survey.enterprise_food_processing_ep_type || '—'],
                    ['Food Processing — Product Loss (₹)', <Amount review={review} value={survey.enterprise_food_processing_product_loss_amount} />],
                    ['Food Processing — Machinery Loss (₹)', <Amount review={review} value={survey.enterprise_food_processing_machinery_loss_amount} />],
                  ]
                : []),
              ...(survey.enterprise_shop_affected
                ? [
                    ['Shop / Beauty Parlour / Tent — EP Type', survey.enterprise_shop_ep_type || '—'],
                    ['Shop / Beauty Parlour / Tent — Items Amount (₹)', <Amount review={review} value={survey.enterprise_shop_product_loss_amount} />],
                    ['Shop / Beauty Parlour / Tent — Furniture Amount (₹)', <Amount review={review} value={survey.enterprise_shop_machinery_loss_amount} />],
                  ]
                : []),
              ...(survey.enterprise_agey_vehicle_affected
                ? [['AGEY Vehicle Loss Amount (₹)', <Amount review={review} value={survey.enterprise_agey_vehicle_loss_amount} />]]
                : []),
              ...(survey.enterprise_sakhi_express_affected
                ? [['Sakhi Express Loss Amount (₹)', <Amount review={review} value={survey.enterprise_sakhi_express_loss_amount} />]]
                : []),
            ]}
          />
          <Total review={review} label="Total Enterprise / Business Amount" amount={survey.enterprise_total_loss_amount} />
        </div>
      )}

      {(!review || hasLivestockLoss(survey)) && (
        <div className={card}>
          <div className={cardTitle}><FiFeather /> Livestock Loss</div>
          <Rows
            rows={LIVESTOCK_TYPES.filter((t) => !review || Number(survey[t.base]) > 0 || hasLoss(survey[`${t.base}_loss_amount`])).map(
              (t) => [
                `${t.label} (Before Flood / Loss / Amount)`,
                <span>
                  {survey[`${t.base}_before_flood`] || 0} / {survey[t.base] || 0} nos /{' '}
                  <Amount review={review} value={survey[`${t.base}_loss_amount`]} />
                </span>,
              ]
            )}
          />
          <Total review={review} label="Grand Total" amount={survey.livestock_total_loss_amount} />
          {!review && (
            <div className="mt-3 flex items-center justify-between rounded-lg bg-amber-50 p-3">
              <span className="font-bold text-amber-800">Overall Livestock Loss %</span>
              <span className="font-bold text-amber-800">{survey.livestock_loss_percent || 0}%</span>
            </div>
          )}
        </div>
      )}

      {!review && (
        <div className={card}>
          <div className={cardTitle}><FaRupeeSign /> Loan Details</div>
          <Rows
            rows={[
              ['Individual SHG Loan', yn(survey.shg_loan_individual)],
              ['Outstanding SHG Loan', survey.shg_loan_outstanding],
              ['Individual Bank Loan', yn(survey.bank_loan_individual)],
              ['Bank Name', survey.bank_name],
              ['Outstanding Bank Loan', survey.bank_loan_outstanding],
              ['PMFME Loan', yn(survey.pmfme_loan)],
              ...(survey.pmfme_loan ? [['PMFME Bank Name', survey.pmfme_bank_name || '—']] : []),
              ['Outstanding PMFME Loan', survey.pmfme_outstanding],
              ['CEF Loan', yn(survey.cef_loan)],
              ['Outstanding CEF Loan', survey.cef_outstanding],
              ['AGEY Loan', yn(survey.agey_loan)],
              ['Outstanding AGEY Loan', survey.agey_outstanding],
            ]}
          />
        </div>
      )}

      <div className={card}>
        <div className={cardTitle}><FaRupeeSign /> Loss Summary</div>
        <Rows
          rows={[
            ['Total Agriculture Loss (₹)', <Amount review={review} value={survey.agriculture_total_loss_amount} />],
            ...(review ? [] : [['Average Agriculture Loss %', `${survey.agriculture_avg_loss_percent || 0}%`]]),
            ['Total Enterprise / Business Loss (₹)', <Amount review={review} value={survey.enterprise_total_loss_amount} />],
            ['Total Livestock Loss (₹)', <Amount review={review} value={survey.livestock_total_loss_amount} />],
            ...(review ? [] : [['Average Livestock Loss %', `${survey.livestock_loss_percent || 0}%`]]),
          ]}
        />
        <Total review={review} label="Total Loss (All Categories)" amount={lossTotal(survey)} />
      </div>
    </div>
  );
}

const AGRICULTURE_ITEMS = [
  { label: 'Paddy', percentName: 'agriculture_paddy_loss_percent', amountName: 'agriculture_paddy_loss_amount' },
  { label: 'Vegetables', percentName: 'agriculture_vegetables_loss_percent', amountName: 'agriculture_vegetables_loss_amount' },
  { label: 'Horticulture', percentName: 'agriculture_horticulture_loss_percent', amountName: 'agriculture_horticulture_loss_amount' },
  { label: 'Bee Keeping', percentName: 'agriculture_bee_keeping_loss_percent', amountName: 'agriculture_bee_keeping_loss_amount' },
];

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

function hasLoss(n) {
  return (parseFloat(n) || 0) > 0;
}

// Livestock has no "affected" flag of its own the way agriculture and
// enterprise do, so a loss is either animals lost or money lost.
function hasLivestockLoss(s) {
  return LIVESTOCK_TYPES.some((t) => Number(s[t.base]) > 0 || hasLoss(s[`${t.base}_loss_amount`]));
}

function lossTotal(survey) {
  return (
    (parseFloat(survey.agriculture_total_loss_amount) || 0) +
    (parseFloat(survey.enterprise_total_loss_amount) || 0) +
    (parseFloat(survey.livestock_total_loss_amount) || 0)
  );
}

function statusLabel(s) {
  const status = Number(s.survey_status);
  if (status === 1) return 'Survey Completed';
  if (status === 2) return 'Survey Under Process';
  const fa = Number(s.flood_affected);
  if (fa === 1) return 'Affected';
  if (fa === 2) return 'Not Affected';
  return 'Not Survey';
}

function yn(v) {
  return v ? 'Yes' : 'No';
}

// On the reviewing screen a real loss is drawn in red and a zero stays muted, so
// an admin can see at a glance which figures the decision rests on. The cadre's
// own view keeps the plain formatting it has always had — `review` is threaded
// through rather than read from context because these render inside row arrays,
// where a wrapper component would remount on every keystroke in the dialog.
function Amount({ value, review }) {
  if (!review) return <span>₹{currency(value)}</span>;
  return hasLoss(value) ? (
    <span className="font-bold text-red-700">₹{currency(value)}</span>
  ) : (
    <span className="text-slate-400">₹{currency(value)}</span>
  );
}

function PercentAndAmount({ percent, amount, review }) {
  return (
    <span>
      {percent || 0}% / <Amount value={amount} review={review} />
    </span>
  );
}

function Total({ label, amount, review }) {
  const loss = review && hasLoss(amount);
  const muted = review && !loss;
  return (
    <div
      className={`mt-3 flex items-center justify-between rounded-lg p-3 ${
        loss ? 'bg-red-50' : muted ? 'bg-slate-100' : 'bg-brand-50'
      }`}
    >
      <span className={`font-bold ${loss ? 'text-red-800' : muted ? 'text-slate-500' : 'text-brand-800'}`}>{label}</span>
      <span className={`font-bold ${loss ? 'text-red-800' : muted ? 'text-slate-500' : 'text-brand-800'}`}>
        ₹{currency(amount)}
      </span>
    </div>
  );
}

function Rows({ rows }) {
  return (
    <div>
      {rows.map(([text, val]) => (
        <div key={text} className="flex items-center justify-between border-b border-slate-100 py-2.5 last:border-b-0">
          <span className="text-sm font-semibold">{text}</span>
          <span>{val ?? '—'}</span>
        </div>
      ))}
    </div>
  );
}
