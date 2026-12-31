/* WAT ER MET EEN BEWIJSSTUK GEBEURT: de aanvrager dient het in, en een medewerker tekent het af
   of wijst het af. Wat een stuk daarna WAARD is (gezien, verlopen, de poort voor de zaak) rekent
   ./bewijs.js uit; dit bestand legt alleen vast. */
'use strict';
const DATUM = /^\d{4}-\d{2}-\d{2}$/;

module.exports = ({ kap, nu, save, eisVan }) => {
  /* De aanvrager dient een stuk in. Dit is een MELDING en geen bewijs: er
     verandert niets aan de toegang tot een mens het aftekent. */
  function bewijsIndien(a, data) {
    if (!a.bedrijf || !a.bedrijf.bewijsNodig) {
      return { status: 409, error: 'Voor dit genre is geen bewijs nodig.' };
    }
    const soort = kap((data || {}).soort, 80);
    const nummer = kap((data || {}).nummer, 60);
    if (!soort && !nummer) {
      return { status: 400, error: 'Welk stuk dient u in?',
        uitleg: 'Noem het soort (bijvoorbeeld "' + eisVan(a.bedrijf.type) + '") en het nummer ervan.' };
    }
    /* De houdbaarheid. Optioneel, want niet elk stuk heeft er een -- een
       inschrijving in een register loopt door tot hij wordt doorgehaald. Staat
       hij er wel, dan is dit het veld waarmee 'gezien' ooit kan aflopen. */
    const tot = DATUM.test(String((data || {}).geldigTot || '')) ? String((data || {}).geldigTot) : null;
    a.bewijs = { soort: soort || null, nummer: nummer || null, geldigTot: tot,
      toelichting: kap((data || {}).toelichting, 400) || null,
      ingediend: nu(), afgetekend: null };
    a.bijgewerkt = nu();
    save();
    return { ok: true, bewijs: a.bewijs,
      uitleg: 'Ontvangen. Een medewerker bekijkt of het stuk er is; RTG beoordeelt het niet inhoudelijk.' };
  }

  /* Het personeel tekent af. Dat is de handeling die de provisioning vrijgeeft,
     en zij staat op een NAAM -- een aftekening zonder naam is geen aftekening. */
  function bewijsTeken(a, door) {
    if (!a.bedrijf || !a.bedrijf.bewijsNodig) return { status: 409, error: 'Voor dit genre is geen bewijs nodig.' };
    if (!a.bewijs) return { status: 409, error: 'Er is nog geen stuk ingediend.' };
    if (a.bewijs.afgetekend) return { status: 409, error: 'Dit stuk is al afgetekend.' };
    if (a.bewijs.afgewezen) return { status: 409, error: 'Dit stuk is afgewezen; wacht op een nieuw stuk.' };
    const naam = kap(door, 60);
    if (!naam) return { status: 400, error: 'Wie tekent af? Een aftekening zonder naam is geen aftekening.' };
    a.bewijs.afgetekend = { door: naam, at: nu() };
    a.bijgewerkt = nu();
    save();
    return { ok: true, bewijs: a.bewijs,
      grens: 'Vastgelegd is dat ' + naam + ' het stuk heeft gezien. RTG is geen inspectie en toetst de inhoud niet.' };
  }

  /* Niet goed: onleesbaar, het verkeerde stuk, een nummer dat niet klopt. Met een reden
     die de aanvrager leest, en daarna mag hij opnieuw indienen. */
  function bewijsWeiger(a, waarom, door) {
    if (!a.bewijs) return { status: 409, error: 'Er is nog geen stuk ingediend.' };
    if (a.bewijs.afgetekend || a.bewijs.afgewezen) return { status: 409, error: 'Over dit stuk is al beslist.' };
    const naam = kap(door, 60), reden = kap(waarom, 200);
    if (!naam) return { status: 400, error: 'Wie wijst dit af? Log in op naam.' };
    if (reden.length < 4) return { status: 400, error: 'Zeg wat er niet goed is; de aanvrager leest dit.' };
    a.bewijs.afgewezen = { door: naam, at: nu(), reden: /[.!?]$/.test(reden) ? reden : reden + '.' };
    a.bijgewerkt = nu();
    save();
    return { ok: true, reden: a.bewijs.afgewezen.reden };
  }

  return { bewijsIndien, bewijsTeken, bewijsWeiger };
};
