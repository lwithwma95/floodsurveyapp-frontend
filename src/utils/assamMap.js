/**
 * Turning the Assam GeoJSON into SVG paths, and matching its district and block
 * names to the ones in our database.
 *
 * No mapping library. The two layers together are 254 features and ~33,500
 * coordinate pairs, which is small enough to project by hand and render as
 * plain <path> elements — a choropleth of one state needs nothing that leaflet
 * or d3-geo would provide, and both would cost more to download than the
 * geometry itself.
 *
 * Both GeoJSON files live in client/public/ and are FETCHED rather than
 * imported, so their weight stays out of the main bundle and is paid for only
 * by whoever opens the map. The block layer is fetched only when it is first
 * needed, since most visitors never leave the district view.
 */

/**
 * Database district names that do not match the GeoJSON's, mapped DB -> GeoJSON.
 *
 * Only two of the 35 differ, and both are real-world renamings rather than
 * typos: the map ships the current short name while the database still carries
 * the older long form. Listed explicitly rather than fuzzy-matched — a fuzzy
 * match that silently pairs the wrong two districts would colour the wrong part
 * of the state, and nobody would notice.
 */
const DB_TO_GEO_ALIAS = {
  'DIMA HASAO NORTH CACHAR HILLS': 'Dima Hasao',
  'KAMRUP-METRO': 'Kamrup Metropolitan',
};

/**
 * The same, for block names, as DB -> GeoJSON.
 *
 * Two kinds of entry, and the difference matters if you ever edit this.
 *
 * DERIVABLE — transliteration variants of the same name. Anyone can check
 * these by reading them aloud.
 *
 * CONFIRMED — pairs where the two sources use genuinely different names for the
 * same block, so nothing about the strings gives the answer away. These were
 * NOT inferred: the five below were queried and confirmed by ASRLM on
 * 2026-08-21. Do not add to this group by guessing. Pairing the wrong two
 * blocks shades the wrong piece of ground on a public map, and it is the one
 * failure here that nobody would ever catch — an unmatched block is reported
 * as unplaced (see buildBlockIndex) and still carries its figures in the
 * table, which is always the safer outcome than a confident wrong answer.
 */
const DB_TO_GEO_BLOCK_ALIAS = {
  // Derivable: same name, different transliteration.
  LAKUWA: 'Lakwa',
  GOMARIGURI: 'Gamariguri',

  // Confirmed by ASRLM, 2026-08-21. Not derivable from the strings.
  'MAHMORA SONARI': 'Sonari',
  // "Paschim" is west and "Abhayapur" is Abhoipur, so this one is half
  // readable — but only half, which is why it was confirmed rather than
  // assumed.
  'SONARI WEST ABHOIPUR': 'Paschim Abhayapur',
  'DERGAON NORTH': 'Golaghat North',
  'DERGAON SOUTH': 'Kakodonga',
  'EAST TEOK': 'Jorhat',
};

/** Upper-case, strip everything that is not a letter or digit. */
export const normalizeDistrict = (s) =>
  String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/**
 * The same name reduced to its sorted words, so word order stops mattering.
 * "CENTRAL JORHAT" and "Jorhat Central" are one block written two ways; this is
 * what lets them meet without loosening the match to anything fuzzier.
 */
