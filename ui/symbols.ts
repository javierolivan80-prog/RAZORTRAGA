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
  beacon: '#2ed573',
  beaconPrime: '#ffa502',
  dust: '#3d4a6b',
};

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

export function drawSymbol(ctx: Ctx, id: string, x: number, y: number, s: number): void {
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
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const g = ctx.createRadialGradient(
          cx + Math.cos(a) * r * 0.4,
          cy + Math.sin(a) * r * 0.4,
          0,
          cx + Math.cos(a) * r * 0.4,
          cy + Math.sin(a) * r * 0.4,
          r * 0.8,
        );
        g.addColorStop(0, i % 2 ? 'rgba(232,67,147,0.75)' : 'rgba(108,92,231,0.75)');
        g.addColorStop(1, 'rgba(108,92,231,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, s, s);
      }
      label(ctx, '?', cx, cy, s * 0.4, '#fff');
      break;
    }
    case 'comet': {
      ctx.strokeStyle = 'rgba(255,211,42,0.45)';
      ctx.lineWidth = r * 0.5;
      ctx.beginPath();
      ctx.moveTo(cx + r * 0.2, cy - r * 0.2);
      ctx.lineTo(cx + r * 1.1, cy - r * 1.1);
      ctx.stroke();
      const g = ctx.createRadialGradient(
        cx - r * 0.2,
        cy + r * 0.2,
        0,
        cx - r * 0.2,
        cy + r * 0.2,
        r * 0.7,
      );
      g.addColorStop(0, '#fff8d6');
      g.addColorStop(1, c);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx - r * 0.2, cy + r * 0.2, r * 0.6, 0, Math.PI * 2);
      ctx.fill();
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
