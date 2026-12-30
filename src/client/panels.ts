import { clock, WEEKDAYS, type Wrapped } from '../lib/stats.ts';
import { date, h, km, n, plural, s, sized } from './dom.ts';
import { shareCard } from './card.ts';

const MACHINES: Record<string, string> = {
  rower: 'RowErg', skierg: 'SkiErg', bike: 'BikeErg', dynamic: 'Dynamic', slides: 'on slides',
  multierg: 'MultiErg', water: 'on water', paddle: 'paddling', snow: 'on snow', rollerski: 'rollerski',
};

const panel = (look: string, title: string, ...content: Parameters<typeof h>[2][]) =>
  h('section', { class: `panel ${look}` }, h('div', { class: 'inner' }, h('h2', {}, title), ...content));
const big = (value: string, unit = '') => h('p', { class: 'big' }, value, unit && h('small', {}, ` ${unit}`));
const facts = (...items: ([string, string] | false | null)[]) =>
  h('dl', { class: 'facts' }, ...items.filter(i => !!i).map(([value, label]) => h('div', {}, h('dt', {}, label), h('dd', {}, value))));

function distance(w: Wrapped) {
  const { passed, next } = w.journey;
  const times = passed && (passed.times < 1.95 ? passed.times.toFixed(1) : n(passed.times));
  return panel('water', w.finished ? `In ${w.year} you went` : `So far in ${w.year} you’ve gone`,
    big(n(w.metres), 'metres'),
    passed && h('p', { class: 'say' }, `That’s about ${times} times ${passed.name}.`),
    next && h('div', { class: 'journey' },
      sized(h('div', { class: 'meter' }, h('i')), next.done),
      h('p', {}, `${next.done < 0.01 ? 'Under 1' : Math.floor(next.done * 100)}% of ${next.name}`)),
    facts(
      ...(w.machines.length > 1 ? w.machines.map(m => [km(m.metres), MACHINES[m.name] ?? m.name] as [string, string]) : []),
      w.restMetres > 0 && [`${n(w.restMetres)} m`, 'more, paddled between intervals'],
      [km(w.longest.metres), `longest piece, ${date(w.longest.day)}`],
      [km(w.biggestDay.metres), `biggest day, ${date(w.biggestDay.day)}`],
    ));
}

function time(w: Wrapped) {
  const hours = w.tenths / 36_000;
  return panel('red', 'You spent',
    big(hours < 10 ? hours.toFixed(1) : n(hours), 'hours working'),
    h('p', { class: 'say' }, hours >= 48
      ? `That’s ${(hours / 24).toFixed(1)} days, without counting a second of rest.`
      : 'And that’s without counting a second of rest.'),
    facts([n(w.pieces), w.pieces === 1 ? 'piece logged' : 'pieces logged'],
      w.strokes > 0 && [n(w.strokes), 'strokes'],
      w.calories > 0 && [n(w.calories), 'calories on the monitor']));
}

function calendar(w: Wrapped) {
  const offset = w.calendar[0].weekday;
  const active = w.calendar.map(d => d.metres).filter(Boolean).sort((a, b) => a - b);
  const cut = [0.25, 0.5, 0.75].map(q => active[Math.floor(q * (active.length - 1))]);
  const x = (i: number) => 34 + Math.floor((i + offset) / 7) * 18;
  const grid = s('svg', { viewBox: '0 0 990 150', role: 'img', 'aria-label': `Calendar of ${w.year}: ${plural(w.activeDays, 'day')} on the erg.` });
  w.calendar.forEach((d, i) => {
    const level = d.metres ? 1 + cut.filter(c => d.metres > c).length : 0;
    const future = d.day > w.until;
    if (d.day.endsWith('-01')) grid.append(s('text', { x: x(i), y: 12 }, new Date(d.day).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })));
    grid.append(s('rect', {
      x: x(i), y: 22 + d.weekday * 18, width: 15, height: 15, rx: 3, class: future ? 'future' : `l${level}`,
      'data-tip': future ? undefined : `${date(d.day, true)}: ${d.metres ? `${n(d.metres)} m` : 'rest day'}`,
    }));
  });
  ['Mon', 'Wed', 'Fri'].forEach((t, i) => grid.append(s('text', { x: 0, y: 34 + i * 36 }, t)));
  return panel('foam', 'You turned up on',
    big(n(w.activeDays), w.activeDays === 1 ? 'day' : 'days'),
    w.streak.length > 1
      ? h('p', { class: 'say' }, `Your longest streak was ${w.streak.length} days in a row, from ${date(w.streak.from)} to ${date(w.streak.to)}.`)
      : h('p', { class: 'say' }, 'Never two days in a row. Recovery is training too.'),
    h('div', { class: 'scroll', tabindex: 0, role: 'group', 'aria-label': 'Calendar, scrolls sideways' }, grid),
    h('p', { class: 'key', 'aria-hidden': 'true' }, 'Fewer metres ', ...[1, 2, 3, 4].map(l => h('i', { class: `l${l}` })), ' More'));
}

