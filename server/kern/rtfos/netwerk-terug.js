/* Foundation OS, deel "netwerk-terug": wat er terugkomt bij een blauwdruk.

   Overnemen ging altijd een kant op: wat de tweede stad beter deed, of waar zij
   op vastliep, kwam nooit terug (VERDER.md par. 2 en 3). Hier staan twee wegen,
   en ze zijn met opzet niet hetzelfde:

   1. EEN VERBETERING is een voorstel uit een project dat DRAAIT en GEMETEN is:
      dezelfde lat als voor een blauwdruk zelf. Hij verandert niets. De stad van
      wie de blauwdruk is beslist, en nooit dezelfde mens die hem voorstelde.
      Overnemen maakt een nieuwe versie; de vorige tekst blijft bewaard.

   2. EEN WAARSCHUWING komt uit een overgenomen project dat GESTOPT is. Dat is
      een waarneming met de graad "vermoed" en geen kennis: een slechte avond is
      geen patroon. Zij staat naast de blauwdruk en nooit erin, en alleen als de
      stad bij het stoppen koos om haar te delen.

   Cijfers van de andere stad reizen niet mee: alleen de NAMEN van wat er gemeten
   is, net als bij het delen zelf. */
'use strict';

module.exports = (ctx, { vind }) => {
  const { nu, rid, schoon, S, audit, wie, poort, magRecht, bereik, stadVan, save } = ctx;
  const stadNaam = id => (stadVan(id) || {}).naam || null;
  const versieVan = bd => Number(bd.versie) || 1;
  const rijen = bd => (Array.isArray(bd.verbeteringen) ? bd.verbeteringen : []);

  function stelVerbeteringVoor(req, projectId, b) {
    b = b || {};
    const p = S().projecten.find(x => x.id === String(projectId || ''));
    if (!p) return { status: 404, error: 'Dit project bestaat niet.' };
    const w = wie(req);
    const g = poort(w, p.stad, 'project.beheren', p.vlag);
    if (!g.ok) return g;
    const bd = p.uitBlauwdruk ? vind(p.uitBlauwdruk) : null;
    if (!bd) return { status: 400, error: 'Dit project komt niet uit een blauwdruk, dus er is niets om te verbeteren. Deel het als eigen blauwdruk.' };
    if (!['actief', 'afgerond'].includes(p.status)) {
      return { status: 400, error: 'Een verbetering komt uit een project dat draait of gedraaid heeft; dit staat op "' + p.status + '".' };
    }
    const gemeten = (p.indicatoren || []).filter(i => i.bereikt > 0);
    if (!gemeten.length) return { status: 400, error: 'Er is nog geen indicator met een resultaat ingevuld. Zonder cijfers is dit een idee en geen verbetering.' };
    const aanpak = schoon(b.aanpak, 1500);
    if (aanpak.length < 20) return { status: 400, error: 'Beschrijf de verbeterde aanpak volledig: deze tekst komt in de plaats van de oude.' };
    const waarom = schoon(b.waarom, 1000);
    if (waarom.length < 10) return { status: 400, error: 'Waarom werkt dit beter? Zonder die uitleg kan de andere stad niet beslissen.' };
    if (rijen(bd).some(v => v.projectId === p.id && v.stand === 'voorgesteld')) {
      return { status: 409, error: 'Uit dit project ligt al een verbetering bij RTF ' + stadNaam(bd.vanStad) + '. Wacht op hun besluit.' };
    }
    if (rijen(bd).length >= 500) return { status: 400, error: 'Het voorstellenregister van deze blauwdruk zit vol.' };
    const v = { id: rid(), stad: p.stad, projectId: p.id, opVersie: versieVan(bd), aanpak, waarom,
      gemeten: gemeten.slice(0, 20).map(i => i.naam), stand: 'voorgesteld', door: w.key, at: nu(), besluit: null };
    if (!Array.isArray(bd.verbeteringen)) bd.verbeteringen = [];
    bd.verbeteringen.push(v);
    audit(w.key, 'blauwdruk.verbetering', bd.naam, 'uit ' + g.stad.naam);
    save();
    return { ok: true, verbetering: { id: v.id, stand: v.stand },
      melding: 'Voorgesteld aan RTF ' + stadNaam(bd.vanStad) + '. Zij beslissen; tot die tijd verandert de blauwdruk niet.' };
  }

  function beslis(req, blauwdrukId, b) {
    b = b || {};
    const bd = vind(blauwdrukId);
    if (!bd) return { status: 404, error: 'Deze blauwdruk bestaat niet.' };
    const w = wie(req);
    const g = poort(w, bd.vanStad, 'project.besluit', bd.vlag);
    if (!g.ok) return g;
    const v = rijen(bd).find(x => x.id === String(b.verbetering || ''));
    if (!v) return { status: 404, error: 'Dit voorstel bestaat niet.' };
    if (v.stand !== 'voorgesteld') return { status: 409, error: 'Over dit voorstel is al beslist: ' + v.stand + '.' };
    if (v.door === w.key) return { status: 403, error: 'Wie een verbetering voorstelt, beslist er niet zelf over. Laat een ander uit het bestuur kijken.' };
    const keuze = String(b.besluit || '');
    if (!['overgenomen', 'afgewezen'].includes(keuze)) return { status: 400, error: 'Kies overgenomen of afgewezen.' };
    const reden = schoon(b.reden, 600);
    if (keuze === 'afgewezen' && reden.length < 10) return { status: 400, error: 'Waarom niet? De andere stad leest deze reden.' };
    if (keuze === 'overgenomen') {
      /* Het voorstel vervangt de hele tekst. Op een oudere versie geschreven zou
         het een tussentijdse verbetering stil terugdraaien. */
      if (v.opVersie !== versieVan(bd)) {
        return { status: 409, error: 'Dit voorstel is geschreven op versie ' + v.opVersie + ' en de blauwdruk staat op versie ' + versieVan(bd) + '. Overnemen zou die wijziging wissen; wijs het af en vraag een nieuw voorstel.' };
      }
      if (!Array.isArray(bd.eerder)) bd.eerder = [];
      bd.eerder.unshift({ versie: versieVan(bd), aanpak: bd.aanpak, tot: nu() });
      bd.aanpak = v.aanpak;
      bd.versie = versieVan(bd) + 1;
    }
    v.stand = keuze;
    v.besluit = { door: w.key, reden, at: nu() };
    audit(w.key, 'blauwdruk.verbetering.besluit', bd.naam, keuze + ', voorstel uit ' + stadNaam(v.stad));
    save();
    return { ok: true, versie: versieVan(bd), stand: v.stand };
  }

  /* Wat er naast een blauwdruk staat. Een voorstel ziet alleen de stad die het
     deed en de stad die beslist; een gedeelde waarschuwing ziet iedereen. */
  function naast(bd, w) {
    const mijn = new Set(bereik(w));
    const beslist = mijn.has(bd.vanStad) && magRecht(w, bd.vanStad, 'project.besluit');
    return { versie: versieVan(bd), eerder: (bd.eerder || []).slice(0, 10),
      verbeteringen: rijen(bd).filter(v => mijn.has(bd.vanStad) || mijn.has(v.stad)).slice(-50).reverse().map(v => ({
        id: v.id, uitStad: stadNaam(v.stad), opVersie: v.opVersie, aanpak: v.aanpak, waarom: v.waarom, gemeten: v.gemeten,
        stand: v.stand, reden: (v.besluit && v.besluit.reden) || null, at: v.at,
        kanBeslissen: beslist && v.stand === 'voorgesteld' && v.door !== w.key })),
      waarschuwingen: S().projecten.filter(p => p.uitBlauwdruk === bd.id && p.status === 'gestopt' && p.les && p.les.gedeeld)
        .slice(-20).reverse().map(p => ({ uitStad: stadNaam(p.stad), reden: p.les.reden, oorzaak: p.les.oorzaak, graad: p.les.graad, at: p.les.at })) };
  }

  return { stelVerbeteringVoor, beslis, naast };
};
