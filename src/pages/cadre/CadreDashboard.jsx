import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiEdit3, FiClipboard, FiTrendingUp, FiRefreshCw } from 'react-icons/fi';
import { BsCurrencyRupee } from "react-icons/bs";
import client from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { card, helperText } from '../../styles/ui';

// The cadre's landing page: one tile per section, mirroring the bottom nav so
// the same destinations are reachable whichever way they navigate.
const TILES = [
  {
    to: '/restoration',
    label: 'Restoration',
    icon: FiRefreshCw,
    blurb: 'Plan Rabi, livestock and fishery restoration for approved flood-affected members',
    tone: 'bg-emerald-50 text-emerald-700',
  },
  {
    to: '/moratorium',
    label: 'Moratorium',
    icon: BsCurrencyRupee,
    blurb: 'Record loan moratorium consent for members with an outstanding bank loan',
    tone: 'bg-sky-50 text-sky-700',
  },
  {
    to: '/survey/new',
    label: 'Survey',
    icon: FiEdit3,
    blurb: 'Record flood damage for members of your SHGs',
    tone: 'bg-brand-50 text-brand-700',
  },
  {
    to: '/my-surveys',
    label: 'Survey List',
    icon: FiClipboard,
    blurb: 'Everything you have submitted, and members still pending',
    tone: 'bg-amber-50 text-amber-700',
  },
  {
    to: '/my-stats',
    label: 'Stats',
    icon: FiTrendingUp,
    blurb: 'Your survey counts, broken down by Gram Panchayat',
    tone: 'bg-violet-50 text-violet-700',
  },
];

export default function CadreDashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);

  useEffect(() => {
    // Best-effort: the tiles are the point of this page, so a failed count
    // should not stop it rendering.
    client.get('/cadre/my-stats').then((r) => setStats(r.data)).catch(() => setStats(null));
  }, []);

  const total = stats?.total ?? null;

  return (
    <div>
      <h2 className="text-xl font-extrabold text-slate-800">
        Namaskar{user?.name ? `, ${user.name}` : ''}
      </h2>
      <div className={`${helperText} mb-4`}>
        {total === null ? 'Choose what you want to do' : `${total} survey${total === 1 ? '' : 's'} submitted so far`}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {TILES.map(({ to, label, icon: Icon, blurb, tone }) => (
          <Link
            key={to}
            to={to}
            className={`${card} flex items-start gap-3 transition-shadow hover:shadow-md`}
          >
            <span className={`shrink-0 rounded-lg p-2.5 text-xl ${tone}`}>
              <Icon />
            </span>
            <span className="min-w-0">
              <span className="block font-bold text-slate-800">{label}</span>
              <span className="block text-xs text-slate-500">{blurb}</span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
