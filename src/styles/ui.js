// Shared Tailwind utility strings so form controls/cards/buttons stay visually
// consistent across the app without repeating long class lists everywhere.

export const input =
  'w-full min-h-[48px] rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/40 disabled:bg-slate-100 disabled:text-slate-400';

export const label = 'text-sm font-semibold text-slate-600';

export const card = 'mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm';

export const cardTitle = 'mb-3 flex items-center gap-2 text-base font-bold text-brand-700';

export const btnPrimary =
  'inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-brand-600 px-5 py-2.5 font-semibold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50';

export const btnSecondary =
  'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-5 py-2.5 font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';

export const btnDanger =
  'inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-red-600 px-5 py-2.5 font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50';

export const btnInline = 'w-auto';

// Compact action button for table rows. btnSecondary carries min-h-[48px] as a
// mobile touch target, which is right for the cadre forms but far too heavy for
// two buttons repeated down every row of an admin table — so this is a separate
// token rather than a change to btnSecondary, which those forms still use.
export const btnCompact =
  'inline-flex items-center justify-center gap-1 whitespace-nowrap rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';

// Primary action that sits INLINE beside a field rather than filling a form.
// btnPrimary + btnInline does not achieve this: btnPrimary carries `w-full` and
// Tailwind resolves conflicting utilities by stylesheet order, not by the order
// they appear in the class string, so `w-auto` loses. This is the same button
// AdminAccounts and MIS already draw by hand for their toolbar actions.
export const btnPrimaryInline =
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50';

// Vertical scroll for long lists: caps the body at 15 rows, then scrolls. The
// header is pinned with `sticky top-0` (see tableHeadSticky) so column titles
// stay visible. Pair with tableWrap for horizontal scrolling.
//
// 742px = 36.5px sticky header + 15 rows x 47px, both measured in the browser.
// The row height is stable because `td` is whitespace-nowrap, so no cell wraps
// to a second line and changes it.
export const tableScroll = 'max-h-[742px] overflow-y-auto';
export const tableHeadSticky = 'sticky top-0 z-10';

export const helperText = 'text-xs text-slate-500';

export const errorText = 'text-sm text-red-600';

export const badge = 'inline-block rounded-full px-2 py-0.5 text-[11px] font-bold';
export const badgeDanger = `${badge} bg-red-50 text-red-600`;
export const badgeSuccess = `${badge} bg-emerald-50 text-emerald-600`;
export const badgeWarning = `${badge} bg-amber-50 text-amber-600`;
export const badgeMuted = `${badge} bg-slate-200 text-slate-500`;

export const pill = 'shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold';
export const pillActive = `${pill} bg-brand-600 text-white`;
export const pillInactive = `${pill} bg-slate-200 text-slate-500 hover:bg-slate-300`;
export const pillDone = `${pill} bg-emerald-50 text-emerald-600`;

export const tableWrap = 'overflow-x-auto rounded-lg border border-slate-200';
export const th = 'whitespace-nowrap bg-slate-50 px-3 py-2.5 text-left text-xs font-bold text-slate-500';
export const td = 'whitespace-nowrap border-t border-slate-100 px-3 py-2.5 text-sm';
