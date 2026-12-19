/** Regenera config/strips.generated.json a partir de config/reels.spec.ts. */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildStrips } from '../engine/strips.ts';
import { STRIP_SPEC } from '../config/reels.spec.ts';

const out = fileURLToPath(new URL('../config/strips.generated.json', import.meta.url));
const strips = buildStrips(STRIP_SPEC);
writeFileSync(out, JSON.stringify(strips) + '\n');
for (const [key, reels] of Object.entries(strips)) {
  console.log(`${key}: longitudes ${reels.map((r) => r.length).join(', ')}`);
}
