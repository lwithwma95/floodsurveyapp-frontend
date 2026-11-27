import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FiRefreshCw, FiDownload, FiMap, FiArrowLeft, FiZoomIn, FiZoomOut, FiMaximize2,
} from 'react-icons/fi';
import client from '../../api/client';
import Header from '../../components/Header';
import Footer from '../../components/Footer';
import { downloadCsv } from '../../utils/csv';
import {
  buildBlockIndex, buildDistrictIndex, buildScale, createProjection, fitToBox, projectFeatures,
} from '../../utils/assamMap';
import {
  card, cardTitle, helperText, errorText, btnSecondary, btnInline,
  tableWrap, th, td, pillActive, pillInactive, badgeWarning,
} from '../../styles/ui';

// Public restoration progress report.
//
// Counts only — no money. The API deliberately publishes how MANY households
// are at each stage and nothing about amounts (see the note on
// /records/restoration-public-report); the authenticated /restoration-plans
// screen and its export are where intended cost, relief and loss live. Anything
// added here that carries a rupee figure widens what an anonymous visitor can
// learn about identifiable households.

const MAP_W = 820;
const MAP_H = 560;
const MIN_K = 1;
const MAX_K = 14;

/** The metrics the map can be coloured by, all of them counts. */
const METRICS = [
  { key: 'planned', label: 'Plans Made', hint: 'restoration plans saved' },
  { key: 'coverage', label: 'Coverage %', hint: 'plans as a share of eligible households', pct: true },
  { key: 'survey_approved', label: 'Eligible Households', hint: 'affected, with an approved survey' },
  { key: 'affected', label: 'Affected Members', hint: 'tagged flood affected' },
];

// Five steps of one hue plus a "nothing here" grey. A single hue ramp reads as
// an ordered scale; multiple hues would imply categories that do not exist.
const BUCKET_FILL = ['#e2e8f0', '#dbeafe', '#bfdbfe', '#93c5fd', '#60a5fa', '#2563eb'];
// Geography outside the flood-affected set is not part of this report at all.
const OUT_OF_SCOPE_FILL = '#f8fafc';

const num = (v) => Number(v || 0).toLocaleString('en-IN');
const pct = (a, b) => (Number(b) > 0 ? Math.round((Number(a) / Number(b)) * 1000) / 10 : 0);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * Scale a view by a factor about the point (cx, cy), which stays put.
 *
 * A pure function rather than a method on the component so the wheel listener —
 * which is attached by hand and outlives a render — can apply it through a
 * setState updater without capturing anything stale.
 */
function zoomView(view, factor, cx = MAP_W / 2, cy = MAP_H / 2) {
  const k = clamp(view.k * factor, MIN_K, MAX_K);
  const ratio = k / view.k;
  return { k, x: cx - ratio * (cx - view.x), y: cy - ratio * (cy - view.y) };
}

