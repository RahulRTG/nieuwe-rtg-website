/* Vakwerk, deelbestand "agenda": de beschikbaarheid en de boekbare tijdvakken. De
   dienstverlener zet werkdagen en openingstijden (met losse geblokkeerde dagen); het
   lid boekt dan in een echt vrij tijdvak in plaats van een willekeurige tijd te typen.
   Vrije tijden houden rekening met de duur van de dienst en met wat al geboekt is.
   Krijgt de gedeelde ctx van kern/vakwerk/index.js. */
/* De klok is die van de ZAAK en niet die van de server. Stond dit op
   servertijd, dan liet een zaak op Ibiza tijdvakken vallen die daar nog niet
   voorbij waren, en bood ze tijdvakken aan die daar al waren geweest. De zone
   komt uit kern/tijdzone.js -- dezelfde functie die de Mall gebruikt, zodat het
   getal op de Mall-kaart en het getal in dit boekscherm niet uit elkaar kunnen
   lopen. */
const { nuBijZaak } = require('../tijdzone');

module.exports = (ctx) => {
  const { save, findSupplier, boekingenVanZaak, genreVan, datumVan, tijdVan,
    geldigeTijd, naarMin, naarTijd } = ctx;

  // Een vorm als 2027-02-30 is geen kalenderdatum. Niet afkappen of door
  // Date laten doorschuiven: dezelfde strikte invoer geldt bij tonen én vragen.
  const geldigeDatum = datum => {
    if (typeof datum !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(datum)) return false;
    const dag = new Date(datum + 'T12:00:00Z');
    return Number.isFinite(dag.getTime()) && dag.toISOString().slice(0, 10) === datum;
  };

  function urenVan(s) {
    const u = s.vakUren || {};
    return {
      // dagen[0..6] = zondag..zaterdag; standaard maandag t/m vrijdag
      dagen: Array.isArray(u.dagen) && u.dagen.length === 7 ? u.dagen.map(Boolean) : [false, true, true, true, true, true, false],
      van: geldigeTijd(u.van) ? u.van : '09:00',
      tot: geldigeTijd(u.tot) ? u.tot : '18:00',
      geblokkeerd: Array.isArray(u.geblokkeerd) ? u.geblokkeerd.filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(0, 366) : [],
      // team-capaciteit: zoveel vaklieden werken tegelijk, dus zoveel
      // boekingen mogen elkaar overlappen (1 = eenmanszaak)
      capaciteit: Math.min(20, Math.max(1, Math.round(Number(u.capaciteit)) || 1))
    };
  }
  function uren(code) {
    const s = findSupplier(code);
    if (!genreVan(s)) return { status: 403, error: 'Alleen voor dienstverlenende zaken.' };
    return { ok: true, uren: urenVan(s) };
  }
  function urenZet(code, data) {
    const s = findSupplier(code);
    if (!genreVan(s)) return { status: 403, error: 'Alleen voor dienstverlenende zaken.' };
    const nu = urenVan(s);
    const d = data || {};
    const dagen = Array.isArray(d.dagen) && d.dagen.length === 7 ? d.dagen.map(Boolean) : nu.dagen;
    const van = geldigeTijd(d.van) ? d.van : nu.van;
    const tot = geldigeTijd(d.tot) ? d.tot : nu.tot;
    if (naarMin(tot) <= naarMin(van)) return { status: 400, error: 'De sluitingstijd moet na de openingstijd liggen.' };
    let geblokkeerd = nu.geblokkeerd;
    if (d.blokkeer && /^\d{4}-\d{2}-\d{2}$/.test(d.blokkeer)) geblokkeerd = [...new Set([...geblokkeerd, d.blokkeer])];
    if (d.deblokkeer) geblokkeerd = geblokkeerd.filter(x => x !== d.deblokkeer);
    const capaciteit = d.capaciteit != null ? Math.min(20, Math.max(1, Math.round(Number(d.capaciteit)) || 1)) : nu.capaciteit;
    s.vakUren = { dagen, van, tot, geblokkeerd: geblokkeerd.slice(0, 366), capaciteit };
    save();
    return { ok: true, uren: urenVan(s) };
  }

  // de bezette tijdvakken (start-eindminuten) op een datum, uit de actieve boekingen
  function bezetOp(code, datum) {
    return (boekingenVanZaak(code) || [])
      .filter(b => (b.status === 'aangevraagd' || b.status === 'bevestigd') && datumVan(b) === datum && tijdVan(b))
      .map(b => { const start = naarMin(tijdVan(b)); return { start, eind: start + ((b.service && b.service.duurMin) || 60) }; });
  }
  function slots(code, serviceId, datum) {
    const s = findSupplier(code);
    if (!genreVan(s)) return { status: 403, error: 'Alleen voor dienstverlenende zaken.' };
    if (!geldigeDatum(datum)) return { status: 400, error: 'Kies een geldige datum.' };
    const dienst = (s.services || []).find(x => x.id === serviceId);
    if (!dienst) return { status: 404, error: 'Deze dienst bestaat niet (meer).' };
    const duur = dienst.duurMin || 60;
    const u = urenVan(s);
    // de weekdag van een kalenderdatum, zonder dat de server-zone hem verschuift
    const dag = new Date(datum + 'T12:00:00Z').getUTCDay();
    const hier = nuBijZaak(s);
    if (datum < hier.datum || !u.dagen[dag] || u.geblokkeerd.includes(datum)) return { ok: true, datum, duurMin: duur, tijden: [] };
    const open = naarMin(u.van), dicht = naarMin(u.tot);
    const bezet = bezetOp(code, datum);
    const stap = Math.max(30, Math.min(duur, 120));
    // "al voorbij" is voorbij BIJ DE ZAAK, niet op de server
    const nuMin = datum === hier.datum ? hier.minuten : -1;
    const tijden = [];
    for (let m = open; m + duur <= dicht; m += stap) {
      if (m <= nuMin) continue;
      // vol is pas vol als het hele team bezet is (capaciteit overlappende boekingen)
      if (bezet.filter(b => m < b.eind && (m + duur) > b.start).length >= u.capaciteit) continue;
      tijden.push(naarTijd(m));
    }
    return { ok: true, datum, duurMin: duur, tijden };
  }

  function controleerAanvraag(code, serviceId, datum, tijd) {
    const heeftDatum = datum != null && datum !== '', heeftTijd = tijd != null && tijd !== '';
    if (heeftDatum && !geldigeDatum(datum)) return { status: 400, code: 'datum-ongeldig', error: 'Kies een geldige datum.' };
    if (heeftTijd && (typeof tijd !== 'string' || !geldigeTijd(tijd) || !heeftDatum))
      return { status: 400, code: 'tijd-ongeldig', error: 'Kies een geldige datum en tijd.' };
    // agendatijd: een vrije klus zonder afgesproken uur blijft een aanvraag,
    // zonder claim op uurcapaciteit. Niet-lege ongeldige invoer komt hier niet.
    if (!heeftTijd) return { ok: true };
    const vrij = slots(code, serviceId, datum);
    if (vrij.error) return vrij;
    if (!vrij.tijden.includes(tijd)) return { status: 409, code: 'tijdvak-niet-vrij',
      error: 'Dit tijdvak is niet beschikbaar. Kies een vrij tijdvak.', datum, tijden: vrij.tijden };
    return { ok: true };
  }

  return { uren, urenZet, slots, controleerAanvraag };
};
