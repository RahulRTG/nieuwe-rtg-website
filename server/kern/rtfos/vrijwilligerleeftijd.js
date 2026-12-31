/* Foundation OS, deel "vrijwilligerleeftijd": VANAF WANNEER, EN WAT DAN (besluit eigenaar,
   30 december 2026). Dit is de enige plek met die grens.

   - Onder 16: niet.
   - 16 en 17: met toestemming van een ouder (./vrijwilligerouder.js), en alleen licht werk dat de
     organisatie zelf als geschikt vanaf 16 heeft gemarkeerd.
   - Werk met kwetsbare mensen, werk met geld en werk in de nacht blijft 18+. Daarom staan hier de
     soorten die WEL mogen: een nieuwe soort is dicht tot iemand hem hier bijschrijft.

   ZONDER ACCOUNT kent RTG geen leeftijd. Dan bevestigt een medewerker op naam "18 of ouder"
   (`volwassenBevestigd`). Tot dan is er geen nieuwe inzet; wat al liep blijft staan, en het kantoor
   ziet wie er nog bevestigd moet worden.

   EEN ZELF GETYPTE LEEFTIJD BEPERKT, MAAR OPENT NIETS. Zegt het account "jonger dan 18", dan geldt dat
   meteen. Zegt het "18 of ouder", dan telt dat pas als een keurder de datum van het document overnam;
   anders is het hetzelfde als geen leeftijd en bevestigt een medewerker het op naam. Wie met een ouder
   binnenkwam, wordt niet ouder door zijn eigen datum te veranderen: dan telt die in het gezin.

   De leeftijd komt bij elke vraag opnieuw uit het account, zodat de verjaardag vanzelf telt. Hij
   staat dus niet in het vrijwilligersregister. De grendel hangt aan het WERK en niet aan de persoon,
   net als de VOG (./vrijwilligers-inzet.js). */
'use strict';
const VANAF = 16, VOLWASSEN = 18;
const LICHT = { project: ['maaltijden', 'voedsel', 'kleding', 'schoolspullen', 'evenement', 'duurzaam', 'overig'],
  activiteit: ['buurtmaaltijd', 'vrijwilligersdag', 'training', 'netwerkbijeenkomst'] };
const DAG_VAN = 7 * 60, DAG_TOT = 22 * 60; // een activiteit voor jongeren ligt hiertussen

/* Elke tijd die er staat moet overdag zijn; "21:00-01:00" valt dus af, en zonder tijd weten we het niet. */
function overdag(tijd) {
  const tijden = [...String(tijd || '').matchAll(/(\d{1,2})[:.](\d{2})/g)].map(m => Number(m[1]) * 60 + Number(m[2]));
  return tijden.length > 0 && tijden.every(t => t >= DAG_VAN && t <= DAG_TOT);
}

