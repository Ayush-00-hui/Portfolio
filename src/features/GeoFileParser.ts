export interface ParsedGeoResult {
  name: string;
  coordsWorld: [number, number][];
  rawPointCount: number;
  sourceType: 'geojson' | 'gpx';
}

export const SAMPLE_GEO_PRESETS: Record<'india_gate' | 'cyberhub_parcel', { label: string; geojson: string }> = {
  india_gate: {
    label: 'India Gate Loop (.geojson)',
    geojson: JSON.stringify({
      type: 'Feature',
      properties: { name: 'India Gate Kartavya Loop' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [77.2278, 28.6119],
            [77.2312, 28.6119],
            [77.2321, 28.6134],
            [77.2295, 28.6143],
            [77.2269, 28.6131],
            [77.2278, 28.6119],
          ],
        ],
      },
    }),
  },
  cyberhub_parcel: {
    label: 'DLF CyberHub Parcel (.geojson)',
    geojson: JSON.stringify({
      type: 'Feature',
      properties: { name: 'CyberHub Commercial Block 04' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [77.0881, 28.4945],
            [77.0894, 28.4943],
            [77.0898, 28.4952],
            [77.0888, 28.4956],
            [77.0879, 28.4951],
            [77.0881, 28.4945],
          ],
        ],
      },
    }),
  },
};

function normalizeRingToWorld(
  ring: Array<[number, number]>,
  halfSpan: number
): [number, number][] {
  // Decimate large tracks safely while preserving silhouette
  const maxPts = 28;
  const step = Math.max(1, Math.floor(ring.length / maxPts));
  const sampled = ring.filter((_, idx) => idx % step === 0);
  if (sampled.length < 3) {
    throw new Error('Spatial geometry must contain at least 3 distinct coordinates.');
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of sampled) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const span = Math.max(1e-6, maxX - minX, maxY - minY);
  const scale = (halfSpan * 2) / span;

  return sampled.map(([x, y]) => [
    Number(((x - cx) * scale).toFixed(3)),
    Number((-(y - cy) * scale).toFixed(3)),
  ]);
}

/**
 * Parses real `.geojson` / `.json` (Polygon / LineString / Feature / FeatureCollection)
 * or `.gpx` XML tracks (`<trkpt lat="" lon="">`) into normalized Three.js world coordinates.
 */
export function parseSpatialFileContent(
  rawText: string,
  halfSpan = 2.6
): ParsedGeoResult {
  const trimmed = rawText.trim();
  if (!trimmed) throw new Error('Empty spatial file.');

  // 1. GPX XML track/route
  if (trimmed.startsWith('<')) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(trimmed, 'application/xml');
    const pts = Array.from(doc.querySelectorAll('trkpt, rtept, wpt'))
      .map((el): [number, number] | null => {
        const lat = Number(el.getAttribute('lat'));
        const lon = Number(el.getAttribute('lon'));
        return Number.isFinite(lat) && Number.isFinite(lon) ? [lon, lat] : null;
      })
      .filter((p): p is [number, number] => p !== null);

    if (pts.length < 3) {
      throw new Error('GPX track must include at least 3 <trkpt>/<rtept> coordinates.');
    }
    const nameEl = doc.querySelector('trk > name, name');
    return {
      name: nameEl?.textContent?.trim() || 'Uploaded GPX Route',
      coordsWorld: normalizeRingToWorld(pts, halfSpan),
      rawPointCount: pts.length,
      sourceType: 'gpx',
    };
  }

  // 2. GeoJSON
  const data = JSON.parse(trimmed) as {
    type?: string;
    properties?: { name?: string };
    features?: Array<{ properties?: { name?: string }; geometry?: { type?: string; coordinates?: unknown } }>;
    geometry?: { type?: string; coordinates?: unknown };
    coordinates?: unknown;
  };

  let geom = data.geometry ?? (data.features?.[0]?.geometry);
  if (!geom && data.type && data.coordinates) {
    geom = { type: data.type, coordinates: data.coordinates };
  }
  if (!geom || !geom.coordinates) {
    throw new Error('Unsupported GeoJSON structure. Expected Feature, FeatureCollection, Polygon, or LineString.');
  }

  let ringRaw: unknown[] = [];
  if (geom.type === 'Polygon' && Array.isArray(geom.coordinates)) {
    ringRaw = Array.isArray(geom.coordinates[0]) ? geom.coordinates[0] : [];
  } else if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) {
    const firstPoly = geom.coordinates[0];
    ringRaw = Array.isArray(firstPoly) && Array.isArray(firstPoly[0]) ? firstPoly[0] : [];
  } else if (geom.type === 'LineString' && Array.isArray(geom.coordinates)) {
    ringRaw = geom.coordinates;
  } else {
    throw new Error(`Unsupported geometry type "${geom.type}". Use Polygon or LineString.`);
  }

  const pts = ringRaw
    .map((c): [number, number] | null =>
      Array.isArray(c) && typeof c[0] === 'number' && typeof c[1] === 'number'
        ? [c[0], c[1]]
        : null
    )
    .filter((p): p is [number, number] => p !== null);

  // Strip closing duplicate point if closed ring
  if (pts.length > 3) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-7) {
      pts.pop();
    }
  }

  return {
    name: data.properties?.name || data.features?.[0]?.properties?.name || 'GeoJSON Geometry',
    coordsWorld: normalizeRingToWorld(pts, halfSpan),
    rawPointCount: pts.length,
    sourceType: 'geojson',
  };
}
