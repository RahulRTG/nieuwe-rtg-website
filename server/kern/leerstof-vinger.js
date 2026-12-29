/* RTG School: de vingerafdruk van wat een vakspecialist heeft bekeken.

   Een oordeel gaat over de tekst van DAT moment. Wijzigt de les, een opgave of de
   koppeling, dan is er een ander stuk en telt het oude oordeel niet meer. Zonder
   deze afdruk blijft "goedgekeurd" staan op een les die niemand heeft gezien.

   Opgaven staan niet als tekst in de leerlijn: een generator maakt ze. Daarom telt
   het bestand waar die generator woont mee, met de woordlijsten die het leest. Dat
   is grof: een wijziging raakt elk leerdoel van dat bestand. Liever een keer te
   vaak nakijken dan een vraag die ongemerkt verandert. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DOELEN } = require('./leerstof-bibliotheek');
const { KOPPELING } = require('./leerstof-officieel');

const hash = (x) => crypto.createHash('sha256').update(x).digest('hex').slice(0, 32);
const lees = (bestand) => fs.readFileSync(path.join(__dirname, bestand), 'utf8');

/* De reeksen van leerstof-gen.js, met de basis als laatste: daar voegt dat bestand
   alle andere soorten aan toe. Een vaste lijst en geen readdirSync: een map die
   zichzelf inleest, maakt de keuring blind voor losse modules in heel kern/. Een
   vergeten reeks valt op, want dan heeft een leerdoel geen bron. */
const REEKSEN = {
  'leerstof-gen-meten.js': require('./leerstof-gen-meten'), 'leerstof-gen-meer.js': require('./leerstof-gen-meer'),
  'leerstof-gen-taal.js': require('./leerstof-gen-taal'), 'leerstof-gen-wereld.js': require('./leerstof-gen-wereld'),
  'leerstof-gen-vo.js': require('./leerstof-gen-vo'), 'leerstof-gen-aanpak.js': require('./leerstof-gen-aanpak'),
  'leerstof-gen-lezen.js': require('./leerstof-gen-lezen'), 'leerstof-gen-wiskunde.js': require('./leerstof-gen-wiskunde'),
  'leerstof-gen-toepassen.js': require('./leerstof-gen-toepassen'), 'leerstof-gen-basis.js': require('./leerstof-gen-basis') };
/* soort opgave -> afdruk van het bestand waar hij gemaakt wordt */
const BRON = {};
for (const [bestand, module_] of Object.entries(REEKSEN)) {
  const tekst = lees(bestand), delen = [...tekst.matchAll(/require\('\.\/(leerstof-[^']+)'\)/g)].map(m => m[1].replace(/(\.js)?$/, '.js')).sort();
  const afdruk = hash(tekst + delen.map(lees).join('\n'));
  for (const reeks of Object.values(module_))
    if (reeks && typeof reeks === 'object' && !Array.isArray(reeks))
      for (const soort of Object.keys(reeks)) if (typeof reeks[soort] === 'function' && !BRON[soort]) BRON[soort] = afdruk;
}

const doelVinger = (id) => {
  const d = DOELEN[id];
  if (d.gen && !BRON[d.gen.soort]) throw new Error('leerstof-vinger: geen bron voor opgavensoort ' + d.gen.soort);
  return hash(JSON.stringify([d.naam, d.groep || d.fase, d.les, d.uitleg, d.vormen, d.vereist, d.gen, d.maken, d.gen ? BRON[d.gen.soort] : null]));
};
const eisVinger = (eis) => hash(JSON.stringify([eis.kort, eis.tekst, eis.gaatOm, KOPPELING.doelen[eis.id]]));

module.exports = { doelVinger, eisVinger };
