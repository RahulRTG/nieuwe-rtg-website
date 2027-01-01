/* HET CONTRACT VAN DE HANDELINGINDEX -- wat waar moet zijn voordat Rahul, de Edge,
   de sprong of Spotlight er iemand mee op weg stuurt (EDGE.md par. 16).

   Dit is geen tweede lijst. De index wordt uit de schermen gegenereerd; hier staan
   alleen de regels, en scripts/handelingindex.js weigert te schrijven (en zakt in de
   controle) zodra er een breekt.

   verzoen()  een naam die verdwijnt wordt nooit stil vergeten. Draagt een knop op
              hetzelfde scherm nog hetzelfde etiket, dan wijst de oude naam vanzelf
              naar de nieuwe. Anders moet een mens zeggen dat de handeling vervallen
              is of hoe zij nu heet. Zo blijft een bewaarde werkstroom werken.
   keur()     uniek, bestaand, bereikbaar, met een eigenaar, en zonder wegen die
              nergens heen gaan. */
'use strict';
const fs = require('fs');
const path = require('path');
const { lijstVan, gedeeldVan } = require('./schermwoorden');

const VERSIE = 1;
const NAAM = /^[\w/-]+(?:\.[A-Za-z][\w-]*|:[a-z0-9-]+)$/;
const ADRES = /^\/apps\/(?!.*\.\.)[A-Za-z0-9_/-]+\.html(?:[?#][^\s]*)?$/;
const pad = (url) => String(url).split(/[?#]/)[0];
const schermVan = (id) => id.split(/[.:]/)[0];

/* Een knop met een eigen id houdt zijn naam als de tekst verandert of wordt vertaald. */
function identiteit(url, e) {
  const scherm = pad(url).replace(/^\/(?:apps\/)?/, '').replace(/\.html$/, '');
  return e.knop ? scherm + '.' + e.knop : scherm + ':' + e.label.toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/* Wie een scherm bedient, uit de server-routes die het aanroept (SCHERMROUTES.json):
   alleen kantoorroutes = 'kantoor', alleen zaakroutes = 'zaak', anders iedereen. Dit
   bepaalt wat we TONEN. Of het mag, beslist de server bij de handeling zelf. */
function voorWie(url, perScherm) {
  const basis = 'public' + pad(url), map = basis.replace(/\.html$/, '/'), soort = new Set();
  const wortel = path.join(__dirname, '../..'), bestand = path.join(wortel, basis);
  const eigen = new Set(fs.existsSync(bestand) ? require('./schermbron').eigenScripts(wortel, bestand)
    .map(p => path.relative(wortel, p).split(path.sep).join('/')) : []);
  for (const s of perScherm) {
    if (s.bestand !== basis && !s.bestand.startsWith(map) && !eigen.has(s.bestand)) continue;
    for (const p of [...s.exact, ...s.voorvoegsels]) {
      if (/^\/api\/(?:health|webauthn|account)\b/.test(p)) continue; // van elk scherm, zegt niets over wie het bedient
      soort.add(/^\/api\/(?!member\/)(?:[\w-]+\/)?(?:office|(?:rtf)?kantoor|boardroom|command)(?:\/|$)/.test(p) ? 'kantoor' : /^\/api\/(?:supplier|staff|pda)\b/.test(p) ? 'zaak' : '');
    }
  }
  return soort.size === 1 ? [...soort][0] : '';
}

/* `keuze`: { hernoemd: { oud: nieuw }, vervallen: [id] }, van de opdrachtregel. */
function verzoen(items, oud, keuze = {}) {
  const nu = new Set(items.map((x) => x.id)), fouten = [];
  const aliassen = { ...(oud.aliassen || {}), ...(keuze.hernoemd || {}) };
  const vervallen = new Set([...(oud.vervallen || []), ...(keuze.vervallen || [])]);
  for (const was of oud.items || []) {
    if (!was.id || nu.has(was.id) || aliassen[was.id] || vervallen.has(was.id)) continue;
    const zelfde = items.filter((x) => pad(x.url) === pad(was.url) && x.label.toLowerCase() === was.label.toLowerCase());
    if (zelfde.length === 1) aliassen[was.id] = zelfde[0].id;
    else fouten.push(was.id + ' ("' + was.label + '") is verdwenen. Heet hij anders: --hernoemd=' + was.id + '=<nieuwe naam>. Bestaat hij niet meer: --vervallen=' + was.id);
  }
  /* Altijd rechtstreeks naar wat er nu staat, ook na een tweede hernoeming. */
  for (const naam of Object.keys(aliassen)) {
    let doel = aliassen[naam]; const gezien = new Set([naam]);
    while (!nu.has(doel) && aliassen[doel] && !gezien.has(doel)) { gezien.add(doel); doel = aliassen[doel]; }
    if (nu.has(naam)) delete aliassen[naam];
    else if (vervallen.has(doel)) { delete aliassen[naam]; vervallen.add(naam); }
    else aliassen[naam] = doel;
  }
  for (const id of nu) vervallen.delete(id);
  return { aliassen: Object.fromEntries(Object.entries(aliassen).sort()), vervallen: [...vervallen].sort(), fouten };
}

function keur(index, wortel, eigenaren) {
  const fouten = [], gezien = new Map(), html = new Map();
  const lees = (url) => {
    const p = path.join(wortel, 'public', pad(url));
    if (!html.has(p)) { const t = fs.existsSync(p) ? require('./schermbron')(wortel, p) : null; html.set(p, t && t + gedeeldVan(p, t)); }
    return html.get(p);
  };
  for (const h of index.items) {
    if (!NAAM.test(h.id || '')) { fouten.push('ongeldige naam: ' + h.id); continue; }
    if (gezien.has(h.id)) fouten.push('dubbele handeling: ' + h.id);
    gezien.set(h.id, h);
    if (!ADRES.test(h.url || '')) { fouten.push(h.id + ': geen intern scherm (' + h.url + ')'); continue; }
    const bron = lees(h.url);
    if (bron === null) { fouten.push(h.id + ': het scherm bestaat niet (' + h.url + ')'); continue; }
    const punt = h.id.indexOf('.');
    if (punt > 0) {
      const id = h.id.slice(punt + 1), n = bron.split(new RegExp('\\sid\\s*=\\s*["\']' + id + '["\']')).length - 1;
      /* Vaker dan een keer mag: dezelfde knop in twee weergaven die nooit samen staan.
         Hetzelfde id met een ander etiket is een dubbele handeling, en die valt hierboven. */
      if (!n && !lijstVan(wortel, bron).some((v) => v.knop === id)) fouten.push(h.id + ': de knop staat niet op het scherm');
    }
    if (eigenaren && !eigenaren.has('public' + pad(h.url))) fouten.push(h.id + ': het scherm heeft geen eigenaar in SCHERMEIGENAAR.json');
  }
  for (const [was, nu] of Object.entries(index.aliassen || {})) if (!gezien.has(nu)) fouten.push('verwijzing ' + was + ' wijst naar niets (' + nu + ')');
  return fouten;
}

/* Wat er nog aan vast zit: geen fout, wel schuld die alleen mag dalen (NORM.json). */
function schuld(index) {
  const los = index.items.filter((h) => h.id.indexOf('.') < 0), per = new Map();
  for (const h of index.items) {
    const k = h.wereld + ' ' + h.label.toLowerCase();
    per.set(k, (per.get(k) || new Set()).add(schermVan(h.id)));
  }
  return { totaal: index.items.length, zonderVasteNaam: los.length,
    /* Zelfde etiket op meer schermen van dezelfde wereld: kandidaten om samen te voegen.
       "Blokkeren" in twee apps kan twee handelingen zijn, dus dat beslist een mens. */
    overlap: [...per].filter(([, s]) => s.size > 1).map(([k, s]) => ({ handeling: k, schermen: [...s].sort() })) };
}

module.exports = { VERSIE, identiteit, voorWie, verzoen, keur, schuld };
