import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  FiBarChart2, FiUsers, FiFileText, FiCheckSquare, FiGrid, FiShield, FiTool,
  FiClipboard, FiChevronDown, FiChevronRight, FiX,
} from 'react-icons/fi';
import { useAuth, ROLE_LABELS } from '../context/AuthContext';
import Header from './Header';
import Footer from './Footer';

/**
 * Records, Validation and Restoration are three views of one pipeline: a survey
 * is recorded, then approved, then planned against. Grouping them under Survey
 * says that out loud, and keeps the top level of the sidebar to four entries.
 *
 * Shared by all three admin roles — they differ in what sits ABOVE this group
 * (Admins, Block Admins, Cadre Approvals), not in the pipeline itself.
 */
const SURVEY_GROUP = {
  key: 'survey',
  label: 'Survey',
  icon: FiClipboard,
  children: [
    { to: '/records', label: 'Records', icon: FiFileText },
    { to: '/validation', label: 'Validation', icon: FiShield },
    { to: '/restoration-plans', label: 'Restoration', icon: FiTool },
  ],
};

const TABS_BY_ROLE = {
  state_admin: [
    { to: '/dashboard', label: 'Dashboard', icon: FiBarChart2 },
    // Section entry. `match` keeps it highlighted on the two tabs inside it —
    // NavLink's own isActive only fires for /admin itself, which the route
    // immediately redirects away from, so it would never light up otherwise.
    { to: '/admin', label: 'Admins', icon: FiUsers, match: ['/district-admins', '/block-admins'] },
    SURVEY_GROUP,
    { to: '/mis', label: 'MIS', icon: FiGrid },
  ],
  district_admin: [
    { to: '/dashboard', label: 'Dashboard', icon: FiBarChart2 },
    { to: '/block-admins', label: 'Block Admins', icon: FiUsers },
    SURVEY_GROUP,
    { to: '/mis', label: 'MIS', icon: FiGrid },
  ],
  block_admin: [
    { to: '/dashboard', label: 'Dashboard', icon: FiBarChart2 },
    { to: '/cadre-approvals', label: 'Cadre Approvals', icon: FiCheckSquare },
    SURVEY_GROUP,
    { to: '/mis', label: 'MIS', icon: FiGrid },
  ],
};

// The rail is white, so an active item is marked by a tint rather than by a
// raised card — a white card on a white rail would be invisible.
const itemBase =
  'flex shrink-0 items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors';
const itemActive = 'bg-white/15 text-white';
const itemIdle = 'text-white/80 hover:bg-white/10 hover:text-white';

/** True when the current path is inside this group. */
const groupIsActive = (group, pathname) => group.children.some((c) => pathname.startsWith(c.to));

/** Initials for the avatar circle: at most two, from the first and last word. */
function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
}

function Leaf({ item, pathname, nested }) {
  const { to, label, icon: Icon, match } = item;
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `${itemBase} ${nested ? 'py-2 text-[13px]' : ''} ${
          isActive || (match || []).some((m) => pathname.startsWith(m)) ? itemActive : itemIdle
        }`
      }
    >
      <Icon className={`shrink-0 ${nested ? 'text-base' : 'text-lg'}`} />
      {label}
    </NavLink>
  );
}

/**
 * A collapsible group.
 *
 * Opens itself whenever the route moves inside it, so a deep link or a refresh
 * lands with the group already expanded rather than showing the current page
 * as an orphan with no visible parent. Beyond that the toggle is the reader's:
 * navigating away does not force it shut, because collapsing a menu someone
 * just opened is the more annoying of the two failures.
 */
