/* De wachtrij per Podium-zone en het vastleggen van een menselijk besluit.
   Live gaan en kijken toetsen daarna opnieuw de bestaande toegangspoorten. */
'use strict';
const { besluitVast, besluitBericht } = require('../kanaalbesluit');
module.exports = ({ bronnen, stuurRond, lijsten, P, zones, codenaamVan, kanaalMet, nu, save, notify, schoon }) => {
  /* De wachtrij van het kantoor staat PER ZONE. Een 18+-aanmelding en een
     schoolstream horen niet in dezelfde rij: ze vragen een ander oordeel, van
     mogelijk een ander mens, met andere regels. Zonder zone komt alles, zoals
     het kantoor het altijd kreeg. */
  function officeLijst(zone) {
    lijsten();
    const rij = P.bak('podiumKanalen').filter(k => k.status === 'wacht' && (!zone || zones.zoneVan(k) === zone));
    const meldingen = P.bak('podiumMeldingen').filter(m => !zone || m.zone === zone);
    return { zone: zone || null,
      wachtrijen: Object.keys(zones.ZONES).map(z => ({ zone: z, naam: zones.ZONES[z].naam,
        wacht: P.bak('podiumKanalen').filter(k => k.status === 'wacht' && zones.zoneVan(k) === z).length })),
      wacht: rij.map(k => ({ id: k.id, naam: k.naam, zone: zones.zoneVan(k), genre: k.genre, bio: k.bio,
        codenaam: codenaamVan(k.key), at: k.at })),
      meldingen: meldingen.slice(-50).reverse().map(({ dossier, ...m }) => m) };
  }
  function officeBeslis(kid, besluit, reden) {
    const k = kanaalMet(kid); if (!k) return { status: 404, error: 'Kanaal niet gevonden.' };
    const fout = besluitVast(k, { besluit, reden }, { schoon, nu }); if (fout) return fout;
    save();
    notify(k.key, { title: 'RTG Podium', body: besluitBericht(k, 'podium'), scope: 'podium', link: '/apps/podium.html?zone=' + zones.zoneVan(k) });
    return { status: 200, ok: true };
  }

  /* Voor de wachtrij van de Ledenbalie (../moderatie-media.js). Een kanaal weghalen is de stand die
     er al was: niet goedgekeurd, dus niet te zien en niet live. De zone staat erbij, want een
     18+-kanaal vraagt een ander oordeel dan een schoolstream. */
  bronnen.set('kanaal', { naam: 'RTG Podium', scherm: '/apps/podium.html', rijen: () => P.kijk('podiumMeldingen'), idVan: m => m.kanaalId,
    item: kid => { const k = P.kijk('podiumKanalen').find(x => x.id === kid);
      return k ? { key: k.key, codenaam: codenaamVan(k.key), tekst: k.naam, zone: (zones.ZONES[zones.zoneVan(k)] || {}).naam } : null; },
    haal(kid) {
      const k = kanaalMet(kid);
      if (k.live) stuurRond(k, { kind: 'einde', kanaalId: k.id });
      const weg = { kanaalId: k.id, was: k.status };
      Object.assign(k, { status: 'geweigerd', weggehaald: true, beslistAt: nu(), live: null, kijkers: {}, boom: {} });
      return weg;
    },
    zet({ kanaalId, was }) { const k = kanaalMet(kanaalId); if (!k) return false; k.status = was; k.beslistAt = nu(); delete k.weggehaald; return true; },
    wis() { /* het kanaal blijft van de maker; het staat alleen dicht */ } });

  return { officeLijst, officeBeslis };
};
