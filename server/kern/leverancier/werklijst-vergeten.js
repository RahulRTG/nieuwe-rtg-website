/* DE WERKLIJST VAN EEN ZAAK, ALS EEN LID WEGGAAT (AVG art. 17).

   ./meldingvergeten.js zoekt de bel af op zijn codenaam. Dit bestand doet wat daar buiten
   valt: de regels waar hij zelf iets neerlegde, en de meldingen daarover die geen naam noemen.

   EEN HULPVRAAG AAN TAFEL (`aandacht`, routes/member/terplaatse.js) gaat weg.

   EEN BERICHT VIA DE SITE VAN DE ZAAK (routes/webbrowser.js) is een klus in `tickets`, en een
   melding die zijn eerste woorden herhaalt. De klus blijft met haar stand, want de zaak werkt
   haar lijst zelf af; zijn codenaam en zijn woorden gaan eruit.

   EEN AANVRAAG DIE EEN MEDEWERKER DOORZETTE (kern/ervaring/tafeluitzondering.js) gaf een
   melding met de dag, de tijd, het gezelschap en de reden.

   HOE WIJ ZE TERUGVINDEN. Een melding draagt sinds 22 december 2026 `over`: welke klus of welke
   reservering. Een klus draagt `webVan`, een zegel over de sleutel van het lid. De zaak leest
   daar niets uit, en de klus is ook te vinden als een medewerker haar oppakte en er zijn naam
   in zette. Voor wat er al stond telt het moment: klus, melding en het bericht aan het lid zelf
   ("Verstuurd naar ...") ontstonden in hetzelfde verzoek.

   Geen save(): kern/vergeten.js legt een wissing in een keer vast. */
'use strict';
const doorgang = require('../vergeten/doorgang');
const crypto = require('crypto');
const heelnaam = require('../../lib/heelnaam');
const { neutraliseer } = require('./meldingvergeten');
const { WEG, OP_VERZOEK } = heelnaam;

const WEBKLUS = /^(\S+) via de website: ([\s\S]*)$/; // de zin van routes/webbrowser.js
const samen = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) < 5000;

/* Het zegel. `sleutelVoor` is van de kluis (server/accounts/kluis.js); een gewone hash was na
   te rekenen, want een ledensleutel is een nummer. Zonder kluis geen zegel. Voorop staat een
   merk van de serversleutel, voor elke klus gelijk: is die sleutel vervangen, dan zegt een oud
   zegel niets meer, en dan tellen de naam en het moment. */
function afzender(sleutelVoor, key, klusId) {
  const geheim = sleutelVoor('webklus-afzender-v1');
  if (!geheim || !key) return null;
  const mac = (t, n) => crypto.createHmac('sha256', geheim).update(t).digest('hex').slice(0, n);
  return mac('merk', 8) + '.' + mac(key + '|' + klusId, 32);
}
const zelfdeMerk = (a, b) => !!a && !!b && String(a).split('.')[0] === b.split('.')[0];

function vergeet(db, { key, codenaam, sleutelVoor }) {
  const tak = doorgang(db);
  const aandacht = tak('aandacht'), tickets = tak('tickets'), bel = tak('supplierNotifications');
  const reserveringen = tak('reserveringen'), notifications = tak('notifications'), suppliers = tak('suppliers');
  const naam = heelnaam(codenaam), uit = { hulpvragen: 0, klussen: 0, meldingen: 0 };
  const doof = (code, welke) => { for (const n of (bel || {})[code] || []) if (n && welke(n)) { neutraliseer(n); uit.meldingen++; } };

  for (const [code, lijst] of Object.entries(aandacht || {})) {
    const rest = (lijst || []).filter((x) => !(x && (x.key ? x.key === key : !!codenaam && x.codename === codenaam)));
    if (rest.length === (lijst || []).length) continue;
    uit.hulpvragen += lijst.length - rest.length;
    aandacht[code] = rest;
  }

  const verstuurd = ((notifications || {})[key] || []).filter(Boolean);
  for (const [code, lijst] of Object.entries(tickets || {})) {
    const aan = 'Verstuurd naar ' + ((suppliers || []).find((s) => s && s.code === code) || {}).name;
    for (const t of lijst || []) {
      if (!t) continue;
      const web = WEBKLUS.exec(t.text), zegel = web && t.webVan && afzender(sleutelVoor, key, t.id);
      const vanHem = !!web && (zelfdeMerk(t.webVan, zegel) ? t.webVan === zegel : naam.noemt(t.by) || verstuurd.some((n) => n.title === aan && samen(n.at, t.at)));
      if (!vanHem) { if (naam.noemt(t.text)) t.text = naam.zonder(t.text, WEG); continue; }
      doof(code, (n) => (n.over ? n.over.soort === 'klus' && n.over.id === t.id
        : n.title === web[1] + ' via uw website' && n.body === web[2].slice(0, 80) && samen(n.at, t.at)));
      Object.assign(t, { text: web[1] + ' via de website: ' + OP_VERZOEK, by: naam.zonder(t.by, WEG) });
      for (const veld of ['webVan', 'webIdem', 'webVinger']) delete t[veld];
      uit.klussen++;
    }
  }

  for (const r of (reserveringen || []).filter((x) => x && key && x.customerKey === key && x.doorgezet)) {
    doof(r.supplierCode, (n) => (n.over ? n.over.soort === 'reservering' && n.over.id === r.id
      : n.title === 'Beslissing gevraagd' && String(n.body).includes(r.doorgezet.reden) && samen(n.at, r.doorgezet.op)));
  }
  return uit;
}

module.exports = { vergeet, afzender };
