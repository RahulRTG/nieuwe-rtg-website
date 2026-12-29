/* VERGETEN BIJ EEN HORECAZAAK (AVG art. 17): DE REKENING, HET GASTPROFIEL EN DE VRAAG AAN DE ZAAL.

   DE REKENING BLIJFT, DE GAST GAAT ERUIT. Gerechten, aantallen en bedragen zijn de
   administratie van de zaak. Wat hij erbij schreef is dat niet: zijn adres, de opmerking voor
   de bezorger, een allergie, een wens bij een gerecht. Dat gaat weg, ook als de rekening nog
   openstaat. Aan een gedeelde tafel gaat het alleen om zijn eigen stoel en gerechten; wat een
   tafelgenoot bestelde blijft precies staan, want daar kan diens allergie bij horen.

   EEN PLEK HOUDT ZIJN CODENAAM: `gastId`. Een online betaling die pas later wordt bevestigd,
   vindt daarmee haar rekening terug (kern/gast/naad.js, isVan), en in het betaalgrootboek
   staat dezelfde naam (kern/vergeten/eigen.js). Verder heet hij hier "Gast 2" of "gast", net
   als wie zonder codenaam aanschoof. Zijn plek aan tafel verliest ook haar sleutel.

   WAT NOG NIET KLAAR IS, ZEGT DAT ER IETS WEG IS. Een leeg allergieveld leest de keuken als
   "geen allergie", en een bezorger zonder adres denkt aan een storing. Bij een gerecht dat nog
   niet is uitgegeven en een bezorging die nog niet aankwam staat daarom OP_VERZOEK.

   HET GASTPROFIEL (routes/supplier/horeca/gasten.js) GAAT IN ZIJN GEHEEL WEG. De bediening
   typt daar zelf een naam in, dus een sleutel is er niet. Bij een ander gaat alleen zijn naam
   uit de tekst.

   EEN VRAAG AAN DE ZAAL (kern/gast/verzoek.js) verliest zijn woorden en zijn naam. De stand
   blijft: zij staat op de rij van de zaak, en de zaak sluit haar.

   Op codenaam, want een rekening, een profiel en een vraag dragen geen sleutel. Een telefoon
   schrijft hem precies; de bediening typt hem bij een stoel of een rekening zoals het uitkomt,
   dus daar telt de hele naam (lib/heelnaam.js). `eigen` is van kern/horeca.js, dat de
   collectie bezit. Geen save(): dat doet kern/vergeten.js.

   OPEN, en hier opgeschreven zodat het niet als gedaan leest: in dezelfde collectie staan
   plekken die dit bestand niet raakt. De gastenlijst en de tafels van een club (`club`), een
   hotelrekening (`folios`), een eventofferte (`events`) en een
   afleverbewijs (`bezorg.ritten`). Een aankomst (`arrivals`) staat in ./aankomstvergeten.js. */
'use strict';
const heelnaam = require('../../lib/heelnaam');
const navraag = require('./navraag');
const { WEG, OP_VERZOEK } = heelnaam;

const NAVRAGEN = 'Deze gast liet zijn gegevens verwijderen, ook zijn allergie. Vraag het hem na, of wijs het gerecht af.';
const rijen = (x) => (Array.isArray(x) ? x : Object.values(x || {})).filter(Boolean);
// betaald is nog niet bezorgd: wie online betaalt, sluit zijn rekening voordat de keuken begint
const loopt = (rek) => ['open', 'betaald'].includes(rek.status);

/* Zijn stoel en zijn gerechten op een rekening, of op het beeld daarvan in een bewaard
   antwoord. Van hem is wat hij bestelde en wat de zaak bij zijn stoel zette. `opNaam`: de
   rekening staat op zijn naam, dus ook wat bij geen enkele stoel staat hoort bij hem.
   `anderen` zijn de gasten van tafels die erbij zijn gevoegd (routes/supplier/horeca/schuif.js).
   Elke tafel telt haar stoelen vanaf een, dus daarna zegt een stoelnummer niets meer.
   Het antwoord zijn de regels die van hem waren. */
