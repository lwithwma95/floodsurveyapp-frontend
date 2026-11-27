// __APP_VERSION__ is replaced at build time by Vite's `define` (see
// vite.config.js) with the version from client/package.json.
export default function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white px-4 py-4 text-center text-xs text-slate-500">
      © {new Date().getFullYear()} Assam State Rural Livelihoods Mission (ASRLM) — Flood Affected Assessment System
      <div className="mt-1 text-xs text-slate-400">
        Version: {__APP_VERSION__}
      </div>
    </footer>
  );
}