import { NavLink, Outlet } from 'react-router-dom';
import { FiHome, FiRefreshCw, FiDollarSign, FiEdit3, FiClipboard, FiTrendingUp } from 'react-icons/fi';
import Header from './Header';
import Footer from './Footer';

// Mobile-first bottom-nav shell, used for the Cadre role only. Admin roles use
// the Sidebar shell instead (see components/Sidebar.jsx).
//
// Six tabs is over the comfortable ceiling for a phone bottom bar, so the
// labels here are deliberately shorter than the ones CadreDashboard spells out:
// 'Restore' for Restoration, 'New' for New Survey, 'Surveys' for Survey List.
// Measured at 360px — anything longer wraps to a second line, which pushes the
// bar taller and clips the icons ('Survey List' did exactly that). 'New' rather
// than 'Survey' because 'Survey'/'Surveys' side by side is unreadable; the
// pencil icon carries the rest of the meaning, and the dashboard tiles remain
// the fully-labelled way in.
const CADRE_TABS = [
  { to: '/home', label: 'Home', icon: FiHome },
  { to: '/restoration', label: 'Restore', icon: FiRefreshCw },
  { to: '/moratorium', label: 'Moratorium', icon: FiDollarSign },
  { to: '/survey/new', label: 'New', icon: FiEdit3 },
  { to: '/my-surveys', label: 'Surveys', icon: FiClipboard },
  { to: '/my-stats', label: 'Stats', icon: FiTrendingUp },
];

export default function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-3xl flex-1 p-4 pb-24">
        <Outlet />
      </main>
      <Footer />
      <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t border-slate-200 bg-white shadow-[0_-2px_10px_rgba(0,0,0,0.06)]">
        {CADRE_TABS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex flex-1 flex-col items-center gap-0.5 px-1 py-2.5 text-[11px] ${
                isActive ? 'font-semibold text-brand-600' : 'text-slate-500'
              }`
            }
          >
            <Icon className="text-xl" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
