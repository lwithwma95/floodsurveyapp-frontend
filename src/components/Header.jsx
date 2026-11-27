import { FiLogOut, FiMenu } from 'react-icons/fi';
import { useAuth, ROLE_LABELS } from '../context/AuthContext';

/**
 * @param onMenuToggle  Optional. Supplied only by the admin shell, which has a
 *   sidebar to open; the cadre and public shells pass nothing and get no
 *   button, so a hamburger never appears next to a menu that does not exist.
 */
export default function Header({ onMenuToggle }) {
  const { user, logout } = useAuth();

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-brand-600 px-4 py-3 text-white shadow-sm">
      <div className="flex min-w-0 items-center gap-2">
        {onMenuToggle && (
          <button
            type="button"
            aria-label="Open menu"
            onClick={onMenuToggle}
            className="-ml-1 mr-0.5 flex shrink-0 items-center justify-center rounded-md p-2 text-white transition-colors hover:bg-white/15 md:hidden"
          >
            <FiMenu className="text-xl" />
          </button>
        )}
        <img src="/logo.png" alt="" className="h-9 w-9 shrink-0 rounded-md object-cover" />
        <div className="min-w-0">
          <div className="truncate text-sm font-bold leading-tight sm:text-base">Assam Flood Assessment</div>
          <div className="hidden text-xs text-brand-100 sm:block">ASRLMS Cadre Survey &amp; Monitoring Platform</div>
        </div>
      </div>

      {user && (
        <div className="flex shrink-0 items-center gap-3">
          <span className="hidden max-w-[34vw] truncate text-sm sm:inline">
            {user.name} · {ROLE_LABELS[user.role]}
          </span>
          <button
            onClick={logout}
            className="flex items-center gap-1.5 rounded-md border border-white/30 bg-white/10 px-3 py-1.5 text-sm font-medium transition-colors hover:bg-white/20"
          >
            <FiLogOut className="text-base" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      )}
    </header>
  );
}
