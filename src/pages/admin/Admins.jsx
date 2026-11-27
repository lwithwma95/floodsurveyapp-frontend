import { NavLink } from 'react-router-dom';
import AdminAccounts from './AdminAccounts';
import { useAuth } from '../../context/AuthContext';

const TABS = [
  { to: '/district-admins', label: 'District Admins', role: 'district_admin' },
  { to: '/block-admins', label: 'Block Admins', role: 'block_admin' },
];

/**
 * The Admins section. Wraps AdminAccounts with a tab strip so a State Admin can
 * move between the two tiers without leaving the section.
 *
 * The tabs are real routes rather than local state, so /district-admins and
 * /block-admins stay linkable, bookmarkable and refresh-safe — and the sidebar
 * can highlight "Admins" for either of them.
 *
 * Only State Admins see the strip. A District Admin manages one tier (Block
 * Admins in their own district), so a single-tab bar would be noise.
 */
export default function Admins({ targetRole, title }) {
  const { user } = useAuth();
  const showTabs = user.role === 'state_admin';

  return (
    <div>
      {showTabs && (
        <div className="mb-4 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {TABS.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              className={({ isActive }) =>
                `rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${
                  isActive ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`
              }
            >
              {t.label}
            </NavLink>
          ))}
        </div>
      )}
      {/* key forces a remount on tab change so the list, form and any open
          modal reset rather than carrying the previous tier's state across. */}
      <AdminAccounts key={targetRole} targetRole={targetRole} title={title} />
    </div>
  );
}