function Group({ group, pathname }) {
  const active = groupIsActive(group, pathname);
  const [open, setOpen] = useState(active);

  useEffect(() => {
    if (active) setOpen(true);
  }, [active]);

  const { label, icon: Icon } = group;
  const Chevron = open ? FiChevronDown : FiChevronRight;

  return (
    <div className="flex shrink-0 flex-col gap-1">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`nav-${group.key}`}
        className={`${itemBase} w-full justify-between ${active && !open ? itemActive : itemIdle}`}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="flex items-center gap-3">
          <Icon className="shrink-0 text-lg" />
          {label}
        </span>
        <span className="flex items-center gap-2">
          {/* Says where you are while the group is shut — otherwise collapsing
              it hides the only sign that the current page lives inside. */}
          {active && !open && (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
              Active
            </span>
          )}
          <Chevron className="text-base text-slate-400" />
        </span>
      </button>

      {open && (
        // The rule down the left ties the children to their parent, so an
        // indented row reads as "inside Survey" rather than as another
        // top-level entry that happens to sit further in.
        <div id={`nav-${group.key}`} className="ml-5 flex shrink-0 flex-col gap-1 border-l border-slate-200 pl-2">
          {group.children.map((child) => (
            <Leaf key={child.to} item={child} pathname={pathname} nested />
          ))}
        </div>
      )}
    </div>
  );
}

export default function Sidebar() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const tabs = TABS_BY_ROLE[user.role] || [];

  // Phone only. On a wide screen the rail is always there and this is ignored.
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Navigating closes it. Without this, tapping a link leaves the drawer
  // covering the page it just opened.
  useEffect(() => setDrawerOpen(false), [pathname]);

  // Escape closes it, the same as tapping the backdrop.
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') setDrawerOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="flex min-h-screen">
      {/*
        The rail is a full-height column beside the content, so the header and
        footer belong to the CONTENT column and stop where the rail begins
        rather than running underneath it.

        On a phone it is an off-canvas drawer instead: parked off the left edge
        and slid in over the page by the hamburger in the header. A permanent
        rail would eat a third of a 390px screen, and these are dense tables.
        Because it is `fixed` while closed it takes up no layout space at all,
        so the content is full width until the moment it is opened.
      */}
      <aside
        id="admin-sidebar"
        aria-hidden={undefined}
        className={`fixed left-0 top-0 z-40 flex h-screen w-64 shrink-0 flex-col gap-1 overflow-y-auto border-r border-slate-200 bg-brand-600 p-3 shadow-xl transition-transform duration-200 ease-out md:sticky md:z-auto md:shadow-none ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full'
        } md:translate-x-0`}
      >
        <div className="mb-2 flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
          <img src="/logo.png" alt="" className="h-8 w-8 shrink-0 rounded-lg object-cover" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold text-slate-800">Flood Assessment</div>
            <div className="truncate text-[11px] text-slate-500">{ROLE_LABELS[user.role]}</div>
          </div>
          {/* A way out that does not depend on knowing the backdrop is tappable. */}
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setDrawerOpen(false)}
            className="-mr-1 shrink-0 rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 md:hidden"
          >
            <FiX className="text-lg" />
          </button>
        </div>

        <div className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">
          Menu
        </div>

        {tabs.map((item) =>
          item.children
            ? <Group key={item.key} group={item} pathname={pathname} />
            : <Leaf key={item.to} item={item} pathname={pathname} />
        )}

        <div className="mt-auto flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-700 text-[11px] font-bold text-white">
            {initials(user.name)}
          </span>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold text-slate-800">{user.name}</div>
            <div className="truncate text-[11px] text-slate-500">{ROLE_LABELS[user.role]}</div>
          </div>
        </div>
      </aside>

      {/* Backdrop. Only while the drawer is open, and only on a phone. */}
      {drawerOpen && (
        <button
          type="button"
          aria-label="Close menu"
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 z-30 cursor-default bg-slate-900/40 md:hidden"
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <Header onMenuToggle={() => setDrawerOpen((v) => !v)} />
        <main className="min-w-0 flex-1 p-3 sm:p-4 md:p-6">
          <Outlet />
        </main>
        <Footer />
      </div>
    </div>
  );
}
