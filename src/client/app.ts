import { authorizeUrl, fetchYears, SignedOut, type Result } from '../lib/c2.ts';
import { sampleYears } from '../lib/sample.ts';
import { wrap } from '../lib/stats.ts';
import { story } from './panels.ts';
import { n } from './dom.ts';

const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
const TOKEN = 'token', STATE = 'state', YEAR = 'year';
const clientId = document.body.dataset.clientId ?? '';
const redirectUri = `${location.origin}/`;

const now = new Date();
const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(x => String(x).padStart(2, '0')).join('-');
// In December it's this year people want; from January it's the one just gone.
const usual = now.getMonth() === 11 ? now.getFullYear() : now.getFullYear() - 1;
let sample = false;

const selects = [$<HTMLSelectElement>('year'), $<HTMLSelectElement>('bar-year')];
for (const select of selects) for (let y = now.getFullYear(); y >= 2000; y--) select.add(new Option(String(y)));
function setYear(year: number) {
  for (const select of selects) select.value = String(year);
  sessionStorage.setItem(YEAR, String(year));
}
setYear(Number(sessionStorage.getItem(YEAR)) || usual);
const chosen = () => Number(selects[0].value);

function say(message = '') {
  $('message').textContent = message;
  $('message').hidden = !message;
}

function working(message = '') {
  $('progress').textContent = message;
  $('progress').hidden = !message;
  for (const el of document.querySelectorAll<HTMLButtonElement | HTMLSelectElement>('button, select')) el.disabled = !!message;
  if (!message) $<HTMLButtonElement>('connect').disabled = !clientId;
}

function landing(message = '') {
  $('story').replaceChildren();
  $('story').hidden = $('bar').hidden = true;
  $('landing').hidden = false;
  working();
  say(message);
}

function show(results: Result[]) {
  const wrapped = wrap(results, chosen(), today);
  if (!wrapped) return landing(`There’s nothing in the logbook for ${chosen()}. Try another year.`);
  working();
  say();
  for (const img of document.querySelectorAll<HTMLImageElement>('#story img[src^="blob:"]')) URL.revokeObjectURL(img.src);
  $('story').replaceChildren(...story(wrapped, sample));
  $('landing').hidden = true;
  $('story').hidden = $('bar').hidden = false;
  $('sample-note').hidden = !sample;
  scrollTo(0, 0);
}

async function load() {
  if (sample) return show(sampleYears(chosen(), today));
  const token = sessionStorage.getItem(TOKEN);
  if (!token) return landing();
  working('Asking Concept2 for your year…');
  try {
    show(await fetchYears(token, chosen(), (done, total) => working(`${n(done)} of ${n(total)} pieces…`)));
  } catch (error) {
    if (error instanceof SignedOut) {
      sessionStorage.removeItem(TOKEN);
      return landing('Concept2 didn’t accept that sign-in. It may have expired, so please connect again.');
    }
    landing('Couldn’t reach the Concept2 logbook. Check your connection and try again.');
  }
}

$('connect').onclick = () => {
  const state = crypto.randomUUID();
  sessionStorage.setItem(STATE, state);
  location.assign(authorizeUrl(clientId, redirectUri, state));
};
$('sample').onclick = () => { sample = true; void load(); };
$('forget').onclick = () => {
  sessionStorage.clear();
  sample = false;
  setYear(usual);
  landing();
  scrollTo(0, 0);
};
$('token-form').onsubmit = event => {
  event.preventDefault();
  const input = $<HTMLInputElement>('token');
  sessionStorage.setItem(TOKEN, input.value.trim());
  input.value = '';
  sample = false;
  void load();
};
for (const select of selects) select.onchange = () => {
  setYear(Number(select.value));
  if (!$('story').hidden) void load();
};

const tip = $('tip');
document.addEventListener('pointerover', event => {
  const mark = (event.target as Element).closest?.('[data-tip]');
  tip.hidden = !mark;
  if (!mark) return;
  tip.textContent = mark.getAttribute('data-tip');
  const box = mark.getBoundingClientRect();
  const half = tip.offsetWidth / 2 + 8;
  tip.style.left = `${Math.max(half, Math.min(document.documentElement.clientWidth - half, box.left + box.width / 2))}px`;
  tip.style.top = `${Math.max(tip.offsetHeight + 8, box.top)}px`;
});
addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });

async function begin() {
  $('unconfigured').hidden = !!clientId;
  working();
  const query = new URLSearchParams(location.search);
  const code = query.get('code');
  if (query.has('code') || query.has('error')) {
    history.replaceState(null, '', '/');
    const expected = sessionStorage.getItem(STATE);
    sessionStorage.removeItem(STATE);
    if (!code) return landing('You didn’t connect your logbook, so there’s nothing to show yet.');
    if (!expected || query.get('state') !== expected) return landing('That sign-in didn’t start here. Please connect again.');
    working('Signing in…');
    try {
      const response = await fetch('/api/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      if (!response.ok) throw new Error();
      sessionStorage.setItem(TOKEN, (await response.json()).access_token);
    } catch {
      return landing('Sign-in didn’t finish. Please connect again.');
    }
  }
  await load();
}
void begin();