function gastEruit(rek, { handle, naam }, { opNaam = false, anderen = [] } = {}) {
  const mensen = rijen(rek.deelnemers), stoelen = mensen.filter((d) => naam.noemt(d.handle) || d.account === handle);
  const zijn = new Set(stoelen.map((d) => d.nr)), rest = mensen.filter((d) => !stoelen.includes(d));
  const samengevoegd = rijen(rek.samengevoegdUit).length > 0, vanAnder = new Set([...rest.map((d) => d.handle), ...anderen]);
  const gerechten = rijen(rek.regels).filter((g) => {
    if (g.door === handle || vanAnder.has(g.door)) return g.door === handle;
    if (samengevoegd) return opNaam;
    return zijn.has(g.gastNr) || (opNaam && !rest.some((d) => d.nr === g.gastNr));
  });
  for (const d of stoelen) {
    d.handle = 'Gast ' + d.nr;
    if ('hash' in d) Object.assign(d, { account: null, leeftijd: null, leeftijdGeverifieerd: false, hash: null });
  }
  for (const g of gerechten) {
    const komtNog = loopt(rek) && g.stand !== 'uitgegeven';
    g.notitie = null;
    g.allergie = g.allergie && komtNog ? OP_VERZOEK : null;
    if (g.door === handle) g.door = 'gast';
    // de uitleg kan de allergie letterlijk herhalen (routes/supplier/horeca/rahul-doen.js)
    if ('doorHandle' in g) Object.assign(g, { doorHandle: 'Gast ' + g.gastNr, bevestigingUitleg: null });
    else if (/^allergie/.test(g.bevestigingCode || '') || /allergie/i.test(g.bevestigingUitleg || '')) Object.assign(g, g.bevestiging === 'wacht'
      ? { bevestigingCode: 'bevestiging', bevestigingUitleg: NAVRAGEN } : { bevestigingCode: null, bevestigingUitleg: null });
  }
  return { zaten: stoelen.length, regels: gerechten.map((g) => g.id) };
}

/* Een afgesplitst deel houdt van de rekening alleen haar naam over ("Zeearend 08A4 · deel 2"),
   dus ook daaraan is te zien dat zij van hem was. */
const opZijnNaam = (r, naam) => naam.noemt(r.gastId) || naam.noemt(r.naam);

function uitRekening(r, wie, alle) {
  const { handle, naam } = wie, opNaam = opZijnNaam(r, naam);
  const erbij = new Set(rijen(r.samengevoegdUit).map((x) => x.id));
  const anderen = alle.filter((x) => erbij.has(x.id)).flatMap((x) => rijen(x.deelnemers).map((d) => d.handle)).filter((h) => !naam.noemt(h));
  const { zaten, regels } = gastEruit(r, wie, { opNaam, anderen });
  // zijn naam in wat een ander of de zaak opschreef; de rest van die zin is niet van hem
  for (const x of [...rijen(r.regels), ...rijen(r.kortingen), ...rijen(r.afgewezen)])
    for (const veld of ['notitie', 'reden']) if (naam.noemt(x[veld])) x[veld] = naam.zonder(x[veld], WEG);
  if (!zaten && !regels.length && !opNaam) return null;
  if (r.door === handle) r.door = 'gast';
  for (const b of rijen(r.betalingen)) if (b.door === handle) b.door = 'gast';
  for (const a of rijen(r.audit)) if (a.actor === handle)
    Object.assign(a, { actor: 'gast', apparaat: null, reden: /^allergie/.test(a.reden || '') ? null : a.reden });
  if (!opNaam) return regels;
  if (r.naam) r.naam = naam.noemt(r.naam) ? naam.zonder(r.naam, WEG) : 'Gast';
  if (r.bezorg) {
    const komtNog = loopt(r) && !['geleverd', 'bezorgd'].includes(r.bezorg.stand);
    Object.assign(r.bezorg, { adres: komtNog ? OP_VERZOEK : null, postcode: null, lat: null, lng: null, opmerking: null });
  }
  if (r.afhaal) r.afhaal.opmerking = null;
  // wat de zaak hem schreef toen zij een gerecht afwees; aan tafel staat er niet bij wiens gerecht
  if (r.bezorg || r.afhaal) for (const x of rijen(r.afgewezen)) x.reden = null;
  return regels;
}

