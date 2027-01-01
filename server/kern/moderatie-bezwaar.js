/* HET ER NIET MEE EENS ZIJN. Haalt een medewerker iets van een lid weg, dan mag het lid een
   keer bezwaar maken, en kijkt een ANDERE medewerker opnieuw. Hoort bij ./moderatie.js en
   geldt voor alles wat daar wordt weggehaald: De Salon, Pulse, Clips, Theater en Podium.

   Een dossier is wat er bij het besluit is vastgelegd (`d`), met twee wegen: `terug()` zet
   het weer neer, `definitief()` ruimt op. De termijn wordt gerekend bij het lezen; er loopt
   geen klok. Daarna kan het nog via een hulpvraag, en is het weggehaalde zelf gewist. */
'use strict';
const BEZWAAR_DAGEN = 183; // zes maanden; de kortste termijn voor een interne klacht in de digitaledienstenverordening, art. 20
const verlopen = (d, nu) => Date.parse(nu) - Date.parse(d.at) > BEZWAAR_DAGEN * 86400000;
const bezwaarLink = (scherm, soort, id) => scherm + '#bezwaar=' + soort + '.' + encodeURIComponent(id);

module.exports = ({ save, bericht, nu, kort, dossiers }) => {
  const mijn = (key, soort, id) => dossiers().filter(x => key && x.key === key && x.soort === String(soort) && String(x.id) === String(id))
    .reverse() // het laatste besluit telt, ook als er twee in hetzelfde ogenblik vielen
    .sort((a, b) => String(b.d.at).localeCompare(String(a.d.at)))[0] || null;
  const weg = { status: 404, error: 'Hierover ligt geen besluit bij ons.' };
  const loopt = x => x.d.bezwaar && !x.d.bezwaar.besluit;
  /* Ook een maatregel tegen het lid zelf (./moderatie-maatregel.js) staat hier: `terug()` trekt hem
     in. `dicht` = uitgevoerd en niet meer terug te draaien. Wie al besliste, beslist niet weer. */
  const kan = x => ['weghalen', 'maatregel'].includes(x.d.besluit) && !x.dicht && (x.blijvend || !verlopen(x.d, nu())); // wat geen einde heeft, houdt zijn bezwaar
  const beslisteAl = (x, door) => [x.d.door, x.d.tweede].includes(door) || x.key === door;

  function beeld(x) {
    const d = x.d, b = d.bezwaar;
    return { soort: x.soort, id: String(x.id), naam: x.naam, tekst: kort(x.tekst), at: d.at,
      reden: d.gedeeld ? d.reden : '', // voor 30 december 2026 schreef een medewerker die alleen voor het kantoor
      bezwaar: b ? { tekst: b.tekst, at: b.at } : null,
      uitkomst: b && b.besluit ? { teruggezet: b.besluit.besluit === 'terugzetten', reden: b.besluit.reden, at: b.besluit.at } : null,
      magBezwaar: !b && kan(x), ...(x.maatregel ? { maatregel: x.maatregel } : {}), ...(x.gezin ? { gezin: x.gezin } : {}) };
  }
  const stand = (key, { soort, id } = {}) => { const x = mijn(key, soort, id); return x ? { status: 200, ok: true, besluit: beeld(x) } : weg; };

  function maak(key, { soort, id, tekst } = {}) {
    const x = mijn(key, soort, id), t = String(tekst || '').replace(/[<>]/g, '').trim().slice(0, 1000);
    if (!x) return weg;
    if (x.d.bezwaar) return { status: 409, error: 'U heeft al bezwaar gemaakt.' };
    if (!kan(x)) return { status: 409, error: 'Bezwaar maken kan hier niet meer.' };
    if (t.length < 10) return { status: 400, error: 'Schrijf op waarom u het er niet mee eens bent (minstens tien tekens).' };
    x.d.bezwaar = { tekst: t, at: nu() };
    save();
    return { status: 200, ok: true, besluit: beeld(x) };
  }

  const open = (door) => dossiers().filter(loopt).map(x => ({ soort: x.soort, naam: x.naam, id: String(x.id), codenaam: x.codenaam || null,
    tekst: kort(x.tekst), melders: 0, redenen: [], verborgen: true, sinds: x.d.bezwaar.at, eerderBesluit: x.d.besluit,
    bezwaar: { tekst: x.d.bezwaar.tekst, eersteReden: x.d.reden }, nietVoorU: !!door && beslisteAl(x, door), ...(x.maatregel ? { maatregel: x.maatregel } : {}) }));

  /* De tweede blik. Null = hierover loopt geen bezwaar, dan is het een gewone melding. */
  function beslis({ soort, id, besluit, reden, door }) {
    const x = dossiers().find(d => d.soort === soort && String(d.id) === String(id) && loopt(d));
    if (!x) return null;
    if (!['terugzetten', 'weghalen'].includes(besluit)) return { status: 400, error: 'Kies een geldig besluit.' };
    if (beslisteAl(x, door)) return { status: 403, error: 'U nam het eerste besluit. Een andere medewerker bekijkt het bezwaar.' };
    const terug = besluit === 'terugzetten';
    if (terug && x.terug() === false) return { status: 409, error: 'Terugzetten kan niet meer; het is er niet meer.' };
    if (!terug) x.definitief();
    x.d.bezwaar.besluit = { besluit, door, at: nu(), reden };
    if (terug) x.d.besluit = 'terugzetten';
    save();
    bericht(x.key, { title: x.naam, link: bezwaarLink(x.scherm, soort, id), body: 'Een andere medewerker van RTG heeft opnieuw gekeken. ' +
      (x.maatregel || x.gezin ? (terug ? 'U krijgt gelijk: het besluit is ingetrokken.' : 'Het besluit blijft staan. Lees waarom.')
        : terug ? 'U krijgt gelijk: het staat er weer.' : 'Het blijft weg. Lees waarom.') });
    return { status: 200, ok: true, soort, id: String(x.id), besluit, zichtbaar: terug, bezwaar: true };
  }

  const bezig = (soort, id) => dossiers().some(x => x.soort === soort && String(x.id) === String(id) && loopt(x));
  return { open, beslis, maak, stand, bezig };
};
Object.assign(module.exports, { BEZWAAR_DAGEN, verlopen, bezwaarLink });
