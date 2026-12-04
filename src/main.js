import './style.css';
import source from '../content/source.md?raw';
import { parseSource, typography } from './content.js';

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

const panels = essay.paras.map((text, i) => {
  const sec = el('section', 'panel ' + (i % 2 === 0 ? 'left' : 'right'));
  const card = el('div', 'card');
  const p = document.createElement('p');
  const shown = typography(text);
  if (i === 0) {
    // Split into sentences without altering the text or its whitespace.
    card.classList.add('focus');
    shown.split(/(?<=[.!?])(\s+)/).forEach((tok) => {
      if (/^\s+$/.test(tok)) p.append(tok);
      else p.append(el('span', 's', tok));
    });
  } else {
    p.textContent = shown;
  }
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