function months(w: Wrapped) {
  const top = w.topMonth;
  return panel('yellow', 'Your biggest month was', big(top.name),
    h('p', { class: 'say' }, `${n(top.metres)} metres over ${plural(top.days, 'day')}.`),
    h('ol', { class: 'columns' }, ...w.months.map(m =>
      h('li', { class: m === top ? 'top' : '', 'data-tip': `${m.name}: ${n(m.metres)} m over ${plural(m.days, 'day')}` },
        h('span', { class: 'value' }, m.metres ? n(m.metres / 1000) : '–'),
        sized(h('i'), m.metres / top.metres),
        h('abbr', { title: m.name }, m.name.slice(0, 3))))),
    h('p', { class: 'small' }, 'Thousands of metres each month.'));
}

function repeats(w: Wrapped) {
  if (!w.onRepeat.length) return null;
  const top = w.onRepeat[0];
  return panel('ink', 'On repeat',
    h('p', { class: 'say' }, `Your top workout was “${top.name}”. You played it ${top.count === 1 ? 'once' : `${n(top.count)} times`}.`),
    h('ol', { class: 'chart' }, ...w.onRepeat.map((t, i) =>
      h('li', {}, h('b', {}, i + 1), h('span', {}, t.name), sized(h('i'), t.count / top.count), h('em', {}, plural(t.count, 'play'))))),
    h('p', { class: 'small' }, 'Warm-ups and cool-downs under ten minutes are left out.'));
}

function when(w: Wrapped) {
  const most = Math.max(...w.hours);
  if (!most) return null;
  const peak = w.hours.indexOf(most);
  const label = (x: number) => `${x % 12 || 12}${x < 12 ? 'am' : 'pm'}`;
  const busiest = Math.max(...w.weekdays);
  return panel('water', 'Your golden hour starts at', big(label(peak)),
    h('p', { class: 'say' }, `And ${WEEKDAYS[w.weekdays.indexOf(busiest)]} was your favourite day for it.`),
    h('ol', { class: 'columns hours' }, ...w.hours.map((minutes, i) =>
      h('li', { class: i === peak ? 'top' : '', 'data-tip': `Started ${label(i)} to ${label((i + 1) % 24)}: ${(minutes / 60).toFixed(1)} hours` },
        sized(h('i'), minutes / most), h('abbr', {}, i % 6 === 0 ? label(i) : '')))),
    h('ol', { class: 'days' }, ...w.weekdays.map((minutes, i) =>
      h('li', { class: minutes === busiest ? 'top' : '' }, h('span', {}, WEEKDAYS[i]), h('b', {}, `${(minutes / 60).toFixed(minutes < 600 ? 1 : 0)} h`)))));
}

function bests(w: Wrapped) {
  if (!w.bests.length) return null;
  return panel('foam', `Fastest of ${w.year}`,
    h('ul', { class: 'bests' }, ...w.bests.map(b =>
      h('li', {}, h('span', {}, b.name), h('strong', {}, b.result), h('p', {}, `${b.pace} per 500 m`), h('p', {}, `${date(b.day)}${b.tries > 1 ? `, best of ${b.tries}` : ''}`)))),
    h('p', { class: 'small' }, 'Unbroken pieces of exactly that distance or time, on the rower. Splits inside longer pieces don’t count.'));
}

