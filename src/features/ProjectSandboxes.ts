import { StudioAudio } from '../audio/StudioAudio';
import type { NexusEngine } from '../webgl/NexusEngine';
import { parseSpatialFileContent, SAMPLE_GEO_PRESETS } from './GeoFileParser';
import { downloadUlpinFloorplateSvg } from './UlpinSvgExporter';

/** Binds the interactive freehand GPS polygon drawer + GeoJSON/GPX importer in Territory Runner. */
export function setupTerritoryDraw(engine: NexusEngine | null): void {
  const canvas = document.getElementById('terr-draw-canvas') as HTMLCanvasElement | null;
  const clearBtn = document.getElementById('terr-draw-clear');
  const fileInput = document.getElementById('terr-geo-file') as HTMLInputElement | null;
  const presetBtn = document.getElementById('terr-geo-preset-btn');
  const geoStatus = document.getElementById('terr-geo-status');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const pts: { x: number; y: number }[] = [];
  const redraw = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = 'rgba(244,241,234,0.08)';
    for (let x = 0; x < canvas.width; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    if (pts.length > 0) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      if (pts.length >= 3) {
        ctx.closePath();
        ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
        ctx.fill();
      }
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.stroke();
      for (const p of pts) {
        ctx.fillStyle = '#f4f1ea';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    pts.push({ x, y });
    redraw();

    if (pts.length >= 3 && engine) {
      const worldCoords: [number, number][] = pts.map((p) => [
        (p.x / canvas.width - 0.5) * 7.5,
        (p.y / canvas.height - 0.5) * 7.5,
      ]);
      engine.extrudeCustomPolygon(worldCoords);
    }
  });

  clearBtn?.addEventListener('click', () => {
    pts.length = 0;
    redraw();
    if (geoStatus) geoStatus.textContent = '';
  });

  const applyGeoText = (rawText: string, fallbackName: string) => {
    try {
      const parsed = parseSpatialFileContent(rawText, 3.1);
      pts.length = 0;
      for (const [wx, wz] of parsed.coordsWorld) {
        pts.push({
          x: (wx / 7.5 + 0.5) * canvas.width,
          y: (wz / 7.5 + 0.5) * canvas.height,
        });
      }
      redraw();
      engine?.extrudeCustomPolygon(parsed.coordsWorld);
      StudioAudio.playConfirm();
      if (geoStatus) {
        geoStatus.textContent = `Loaded ${parsed.name || fallbackName} (${parsed.rawPointCount} ${parsed.sourceType.toUpperCase()} pts) → 3D Extruded`;
      }
    } catch (err) {
      if (geoStatus) geoStatus.textContent = `Parse error: ${(err as Error).message}`;
    }
  };

  fileInput?.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    applyGeoText(await file.text(), file.name);
    fileInput.value = '';
  });

  canvas.addEventListener('dragover', (e) => {
    e.preventDefault();
  });
  canvas.addEventListener('drop', async (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    applyGeoText(await file.text(), file.name);
  });

  presetBtn?.addEventListener('click', () => {
    applyGeoText(SAMPLE_GEO_PRESETS.india_gate.geojson, 'India Gate Loop');
  });

  redraw();
}

