'use strict';

/* Leveringen en gebruiksverklaringen horen bij een concrete afspraakversie.
   De factuur blijft in facturatie. Hier geen tweede saldo, betaalstatus of
   providerbewijs: de huidige bron wordt bij elke lezing opnieuw geraadpleegd.
   `bevestig` telt alleen als eigen veld van de invoer (zegtJa): een
   `bevestig: true` die ERBIJ hangt aan Object.prototype, als gewoon veld of
   als accessor die alleen een waarde teruggeeft, meldt geen plaatsing en
   maakt geen factuur. */
module.exports = ({ scho, nu, fout, leden, facturatie, findSupplier }) => {
  const facturen = () => typeof facturatie === 'function' ? facturatie() : facturatie;
  const zegtJa = d => Object.hasOwn(d, 'bevestig') && d.bevestig === true;
  function geldig(sw) {
    const u = sw.uitvoering, v = u.versies.at(-1);
    if (!v || !leden(sw).every(p => v.akkoorden.some(a => a.code === p))) return fout('Iedere deelnemer moet deze afspraakversie aanvaarden.');
    if (u.intrekkingen.some(i => i.versie === v.nummer)) return fout('Deze uitvoering is geblokkeerd.');
    if (v.tot && v.tot <= nu()) return fout('De afgesproken gebruiksperiode is verlopen.');
    return { v, u };
  }
  function laatsteOplevering(u, v) { return u.leveringen.filter(l => l.versie === v.nummer).at(-1); }
  function veiligAdres(raw) {
    const s = String(raw || '').trim();
    if (!s || s.length > 1000) return null;
    try { const u = new URL(s); return u.protocol === 'https:' && !u.username && !u.password ? u.href : null; }
    catch { return null; }
  }
  function opleveren(sw, s, d) {
    const r = geldig(sw); if (r.error) return r;
    const { u, v } = r;
    if (v.uitvoerder !== s.code) return fout('Alleen de afgesproken uitvoerder levert op.', 403);
    if (d.versie !== v.nummer) return fout('Deze oplevering hoort bij een andere afspraakversie.');
    const beschrijving = scho(d.beschrijving, 1000), bron = veiligAdres(d.bron);
    if (!beschrijving || !bron) return fout('Geef een beschrijving en een HTTPS-verwijzing naar het opgeleverde werk.', 400);
    const vorige = laatsteOplevering(u, v);
    if (vorige && !vorige.besluit) return fout('Laat eerst de huidige oplevering beoordelen.');
    if (vorige?.besluit?.actie === 'aanvaarden') return fout('Deze versie is al opgeleverd. Maak voor nieuw werk een nieuwe afspraak.');
    if (u.leveringen.length >= 100) return fout('Het dossier heeft de oplevergrens bereikt.');
    u.leveringen.push({ nr: u.leveringen.length + 1, versie: v.nummer, door: s.code,
      beschrijving, bron, at: nu(), herkomst: 'uitvoerder-verklaart', besluit: null });
    return { ok: true };
  }
  function beoordelen(sw, s, d) {
    const r = geldig(sw); if (r.error) return r;
    const { u, v } = r, l = laatsteOplevering(u, v);
    if (v.beoordelaar !== s.code) return fout('Alleen de afgesproken beoordelaar beslist over de oplevering.', 403);
    if (!l || d.levering !== l.nr || d.versie !== v.nummer) return fout('Beoordeel de huidige oplevering van deze afspraakversie.');
    if (!['aanvaarden', 'herzien'].includes(d.keuze)) return fout('Kies aanvaarden of herzien.', 400);
    if (l.besluit) return fout('Deze oplevering is al beoordeeld.');
    const toelichting = scho(d.toelichting, 1000);
    if (!toelichting) return fout('Leg de beoordeling uit.', 400);
    l.besluit = { actie: d.keuze, door: s.code, toelichting, at: nu() };
    return { ok: true };
  }
  function publicatie(sw, s, d) {
    const r = geldig(sw); if (r.error) return r;
    const { u, v } = r, l = laatsteOplevering(u, v);
    if (l?.besluit?.actie !== 'aanvaarden') return fout('Aanvaard eerst de oplevering.');
    if (d.versie !== v.nummer || d.levering !== l.nr) return fout('Kies de actuele aanvaarde oplevering.');
    if (!v.gebruik.includes(d.gebruik)) return fout('Dit gebruik staat niet in de afspraak.', 403);
    const bron = veiligAdres(d.bron), kanaal = scho(d.kanaal, 100);
    if (!bron || !kanaal || !zegtJa(d)) return fout('Bevestig de externe plaatsing met kanaal en HTTPS-verwijzing.', 400);
    if (u.publicaties.length >= 100) return fout('De publicatiegrens is bereikt.');
    // Een mens meldt wat hij geplaatst heeft. Dit verstuurt of verifieert niets.
    if (!u.publicaties.some(p => p.versie === v.nummer && p.bron === bron && p.door === s.code))
      u.publicaties.push({ versie: v.nummer, levering: l.nr, bron, kanaal, gebruik: d.gebruik,
        door: s.code, at: nu(), herkomst: 'deelnemer-verklaart',
        zegtNiet: 'RTG heeft deze plaatsing, bereik, kanaalvoorwaarden of bronrechten niet onafhankelijk gecontroleerd.' });
    return { ok: true };
  }
  function financieel(sw) {
    const u = sw.uitvoering, v = u?.versies.at(-1);
    if (!v) return { status: 'onbekend', reden: 'Nog geen afspraak.' };
    if (v.bedragCenten === 0) return { status: 'niet-van-toepassing', reden: 'Deze afspraak heeft geen vergoeding.' };
    if (!u.factuurId) return { status: 'niet-gekoppeld', reden: 'Koppel een bestaande factuur uit RTG Facturen. Er is hier geen geld verplaatst.' };
    const f = facturen()?.vind(u.factuurId);
    if (!f || f.verkoper.code !== v.uitvoerder || f.koper.supplierCode !== v.beoordelaar || Math.round(f.totaal * 100) !== v.bedragCenten)
      return { status: 'onbekend', reden: 'De factuur ontbreekt of past niet meer bij de afspraak.' };
    return { status: f.betaald ? 'ontvangst-verklaard' : 'openstaand', factuurId: f.id, nummer: f.nummer,
      bedragCenten: Math.round(f.totaal * 100), herkomst: 'facturatie',
      zegtNiet: 'De afboekstand komt uit RTG Facturen; dit is geen bankbevestiging of automatische royalty-uitbetaling.' };
  }
  function gekoppeldeFactuur(sw, s, d) {
    const r = geldig(sw); if (r.error) return r;
    const { u, v } = r;
    if (s.code !== v.uitvoerder) return fout('Alleen de uitvoerder koppelt zijn eigen factuur.', 403);
    if (laatsteOplevering(u, v)?.besluit?.actie !== 'aanvaarden') return fout('Laat eerst de oplevering aanvaarden.');
    if (!facturen()) return fout('Facturatie is niet beschikbaar.', 503);
    if (u.factuurId && u.factuurId !== d.factuurId) return fout('Deze afspraak heeft al een factuur; herstel hoort in Facturen.');
    const f = facturen().vind(String(d.factuurId || ''));
    if (!f || f.verkoper.code !== s.code || f.koper.supplierCode !== v.beoordelaar)
      return fout('Geen factuur van deze uitvoerder aan deze beoordelaar gevonden.', 404);
    if (Math.round(f.totaal * 100) !== v.bedragCenten || v.bedragCenten <= 0) return fout('Het factuurbedrag wijkt af van de afspraak.');
    if (f.ref !== sw.id + ':v' + v.nummer) return fout('De factuurreferentie moet ' + sw.id + ':v' + v.nummer + ' zijn.');
    u.factuurId = f.id;
    return { ok: true };
  }
  function factureren(sw, s, d) {
    const r = geldig(sw); if (r.error) return r;
    const { u, v } = r;
    if (s.code !== v.uitvoerder) return fout('Alleen de uitvoerder maakt de factuur.', 403);
    if (!zegtJa(d) || d.versie !== v.nummer) return fout('Bevestig het factureren van deze afspraakversie.', 400);
    if (laatsteOplevering(u, v)?.besluit?.actie !== 'aanvaarden') return fout('Laat eerst de oplevering aanvaarden.');
    if (u.factuurId) return { ok: true };
    if (!v.bedragCenten) return fout('Deze afspraak heeft geen vergoeding.');
    const motor = facturen(), koper = findSupplier(v.beoordelaar);
    if (!motor?.boekInBundel || !koper) return fout('De facturatieroute is niet beschikbaar.', 503);
    const b = motor.boekInBundel({ soort: 'dienst', verkoperCode: s.code, verkoperNaam: s.name,
      koper: { supplierCode: koper.code, naam: koper.name }, totaal: v.bedragCenten / 100,
      omschrijving: v.doel, ref: sw.id + ':v' + v.nummer, methode: 'factuur', betaald: false });
    if (b.uit?.error || !b.uit?.factuur?.id) return fout(b.uit?.error || 'De factuur is niet gemaakt.', 503);
    u.factuurId = b.uit.factuur.id;
    return { ok: true, naCommit: b.seinen };
  }
  return { opleveren, beoordelen, publicatie, factuur: gekoppeldeFactuur, factureren, financieel };
};
