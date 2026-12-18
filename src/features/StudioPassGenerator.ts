import { DiscoveryTracker } from '../core/DiscoveryTracker';
import { StudioAudio } from '../audio/StudioAudio';

export interface StudioPassState {
  visitedSections: readonly string[];
  activeLens: string;
  fps: number;
  effectiveTier: string;
}

/**
 * Generates and downloads a collectible Midnight Studio Engineering Pass PNG
 * summarizing the visitor's real exploration trail across the portfolio.
 */
export function downloadStudioPassPng(state: StudioPassState): void {
  const W = 960;
  const H = 540;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Obsidian layered card canvas
  ctx.fillStyle = '#08090B';
  ctx.fillRect(0, 0, W, H);

  const grad = ctx.createRadialGradient(W * 0.78, H * 0.22, 24, W * 0.78, H * 0.22, 460);
  grad.addColorStop(0, 'rgba(180, 154, 118, 0.14)');
  grad.addColorStop(1, 'rgba(8, 9, 11, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Blueprint hairline grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 32) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  for (let y = 0; y < H; y += 32) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }

  // Framing border
  ctx.strokeStyle = '#B49A76';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(20, 20, W - 40, H - 40);

  // Header strip
  ctx.font = '600 12px "IBM Plex Mono", monospace';
  ctx.fillStyle = '#B49A76';
  ctx.fillText('AYUSH ARYA // MIDNIGHT STUDIO · VISITOR ENGINEERING PASS', 44, 58);

  const unlocked = DiscoveryTracker.getUnlockedIds();
  const totalSecrets = DiscoveryTracker.getTotalCount();
  const masterUnlocked = DiscoveryTracker.isAllUnlocked();

  ctx.textAlign = 'right';
  ctx.fillStyle = masterUnlocked ? '#FDE047' : '#4ADE80';
  ctx.fillText(
    masterUnlocked ? 'MASTER KEY UNLOCKED (5/5)' : `CLEARANCE // ${unlocked.length}/${totalSecrets} SECRETS`,
    W - 44,
    58
  );
  ctx.textAlign = 'left';

  ctx.font = '800 44px Inter, system-ui, sans-serif';
  ctx.fillStyle = '#E9E6DF';
  ctx.fillText('STUDIO EXPLORER PASS', 44, 122);

  ctx.font = '400 15px Inter, system-ui, sans-serif';
  ctx.fillStyle = '#96999F';
  ctx.fillText(
    'Verified interactive inspection log across Shared WebGL2 3D scenes & ML labs.',
    44,
    152
  );

  // Telemetry grid cards
  const stats: Array<[string, string, string]> = [
    ['STATIONS VISITED', `${state.visitedSections.length} / 9`, '#E9E6DF'],
    ['SECRETS FOUND', `${unlocked.length} / ${totalSecrets}`, masterUnlocked ? '#FDE047' : '#B49A76'],
    ['ACTIVE LENS', state.activeLens.toUpperCase(), '#E9E6DF'],
    ['WEBGL2 RUNTIME', `${state.fps || 60} FPS · ${state.effectiveTier.toUpperCase()}`, '#4ADE80'],
  ];
  stats.forEach(([k, v, col], idx) => {
    const bx = 44 + idx * 222;
    const by = 188;
    ctx.fillStyle = '#111317';
    ctx.strokeStyle = '#292B30';
    ctx.lineWidth = 1.2;
    ctx.fillRect(bx, by, 206, 92);
    ctx.strokeRect(bx, by, 206, 92);
    ctx.font = '600 10.5px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#858990';
    ctx.fillText(k, bx + 14, by + 28);
    ctx.font = '700 18px "IBM Plex Mono", monospace';
    ctx.fillStyle = col;
    ctx.fillText(v, bx + 14, by + 64);
  });

  // Visited route badges
  ctx.font = '600 11px "IBM Plex Mono", monospace';
  ctx.fillStyle = '#858990';
  ctx.fillText('INSPECTED ROUTE TRAIL', 44, 326);
  const trail = state.visitedSections.length > 0 ? state.visitedSections : ['hero'];
  let rx = 44;
  let ry = 344;
  trail.slice(0, 9).forEach((sec) => {
    const label = sec.toUpperCase();
    const bw = Math.max(76, label.length * 10 + 24);
    if (rx + bw > W - 44) {
      rx = 44;
      ry += 40;
    }
    ctx.fillStyle = 'rgba(180, 154, 118, 0.14)';
    ctx.strokeStyle = 'rgba(180, 154, 118, 0.45)';
    ctx.fillRect(rx, ry, bw, 30);
    ctx.strokeRect(rx, ry, bw, 30);
    ctx.font = '600 11px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#E9E6DF';
    ctx.fillText(label, rx + 12, ry + 19);
    rx += bw + 10;
  });

  // Footer
  ctx.fillStyle = '#111317';
  ctx.fillRect(21, H - 72, W - 42, 51);
  ctx.font = '600 12px "IBM Plex Mono", monospace';
  ctx.fillStyle = '#B49A76';
  ctx.fillText('HTTPS://WWW.AYUSHARYA.ONLINE', 44, H - 42);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#858990';
  ctx.fillText(`ISSUED ${new Date().toISOString().slice(0, 10)}`, W - 44, H - 42);

  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Ayush_Arya_Studio_Pass.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
    StudioAudio.playConfirm();
  }, 'image/png');
}