/** Binds the bowtie PostGIS ST_MakeValid SQL topology repair drawer in Territory Runner. */
export function setupTerritoryRepair(engine: NexusEngine | null): void {
  const toggleBtn = document.getElementById('terr-repair-btn');
  const box = document.getElementById('terr-repair-box');
  const canvas = document.getElementById('terr-repair-canvas') as HTMLCanvasElement | null;
  const runBtn = document.getElementById('terr-repair-run-btn');
  const extrudeBtn = document.getElementById('terr-repair-extrude-btn');
  const stageLabel = document.getElementById('terr-repair-stage-label');
  const sqlLine = document.getElementById('terr-repair-sql');
  if (!canvas || !box || !toggleBtn) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const rawPts = [
    { x: 64, y: 28 },
    { x: 294, y: 96 },
    { x: 296, y: 28 },
    { x: 66, y: 96 },
  ];
  const cleanPts = [
    { x: 68, y: 26 },
    { x: 180, y: 22 },
    { x: 294, y: 30 },
    { x: 296, y: 96 },
    { x: 180, y: 104 },
    { x: 66, y: 96 },
  ];
  const worldClean: [number, number][] = [
    [-2.4, -1.8],
    [0.0, -2.1],
    [2.4, -1.7],
    [2.5, 1.8],
    [0.0, 2.0],
    [-2.3, 1.7],
  ];

  let repaired = false;
  const render = () => {
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#080b0e';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 36) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y < H; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    const active = repaired ? cleanPts : rawPts;
    ctx.beginPath();
    active.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = repaired ? 'rgba(16, 185, 129, 0.25)' : 'rgba(239, 68, 68, 0.16)';
    ctx.fill();
    ctx.strokeStyle = repaired ? '#34d399' : '#f87171';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    if (!repaired) {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(180, 62, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '600 10px monospace';
      ctx.fillStyle = '#fca5a5';
      ctx.fillText('SELF-INTERSECTION @ ST_IsValid=false', 76, 118);
    } else {
      ctx.font = '600 10px monospace';
      ctx.fillStyle = '#86efac';
      ctx.fillText('VALID POLYGON · 1,640 m² · ST_IsValid=true', 68, 118);
    }
  };

  toggleBtn.addEventListener('click', () => {
    box.hidden = !box.hidden;
    toggleBtn.classList.toggle('active', !box.hidden);
    StudioAudio.playToggleClick();
    if (!box.hidden) render();
  });

  runBtn?.addEventListener('click', () => {
    repaired = !repaired;
    if (stageLabel) {
      stageLabel.textContent = repaired
        ? 'REPAIRED // Clipper2 NonZero + ST_MakeValid Validated'
        : 'RAW TRACE // Self-Intersecting Bowtie Detected';
    }
    if (sqlLine) {
      sqlLine.textContent = repaired
        ? "SELECT ST_IsValid(geom), ROUND(ST_Area(geom::geography)) AS m2; -- true, 1640"
        : "SELECT ST_IsValidReason(ST_MakePolygon(line)); -- Self-intersection [180 62]";
    }
    render();
    StudioAudio.playConfirm();
  });

  extrudeBtn?.addEventListener('click', () => {
    repaired = true;
    render();
    if (stageLabel) stageLabel.textContent = 'EXTRUDED IN 3D STAGE // ST_MakeValid OK';
    engine?.extrudeCustomPolygon(worldClean);
    StudioAudio.playConfirm();
  });

  render();
}

/** Binds the 3D ULPIN interactive custom parcel extruder, GeoJSON drop-zone & SVG CAD exporter. */
export function setupUlpinCustomParcel(engine: NexusEngine | null): void {
  const toggleBtn = document.getElementById('ulpin-custom-btn');
  const box = document.getElementById('ulpin-custom-box');
  const canvas = document.getElementById('ulpin-custom-canvas') as HTMLCanvasElement | null;
  const floorsInput = document.getElementById('ulpin-custom-floors') as HTMLInputElement | null;
  const floorsVal = document.getElementById('ulpin-custom-floors-val');
  const applyBtn = document.getElementById('ulpin-custom-apply-btn');
  const resetBtn = document.getElementById('ulpin-custom-reset-btn');
  const geoFileInput = document.getElementById('ulpin-geo-file') as HTMLInputElement | null;
  const geoPresetBtn = document.getElementById('ulpin-geo-preset-btn');
  const exportSvgBtn = document.getElementById('ulpin-export-svg-btn');
  const geoStatus = document.getElementById('ulpin-geo-status');
  if (!canvas || !box || !toggleBtn) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const pts: { x: number; y: number }[] = [
    { x: 96, y: 26 },
    { x: 266, y: 24 },
    { x: 282, y: 98 },
    { x: 112, y: 102 },
  ];

  const render = () => {
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#080b0e';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(180, 154, 118, 0.1)';
    for (let x = 0; x < W; x += 36) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y < H; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    if (pts.length > 0) {
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      if (pts.length >= 3) {
        ctx.closePath();
        ctx.fillStyle = 'rgba(180, 154, 118, 0.22)';
        ctx.fill();
      }
      ctx.strokeStyle = '#B49A76';
      ctx.lineWidth = 2;
      ctx.stroke();
      for (const p of pts) {
        ctx.fillStyle = '#E9E6DF';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  toggleBtn.addEventListener('click', () => {
    box.hidden = !box.hidden;
    toggleBtn.classList.toggle('active', !box.hidden);
    StudioAudio.playToggleClick();
    if (!box.hidden) render();
  });

  floorsInput?.addEventListener('input', () => {
    if (floorsVal) floorsVal.textContent = floorsInput.value;
  });

  canvas.addEventListener('click', (e) => {
    if (pts.length >= 8) pts.length = 0;
    const rect = canvas.getBoundingClientRect();
    pts.push({
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    });
    render();
  });

  applyBtn?.addEventListener('click', () => {
    if (pts.length < 3 || !engine) return;
    const worldCoords: [number, number][] = pts.map((p) => [
      (p.x / canvas.width - 0.5) * 4.4,
      (p.y / canvas.height - 0.5) * 3.6,
    ]);
    const floors = Number(floorsInput?.value || 4);
    engine.setUlpinCustomParcel(worldCoords, floors);
    StudioAudio.playConfirm();
  });

  resetBtn?.addEventListener('click', () => {
    engine?.clearUlpinCustomParcel();
    StudioAudio.playToggleClick();
    if (geoStatus) geoStatus.textContent = '';
  });

  const applyUlpinGeo = (rawText: string, fallbackName: string) => {
    try {
      const parsed = parseSpatialFileContent(rawText, 1.9);
      pts.length = 0;
      for (const [wx, wz] of parsed.coordsWorld) {
        pts.push({
          x: (wx / 4.4 + 0.5) * canvas.width,
          y: (wz / 3.6 + 0.5) * canvas.height,
        });
      }
      render();
      const floors = Number(floorsInput?.value || 4);
      engine?.setUlpinCustomParcel(parsed.coordsWorld, floors);
      StudioAudio.playConfirm();
      if (geoStatus) {
        geoStatus.textContent = `Extruded ${parsed.name || fallbackName} (${floors} floors · ${parsed.rawPointCount} vertices)`;
      }
    } catch (err) {
      if (geoStatus) geoStatus.textContent = `Parse error: ${(err as Error).message}`;
    }
  };

  geoFileInput?.addEventListener('change', async () => {
    const file = geoFileInput.files?.[0];
    if (!file) return;
    applyUlpinGeo(await file.text(), file.name);
    geoFileInput.value = '';
  });

  canvas.addEventListener('dragover', (e) => e.preventDefault());
  canvas.addEventListener('drop', async (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    applyUlpinGeo(await file.text(), file.name);
  });

  geoPresetBtn?.addEventListener('click', () => {
    applyUlpinGeo(SAMPLE_GEO_PRESETS.cyberhub_parcel.geojson, 'CyberHub Block');
  });

  exportSvgBtn?.addEventListener('click', () => {
    const worldCoords: [number, number][] = pts.map((p) => [
      (p.x / canvas.width - 0.5) * 4.4,
      (p.y / canvas.height - 0.5) * 3.6,
    ]);
    downloadUlpinFloorplateSvg({
      coordsWorld: worldCoords,
      floors: Number(floorsInput?.value || 4),
      ulpinState: engine?.getUlpinState() ?? null,
    });
  });

  render();
}