const wordKey = (s) =>
  String(s || '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean).sort().join('');

/** Index district features by normalized name, aliases folded in. */
export function buildDistrictIndex(geojson) {
  const byName = new Map();
  for (const f of (geojson.features || [])) {
    byName.set(normalizeDistrict(f.properties && f.properties.district), f);
  }
  const aliasByNorm = new Map(
    Object.entries(DB_TO_GEO_ALIAS).map(([db, geo]) => [normalizeDistrict(db), normalizeDistrict(geo)])
  );
  return {
    find(dbName) {
      const n = normalizeDistrict(dbName);
      return byName.get(n) || byName.get(aliasByNorm.get(n)) || null;
    },
    size: byName.size,
  };
}

/**
 * Index block features, matched WITHIN a district.
 *
 * Scoping to the district first is the safety property that matters: two
 * districts can hold blocks with similar names, and a state-wide match could
 * pair a block in Jorhat with a polygon in Golaghat. Nothing here can cross a
 * district boundary.
 *
 * Three passes, narrowest first — exact name, then the alias table, then the
 * same words in a different order. Anything still unmatched is left unmatched.
 */
export function buildBlockIndex(geojson) {
  const byDistrict = new Map();
  for (const f of (geojson.features || [])) {
    const d = normalizeDistrict(f.properties && f.properties.district);
    if (!byDistrict.has(d)) byDistrict.set(d, []);
    byDistrict.get(d).push(f);
  }
  const alias = new Map(
    Object.entries(DB_TO_GEO_BLOCK_ALIAS).map(([db, geo]) => [normalizeDistrict(db), normalizeDistrict(geo)])
  );
  return {
    find(dbDistrict, dbBlock) {
      const list = byDistrict.get(normalizeDistrict(dbDistrict)) || [];
      const n = normalizeDistrict(dbBlock);
      const exact = list.find((f) => normalizeDistrict(f.properties.block) === n);
      if (exact) return exact;
      const aliased = alias.get(n);
      if (aliased) {
        const hit = list.find((f) => normalizeDistrict(f.properties.block) === aliased);
        if (hit) return hit;
      }
      const w = wordKey(dbBlock);
      return list.find((f) => wordKey(f.properties.block) === w) || null;
    },
    size: (geojson.features || []).length,
  };
}

/**
 * Build one projection from a bounding GeoJSON, to be shared by every layer.
 *
 * Shared on purpose: projecting the district and block layers independently
 * would fit each to its own bounding box, and the two would not line up when
 * drawn on top of each other. The district file defines the frame; blocks are
 * projected through the same function.
 *
 * Equirectangular, with longitude scaled by cos(mid-latitude). Without that
 * correction Assam renders noticeably stretched east-west: at 26°N a degree of
 * longitude covers about 90% of the ground a degree of latitude does. Latitude
 * is negated because SVG's y axis grows downward while latitude grows north.
 */
export function createProjection(geojson, { width = 820, height = 560, padding = 8 } = {}) {
  let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
  for (const f of (geojson.features || [])) {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const poly of polys) {
      for (const ring of poly) {
        for (const [lon, lat] of ring) {
          if (lon < minLon) minLon = lon;
          if (lon > maxLon) maxLon = lon;
          if (lat < minLat) minLat = lat;
          if (lat > maxLat) maxLat = lat;
        }
      }
    }
  }
  const kx = Math.cos(((minLat + maxLat) / 2) * Math.PI / 180);
  const x0 = minLon * kx;
  const spanX = maxLon * kx - x0 || 1;
  const spanY = maxLat - minLat || 1;
  const scale = Math.min((width - padding * 2) / spanX, (height - padding * 2) / spanY);
  // Centre whatever slack the aspect ratio leaves over.
  const offX = padding + ((width - padding * 2) - spanX * scale) / 2;
  const offY = padding + ((height - padding * 2) - spanY * scale) / 2;
  return {
    width,
    height,
    px: (lon) => offX + (lon * kx - x0) * scale,
    py: (lat) => offY + (maxLat - lat) * scale,
  };
}

/**
 * Project every feature to an SVG path, with the box it occupies.
 *
 * `bbox` is in SVG units and is what lets the view zoom to a district: fitting
 * a box is exact, where guessing a scale from the district's size is not.
 */
export function projectFeatures(geojson, projection, { nameKey = 'district' } = {}) {
  return (geojson.features || []).map((f) => {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    let d = '';
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const poly of polys) {
      for (const ring of poly) {
        ring.forEach(([lon, lat], j) => {
          const x = projection.px(lon);
          const y = projection.py(lat);
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
          d += `${j === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
        });
        d += 'Z';
      }
    }
    const props = f.properties || {};
    return {
      name: props[nameKey] || '',
      district: props.district || '',
      normalized: normalizeDistrict(props[nameKey]),
      d,
      bbox: [x0, y0, x1, y1],
    };
  });
}

/**
 * The transform that brings a bounding box to the middle of the frame.
 *
 * Returned as scale + translate rather than a viewBox so the same value can
 * drive the wheel and drag handlers, which think in those terms.
 */
export function fitToBox(bbox, { width, height }, { margin = 1.25, maxScale = 14 } = {}) {
  const [x0, y0, x1, y1] = bbox;
  const w = Math.max(x1 - x0, 1e-6);
  const h = Math.max(y1 - y0, 1e-6);
  const k = Math.min(maxScale, Math.max(1, Math.min(width / (w * margin), height / (h * margin))));
  return {
    k,
    x: width / 2 - k * ((x0 + x1) / 2),
    y: height / 2 - k * ((y0 + y1) / 2),
  };
}

/**
 * Five buckets from a set of values, as a thresholds helper.
 *
 * Equal-width over the observed range rather than quantiles: with four flood
 * districts a quantile scale would give each its own colour regardless of how
 * close their numbers are, which reads as far more variation than exists.
 */
export function buildScale(values) {
  const nums = values.filter((v) => Number.isFinite(v) && v > 0);
  const max = nums.length ? Math.max(...nums) : 0;
  return { max, bucket: (v) => (max <= 0 || !(v > 0) ? 0 : Math.min(5, Math.ceil((v / max) * 5))) };
}
