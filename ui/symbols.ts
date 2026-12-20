/**
 * Símbolos vectoriales originales (Canvas 2D). Temática espacial, sin recursos externos.
 * Cada función dibuja en una celda cuadrada de lado `s` con origen en (x, y).
 */
type Ctx = CanvasRenderingContext2D;

export const SYMBOL_COLORS: Readonly<Record<string, string>> = {
  planet: '#ff9f43',
  moon: '#c8d6e5',
  rocket: '#ff5e57',
  star: '#feca57',
  shard: '#48dbfb',
  gear: '#7bed9f',
  antenna: '#a29bfe',
  capsule: '#fd79a8',
  void: '#e0b0ff',
  nebula: '#9b59b6',
  comet: '#ffd32a',
  collector: '#00e5ff',
  multi: '#ff3d71',
  beacon: '#2ed573',
  beaconPrime: '#ffa502',
  dust: '#3d4a6b',
};

/** Id base de un símbolo con valor ('comet:300' → 'comet'). */
export function baseId(id: string): string {
  const i = id.indexOf(':');
  return i < 0 ? id : id.slice(0, i);
}

/** Valor numérico de un id con valor ('comet:300' → 300), o null. */
export function idValue(id: string): number | null {
  const i = id.indexOf(':');
  if (i < 0) return null;
  const v = Number(id.slice(i + 1));
  return Number.isFinite(v) ? v : null;
}

/** Color de un símbolo (acepta ids con valor). */
export function symbolColor(id: string): string {
  return SYMBOL_COLORS[baseId(id)] ?? '#ffffff';
}

/** Texto de una moneda: 'x3', 'x0,5', 'x100'. */
export function coinText(cx: number): string {
  const x = cx / 100;
  return `x${Number.isInteger(x) ? x : x.toFixed(1).replace('.', ',')}`;
}

function star(ctx: Ctx, cx: number, cy: number, r1: number, r2: number, n: number): void {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1;
    const a = (Math.PI * i) / n - Math.PI / 2;
    ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
  ctx.closePath();
}

