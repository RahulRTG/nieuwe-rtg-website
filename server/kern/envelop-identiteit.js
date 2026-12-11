/* De privacygrens en gesloten rolvorm van een eventidentiteit. Deze
   validatie kent geen transport, verzoekcontext of domeinbevoegdheid. */
'use strict';
/* Een contactgegeven verkleed als actor. `@` vangt het e-mailadres, de lange
   cijferreeks een telefoonnummer of een BSN. Bewust geen naamdetectie: een
   codenaam mag "Reiziger Zeven" heten, en een zeef die daarop aanslaat wordt
   binnen een week uitgezet. */
const CONTACTGEGEVEN = /@|\+?\d[\d\s.-]{7,}/;

/* De actor nakijken. Gooit, want een echte naam op de bus is geen randgeval dat
   je afrondt maar een fout die in een toets hoort te zakken. De bus vangt hem
   op en laat de gebeurtenis dan ZONDER actor door (met een waarschuwing), want
   een realtime-melding mag geen verzoek omgooien. */
function keurActor(actor) {
  if (actor == null) return null;
  if (typeof actor !== 'string') throw new TypeError('envelop: actor is een codenaam (tekst), geen ' + typeof actor);
  const a = actor.trim();
  if (!a) return null;
  if (a.length > 64) throw new Error('envelop: actor is te lang voor een codenaam (' + a.length + ')');
  if (CONTACTGEGEVEN.test(a)) throw new Error('envelop: actor lijkt een contactgegeven; op de bus hoort een codenaam');
  return a;
}

/* DE HOEDANIGHEID. `onbekend` is een uitslag (zie hierboven) en geen gat. De naam
   is een woord uit een gesloten lijst (kern/vertegenwoordiging/ en de
   deursoorten); hier wordt alleen de VORM gekeurd, want deze laag kent geen
   domein. Alles behalve naam en grond valt er structureel af. */
const ONBEKEND = Object.freeze({ naam: 'onbekend', grond: null });
const NAAM = /^[a-z][a-z0-9-]{0,39}$/;
const GROND = /^(sessie|machtiging:[A-Za-z0-9_-]{1,64})$/;
function keurHoedanigheid(h) {
  if (h == null || (typeof h === 'object' && (h.naam == null || h.naam === 'onbekend'))) return ONBEKEND;
  if (typeof h !== 'object' || Array.isArray(h)) throw new TypeError('envelop: hoedanigheid is { naam, grond }, geen ' + typeof h);
  if (!NAAM.test(String(h.naam))) throw new Error('envelop: hoedanigheid is een naam uit een gesloten lijst, geen vrije tekst');
  const grond = h.grond == null ? null : String(h.grond);
  if (grond !== null && !GROND.test(grond)) throw new Error('envelop: de grond van een hoedanigheid is sessie of machtiging:<id>');
  return Object.freeze({ naam: String(h.naam), grond });
}

module.exports = { keurActor, keurHoedanigheid, ONBEKEND };