function heart(w: Wrapped) {
  if (!w.heart) return null;
  const all = w.heart.pieces === w.pieces;
  return panel('red', 'Your heart beat', big(n(w.heart.beats), 'times'),
    h('p', { class: 'say' }, `At an average of ${n(w.heart.average)} beats a minute, all of them on the erg.`),
    h('p', { class: 'small' }, all ? 'Worked out from average heart rate and time.' : `Worked out from the ${n(w.heart.pieces)} of ${n(w.pieces)} pieces logged with a heart rate.`));
}

function versus(w: Wrapped) {
  const b = w.before;
  if (!b) return null;
  const change = w.metres / b.metres - 1;
  const pair = (name: string, now: number, then: number, show: (x: number) => string) => {
    const most = Math.max(now, then);
    return h('div', { class: 'pair' }, h('h3', {}, name),
      ...([[w.year, now], [w.year - 1, then]] as const).map(([year, value]) =>
        h('p', { class: year === w.year ? 'now' : '' }, h('span', {}, year), sized(h('i'), value / most), h('b', {}, show(value)))));
  };
  return panel('ink', `Against ${w.year - 1}`,
    big(Math.abs(change) < 0.005 ? 'Dead level' : change > 2 ? `${(change + 1).toFixed(1)}×` : `${change > 0 ? '+' : '−'}${Math.max(1, Math.round(Math.abs(change) * 100))}%`, Math.abs(change) < 0.005 ? '' : change > 2 ? 'the metres' : 'metres'),
    !w.finished && h('p', { class: 'say' }, `Both years up to ${date(w.until)}.`),
    pair('Metres', w.metres, b.metres, n),
    pair('Hours', w.tenths / 36_000, b.tenths / 36_000, x => x.toFixed(x < 10 ? 1 : 0)),
    pair('Days', w.activeDays, b.activeDays, n));
}

function personality(w: Wrapped) {
  const p = w.personality;
  return panel('yellow', 'Your erg personality', big(p.name),
    h('p', { class: 'say' }, p.why),
    h('ul', { class: 'traits' }, ...p.traits.map(t =>
      h('li', {}, h('span', {}, t.name), h('b', {}, `${Math.round(t.value * 100)}%`), sized(h('div', { class: 'meter' }, h('i')), t.value)))));
}

function share(w: Wrapped, sample: boolean) {
  const picture = h('img', { alt: `Summary card for ${w.year}`, width: 1080, height: 1920 });
  const save = h('a', { class: 'button main', download: `erg-year-${w.year}.png` }, 'Save the picture');
  const send = h('button', { type: 'button', hidden: '' }, 'Share it');
  shareCard(w, sample).then(blob => {
    picture.src = save.href = URL.createObjectURL(blob);
    const file = new File([blob], `erg-year-${w.year}.png`, { type: 'image/png' });
    if (!navigator.canShare?.({ files: [file] })) return;
    send.hidden = false;
    // Closing the share sheet rejects, and that needs no message.
    send.onclick = () => navigator.share({ files: [file] }).catch(() => {});
  }).catch(() => picture.replaceWith(h('p', {}, 'Your browser couldn’t draw the picture. A screenshot of any panel works too.')));
  return h('section', { class: 'panel water' }, h('div', { class: 'inner share' }, picture,
    h('div', {}, h('h2', {}, `That was ${w.year}`),
      h('p', { class: 'say' }, 'Here’s the whole year on one card. It’s made on your device and goes nowhere unless you send it.'),
      h('div', { class: 'start' }, save, send))));
}

export const story = (w: Wrapped, sample: boolean) =>
  [distance, time, calendar, months, repeats, when, bests, heart, versus, personality].map(make => make(w)).filter(x => x !== null).concat(share(w, sample));
