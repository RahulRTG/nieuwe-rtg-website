'use strict';
/* De handelsketen, deel "keuring": de koper keurt een levering geheel of deels af, en de
   leverancier erkent dat of niet. Zolang er geen antwoord is, staat de factuur stil.

   ERKEND betekent een lager bedrag. Was er nog geen factuur, dan wordt de factuur lager
   (./factuur.js). Lag de factuur er al, dan hoort er een creditnota bij; die komt uit de
   bestaande facturatie, langs dezelfde weg als een retour (../commerce/retourcredit.js).
   EERST DE CREDITNOTA, DAN DE STAND: valt het tussendoor stil, dan vindt een tweede poging
   de creditnota terug en maakt er geen tweede bij. */
const HERINNER_DAGEN = 7;

module.exports = ({ lees, mag, meld, save, nu, publiek, scho, facturatie }) => {
  const huisklok = require('../../lib/klok').nu;
  const crediteer = require('../commerce/retourcredit')({ facturatie: () => facturatie, klok: huisklok });
  const euro = n => '€ ' + n.toFixed(2);

  function afkeuren(s, id, body) {
    const al = lees().find(h => h.id === String(id || ''));
    if (al && al.keuring && al.koper.code === s.code) return { herhaald: true, handel: publiek(al, s) };
    const { h, fout } = mag(s, id, 'afkeuren');
    if (fout) return fout;
    const wat = scho(body.watMis, 300);
    if (wat.length < 3) return { status: 400, error: 'Schrijf kort wat er mis is; de leverancier leest dit.' };
    const vol = h.gegundAan.prijs, leeg = body.afkeurBedrag == null || body.afkeurBedrag === '';
    const bedrag = leeg ? vol : Math.round(Number(body.afkeurBedrag) * 100) / 100;
    if (!(bedrag > 0) || bedrag > vol) return { status: 400, error: 'Noem een bedrag tot en met ' + euro(vol) + ', of laat het leeg voor de hele levering.' };
    h.keuring = { status: 'gemeld', bedrag, geheel: bedrag === vol, reden: wat, van: h.status, at: nu() };
    h.status = 'afgekeurd';
    meld(h, h.gegundAan.code, 'Levering afgekeurd', h.koper.naam + ' keurt ' + euro(bedrag) + ' af van ' + h.titel + '. Bekijk de reden en reageer.');
    save();
    return { handel: publiek(h, s) };
  }

  const beantwoord = (s, id, stand) => { const h = lees().find(x => x.id === String(id || ''));
    return h && h.keuring && h.keuring.status === stand && h.gegundAan.code === s.code ? { herhaald: true, handel: publiek(h, s) } : null; };

  async function erkennen(s, id) {
    const al = beantwoord(s, id, 'erkend'); if (al) return al;
    const eerst = mag(s, id, 'erkennen'); if (eerst.fout) return eerst.fout;
    let nota = null;
    if (eerst.h.keuring.van === 'gefactureerd') {
      const { ref, titel, keuring, id: hid } = eerst.h;
      const c = await crediteer({ orderRef: ref, id: 'keuring-' + hid, titel, verkoper: s.code, besluit: { centen: Math.round(keuring.bedrag * 100) } });
      if (c.error) return c;
      nota = c.creditnota || null;
    }
    const { h, fout } = mag(s, id, 'erkennen');
    if (fout) return beantwoord(s, id, 'erkend') || fout;
    const k = h.keuring;
    Object.assign(k, { status: 'erkend', besluitAt: nu(), ...(nota ? { creditnota: nota } : {}) });
    h.status = k.geheel ? 'vervallen' : k.van;
    meld(h, h.koper.code, 'Afkeuring erkend', s.name + ' erkent ' + euro(k.bedrag) + ' voor ' + h.titel +
      (nota ? '. De creditnota staat bij Facturen.' : k.geheel ? '. U krijgt hiervoor geen factuur.' : '. De factuur wordt zoveel lager.'));
    save();
    return { handel: publiek(h, s) };
  }

  function betwisten(s, id, body) {
    const al = beantwoord(s, id, 'betwist'); if (al) return al;
    const { h, fout } = mag(s, id, 'betwisten');
    if (fout) return fout;
    const waarom = scho(body.antwoord, 300);
    if (waarom.length < 3) return { status: 400, error: 'Schrijf kort waarom u het niet erkent; de koper leest dit.' };
    Object.assign(h.keuring, { status: 'betwist', antwoord: waarom, besluitAt: nu() });
    h.status = h.keuring.van;
    meld(h, h.koper.code, 'Afkeuring niet erkend', s.name + ' erkent de afkeuring van ' + h.titel + ' niet. Lees de reactie bij de levering.');
    save();
    return { handel: publiek(h, s) };
  }

  /* Geen antwoord na een week: een keer herinneren, en de koper weet dat dat is gebeurd. */
  function keurherinnering() {
    let n = 0;
    for (const h of lees()) {
      const k = h.keuring;
      if (!k || k.status !== 'gemeld' || k.herinnerd || huisklok() - Date.parse(k.at) < HERINNER_DAGEN * 86400000) continue;
      k.herinnerd = nu(); n++;
      meld(h, h.gegundAan.code, 'Afkeuring wacht op uw reactie', h.koper.naam + ': ' + h.titel + ' (' + euro(k.bedrag) + ')');
      meld(h, h.koper.code, 'Nog geen reactie op uw afkeuring', h.gegundAan.naam + ' is herinnerd aan ' + h.titel + '. Bel ze gerust zelf.');
    }
    if (n) save();
    return n;
  }

  return { afkeuren, erkennen, betwisten, keurherinnering };
};
