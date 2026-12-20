'use strict';

/* De afspraak is van de samenwerking. Elke wijziging vraagt nieuwe instemming
   van iedere deelnemer; een hash is versie-identiteit, geen handtekening.
   `bevestig` telt alleen als eigen veld van de invoer: een `bevestig: true`
   die ERBIJ hangt aan Object.prototype, als gewoon veld of als accessor die
   alleen een waarde teruggeeft, is geen instemming. */
module.exports = ({ scho, nu, fout, leden, hash }) => {
  function afspraak(sw, s, d) {
    const u = sw.uitvoering;
    if (u.factuurId) return fout('Deze versie is gefactureerd; wijzig een financiële afspraak niet achteraf.');
    if (u.team.some(x => x.status === 'uitgenodigd')) return fout('Laat eerst alle uitnodigingen beantwoorden.');
    const partijen = leden(sw);
    const tekst = scho(d.afspraak, 4000), doel = scho(d.doel, 500);
    const uitvoerder = String(d.uitvoerder || ''), beoordelaar = String(d.beoordelaar || '');
    if (!tekst || !doel || !partijen.includes(uitvoerder) || !partijen.includes(beoordelaar) || uitvoerder === beoordelaar)
      return fout('Geef doel, afspraak en twee verschillende deelnemende partijen voor uitvoering en beoordeling.', 400);
    if (!Number.isSafeInteger(d.bedragCenten) || d.bedragCenten < 0 || d.bedragCenten > 100000000)
      return fout('Geef de afgesproken vergoeding in hele centen (0 voor onbetaald).', 400);
    const gebruik = [...new Set(Array.isArray(d.gebruik) ? d.gebruik : [])];
    if (!gebruik.length || gebruik.some(x => !['prive', 'portfolio', 'publicatie', 'commercieel', 'bewerking'].includes(x)))
      return fout('Kies het toegestane gebruik. Modeltraining is geen standaard gebruiksrecht.', 400);
    const kanalen = scho(d.kanalen, 500), gebied = scho(d.gebied, 200);
    if (!kanalen || !gebied) return fout('Leg kanalen en gebied uitdrukkelijk vast.', 400);
    let tot = null;
    if (d.tot) {
      const tijd = new Date(d.tot);
      if (!Number.isFinite(tijd.getTime()) || tijd.toISOString() <= nu()) return fout('De einddatum moet geldig en toekomstig zijn.', 400);
      tot = tijd.toISOString();
    }
    const inhoud = { nummer: u.versies.length + 1, doel, afspraak: tekst, uitvoerder, beoordelaar,
      bedragCenten: d.bedragCenten, valuta: 'EUR', gebruik, kanalen, gebied, tot,
      exclusiviteit: scho(d.exclusiviteit, 500) || 'Geen exclusiviteit overeengekomen.',
      credits: scho(d.credits, 1000), bronverklaring: scho(d.bronverklaring, 1500) };
    if (!inhoud.credits || !inhoud.bronverklaring) return fout('Leg credits en de verklaring over bronmateriaal vast.', 400);
    if (u.versies.length >= 50) return fout('Tot vijftig afspraakversies; historie wordt niet overschreven.');
    u.versies.push({ ...inhoud, hash: hash(inhoud), voorgesteldDoor: s.code, at: nu(), akkoorden: [] });
    return { ok: true };
  }
  function aanvaardAfspraak(sw, s, d) {
    const u = sw.uitvoering, v = u.versies.at(-1);
    if (!v || d.versie !== v.nummer || d.hash !== v.hash) return fout('Aanvaard de huidige versie en haar inhoud.');
    if (u.intrekkingen.some(x => x.versie === v.nummer) || (v.tot && v.tot <= nu())) return fout('Deze uitvoering is geblokkeerd of verlopen.');
    if (!Object.hasOwn(d, 'bevestig') || d.bevestig !== true) return fout('Bevestig de afspraak en uw verklaring over de benodigde rechten.', 400);
    if (!v.akkoorden.some(a => a.code === s.code)) v.akkoorden.push({ code: s.code, at: nu(), hash: v.hash,
      bron: 'deelnemer-verklaart', zegtNiet: 'Geen juridische toets of onafhankelijke controle van bronrechten.' });
    return { ok: true };
  }
  function intrekken(sw, s, d) {
    const u = sw.uitvoering, v = u.versies.at(-1), reden = scho(d.reden, 500);
    if (!v || d.versie !== v.nummer) return fout('Kies de huidige afspraakversie.');
    if (!reden) return fout('Geef een reden voor blokkeren of betwisten.', 400);
    if (!u.intrekkingen.some(x => x.versie === v.nummer && x.code === s.code))
      u.intrekkingen.push({ versie: v.nummer, code: s.code, reden, at: nu() });
    return { ok: true };
  }
  return { afspraak, akkoord: aanvaardAfspraak, intrekken };
};
