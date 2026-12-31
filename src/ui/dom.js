import { safeUrl } from './util.js';

/** Build an element. String children become text nodes, never markup. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat().filter(c => c != null && c !== false));
  return el;
}

export function svg(tag, attrs = {}, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
}

/** An https link in a new tab, or plain text when the address is not https. */
export function link(url, label) {
  const href = safeUrl(url);
  const text = label || (href ? new URL(href).hostname.replace(/^www\./, '') : String(url ?? ''));
  return href ? h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text) : document.createTextNode(text);
}

export const store = {
  get(key) {
    try { return JSON.parse(localStorage.getItem(`yiss:${key}`)); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(`yiss:${key}`, JSON.stringify(value)); } catch { /* private mode: play on, unsaved */ }
  },
};

export const calm = matchMedia('(prefers-reduced-motion: reduce)');
