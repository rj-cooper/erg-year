type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, string | number | undefined>;

function build<E extends Element>(el: E, attrs: Attrs, children: Child[]): E {
  for (const [name, value] of Object.entries(attrs)) if (value !== undefined) el.setAttribute(name, String(value));
  for (const child of children) if (child !== null && child !== undefined && child !== false) el.append(child instanceof Node ? child : String(child));
  return el;
}

/** Text always arrives as text nodes, so nothing from the logbook can become markup. */
export const h = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: Child[]) =>
  build(document.createElement(tag), attrs, children);
export const s = (tag: string, attrs: Attrs = {}, ...children: Child[]) =>
  build(document.createElementNS('http://www.w3.org/2000/svg', tag), attrs, children);

/** The security policy blocks style attributes but allows this. */
export function sized<E extends HTMLElement>(el: E, share: number): E {
  el.style.setProperty('--share', String(Math.max(0, Math.min(1, share))));
  return el;
}

export const n = (x: number) => Math.round(x).toLocaleString('en-GB');
export const km = (metres: number) => `${(metres / 1000).toLocaleString('en-GB', { maximumFractionDigits: metres < 100_000 ? 1 : 0 })} km`;
export const date = (day: string, weekday = false) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', ...(weekday && { weekday: 'long' }) });
export const plural = (count: number, word: string) => `${n(count)} ${word}${count === 1 ? '' : 's'}`;
