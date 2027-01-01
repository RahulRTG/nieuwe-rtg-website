'use strict';
/* DE RETOUR ALS HELE LUS, om de standenmachine heen (./retour.js, ./retourstand.js):

   - het lid KIEST zijn bestelling; kenmerk, artikel en bedrag komen uit die
     bestelling en niet uit het verzoek;
   - elke stap is een opgeslagen melding voor wie nu aan zet is;
   - de voorraad komt terug als de verkoper dat bij het beoordelen bevestigt;
   - was er een factuur, dan volgt na het geld de creditnota (./retourcredit.js);
   - blijft een stap liggen bij de verkoper, dan hoort die dat een keer; gebeurt er
     zestig dagen niets, dan vervalt de aanvraag en horen beide kanten het.

   Meldingen dragen het artikel, nooit de eigen woorden van het lid. */
const DAG = 86400000, HERINNER_DAGEN = 14;

module.exports = ({ retour, bestellingenVan, klok, save, notify, notifySupplier, seinKantoor, voorraadBij, facturatie, naGeld }) => {
  const crediteer = require('./retourcredit')({ facturatie, klok });
  const euro = c => '€ ' + (c / 100).toFixed(2).replace('.', ',');
  const bezorgzin = b => b.bezorgCenten ? ', met ' + euro(b.bezorgCenten) + ' bezorgkosten' : '';
  const lid = (r, body) => { if (r && r.sleutel && notify) notify(r.sleutel, { icon: 'store', title: r.verkoperNaam || 'RTG Maison', body, scope: 'orders' }); };
  const zaak = (r, title, body) => { if (!r) return;
    if (r.verkoper) { if (notifySupplier) notifySupplier(r.verkoper, { icon: 'store', title, body }); }
    else if (seinKantoor) seinKantoor(); };

  /* Wat dit lid nog terug kan sturen: afgeronde bestellingen van goederen, per
     artikel, zonder wat al loopt of al is afgehandeld. */
  function kiesbaar(sleutel, codenaam) {
    const bezet = new Set(retour.rijenVan(sleutel).filter(r => !['afgewezen', 'vervallen'].includes(r.stand)).map(r => r.orderRef + '|' + r.koopbaarId + '|' + (r.vsku || '')));
    const uit = [];
    for (const b of (bestellingenVan && bestellingenVan(sleutel, codenaam) || {}).bestellingen || []) {
      if (b.stand !== 'klaar') continue;
      for (const d of b.delen || []) if (!bezet.has(b.id + '|' + d.koopbaarId + '|' + (d.vsku || ''))) uit.push({ orderRef: b.id, koopbaarId: d.koopbaarId, titel: d.titel,
        aantal: d.aantal, centen: d.centen, vsku: d.vsku || null, bron: b.bron, aanbieder: b.aanbieder, aanbiederCode: b.aanbiederCode, at: b.at });
    }
    return uit;
  }

  /* `vsku` kiest de maat en `aantal` een deel ervan: wie twee maten bestelt om te passen,
     stuurt er een terug. */
  function vraag({ sleutel, codenaam, koopbaarId, orderRef, grond, toelichting, vsku, aantal }) {
    const al = retour.rijenVan(sleutel).find(r => r.orderRef === orderRef && r.koopbaarId === koopbaarId && (!vsku || r.vsku === vsku) && !['afgewezen', 'vervallen'].includes(r.stand));
    const k0 = kiesbaar(sleutel, codenaam).find(x => x.orderRef === orderRef && x.koopbaarId === koopbaarId && (!vsku || x.vsku === vsku));
    if (al && (vsku || !k0)) return al.stand === 'gevraagd' ? { ok: true, herhaald: true, retour: retour.bij(al.id) }
      : { status: 409, error: 'Dit artikel is al in behandeling als retour.' };
    if (!k0) return { status: 404, error: 'Kies een afgeronde bestelling uit de lijst.' };
    const n = aantal == null || aantal === '' ? k0.aantal : Number(aantal);
    if (!Number.isInteger(n) || n < 1 || n > k0.aantal) return { status: 400, error: 'Kies hoeveel stuks u terugstuurt, hooguit ' + k0.aantal + '.' };
    const k = { ...k0, aantal: n, centen: Math.round(k0.centen * n / k0.aantal) };
    /* Het artikel uit de bestelling en niet uit de etalage: wie het laatste stuk
       kocht, moet het ook terug kunnen sturen als het daar niet meer staat. */
    const uit = retour.vraag({ sleutel, codenaam, orderRef, grond, toelichting, centen: k.centen, bekend: { aantal: k.aantal, vsku: k.vsku },
      koopbaar: { id: k.koopbaarId, titel: k.titel, bron: k.bron, aanbieder: { code: k.aanbiederCode, naam: k.aanbieder }, werkwoorden: ['retour'] } });
    if (uit.ok) zaak(k.aanbiederCode ? retour.rauw(uit.retour.id) : {}, 'Retour aangevraagd', (codenaam || 'Een lid') + ' wil ' + k.aantal + '× ' + k.titel + ' terugsturen. Neem het terug of wijs het af.');
    return uit;
  }

  const UITKOMST = { tegoed: 'U krijgt tegoed bij de verkoper.', vervanging: 'De verkoper stuurt u een nieuw exemplaar.',
    reparatie: 'De verkoper maakt het en stuurt het terug.', niets: 'De verkoper komt niet tegemoet.' };
  function zet(o) {
    const voor = retour.rauw(o.id), stond = voor && voor.stand;
    if (voor && stond === o.naar && (o.verkoper == null || voor.verkoper === o.verkoper) && (o.sleutel == null || voor.sleutel === o.sleutel))
      return { ok: true, herhaald: true, retour: retour.bij(o.id) };
    const uit = retour.zet(o);
    if (uit.error) return uit;
    const r = retour.rauw(o.id);
    if (r.stand === 'beoordeeld' && r.voorraadKan && o.voorraadTerug === true && voorraadBij) {
      r.voorraadGeboekt = voorraadBij(r) === true; save();
    }
    const wat = r.titel, b = r.besluit || {};
    if (r.stand === 'aanvaard') lid(r, 'De verkoper neemt ' + wat + ' terug. Stuur het op en geef aan dat u het heeft verstuurd.');
    if (r.stand === 'afgewezen') lid(r, 'De verkoper neemt ' + wat + ' niet terug: ' + b.reden);
    if (r.stand === 'onderweg') zaak(r, 'Retour onderweg', wat + ' is naar u onderweg. Beoordeel het als het binnen is.');
    if (r.stand === 'beoordeeld') lid(r, 'De verkoper heeft ' + wat + ' ontvangen en bekeken. U hoort nog wat er volgt.');
    if (r.stand === 'afgehandeld') lid(r, b.geldTerug ? 'Voor ' + wat + ' krijgt u ' + euro(b.centen) + ' terug' + bezorgzin(b) + '. U hoort het als het is overgemaakt.'
      : 'Uw retour van ' + wat + ' is afgehandeld. ' + (UITKOMST[r.uitkomst] || '') + (b.reden ? ' ' + b.reden : ''));
    return { ok: true, retour: retour.bij(o.id) };
  }

  /* Eerst het geld, dan de melding en de creditnota. Lukt de creditnota niet, dan
     blijft het geld gewoon terug en zegt het scherm wat er nog openstaat; nog eens
     drukken haalt alleen dat stuk in. */
  async function voerUit(o) {
    const uit = o.buitenom ? retour.buitenom(o) : await retour.voerUit(o);
    if (uit.error) return uit;
    const r = retour.rauw(o.id), b = r.besluit;
    // de bestelling onthoudt haar retour (commissie en boekhouding); een tweede keer doet niets
    if (!o.buitenom && naGeld) naGeld(r.orderRef, b.centen, r.id, b.bezorgCenten);
    if (!uit.alGedaan) lid(r, o.buitenom ? 'De verkoper meldt dat u ' + euro(b.centen) + ' voor ' + r.titel + ' terug heeft, buiten RTG Pay om. Klopt dat niet, neem dan contact op met de verkoper.'
      : euro(b.centen) + ' voor ' + r.titel + ' staat weer op uw RTG Pay.');
    if (!b.creditnota) {
      let c; try { c = await crediteer(JSON.parse(JSON.stringify(r))); } catch (e) { c = { error: 'De creditnota kon niet worden gemaakt.' }; }
      const n = retour.rauw(o.id).besluit;
      if (c && c.creditnota) { n.creditnota = c.creditnota; delete n.creditnotaOpen; }
      else if (c && c.error) n.creditnotaOpen = c.error;
      save();
    }
    return { ok: true, retour: retour.bij(o.id), ...(uit.alGedaan ? { alGedaan: true } : {}) };
  }

  function verloop() {
    const n = retour.ruim((r) => {
      lid(r, 'Uw retour van ' + r.titel + ' is vervallen: er gebeurde zestig dagen niets. Neem contact op met de verkoper, of vraag RTG om hulp.');
      zaak(r, 'Retour vervallen', 'De retour van ' + r.titel + ' is vervallen omdat er zestig dagen niets gebeurde.');
    });
    let m = 0;
    for (const r of retour.rijenVan(null)) {
      const wacht = ['gevraagd', 'onderweg', 'beoordeeld'].includes(r.stand) || (r.stand === 'afgehandeld' && r.besluit && r.besluit.geldTerug && !r.besluit.uitgevoerd);
      if (!wacht || r.herinnerd === r.stand || (r.bij || r.at) > klok() - HERINNER_DAGEN * DAG) continue;
      retour.rauw(r.id).herinnerd = r.stand; m++;
      zaak(r, 'Retour wacht op u', 'De retour van ' + r.titel + ' wacht al ' + HERINNER_DAGEN + ' dagen op u.');
    }
    if (m) save();
    return n + m;
  }

  return { kiesbaar, vraag, zet, voerUit, verloop };
};
