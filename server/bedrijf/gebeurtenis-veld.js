/* RTG Werk OS: DE GEWONE WEG naar de gebeurtenislaag.

   ./gebeurtenis.js is de deur met zijn eisen (actor verplicht, reden waar
   "waarom" de vraag is). Dit is het gemak erbovenop: velden zetten EN de
   gebeurtenis vastleggen in EEN aanroep, zodat een schrijver die twee niet uit
   elkaar kan laten lopen.

   ATOMAIR IN DE ZIN DIE HIER TELT. Is er een reden nodig en ontbreekt die, dan
   wordt er NIETS gezet -- ook het veld niet. Zou het veld wel veranderen en
   alleen de gebeurtenis worden geweigerd, dan staat het object in precies de
   toestand die deze hele laag onmogelijk moet maken: gewijzigd zonder
   geschiedenis. Daarom loopt werkVeld() eerst ALLE wijzigingen langs de poort
   voordat hij er een schrijft.

   Afgesplitst omdat gebeurtenis.js over de 10 kB ging; de naad is echt. */
'use strict';

const kern = require('./gebeurtenis');

/* ---- GING ER IETS BUITENOM? ----

   Naast het log staat per gevolgd veld de laatst bekende stand. Staat er op het object
   iets anders, dan is dit de regel die dat vertelt: de oude waarde weten wij, het moment
   en de naam niet, en die worden dus niet ingevuld. Is er geen stand bekend, dan valt er
   niets te vergelijken en is het antwoord null.

   Deze functie SCHRIJFT NIETS, zodat een lezer haar ook kan gebruiken
   (./gebeurtenis-lezen.js). Opschrijven doet de eerstvolgende schrijver, hieronder.

   Het VOLGNUMMER staat bij de stand en niet in het log: twee lezers van dezelfde
   wijziging zien hetzelfde id, en de volgende wijziging van dit veld krijgt een ander. */
const teller = s => s + ' #';
function buitenom(w, objectType, objectId, veld, huidig) {
  const st = (w && w.gebeurtenisStand) || {}, s = kern.standSleutel(objectType, objectId, veld);
  if (huidig === undefined || !Object.hasOwn(st, s) || st[s] === huidig) return null;
  return { id: 'geb_ong_' + [objectType, objectId, veld, (Number(st[teller(s)]) || 0) + 1].join('_'),
    objectType, objectId, eventType: objectType + '.' + veld,
    van: { [veld]: st[s] }, naar: { [veld]: huidig },
    actor: null, reden: null, bron: null, occurredAt: null,
    ongemeten: true, defect: kern.FAMILIES.includes(objectType) };
}

/* ---- DE GEWONE WEG: velden zetten EN vastleggen ----

   `velden` is een object {veld: nieuweWaarde}. Per gewijzigd veld komt er een
   gebeurtenis met eventType `<objectType>.<veld>`; velden die niet veranderen
   leveren niets op (anders loopt het log vol ruis en wordt "er is iets
   veranderd" betekenisloos).

   ATOMAIR IN DE ZIN DIE HIER TELT: is er een reden nodig en ontbreekt die, of
   staat er geen naam bij, dan wordt er NIETS gezet. Anders zou het object al
   veranderd zijn terwijl de geschiedenis wordt geweigerd -- en dat is de toestand
   die deze hele laag onmogelijk moet maken.

   Stond er al iets anders dan de laatst bekende stand, dan komt die regel eerst
   in het log te staan en daarna pas deze wijziging. */
