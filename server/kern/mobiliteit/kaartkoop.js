/* De koopbron vóór Pay, het vervoerbewijs na Pay. De tijdelijke koopbron
   bewaart de afgesproken voorwaarden; Pay blijft de enige betaaladministratie.
   Eén bestaande collectietransactie reserveert en voltooit de aankoop. */
'use strict';
const { bevestigdeBoeking } = require('./betaalbewijs');
const CONTRACT = { mobKaartAankopen: 'kaart', mobKaartjes: 'lijst' };
const kopie = x => JSON.parse(JSON.stringify(x));
const conflict = () => ({ status: 409, error: 'Deze herhaalsleutel hoort bij een andere aankoop.' });
const onzeker = () => ({ status: 503, error: 'De aankoop is nog niet bevestigd. Hervat dezelfde aankoop.' });
// Een gestaakte aankoop (./kaartherstel) krijgt geen kaartje meer; haar geld gaat terug.
const gestaakt = () => ({ status: 409, error: 'Deze aankoop ging niet door. Begin een nieuwe aankoop.' });
const geweigerd = r => r?.error && r.ok !== true && !r.boeking;
const afwezig = r => r?.status === 404 && r.code === 'PAY_BOEKING_ONBEKEND' && r.onbekend === true && geweigerd(r);
const halte = h => h ? h.id : null;
const afwijzing = require('../../db/collectie-afwijzing');
const WEIGERING = Symbol('koopweigering');

module.exports = ({ bewerkCollectie, pay }) => async (invoer, magBetalen) => {
  // Losse waarden vóór iedere await, ook wanneer de aanroeper later wijzigt.
  const nieuw = { versie: 1, ...kopie(invoer) }, { kaart, beweging, vanaf } = nieuw;
  const past = k => k && ['key', 'vervoerder', 'lijnId', 'product'].every(v => k[v] === kaart[v]) &&
    halte(k.van) === halte(kaart.van) && halte(k.naar) === halte(kaart.naar) && (!vanaf || k.geldigVan === vanaf);
  const koopGeldig = a => a && a.versie === 1 && a.kaart?.id === kaart.id && a.kaart.codenaam === kaart.codenaam &&
    Number.isSafeInteger(a.kaart.prijs) && a.kaart.prijs > 0 &&
    ['geldigVan', 'geldigTot'].every(v => typeof a.kaart[v] === 'string' &&
      Number.isFinite(Date.parse(a.kaart[v])) && new Date(a.kaart[v]).toISOString() === a.kaart[v]) &&
    a.kaart.geldigTot > a.kaart.geldigVan && a.beweging?.van === beweging.van &&
    a.beweging.naar === 'partner:' + a.kaart.vervoerder && a.beweging.centen === a.kaart.prijs &&
    a.beweging.ref === kaart.id && a.beweging.soort === 'ovkaart' &&
    a.beweging.economischeSleutel === beweging.economischeSleutel && a.laadIdem === nieuw.laadIdem;
  const lees = data => {
    const k = data.mobKaartjes.find(k => k.id === kaart.id);
    if (k) return past(k) ? { ok: true, herhaald: true, kaart: kopie(k) } : conflict();
    if (!Object.hasOwn(data.mobKaartAankopen, kaart.id)) return null;
    const a = data.mobKaartAankopen[kaart.id];
    if (a?.gestaakt === true) return gestaakt();
    if (!a || a.vergeten || a.versie !== 1) return onzeker();
    if (!past(a.kaart)) return conflict();
    return koopGeldig(a) ? { aankoop: kopie(a) } : onzeker();
  };
  const transactie = async (werk, duurzaam = false) => {
    const r = await bewerkCollectie(CONTRACT, data => {
    const r = werk(data);
    // Een weigering is geen commit, ook niet van elders gewijzigde RAM-kaarten.
    if (r?.error) afwijzing.weiger(r);
    return r;
    }, { duurzaam });
    const weigering = afwijzing.uitkomst(r);
    if (weigering) throw { [WEIGERING]: weigering };
    return r;
  };
  try {
    let r = await transactie(lees), magNieuw = false;
    if (r?.error) return r;
    if (!r) {
      // Een oude betaling zonder koopbron bewijst nooit het oorspronkelijke
      // traject of tijdvak. Ook een onbereikbare lookup laat geen nieuwe koop toe.
      const oud = await pay.boekBekend(beweging);
      magNieuw = Boolean(afwezig(oud));
      if (!magNieuw) {
        // Een gelijktijdige koper kan de bron inmiddels hebben vastgelegd.
        r = await transactie(lees);
        if (!r) return onzeker();
        if (r.error) return r;
      }
    }
    r = await transactie(data => {
      const al = lees(data);
      if (al) return al;
      if (!magNieuw) return onzeker();
      data.mobKaartAankopen[kaart.id] = nieuw;
      return { aankoop: kopie(nieuw) };
    }, true);
    if (r.error || r.kaart) return r;
    const aankoop = r.aankoop, b = aankoop.beweging;
    const voorBetalen = () => transactie(data => {
      const al = lees(data);
      if (al?.error) return al;
      if (!al?.aankoop || JSON.stringify(al.aankoop) !== JSON.stringify(aankoop)) return onzeker();
      return typeof magBetalen === 'function' ? magBetalen(kopie(aankoop.kaart)) : onzeker();
    });
    // Een koopbron bewijst voorwaarden, geen toestemming voor een nieuwe
    // afschrijving. Betaald herstel blijft mogelijk als nieuwe betalingen uitstaan.
    let antwoord = await pay.boekBekend(b);
    if (!bevestigdeBoeking(antwoord, b)) {
      if (!afwezig(antwoord)) return onzeker();
      await voorBetalen();
      antwoord = await pay.boekAsync(b);
    }
    if (antwoord?.status === 402 && geweigerd(antwoord)) {
      const bekend = await pay.boekBekend(b);
      if (bevestigdeBoeking(bekend, b)) antwoord = bekend;
      else {
        if (!afwezig(bekend)) return onzeker();
        await voorBetalen();
        const tekort = b.centen - pay.saldoVan(b.van);
        if (tekort > 0) {
          const l = await pay.laadOp({ codenaam: aankoop.kaart.codenaam,
            centen: Math.max(tekort, 1000), idem: aankoop.laadIdem || undefined });
          if (geweigerd(l)) return { status: l.status || 402, error: l.error };
          if (l?.ok !== true || l.error) return onzeker();
        }
        await voorBetalen();
        antwoord = await pay.boekAsync(b);
      }
    }
    if (geweigerd(antwoord)) return { status: antwoord.status || 400, error: antwoord.error };
    const bewijs = bevestigdeBoeking(antwoord, b);
    if (!bewijs) return onzeker();
    return await transactie(data => {
      const al = lees(data);
      // Er is betaald: "ging niet door" zou hier zeggen dat er niets is gebeurd.
      if (data.mobKaartAankopen[kaart.id]?.gestaakt === true) return onzeker();
      if (al?.error || al?.kaart) return al;
      // Intrekking, vergeten of beschadiging tijdens Pay is geen toestemming
      // om vanuit een oude proceskopie de koop opnieuw aan te maken.
      if (!al?.aankoop || JSON.stringify(al.aankoop) !== JSON.stringify(aankoop)) return onzeker();
      const k = { ...aankoop.kaart, boekingRef: bewijs.id, betaaldAt: bewijs.at };
      data.mobKaartjes.push(k);
      delete data.mobKaartAankopen[kaart.id];
      return { ok: true, kaart: kopie(k) };
    }, true);
  } catch (e) { return e?.[WEIGERING] || onzeker(); }
};
