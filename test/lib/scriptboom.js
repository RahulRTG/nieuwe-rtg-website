'use strict';
/* Een eigen boom voor een script dat als proces draait. Elk script leest zijn ankers
   uit de boom waarin het staat; een toets die het uit de repository zelf start, hangt
   dus aan de ankers die daar vandaag liggen, en zakt zodra de eigenaar er een bij legt.
   De ankers van de proefboom zet de toets er zelf in (test/release-trust-fixture.js). */
const fs = require('node:fs');
const path = require('node:path');
const BRON = path.join(__dirname, '..', '..');

/* Alleen wat de scripts werkelijk laden, gevolgd over hun eigen require's
   (ook de luie binnen een functie), zodat de boom klein blijft en een module
   die er ontbreekt de toets laat zakken in plaats van stil te ontbreken. */
function sluiting(startpunten) {
  const gezien = new Set();
  const rij = startpunten.map(r => path.join(BRON, r));
  while (rij.length) {
    const bestand = rij.pop();
    if (gezien.has(bestand)) continue;
    gezien.add(bestand);
    const tekst = fs.readFileSync(bestand, 'utf8');
    for (const m of tekst.matchAll(/require\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g)) {
      const basis = path.resolve(path.dirname(bestand), m[1]);
      const kandidaat = [basis, basis + '.js', basis + '.json', path.join(basis, 'index.js')]
        .find(p => fs.existsSync(p) && fs.statSync(p).isFile());
      if (kandidaat) rij.push(kandidaat);
    }
  }
  return [...gezien].map(p => path.relative(BRON, p));
}

/* `startpunten` met alles wat zij laden, plus de losse bestanden in `data`. */
function zetBoom(root, startpunten, data = []) {
  for (const rel of [...sluiting(startpunten), ...data]) {
    const doel = path.join(root, rel);
    fs.mkdirSync(path.dirname(doel), { recursive: true });
    fs.copyFileSync(path.join(BRON, rel), doel);
  }
  return root;
}

module.exports = { zetBoom };