function label(ctx: Ctx, text: string, cx: number, cy: number, size: number, color: string): void {
  ctx.font = `bold ${Math.round(size)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(2, size / 5);
  ctx.strokeStyle = '#0b0f24';
  ctx.strokeText(text, cx, cy);
  ctx.fillStyle = color;
  ctx.fillText(text, cx, cy);
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, rr: number): void {
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function polygon(ctx: Ctx, cx: number, cy: number, r: number, n: number, rot = 0): void {
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2;
    ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
  ctx.closePath();
}

/** Texto grande con degradado, contorno grueso y brillo (valores de moneda/Multi, "?"). */
function bigText(
  ctx: Ctx,
  text: string,
  cx: number,
  cy: number,
  size: number,
  top: string,
  bottom: string,
  stroke = '#1a0f00',
): void {
  ctx.font = `900 ${Math.round(size)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = size * 0.15;
  ctx.shadowOffsetY = size * 0.06;
  ctx.lineWidth = size * 0.2;
  ctx.strokeStyle = stroke;
  ctx.strokeText(text, cx, cy);
  ctx.shadowColor = 'transparent';
  const g = ctx.createLinearGradient(0, cy - size / 2, 0, cy + size / 2);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillText(text, cx, cy);
}

export function drawSymbol(ctx: Ctx, fullId: string, x: number, y: number, s: number): void {
  const id = baseId(fullId);
  const value = idValue(fullId);
  const cx = x + s / 2;
  const cy = y + s / 2;
  const r = s * 0.34;
  const c = SYMBOL_COLORS[id] ?? '#fff';
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  switch (id) {
    case 'planet': {
      const g = ctx.createRadialGradient(cx - r / 3, cy - r / 3, r / 8, cx, cy, r);
      g.addColorStop(0, '#ffe0b3');
      g.addColorStop(1, c);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.75, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffd8a8';
      ctx.lineWidth = s * 0.05;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 1.25, r * 0.35, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'moon': {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI * 0.35, Math.PI * 1.65);
      ctx.arc(cx + r * 0.45, cy, r * 0.8, Math.PI * 1.5, Math.PI * 0.5, true);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#8395a7';
      ctx.beginPath();
      ctx.arc(cx - r * 0.45, cy - r * 0.2, r * 0.12, 0, Math.PI * 2);
      ctx.arc(cx - r * 0.35, cy + r * 0.4, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'rocket': {
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#f1f2f6';
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.1);
      ctx.quadraticCurveTo(r * 0.5, -r * 0.4, r * 0.35, r * 0.6);
      ctx.lineTo(-r * 0.35, r * 0.6);
      ctx.quadraticCurveTo(-r * 0.5, -r * 0.4, 0, -r * 1.1);
      ctx.fill();
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(-r * 0.35, r * 0.2);
      ctx.lineTo(-r * 0.7, r * 0.8);
      ctx.lineTo(-r * 0.3, r * 0.6);
      ctx.moveTo(r * 0.35, r * 0.2);
      ctx.lineTo(r * 0.7, r * 0.8);
      ctx.lineTo(r * 0.3, r * 0.6);
      ctx.fill();
      ctx.fillStyle = '#48dbfb';
      ctx.beginPath();
      ctx.arc(0, -r * 0.3, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffa502';
      ctx.beginPath();
      ctx.moveTo(-r * 0.2, r * 0.65);
      ctx.lineTo(0, r * 1.15);
      ctx.lineTo(r * 0.2, r * 0.65);
      ctx.fill();
      break;
    }
    case 'star': {
      ctx.fillStyle = c;
      star(ctx, cx, cy, r, r * 0.45, 5);
      ctx.fill();
      ctx.strokeStyle = '#fff3c4';
      ctx.lineWidth = s * 0.025;
      ctx.stroke();
      break;
    }
    case 'shard': {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r * 0.6, cy - r * 0.2);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r * 0.6, cy - r * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#c7f5ff';
      ctx.lineWidth = s * 0.02;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.6, cy - r * 0.2);
      ctx.lineTo(cx + r * 0.6, cy - r * 0.2);
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx, cy + r);
      ctx.stroke();
      break;
    }
    case 'gear': {
      ctx.fillStyle = c;
      star(ctx, cx, cy, r, r * 0.78, 8);
      ctx.fill();
      ctx.fillStyle = '#1e2747';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.35, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'antenna': {
      ctx.strokeStyle = c;
      ctx.fillStyle = c;
      ctx.lineWidth = s * 0.05;
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.1, r * 0.7, Math.PI * 0.15, Math.PI * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx, cy + r * 0.35);
      ctx.lineTo(cx, cy + r);
      ctx.moveTo(cx - r * 0.4, cy + r);
      ctx.lineTo(cx + r * 0.4, cy + r);
      ctx.moveTo(cx, cy + r * 0.1);
      ctx.lineTo(cx, cy - r * 0.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.85, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'capsule': {
      ctx.translate(cx, cy);
      ctx.rotate(-Math.PI / 5);
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.roundRect(-r * 0.45, -r, r * 0.9, r * 2, r * 0.45);
      ctx.fill();
      ctx.fillStyle = '#f8c8dc';
      ctx.beginPath();
      ctx.roundRect(-r * 0.45, 0, r * 0.9, r, [0, 0, r * 0.45, r * 0.45]);
      ctx.fill();
      break;
    }
    case 'void': {
      const g = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.2);
      g.addColorStop(0, '#000');
      g.addColorStop(0.55, '#000');
      g.addColorStop(0.75, '#8e44ad');
      g.addColorStop(1, 'rgba(224,176,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = c;
      ctx.lineWidth = s * 0.03;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 1.05, r * 0.3, 0.3, 0, Math.PI * 2);
      ctx.stroke();
      label(ctx, 'COMODÍN', cx, cy + r * 0.05, s * 0.13, '#fff');
      break;
    }
    case 'nebula': {
      // Bloque misterio: placa de cristal violeta con marco dorado, remolino y "?" metálico.
      const m = s * 0.07;
      const g0 = ctx.createLinearGradient(x, y, x + s, y + s);
      g0.addColorStop(0, '#ffe08a');
      g0.addColorStop(0.5, '#b8860b');
      g0.addColorStop(1, '#ffd84d');
      roundRect(ctx, x + m, y + m, s - 2 * m, s - 2 * m, s * 0.14);
      ctx.fillStyle = g0;
      ctx.fill();
      const inset = m + s * 0.035;
      const g1 = ctx.createRadialGradient(cx, cy - s * 0.1, s * 0.05, cx, cy, s * 0.55);
      g1.addColorStop(0, '#c56cf0');
      g1.addColorStop(0.45, '#6c2bd9');
      g1.addColorStop(1, '#1b0838');
      roundRect(ctx, x + inset, y + inset, s - 2 * inset, s - 2 * inset, s * 0.11);
      ctx.fillStyle = g1;
      ctx.fill();
      ctx.save();
      ctx.clip();
      // remolino de nebulosa
      for (let k = 0; k < 3; k++) {
        ctx.strokeStyle = k % 2 ? 'rgba(255,121,198,0.35)' : 'rgba(120,200,255,0.3)';
        ctx.lineWidth = s * 0.03;
        ctx.beginPath();
        for (let t = 0; t < 1; t += 0.02) {
          const a = t * Math.PI * 3 + k * 2.1;
          const rr = s * 0.08 + t * s * 0.42;
          const px = cx + Math.cos(a) * rr;
          const py = cy + Math.sin(a) * rr * 0.8;
          if (t === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      // estrellitas
      ctx.fillStyle = '#fff';
      for (const [dx, dy, rr] of [
        [-0.3, -0.28, 0.012],
        [0.3, -0.25, 0.009],
        [0.28, 0.3, 0.011],
        [-0.27, 0.27, 0.008],
        [0.05, -0.36, 0.007],
      ] as const) {
        ctx.beginPath();
        ctx.arc(cx + dx * s, cy + dy * s, rr * s, 0, Math.PI * 2);
        ctx.fill();
      }
      // brillo superior (vidrio)
      const gl = ctx.createLinearGradient(0, y + inset, 0, cy);
      gl.addColorStop(0, 'rgba(255,255,255,0.35)');
      gl.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gl;
      ctx.beginPath();
      ctx.ellipse(cx, y + inset + s * 0.12, s * 0.36, s * 0.15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      bigText(ctx, '?', cx, cy + s * 0.03, s * 0.56, '#ffffff', '#ffcf3f', '#2a0a4a');
      break;
    }
    case 'comet': {
      // Moneda estelar: canto dentado, cara con estrella grabada y valor "xN" encima.
      const R = s * 0.4;
      ctx.shadowColor = 'rgba(255,200,40,0.7)';
      ctx.shadowBlur = s * 0.08;
      star(ctx, cx, cy, R, R * 0.93, 28);
      const gr = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
      gr.addColorStop(0, '#fff2a8');
      gr.addColorStop(0.5, '#d99a00');
      gr.addColorStop(1, '#8a5a00');
      ctx.fillStyle = gr;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      const gf = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R * 0.85);
      gf.addColorStop(0, '#fffbe0');
      gf.addColorStop(0.45, '#ffd32a');
      gf.addColorStop(1, '#c98a00');
      ctx.fillStyle = gf;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,70,0,0.6)';
      ctx.lineWidth = s * 0.012;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      star(ctx, cx, cy, R * 0.5, R * 0.22, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fill();
      if (value !== null) {
        const t = coinText(value);
        bigText(ctx, t, cx, cy + s * 0.01, s * (t.length > 3 ? 0.24 : 0.3), '#ffffff', '#fff1a6');
      }
      break;
    }
    case 'collector': {
      // Colector orbital: núcleo cian con anillos y flechas hacia dentro.
      const R = s * 0.4;
      const g = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R);
      g.addColorStop(0, '#e0ffff');
      g.addColorStop(0.35, '#00e5ff');
      g.addColorStop(0.75, '#00607a');
      g.addColorStop(1, 'rgba(0,40,60,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7ff9ff';
      ctx.lineWidth = s * 0.025;
      for (const [rx, ry, rot] of [
        [1, 0.32, 0.5],
        [1, 0.32, -0.5],
      ] as const) {
        ctx.beginPath();
        ctx.ellipse(cx, cy, R * rx, R * ry, rot, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffe66d';
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        const ox = cx + Math.cos(a) * R * 0.98;
        const oy = cy + Math.sin(a) * R * 0.98;
        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(a + Math.PI);
        ctx.beginPath();
        ctx.moveTo(s * 0.07, 0);
        ctx.lineTo(-s * 0.02, -s * 0.045);
        ctx.lineTo(-s * 0.02, s * 0.045);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      bigText(ctx, '$', cx, cy, s * 0.26, '#ffffff', '#ffe66d', '#003040');
      label(ctx, 'COLECTOR', cx, cy + R * 0.98, s * 0.12, '#e0ffff');
      break;
    }
    case 'multi': {
      // Núcleo multiplicador: hexágono de energía magenta con "xN".
      const R = s * 0.4;
      ctx.shadowColor = 'rgba(255,61,113,0.8)';
      ctx.shadowBlur = s * 0.1;
      polygon(ctx, cx, cy, R, 6, Math.PI / 6);
      const g = ctx.createLinearGradient(cx, cy - R, cx, cy + R);
      g.addColorStop(0, '#ff9ab5');
      g.addColorStop(0.5, '#ff3d71');
      g.addColorStop(1, '#7a0030');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#ffe0ea';
      ctx.lineWidth = s * 0.025;
      ctx.stroke();
      polygon(ctx, cx, cy, R * 0.78, 6, Math.PI / 6);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = s * 0.012;
      ctx.stroke();
      const t = value !== null ? `x${value}` : 'MULTI';
      bigText(
        ctx,
        t,
        cx,
        cy + s * 0.01,
        s * (t.length > 3 ? 0.17 : 0.3),
        '#ffffff',
        '#ffd1dc',
        '#3a0016',
      );
      break;
    }
    case 'beacon':
    case 'beaconPrime': {
      ctx.fillStyle = c;
      ctx.strokeStyle = c;
      ctx.lineWidth = s * 0.04;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.35, cy + r);
      ctx.lineTo(cx, cy - r * 0.3);
      ctx.lineTo(cx + r * 0.35, cy + r);
      ctx.closePath();
      ctx.fill();
      for (let i = 1; i <= 2; i++) {
        ctx.beginPath();
        ctx.arc(cx, cy - r * 0.3, r * 0.3 * i, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
      label(ctx, id === 'beacon' ? 'BALIZA' : 'PRIMA', cx, cy + r * 0.75, s * 0.13, '#fff');
      break;
    }
    case 'dust':
    default: {
      ctx.fillStyle = c;
      for (const [dx, dy] of [
        [-0.5, -0.3],
        [0.3, -0.5],
        [0.5, 0.4],
        [-0.2, 0.5],
        [0.05, 0],
      ] as const) {
        ctx.beginPath();
        ctx.arc(cx + dx * r, cy + dy * r, s * 0.025, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}
