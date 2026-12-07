import './style.css';
import source from '../content/source.md?raw';
import { parseSource, typography } from './content.js';
import { createWorld } from './world/world.js';

const essay = parseSource(source);
const app = document.getElementById('app');

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

// ---------- build the page from the source text ----------
const hero = el('section', 'hero');
const heroInner = el('div', 'hero-inner');
heroInner.append(
  el('h1', null, typography(essay.title)),
  el('p', 'byline', typography(essay.author)),
  el('p', 'date', typography(essay.date)),
  el('div', 'chevron'),
);
heroInner.lastChild.setAttribute('aria-hidden', 'true');
hero.append(heroInner);
app.append(hero);

// The long first paragraph is split in two at "Seeking an improvement" so each half gets its own world.
const chunks = [];
essay.paras.forEach((text, i) => {
  const cut = i === 0 ? text.indexOf('Seeking an improvement') : -1;
  if (cut > 0) chunks.push(text.slice(0, cut).trim(), text.slice(cut).trim());
  else chunks.push(text);
});

const panels = chunks.map((text, i) => {
  const sec = el('section', 'panel ' + (i % 2 === 0 ? 'left' : 'right'));
  const card = el('div', 'card focus');
  const p = document.createElement('p');
  // Split into sentences (for the focus highlight) without altering the text or its whitespace.
  typography(text).split(/(?<=[.!?])(\s+)/).forEach((tok) => {
    if (/^\s+$/.test(tok)) p.append(tok);
    else p.append(el('span', 's', tok));
  });
  card.append(p);
  sec.append(card);
  app.append(sec);
  return sec;
});

const footer = document.createElement('footer');
const fcard = el('div', 'card');
const fp1 = document.createElement('p');
fp1.append('Source: ', Object.assign(el('a', null, 'The Bitter Lesson'), {
  href: 'http://www.incompleteideas.net/IncIdeas/BitterLesson.html',
  rel: 'noopener',
}), ' by Rich Sutton, March 13, 2019.');
fcard.append(
  fp1,
  el('p', null, 'The essay is reproduced in full. Only typographic characters were substituted for quote marks, dashes and apostrophes; no words were changed.'),
);
footer.append(fcard);
document.body.append(footer);

// ---------- WebGL + scroll-driven scenes ----------
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isMobile = Math.min(window.innerWidth, window.innerHeight) < 700 || /Mobi|Android/i.test(navigator.userAgent);
const canvas = document.getElementById('gl');
const progressBar = document.getElementById('progress');
const counter = document.getElementById('counter');

let world = null;
try {
  world = createWorld(canvas, { isMobile, reduceMotion });
} catch (err) {
  document.documentElement.classList.add('no-gl');
  console.warn('WebGL unavailable, showing text only.', err);
}

// scene i covers section i (0 = hero, then one per chunk of the essay)
const sections = [hero, ...panels];
const N = sections.length;
let tops = [];
let heights = [];
let docRange = 1;

function measure() {
  const y = window.scrollY;
  tops = sections.map((s) => s.getBoundingClientRect().top + y);
  heights = sections.map((s) => s.offsetHeight);
  docRange = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
}

// Continuous scene position S: integer part = section, fraction = progress in it.
function scrollPosition() {
  const centre = window.scrollY + window.innerHeight * 0.5;
  let i = 0;
  for (let k = 0; k < N; k++) if (centre >= tops[k]) i = k;
  const f = Math.min(1, Math.max(0, (centre - tops[i]) / heights[i]));
  return i + f;
}


let S = 0;
let target = 0;
let lastSection = -1;
let focusIdx = -1;
const sentences = [...document.querySelectorAll('.s')];

function updateFocus() {
  if (!sentences.length) return;
  const mid = window.innerHeight * 0.5;
  let best = -1;
  let bestD = Infinity;
  for (let k = 0; k < sentences.length; k++) {
    const r = sentences[k].getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) continue;
    const d = Math.abs((r.top + r.bottom) / 2 - mid);
    if (d < bestD) { bestD = d; best = k; }
  }
  if (best !== focusIdx) {
    if (focusIdx >= 0) sentences[focusIdx].classList.remove('on');
    if (best >= 0) sentences[best].classList.add('on');
    focusIdx = best;
  }
}

function updateChrome(section) {
  progressBar.style.transform = `scaleX(${Math.min(1, window.scrollY / docRange)})`;
  if (section !== lastSection) {
    lastSection = section;
    const accent = world ? world.accent(section) : '#7c6cff';
    document.documentElement.style.setProperty('--accent', accent);
    counter.innerHTML = section === 0 ? '' : `<b>${String(section).padStart(2, '0')}</b> / ${String(N - 1).padStart(2, '0')}`;
  }
}

let prev = performance.now();
function tick(now) {
  const dt = Math.min(100, now - prev);
  prev = now;
  target = scrollPosition();
  S = reduceMotion ? target : S + (target - S) * (1 - Math.exp(-dt * 0.006));

  const time = reduceMotion ? 0 : now / 1000;
  if (world) world.render(S, time, dt);
  updateChrome(Math.round(S) >= N ? N - 1 : Math.round(S));
  updateFocus();
  requestAnimationFrame(tick);
}

window.addEventListener('resize', () => { measure(); world && world.resize(); });
window.addEventListener('load', measure);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
measure();
requestAnimationFrame(tick);