/* De actiebon van een allergiewijziging (kern/horeca/rahul-recht.js) herhaalt de allergie. Er
   komt OP_VERZOEK te staan en geen leeg veld: bevestigt een manager een bon die nog wacht, dan
   zou leeg betekenen "geen allergie". */
function uitActiebonnen(bonnen, regels) {
  for (const b of rijen(bonnen)) {
    if (!b.gegevens || !regels.has(b.gegevens.regelId)) continue;
    b.waarom = null;
    if (b.gegevens.allergie) b.gegevens.allergie = OP_VERZOEK;
  }
}

/* Bewaarde antwoorden (kern/gast/order.js, idempotentie) dragen een beeld van de rekening.
   Zijn eigen antwoord gaat weg; in dat van een tafelgenoot gaat alleen hij eruit, want zonder
   dat antwoord zou een tweede tik van die ander een tweede bestelling worden. */
function uitAntwoorden(idem, wie) {
  for (const k of Object.keys(idem || {})) {
    const beeld = idem[k] && idem[k].uit && idem[k].uit.rekening;
    if (!beeld) continue;
    if (beeld.ik && wie.naam.noemt(beeld.ik.handle)) delete idem[k];
    else gastEruit(beeld, wie);
  }
}

/* De rekening onthoudt zelf ook haar gastopdrachten (./gastherhaling.js), met hetzelfde beeld.
   Zijn eigen voltooide opdracht gaat weg: hij herhaalt haar niet meer. Een opdracht waarvan niet
   vaststaat of zij landde, blijft zonder hem staan, want zij houdt de rekening bij de bediening. */
function uitHerhaling(herhaling, wie) {
  const intenties = (herhaling && herhaling.intenties) || {};
  for (const k of Object.keys(intenties)) {
    const i = intenties[k];
    if (!i) continue;
    if (i.context && wie.naam.noemt(i.context.actor)) {
      if (i.stand === 'voltooid') delete intenties[k];
      else Object.assign(i, { context: { ...i.context, actor: 'gast', sessie: null, idem: null }, inhoudHash: null, uit: null });
    } else if (i.uit && i.uit.rekening) gastEruit(i.uit.rekening, wie);
  }
}

function uitGasten(gasten, naam) {
  let weg = 0;
  for (const k of Object.keys(gasten || {})) {
    const g = gasten[k];
    if (naam.noemt(k) || (g && naam.noemt(g.naam))) { delete gasten[k]; weg++; continue; }
    if (!g) continue;
    for (const veld of ['allergie', 'voorkeur']) if (naam.noemt(g[veld])) g[veld] = naam.zonder(g[veld], WEG);
    for (const n of rijen(g.notities)) if (naam.noemt(n.tekst)) n.tekst = naam.zonder(n.tekst, WEG);
  }
  return weg;
}

// `lopend`: een lijst van de aanroeper, waar bij komt wat de zaak nog moet navragen
module.exports = (eigen) => function vergeetGast(codenaam, lopend = []) {
  const uit = { rekeningen: 0, gasten: 0, vragen: 0 };
  const wie = { handle: codenaam, naam: heelnaam(codenaam) }, { naam } = wie;
  for (const [code, doos] of codenaam ? Object.entries(eigen.kijk('horeca')) : []) {
    if (!doos) continue;
    const alle = rijen(doos.rekeningen), opNaam = new Set(alle.filter((r) => opZijnNaam(r, naam)).map((r) => r.id)), regels = new Set();
    for (const v of rijen(doos.verzoeken)) {
      if (v.door === codenaam || opNaam.has(v.rekeningId)) { Object.assign(v, { tekst: null, door: 'Gast' }); uit.vragen++; }
      else if (naam.noemt(v.tekst)) v.tekst = naam.zonder(v.tekst, WEG);
    }
    for (const r of alle) {
      uitHerhaling(r.gastherhaling, wie);
      const vraag = navraag(code, r, loopt(r)), zijn = uitRekening(r, wie, alle);
      if (zijn) lopend.push(...vraag());
      if (zijn) { uit.rekeningen++; for (const id of zijn) regels.add(id); }
    }
    uitActiebonnen(doos.rahulBonnen, regels);
    uitAntwoorden(doos.idem, wie);
    uit.gasten += uitGasten(doos.gasten, naam);
  }
  return uit;
};