function werkVeld(w, objectType, rij, velden, ctx) {
  const c = ctx || {};
  if (!rij || !rij.id) return { status: 500, error: 'Een mutatie zonder object bestaat niet.' };

  const wijzigingen = [], gezien = [];
  for (const [veld, waarde] of Object.entries(velden || {})) {
    const oud = kern.plat(rij[veld]);
    const nieuw = kern.plat(waarde);
    if (nieuw === undefined) continue;          // niet gevolgd type
    gezien.push({ veld, nieuw, gemist: buitenom(w, objectType, rij.id, veld, oud) });
    if (oud !== nieuw) wijzigingen.push({ veld, oud, nieuw, waarde });
  }

  // eerst de poort: alles of niets
  if (wijzigingen.length && !String(c.actor || '').trim())
    return { status: 400, error: 'Een wijziging hoort op een naam te staan.' };
  for (const wz of wijzigingen) {
    const et = objectType + '.' + wz.veld;
    if (kern.REDEN_VERPLICHT.has(et) && !String(c.reden || '').trim()) {
      return { status: 400, error: 'Waarom gebeurt dit?',
        uitleg: 'Een wijziging van ' + wz.veld + ' op een ' + objectType + ' hoort een reden te dragen.' };
    }
  }

  // Verandert er niets en is er niets gemist, dan valt er ook niets op te schrijven.
  if (!wijzigingen.length && !gezien.some(x => x.gemist)) return { ok: true, gebeurtenissen: [], gewijzigd: 0 };

  for (const { veld, nieuw, gemist } of gezien) {
    const st = kern.stand(w), s = kern.standSleutel(objectType, rij.id, veld);
    if (gemist) { kern.schrijf(w, gemist); st[teller(s)] = (Number(st[teller(s)]) || 0) + 1; }
    st[s] = nieuw;
  }
  const uit = [];
  for (const wz of wijzigingen) {
    rij[wz.veld] = wz.waarde;
    const r = kern.werkMutatie(w, { objectType, objectId: rij.id,
      eventType: objectType + '.' + wz.veld,
      van: { [wz.veld]: wz.oud }, naar: { [wz.veld]: wz.nieuw },
      actor: c.actor, reden: c.reden, bron: c.bron,
      samen: wijzigingen.length > 1 && (uit.length ? uit[0].id : true) });
    if (!r.ok) return r;
    uit.push(r.gebeurtenis);
  }
  return { ok: true, gebeurtenissen: uit, gewijzigd: uit.length };
}

/* Een gebeurtenis die GEEN veldwijziging is: aangemaakt, gesloten, gekoppeld,
   iemand toegevoegd. Die dragen het verhaal dat een veld-diff niet vertelt --
   "contract C-882 gekoppeld" staat in geen enkel veld van het project. */
function werkFeit(w, objectType, objectId, verb, ctx, gegevens) {
  const c = ctx || {};
  return kern.werkMutatie(w, { objectType, objectId, eventType: objectType + '.' + verb,
    naar: gegevens || null, actor: c.actor, reden: c.reden, bron: c.bron });
}

/* De beginstand van een nieuw object vastleggen, zodat het vangnet weet wat er
   stond en elke wijziging buitenom herkent. Geen gebeurtenis per veld: het object
   is ONTSTAAN, en dat is er een (werkOntstaan hieronder). */
function werkBeginstand(w, objectType, rij, velden) {
  for (const veld of velden || []) {
    const v = kern.plat(rij[veld]);
    if (v !== undefined) kern.stand(w)[kern.standSleutel(objectType, rij.id, veld)] = v;
  }
}

/* EEN NIEUW OBJECT: dat het ontstond, met de velden waarmee het begon, en hun beginstand.
   In een aanroep, want alleen samen maken zij dat een toestand van toen te bewijzen is
   (toestandOp in ./gebeurtenis-lezen.js). */
function werkOntstaan(w, objectType, rij, velden, ctx) {
  werkBeginstand(w, objectType, rij, velden);
  const naar = {};
  for (const k of ['naam', 'titel', ...velden]) if (rij[k] != null) naar[k] = rij[k];
  return werkFeit(w, objectType, rij.id, 'aangemaakt', ctx, naar);
}

module.exports = { werkVeld, werkFeit, werkBeginstand, werkOntstaan, buitenom };