export default function RestorationReport() {
  const [data, setData] = useState(null);
  const [geo, setGeo] = useState(null);          // districts
  const [blockGeo, setBlockGeo] = useState(null); // blocks, fetched on demand
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [metricKey, setMetricKey] = useState('planned');
  const [hover, setHover] = useState(null);
  // Which district is opened, and which block inside it is selected. The table
  // below the map follows both.
  const [openDistrict, setOpenDistrict] = useState(null);
  const [selectedBlock, setSelectedBlock] = useState(null);
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const [ctrlHeld, setCtrlHeld] = useState(false);

  const svgRef = useRef(null);
  const drag = useRef(null);
  const detachWheel = useRef(null);

  function load() {
    setLoading(true);
    setError('');
    Promise.all([
      client.get('/records/restoration-public-report').then((r) => r.data),
      // Not `client`: the GeoJSON is a static asset served by the web server,
      // not an API call, so it must not carry the API base URL or auth header.
      fetch('/assam-districts.json').then((r) => {
        if (!r.ok) throw new Error(`map ${r.status}`);
        return r.json();
      }),
    ])
      .then(([report, geojson]) => {
        setData(report);
        setGeo(geojson);
      })
      .catch(() => setError('Could not load the restoration report right now. Please try again in a moment.'))
      .finally(() => setLoading(false));
  }
  useEffect(load, []);

  // The block layer is half a megabyte and most visitors never open a district,
  // so it is fetched the first time one is — not with the page.
  useEffect(() => {
    if (!openDistrict || blockGeo) return;
    let stale = false;
    fetch('/assam-blocks.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j) => { if (!stale) setBlockGeo(j); })
      .catch(() => { if (!stale) setError('Could not load the block map. The district figures below are unaffected.'); });
    return () => { stale = true; };
  }, [openDistrict, blockGeo]);

  const districts = data?.districts || [];
  const blocks = data?.blocks || [];
  const metric = METRICS.find((m) => m.key === metricKey) || METRICS[0];

  const totals = useMemo(() => {
    const sum = (k) => districts.reduce((a, r) => a + Number(r[k] || 0), 0);
    return {
      total_members: sum('total_members'),
      affected: sum('affected'),
      survey_approved: sum('survey_approved'),
      planned: sum('planned'),
    };
  }, [districts]);

  // One projection, built from the district file and shared by both layers —
  // projecting them separately would fit each to its own bounds and the two
  // would not line up.
  const projection = useMemo(
    () => (geo ? createProjection(geo, { width: MAP_W, height: MAP_H }) : null),
    [geo]
  );

  const districtPaths = useMemo(
    () => (geo && projection ? projectFeatures(geo, projection, { nameKey: 'district' }) : []),
    [geo, projection]
  );

  const districtIndex = useMemo(() => (geo ? buildDistrictIndex(geo) : null), [geo]);
  const blockIndex = useMemo(() => (blockGeo ? buildBlockIndex(blockGeo) : null), [blockGeo]);

  /** District rows keyed by the normalized GeoJSON name their shape carries. */
  const districtByShape = useMemo(() => {
    const m = new Map();
    if (!districtIndex) return m;
    for (const row of districts) {
      const f = districtIndex.find(row.district);
      if (f) m.set(String(f.properties.district).toUpperCase().replace(/[^A-Z0-9]/g, ''), row);
    }
    return m;
  }, [districts, districtIndex]);

  // Blocks of the opened district, each paired with its shape where one could
  // be found. `shape: null` is a real answer and is surfaced, not hidden.
  const openBlocks = useMemo(() => {
    if (!openDistrict) return [];
    const rows = blocks.filter((b) => String(b.district_id) === String(openDistrict.id));
    return rows.map((row) => ({
      row,
      feature: blockIndex ? blockIndex.find(row.district, row.block) : null,
    }));
  }, [blocks, openDistrict, blockIndex]);

  const blockPaths = useMemo(() => {
    if (!blockGeo || !projection || !openDistrict) return [];
    const wanted = new Map();
    for (const { row, feature } of openBlocks) {
      if (feature) wanted.set(feature, row);
    }
    const subset = { features: [...wanted.keys()] };
    return projectFeatures(subset, projection, { nameKey: 'block' })
      .map((p, i) => ({ ...p, row: [...wanted.values()][i] }));
  }, [blockGeo, projection, openDistrict, openBlocks]);

  const unplaced = openBlocks.filter((b) => !b.feature).map((b) => b.row.block.trim());

  const valueOf = useCallback(
    (row) => (!row ? null : metric.pct ? pct(row.planned, row.survey_approved) : Number(row[metric.key] || 0)),
    [metric]
  );

  // The scale follows whichever layer is on screen: block counts are much
  // smaller than district ones, and reusing the district scale would leave
  // every block in the palest bucket.
  const scale = useMemo(() => {
    const vals = openDistrict
      ? blockPaths.map((p) => valueOf(p.row))
      : [...districtByShape.values()].map(valueOf);
    return buildScale(vals.filter((v) => v !== null));
  }, [openDistrict, blockPaths, districtByShape, valueOf]);

  // ---------------- zoom & pan ----------------
  const zoomBy = (factor, cx, cy) => setView((v) => zoomView(v, factor, cx, cy));

  const resetView = () => setView({ k: 1, x: 0, y: 0 });

  /**
   * Wheel zoom, held behind Ctrl, attached from a callback ref.
   *
   * Ctrl-gated so the wheel still scrolls the PAGE when the pointer happens to
   * be over the map. The map is tall and sits mid-page; trapping the wheel
   * meant a reader scrolling past it got stuck zooming instead, with no way
   * onward except to aim around the map.
   *
   * Attached with addEventListener rather than React's onWheel because React
   * registers wheel handlers as PASSIVE at the root, and preventDefault() in a
   * passive listener does nothing but log a warning — so the browser's own
   * ctrl+wheel page zoom would fire on top of ours.
   *
   * From a callback ref rather than an effect because this component returns a
   * loading shell first: on the mount an effect runs on, the <svg> does not
   * exist yet, so a one-shot effect would find a null ref and never attach.
   */
  const attachSvg = useCallback((node) => {
    if (detachWheel.current) {
      detachWheel.current();
      detachWheel.current = null;
    }
    svgRef.current = node;
    if (!node) return;
    const onWheel = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return; // let the page scroll
      e.preventDefault();
      const r = node.getBoundingClientRect();
      const cx = ((e.clientX - r.left) / r.width) * MAP_W;
      const cy = ((e.clientY - r.top) / r.height) * MAP_H;
      setView((v) => zoomView(v, e.deltaY < 0 ? 1.2 : 1 / 1.2, cx, cy));
    };
    node.addEventListener('wheel', onWheel, { passive: false });
    detachWheel.current = () => node.removeEventListener('wheel', onWheel);
  }, []);

  /**
   * Whether Ctrl is currently down, so the cursor can advertise that panning is
   * available. Without it the map looks draggable when it is not, which reads
   * as the drag being broken rather than as a modifier being required.
   */
  useEffect(() => {
    const set = (v) => (e) => { if (e.key === 'Control' || e.key === 'Meta') setCtrlHeld(v); };
    const down = set(true);
    const up = set(false);
    // Releasing Ctrl outside the window never fires keyup here, so the flag
    // would stick on until the next press.
    const clear = () => setCtrlHeld(false);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
    };
  }, []);
  const onPointerDown = (e) => {
    // Ctrl-gated, matching the wheel. A plain press stays a plain press, so
    // tapping a district still opens it and a stray drag never nudges the map.
    if (!(e.ctrlKey || e.metaKey)) return;
    drag.current = { sx: e.clientX, sy: e.clientY, ox: view.x, oy: view.y, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e) => {
    if (!drag.current) return;
    const el = svgRef.current;
    const r = el ? el.getBoundingClientRect() : { width: MAP_W, height: MAP_H };
    const dx = ((e.clientX - drag.current.sx) / r.width) * MAP_W;
    const dy = ((e.clientY - drag.current.sy) / r.height) * MAP_H;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) drag.current.moved = true;
    setView((v) => ({ ...v, x: drag.current.ox + dx, y: drag.current.oy + dy }));
  };
  const onPointerUp = (e) => {
    if (drag.current) e.currentTarget.releasePointerCapture(e.pointerId);
    // Leave the flag for the click handler that fires straight after, so a pan
    // does not also select whatever was under the pointer.
    setTimeout(() => { drag.current = null; }, 0);
  };
  const wasDragged = () => !!(drag.current && drag.current.moved);

  function openDistrictShape(row, path) {
    if (wasDragged() || !row) return;
    setOpenDistrict(row);
    setSelectedBlock(null);
    setView(fitToBox(path.bbox, { width: MAP_W, height: MAP_H }));
  }

  function backToState() {
    setOpenDistrict(null);
    setSelectedBlock(null);
    setHover(null);
    resetView();
  }

  function exportRows() {
    const inBlockView = !!openDistrict;
    const rows = inBlockView ? openBlocks.map((b) => b.row) : districts;
    const label = inBlockView ? 'Block' : 'District';
    const name = inBlockView
      ? `restoration_progress_${openDistrict.district.replace(/[^\w-]+/g, '_')}_blocks.csv`
      : 'restoration_progress_by_district.csv';
    const sum = (k) => rows.reduce((a, r) => a + Number(r[k] || 0), 0);
    downloadCsv(
      name,
      ['Sl.No', label, 'Total Members', 'Affected Members', 'Eligible (Survey Approved)', 'Plans Made', 'Coverage %'],
      [
        ...rows.map((r, i) => [
          i + 1, (inBlockView ? r.block : r.district).trim(),
          r.total_members, r.affected, r.survey_approved, r.planned,
          pct(r.planned, r.survey_approved),
        ]),
        ['', 'Grand Total', sum('total_members'), sum('affected'), sum('survey_approved'), sum('planned'),
          pct(sum('planned'), sum('survey_approved'))],
      ]
    );
  }

  if (loading) {
    return <Shell><div className={card}><div className={helperText}>Loading report…</div></div></Shell>;
  }
  if (error && !data) {
    return (
      <Shell>
        <div className={card}>
          <div className={errorText}>{error}</div>
          <button className={`${btnSecondary} ${btnInline} mt-3`} onClick={load}>
            <FiRefreshCw /> Retry
          </button>
        </div>
      </Shell>
    );
  }

  const tableRows = openDistrict ? openBlocks.map((b) => b.row) : districts;
  const tableTotals = openDistrict
    ? {
      total_members: tableRows.reduce((a, r) => a + Number(r.total_members || 0), 0),
      affected: tableRows.reduce((a, r) => a + Number(r.affected || 0), 0),
      survey_approved: tableRows.reduce((a, r) => a + Number(r.survey_approved || 0), 0),
      planned: tableRows.reduce((a, r) => a + Number(r.planned || 0), 0),
    }
    : totals;

  return (
    <Shell>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-800">Restoration Progress</h1>
          <div className={helperText}>
            Post-flood Rabi, livestock and fishery restoration planning across the flood-affected
            districts. Household counts only.
          </div>
        </div>
        <Link to="/report" className={`${btnSecondary} ${btnInline}`}>
          <FiArrowLeft /> Flood Damage Report
        </Link>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Affected Members" value={num(totals.affected)} hint="tagged flood affected" />
        <Tile label="Eligible Households" value={num(totals.survey_approved)}
          hint="affected, with an approved survey" />
        <Tile label="Plans Made" value={num(totals.planned)} hint="restoration plans saved" />
        <Tile label="Coverage" value={`${pct(totals.planned, totals.survey_approved)}%`}
          hint="plans as a share of eligible" strong />
      </div>

      <div className={card}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className={cardTitle} style={{ marginBottom: 0 }}>
            <FiMap /> {openDistrict ? `${openDistrict.district} — Blocks` : 'District Map'}
          </div>
          <div className="flex flex-wrap gap-2">
            {METRICS.map((m) => (
              <button key={m.key} type="button"
                className={m.key === metricKey ? pillActive : pillInactive}
                onClick={() => setMetricKey(m.key)}>
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className={helperText}>
            Shaded by {metric.label.toLowerCase()} — {metric.hint}.{' '}
            {openDistrict
              ? 'Click a block to see its figures in the table below.'
              : 'Click a district to open its blocks.'}{' '}
            Hold <b>Ctrl</b> to zoom with the wheel or drag the map.
          </div>
          <div className="flex items-center gap-1">
            {openDistrict && (
              <button type="button" className={`${btnSecondary} ${btnInline} mr-1`} onClick={backToState}>
                <FiArrowLeft /> All districts
              </button>
            )}
            <button type="button" aria-label="Zoom in" title="Zoom in"
              className={`${btnSecondary} ${btnInline} px-2`} onClick={() => zoomBy(1.4)}>
              <FiZoomIn />
            </button>
            <button type="button" aria-label="Zoom out" title="Zoom out"
              className={`${btnSecondary} ${btnInline} px-2`} onClick={() => zoomBy(1 / 1.4)}>
              <FiZoomOut />
            </button>
            <button type="button" aria-label="Reset zoom" title="Reset zoom"
              className={`${btnSecondary} ${btnInline} px-2`} onClick={resetView}>
              <FiMaximize2 />
            </button>
            <span className={`${helperText} ml-1 w-12`}>{view.k.toFixed(1)}×</span>
          </div>
        </div>

        {/* Map and hover panel side by side above sm, stacked below it — a
            fixed-width panel next to a shrinking map reads as cramped on a
            phone-width screen. */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          {/* Capped rather than left at the card's full width — on a wide screen
              the map stretched edge to edge and read as oversized next to the
              table and tiles around it. 640px keeps every district readable
              without dominating the page. */}
          <div className="relative max-w-160 flex-1 overflow-hidden rounded-lg border border-slate-200">
          <svg
            ref={attachSvg}
            viewBox={`0 0 ${MAP_W} ${MAP_H}`}
            className="h-auto w-full touch-none select-none"
            style={{ cursor: drag.current ? 'grabbing' : ctrlHeld ? 'grab' : 'default' }}
            role="img"
            aria-label={`Assam ${openDistrict ? 'blocks' : 'districts'} shaded by ${metric.label}`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={onPointerUp}
          >
            <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
              {/* Districts. In block view they stay as a faint frame so the
                  opened district is still read in the context of the state. */}
              {districtPaths.map((p) => {
                const row = districtByShape.get(p.normalized);
                const isOpen = openDistrict && row && String(row.id) === String(openDistrict.id);
                const fill = openDistrict
                  ? OUT_OF_SCOPE_FILL
                  : (!row ? OUT_OF_SCOPE_FILL : BUCKET_FILL[scale.bucket(valueOf(row))]);
                return (
                  <path
                    key={`d-${p.name}`}
                    d={p.d}
                    fill={fill}
                    stroke={isOpen ? '#1d4ed8' : '#cbd5e1'}
                    strokeWidth={(isOpen ? 1.4 : 0.6) / view.k}
                    onMouseEnter={() => !openDistrict && setHover({ name: p.name, row, kind: 'district' })}
                    onMouseLeave={() => !openDistrict && setHover(null)}
                    onClick={() => !openDistrict && openDistrictShape(row, p)}
                    style={{ cursor: !openDistrict && row ? 'pointer' : 'inherit' }}
                  >
                    <title>
                      {row
                        ? `${row.district}: ${num(row.planned)} of ${num(row.survey_approved)} eligible households planned`
                        : `${p.name}: not in this report`}
                    </title>
                  </path>
                );
              })}

              {/* Blocks of the opened district, drawn over it. */}
              {blockPaths.map((p) => {
                const isSel = selectedBlock && String(selectedBlock.id) === String(p.row.id);
                return (
                  <path
                    key={`b-${p.row.id}`}
                    d={p.d}
                    fill={BUCKET_FILL[scale.bucket(valueOf(p.row))]}
                    stroke={isSel ? '#1d4ed8' : '#94a3b8'}
                    strokeWidth={(isSel ? 2 : 0.7) / view.k}
                    onMouseEnter={() => setHover({ name: p.row.block.trim(), row: p.row, kind: 'block' })}
                    onMouseLeave={() => setHover(null)}
                    onClick={() => { if (!wasDragged()) setSelectedBlock(p.row); }}
                    style={{ cursor: 'pointer' }}
                  >
                    <title>
                      {`${p.row.block.trim()}: ${num(p.row.planned)} of ${num(p.row.survey_approved)} eligible households planned`}
                    </title>
                  </path>
                );
              })}
            </g>
          </svg>
          </div>

          {/* The hovered area, beside the map rather than floated over it: a
              tooltip that follows the pointer is fiddly on touch, and a panel
              overlapping the map used to cover whichever district or block was
              actually being read. A fixed panel here never hides ground. */}
          <div className="w-full shrink-0 rounded-lg border border-slate-200 bg-white p-3 shadow-sm sm:w-56">
            {hover && hover.row ? (
              <>
                <div className="text-sm font-bold text-slate-800">
                  {hover.kind === 'block' ? hover.row.block.trim() : hover.row.district}
                </div>
                <Line k="Affected" v={num(hover.row.affected)} />
                <Line k="Eligible" v={num(hover.row.survey_approved)} />
                <Line k="Plans made" v={num(hover.row.planned)} />
                <Line k="Coverage" v={`${pct(hover.row.planned, hover.row.survey_approved)}%`} />
              </>
            ) : (
              <div className={helperText}>
                {hover ? `${hover.name} — not in this report` : 'Hover an area for its figures. Ctrl + scroll to zoom, Ctrl + drag to pan.'}
              </div>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <span className={helperText}>{metric.pct ? '0%' : '0'}</span>
          {BUCKET_FILL.map((c, i) => (
            <span key={c} className="h-4 w-8 rounded-sm border border-slate-200" style={{ background: c }}
              title={i === 0 ? 'none' : `bucket ${i} of 5`} />
          ))}
          <span className={helperText}>
            {scale && scale.max ? (metric.pct ? `${scale.max}%` : num(scale.max)) : '—'}
          </span>
          <span className="ml-2 flex items-center gap-2">
            <span className="h-4 w-8 rounded-sm border border-slate-200" style={{ background: OUT_OF_SCOPE_FILL }} />
            <span className={helperText}>not in this report</span>
          </span>
        </div>

        {/* Blocks whose name could not be matched to a shape. Stated rather
            than quietly dropped: their figures are in the table below, and
            guessing which polygon they belong to would shade the wrong ground. */}
        {openDistrict && unplaced.length > 0 && (
          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            <span className={badgeWarning}>{unplaced.length} not on the map</span>{' '}
            {unplaced.join(', ')} — the map and the source data name{' '}
            {unplaced.length === 1 ? 'this block' : 'these blocks'} differently, so{' '}
            {unplaced.length === 1 ? 'its outline is' : 'their outlines are'} not shaded. The figures
            below still include {unplaced.length === 1 ? 'it' : 'them'}.
          </div>
        )}
      </div>

      <div className={card}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className={cardTitle} style={{ marginBottom: 0 }}>
            {openDistrict ? `Block-wise Progress — ${openDistrict.district}` : 'District-wise Progress'}
          </div>
          <div className="flex items-center gap-2">
            {openDistrict && (
              <button type="button" className={`${btnSecondary} ${btnInline}`} onClick={backToState}>
                <FiArrowLeft /> All districts
              </button>
            )}
            <button type="button" className={`${btnSecondary} ${btnInline}`} onClick={exportRows}>
              <FiDownload /> Export to Excel
            </button>
          </div>
        </div>
        <div className={tableWrap}>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className={th}>Sl.No</th>
                <th className={th}>{openDistrict ? 'Block' : 'District'}</th>
                <th className={`${th} whitespace-nowrap`}>Total Members</th>
                <th className={`${th} whitespace-nowrap`}>Affected Members</th>
                <th className={`${th} whitespace-nowrap`}>Eligible Households</th>
                <th className={`${th} whitespace-nowrap`}>Plans Made</th>
                <th className={`${th} whitespace-nowrap`}>Coverage %</th>
              </tr>
            </thead>
            <tbody>
              {tableRows.map((r, i) => {
                const isSel = openDistrict && selectedBlock && String(selectedBlock.id) === String(r.id);
                return (
                  <tr key={r.id}
                    className={isSel ? 'bg-brand-50 font-semibold' : 'hover:bg-slate-50'}
                    onMouseEnter={() => setHover({
                      name: openDistrict ? r.block : r.district,
                      row: r,
                      kind: openDistrict ? 'block' : 'district',
                    })}
                    onMouseLeave={() => setHover(null)}
                    onClick={() => {
                      if (openDistrict) setSelectedBlock(r);
                      else {
                        const p = districtPaths.find((x) => x.normalized === (districtIndex && districtIndex.find(r.district)
                          ? String(districtIndex.find(r.district).properties.district).toUpperCase().replace(/[^A-Z0-9]/g, '')
                          : null));
                        if (p) openDistrictShape(r, p);
                      }
                    }}
                    style={{ cursor: 'pointer' }}>
                    <td className={td}>{i + 1}</td>
                    <td className={`${td} font-semibold`}>
                      {(openDistrict ? r.block : r.district).trim()}
                      {isSel && <span className="ml-2 text-[11px] font-bold text-brand-600">selected</span>}
                    </td>
                    <td className={td}>{num(r.total_members)}</td>
                    <td className={td}>{num(r.affected)}</td>
                    <td className={td}>{num(r.survey_approved)}</td>
                    <td className={td}>{num(r.planned)}</td>
                    <td className={td}>{pct(r.planned, r.survey_approved)}%</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold">
                <td className={td} colSpan={2}>Grand Total</td>
                <td className={td}>{num(tableTotals.total_members)}</td>
                <td className={td}>{num(tableTotals.affected)}</td>
                <td className={td}>{num(tableTotals.survey_approved)}</td>
                <td className={td}>{num(tableTotals.planned)}</td>
                <td className={td}>{pct(tableTotals.planned, tableTotals.survey_approved)}%</td>
              </tr>
            </tfoot>
          </table>
        </div>
        {error && data && <div className={`${errorText} mt-2`}>{error}</div>}
      </div>

      {/* Priority Need was retired from the form and is gone from the table
          entirely (migration 035), so there is nothing left to break down
          here — the card that used to show it is gone too. */}

      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <span className={helperText}>
          Generated {data.generated_at ? new Date(data.generated_at).toLocaleString('en-IN') : '—'}
          {' · refreshed every few minutes'}
        </span>
        <button className={`${btnSecondary} ${btnInline}`} onClick={load}>
          <FiRefreshCw /> Refresh
        </button>
      </div>
    </Shell>
  );
}

function Shell({ children }) {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-6xl flex-1 p-4">{children}</main>
      <Footer />
    </div>
  );
}

function Tile({ label, value, hint, strong }) {
  return (
    <div className={card} style={{ marginBottom: 0 }}>
      <div className={helperText}>{label}</div>
      <div className={`text-2xl font-extrabold ${strong ? 'text-brand-700' : 'text-slate-800'}`}>{value}</div>
      <div className="text-[11px] text-slate-400">{hint}</div>
    </div>
  );
}

function Line({ k, v }) {
  return (
    <div className="flex justify-between gap-2 text-xs">
      <span className="text-slate-500">{k}</span>
      <span className="font-semibold text-slate-800">{v}</span>
    </div>
  );
}