module.exports = (ctx) => {
  const { S, nu } = ctx;
  const jaren = key => (ctx.leeftijdVanLid && key ? ctx.leeftijdVanLid(key) : null);
  const gezien = key => !!(ctx.leeftijdGezienVanLid && key && ctx.leeftijdGezienVanLid(key));
  const inGezin = v => { const g = ctx.gezinVoorJongere && ctx.gezinVoorJongere(); return g ? g.leeftijd(v.ouder) : null; };
  function isJongere(v) {
    const l = jaren(v.account);
    if (l != null && l < VOLWASSEN) return true;
    if (!v.ouder || gezien(v.account)) return false;
    const g = inGezin(v);
    return g == null || g < VOLWASSEN;
  }
  const onbevestigd = v => !isJongere(v) && !v.volwassenBevestigd && !gezien(v.account);
  const eerstBevestigen = v => ({ status: 403, error: 'Van ' + v.naam + ' is nog niet bevestigd dat deze vrijwilliger 18 of ouder is. Bevestig dat eerst bij Vrijwilligers.' });
  /* Alleen een medewerker op naam, en nooit tegen het account in. */
  function bevestig(v, waarde, door) {
    if (waarde === undefined) return null;
    if (isJongere(v)) {
      const l = jaren(v.account); // of het account zegt het, of hij kwam met een ouder en zijn eigen datum telt nog niet
      return { status: 403, error: l != null && l < VOLWASSEN ? 'Volgens het account is ' + v.naam + ' jonger dan 18.'
        : v.naam + ' meldde zich aan met een ouder. 18 of ouder telt pas als RTG de geboortedatum van het document overneemt. Vraag ' + v.naam + ' het paspoort te laten controleren in RTG iD.' };
    }
    if (waarde === true) { if (!v.volwassenBevestigd) v.volwassenBevestigd = { door, at: nu() }; } else delete v.volwassenBevestigd;
    return null;
  }
  const metToestemming = v => !!(v.ouder && v.ouder.stand === 'gegeven');
  // een aanmelding die nog bij de ouder ligt; het kantoor ziet hem niet
  const wachtOpOuder = v => !!(v.ouder && v.ouder.stand === 'gevraagd') && isJongere(v);

  const soortVan = ding => (Array.isArray(ding.begeleiders) ? 'activiteit' : 'project');
  function nietLicht(ding) {
    const soort = soortVan(ding), bij = soort === 'activiteit' && ding.projectId ? S().projecten.find(p => p.id === ding.projectId) : null;
    if (!LICHT[soort].includes(ding.soort) || (bij && !LICHT.project.includes(bij.soort)))
      return 'Dit werk is alleen voor 18 jaar en ouder: het raakt kwetsbare mensen of geld.';
    if (soort === 'activiteit' && !overdag(ding.tijd)) return 'Vul eerst een tijd in tussen 07:00 en 22:00, zoals 10:00-13:00. Daarbuiten is dit werk voor 18 jaar en ouder.';
    return null;
  }
  /* De grendel bij het inplannen. Geeft de weigering, of null als het mag. */
  function weigerJongere(v, ding) {
    if (onbevestigd(v)) return eerstBevestigen(v);
    if (!isJongere(v)) return null;
    const l = jaren(v.account), nee = error => ({ status: 403, error });
    if (l != null && l < VANAF) return nee('Vrijwilligerswerk kan vanaf ' + VANAF + ' jaar.');
    if (!metToestemming(v)) return nee(v.naam + ' is jonger dan 18 en heeft geen toestemming van een ouder.');
    const zwaar = nietLicht(ding);
    if (zwaar) return nee(zwaar);
    return ding.vanaf16 ? null : nee('"' + ding.naam + '" is niet gemarkeerd als geschikt vanaf 16 jaar.');
  }
  // haal de jongeren van dit werk af en zeg het ze
  function jongerenEraf(ding) {
    const lijst = soortVan(ding) === 'activiteit' ? 'begeleiders' : 'vrijwilligers';
    const eraf = S().vrijwilligers.filter(v => (ding[lijst] || []).includes(v.id) && isJongere(v));
    for (const v of eraf) {
      ding[lijst] = ding[lijst].filter(x => x !== v.id);
      if (lijst === 'vrijwilligers') v.projecten = (v.projecten || []).filter(x => x !== ding.id);
      if (v.account) ctx.meld(v.account, { icon: 'foundation', title: 'U bent van een taak af', body: '"' + ding.naam + '" is niet meer geschikt vanaf 16 jaar. Uw andere werk loopt door.', link: '/apps/foundation/os-vrijwilliger.html' });
    }
    return eraf.length;
  }
  /* De organisatie markeert het werk, en bevestigt met zoveel woorden wat het NIET is. */
  function markeer(ding, b, door) {
    if (b.vanaf16 === undefined) return null;
    if (b.vanaf16 !== true) { if (ding.vanaf16) { delete ding.vanaf16; jongerenEraf(ding); } return null; }
    const zwaar = nietLicht(ding);
    if (zwaar) return { status: 403, error: zwaar };
    if (b.lichtBevestigd !== true) return { status: 400, error: 'Bevestig dat dit licht werk is: geen kwetsbare mensen, geen geld en niet in de nacht.' };
    if (!ding.vanaf16) ding.vanaf16 = { door, at: nu() };
    return null;
  }
  // de tijd is veranderd: klopt de markering nog?
  const hertoets = ding => { if (ding.vanaf16 && nietLicht(ding)) { delete ding.vanaf16; jongerenEraf(ding); } };
  const kanVanaf16 = ding => !nietLicht(ding);

  return { VANAF, VOLWASSEN, jaren, isJongere, onbevestigd, eerstBevestigen, bevestig, metToestemming, wachtOpOuder, weigerJongere, markeer, hertoets, kanVanaf16 };
};
Object.assign(module.exports, { VANAF, VOLWASSEN, LICHT, overdag });
