import type { Wrapped } from '../lib/stats.ts';
import { n } from './dom.ts';

/** Draws the 1080 × 1920 summary. */
export async function shareCard(w: Wrapped, sample: boolean): Promise<Blob> {
  const family = "'Archivo Variable'";
  await Promise.all([document.fonts.load(`900 100px ${family}`), document.fonts.load(`600 40px ${family}`)]);
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const c = canvas.getContext('2d')!;
  const [blue, yellow, white, red] = ['#0b4fd6', '#ffd21f', '#ffffff', '#e5322d'];

  /** Shrinks the type until it fits. */
  const text = (value: string, x: number, y: number, size: number, colour: string, width = 920, weight = 900) => {
    c.fillStyle = colour;
    do c.font = `${weight} ${size}px ${family}, sans-serif`; while (c.measureText(value).width > width && --size > 20);
    c.fillText(value, x, y);
  };

  c.fillStyle = blue;
  c.fillRect(0, 0, 1080, 1920);
  for (const x of [36, 1044]) for (let y = 30; y < 1920; y += 60) {
    c.beginPath();
    c.arc(x, y, 9, 0, Math.PI * 2);
    c.fillStyle = y % 300 === 30 ? red : white;
    c.fill();
  }

  text(`My ${w.year} on the erg`, 90, 170, 74, white);
  text(n(w.metres), 90, 420, 230, yellow, 900);
  text('metres', 90, 522, 64, white);

  const stat = (value: string, label: string, x: number, y: number) => {
    text(value, x, y, 110, white, 420);
    text(label, x, y + 56, 40, white, 420, 600);
  };
  stat(n(w.tenths / 36_000), 'hours', 90, 690);
  stat(n(w.activeDays), w.activeDays === 1 ? 'day' : 'days', 560, 690);
  stat(w.topMonth.name, 'biggest month', 90, 900);
  stat(n(w.streak.length), w.streak.length === 1 ? 'day streak' : 'days in a row', 560, 900);

  const base = 1310;
  w.months.forEach((m, i) => {
    const height = Math.max(4, (m.metres / w.topMonth.metres) * 230);
    c.fillStyle = m === w.topMonth ? yellow : white;
    c.beginPath();
    c.roundRect(90 + i * 76, base - height, 62, height, [8, 8, 0, 0]);
    c.fill();
    c.textAlign = 'center';
    text(m.name[0], 121 + i * 76, base + 46, 34, white, 60, 600);
    c.textAlign = 'left';
  });

  c.fillStyle = yellow;
  c.fillRect(0, 1430, 1080, 300);
  text('My erg personality', 90, 1530, 44, '#0a1d3f', 900, 600);
  text(w.personality.name, 90, 1650, 116, '#0a1d3f', 900);
  text(sample ? 'Erg Year (sample data)' : 'Erg Year', 90, 1835, 44, white);

  return new Promise((done, fail) => canvas.toBlob(b => (b ? done(b) : fail(new Error('No picture'))), 'image/png'));
}
