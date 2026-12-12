'use strict';

/* Screenshot-herkomst: directe HTML-bronnen plus hun lokale CSS-imports en
   url()-assets. Dit volgt geen JavaScript-loaders en doet geen netwerkverzoek. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const PUBLIC = path.resolve(__dirname, '../../public');

function binnen(root, bestand) {
  const rel = path.relative(root, bestand);
  return rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel);
}

function lokaal(root, eigenaar, verwijzing) {
  const ref = verwijzing.trim();
  if (!ref || ref.startsWith('#') || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(ref)) return null;
  let schoon;
  try { schoon = decodeURIComponent(ref.split(/[?#]/)[0]); } catch (e) { return null; }
  if (!schoon || /[\0\\]/.test(schoon)) return null;
  const bestand = schoon.startsWith('/')
    ? path.resolve(root, '.' + schoon) : path.resolve(path.dirname(eigenaar), schoon);
  if (!binnen(root, bestand)) return null;
  try {
    const echt = fs.realpathSync(bestand);
    // De echte locatie bewaakt de grens, de URL-locatie bepaalt relatieve
    // imports: twee interne symlinks kunnen verschillende assets gebruiken.
    return binnen(root, echt) && fs.statSync(echt).isFile() ? bestand : null;
  } catch (e) { return null; }
}

function schermBronHash(route, publicRoot = PUBLIC) {
  const root = fs.realpathSync(publicRoot);
  const htmlPad = lokaal(root, path.join(root, 'index.html'), String(route));
  if (!htmlPad) throw new Error('schermbron ontbreekt of valt buiten public: ' + route);
  const bestanden = new Set([htmlPad]), gelezenCss = new Set();
  function voegToe(eigenaar, ref, importCss = false) {
    const bestand = lokaal(root, eigenaar, ref);
    if (!bestand) return;
    bestanden.add(bestand);
    if ((!importCss && path.extname(bestand).toLowerCase() !== '.css') || gelezenCss.has(bestand)) return;
    gelezenCss.add(bestand);
    if (gelezenCss.size > 4096) throw new Error('CSS-brongraaf te groot; geen screenshothergebruik');
    const css = fs.readFileSync(bestand, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    // Beide importvormen: @import "deel.css" en @import url("deel.css").
    for (const match of css.matchAll(/@import\s+(?:url\(\s*)?(?:"([^"]+)"|'([^']+)'|([^\s)'";]+))/gi)) {
      voegToe(bestand, match[1] || match[2] || match[3], true);
    }
    for (const match of css.matchAll(/\burl\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*?))\s*\)/gi)) {
      voegToe(bestand, match[1] || match[2] || match[3] || '');
    }
  }
  const html = fs.readFileSync(htmlPad, 'utf8');
  for (const match of html.matchAll(/\b(?:src|href)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    voegToe(htmlPad, match[1] || match[2] || '');
  }
  // Bestandsgrenzen en ruwe bytes tellen mee, ook voor binaire url()-assets.
  const hash = crypto.createHash('sha256');
  for (const bestand of [...bestanden].sort()) {
    const bytes = fs.readFileSync(bestand);
    hash.update(path.relative(root, bestand)).update('\0' + bytes.length + '\0').update(bytes);
  }
  return hash.digest('hex');
}

module.exports = { schermBronHash };
