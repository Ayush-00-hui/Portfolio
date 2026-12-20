import { StudioAudio } from '../audio/StudioAudio';
import type { UlpinState } from '../webgl/scenes/UlpinArchitecturalModel';

export interface FloorplateSvgOptions {
  coordsWorld: readonly [number, number][];
  floors: number;
  ulpinState: UlpinState | null;
}

/**
 * Generates and downloads a dimensioned orthographic architectural floorplate SVG
 * directly from the active 3D ULPIN parcel vertices and section-cut elevation state.
 */
export function downloadUlpinFloorplateSvg(opts: FloorplateSvgOptions): void {
  const pts =
    opts.coordsWorld.length >= 3
      ? opts.coordsWorld
      : [
          [-2.0, -1.55],
          [2.0, -1.55],
          [2.0, 1.55],
          [-2.0, 1.55],
        ];

  // Calculate world-to-meter parcel metrics (1 unit = 13.5m for ULPIN nominal 54m x 42m block)
  const scaleM = 13.5;
  let areaWorld = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    areaWorld += x1 * y2 - x2 * y1;
  }
  const areaSqM = Math.round(Math.abs(areaWorld) * 0.5 * scaleM * scaleM);

  const W = 780;
  const H = 560;
  const padX = 110;
  const padY = 95;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const span = Math.max(0.5, maxX - minX, maxY - minY);
  const drawSize = Math.min(W - padX * 2, H - padY * 2 - 40);
  const proj = pts.map(([x, y]) => {
    const px = (W - drawSize) * 0.5 + ((x - minX) / span) * drawSize;
    const py = 105 + ((y - minY) / span) * drawSize;
    return [Number(px.toFixed(1)), Number(py.toFixed(1))] as [number, number];
  });

  const polyStr = proj.map(([px, py]) => `${px},${py}`).join(' ');
  const floorLabel =
    opts.ulpinState?.selectedFloor === null || opts.ulpinState?.selectedFloor === undefined
      ? `ALL ${opts.floors} STOREYS`
      : `FLOOR 0${opts.ulpinState.selectedFloor + 1} SLICE`;
  const cutLabel =
    opts.ulpinState?.sectionCut === null || opts.ulpinState?.sectionCut === undefined
      ? 'FULL CUT'
      : `${Math.round(opts.ulpinState.sectionCut * 100)}% Z-SLICE`;

  const edgeLabels = pts
    .map((p, i) => {
      const next = pts[(i + 1) % pts.length];
      const lenM = (Math.hypot(next[0] - p[0], next[1] - p[1]) * scaleM).toFixed(1);
      const mx = ((proj[i][0] + proj[(i + 1) % proj.length][0]) * 0.5).toFixed(1);
      const my = ((proj[i][1] + proj[(i + 1) % proj.length][1]) * 0.5 - 8).toFixed(1);
      return `<text x="${mx}" y="${my}" fill="#B49A76" font-family="monospace" font-size="11" text-anchor="middle">${lenM} m</text>`;
    })
    .join('');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="#08090B" />
  <g stroke="#1B1E24" stroke-width="1">
    ${Array.from({ length: 16 }, (_, i) => `<line x1="${i * 52}" y1="0" x2="${i * 52}" y2="${H}" />`).join('')}
    ${Array.from({ length: 12 }, (_, i) => `<line x1="0" y1="${i * 52}" x2="${W}" y2="${i * 52}" />`).join('')}
  </g>
  <rect x="20" y="20" width="${W - 40}" height="${H - 40}" fill="none" stroke="#292B30" stroke-width="1.5" />
  <text x="40" y="52" fill="#B49A76" font-family="monospace" font-size="12" letter-spacing="2">3D ULPIN // ORTHOGRAPHIC CAD FLOORPLATE EXPORT</text>
  <text x="${W - 40}" y="52" fill="#96999F" font-family="monospace" font-size="11" text-anchor="end">EPSG:4326 + Z · ${floorLabel} · ${cutLabel}</text>
  <line x1="40" y1="68" x2="${W - 40}" y2="68" stroke="#292B30" stroke-width="1" />

  ${
    opts.ulpinState?.showUnderground !== false
      ? `<line x1="120" y1="${H * 0.56}" x2="${W - 120}" y2="${H * 0.56}" stroke="#2DD4BF" stroke-width="3" stroke-dasharray="10 6" opacity="0.55" />
         <text x="128" y="${H * 0.56 - 10}" fill="#2DD4BF" font-family="monospace" font-size="10">SUBSURFACE UTILITY CONDUIT (-3.2m)</text>`
      : ''
  }

  <polygon points="${polyStr}" fill="rgba(180, 154, 118, 0.14)" stroke="#E9E6DF" stroke-width="2.4" />
  ${proj.map(([px, py]) => `<circle cx="${px}" cy="${py}" r="4.5" fill="#B49A76" />`).join('')}
  ${edgeLabels}

  <rect x="40" y="${H - 86}" width="${W - 80}" height="52" fill="#101114" stroke="#292B30" />
  <text x="58" y="${H - 55}" fill="#E9E6DF" font-family="monospace" font-size="12">ENVELOPE AREA: ${areaSqM.toLocaleString()} m²   |   STOREYS: ${opts.floors}   |   SOLAR AZIMUTH: ${opts.ulpinState?.sunHour ?? 13.5}h</text>
  <text x="${W - 58}" y="${H - 55}" fill="#4ADE80" font-family="monospace" font-size="11" text-anchor="end">WWW.AYUSHARYA.ONLINE</text>
</svg>`;

  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = '3D_ULPIN_Floorplate_CAD.svg';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  StudioAudio.playConfirm();
}
