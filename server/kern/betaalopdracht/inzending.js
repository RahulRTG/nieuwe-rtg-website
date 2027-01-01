/* De betaalopdracht, deel "inzending": hem aanbieden bij de rail, opgeven als
   de rail blijft weigeren, en dan het geld terugdraaien. Dit is de kant die met
   de buitenwereld praat; wat een opdracht IS staat in ./index, de verzameling in
   ./rij. Krijgt de gedeelde ctx van ./index. */
'use strict';
const { randomUUID } = require('node:crypto');
// langer dan een rail mag zwijgen; daarna is wie de beurt had er niet meer
const BEURT_MS = 300000;
/* Zo lang mag een poging die MISSCHIEN is aangekomen met dezelfde sleutel opnieuw worden
   aangeboden. Een rail onthoudt een sleutel niet voor altijd (Stripe: 24 uur); na die tijd is
   een herhaling een tweede betaling. Ruim daaronder dus, en daarna alleen nog navragen. */
const SLEUTEL_MS = 20 * 3600000;

module.exports = (ctx) => {
  const { save, nu, klacht, publiek, zet, wacht, maxPogingen, STATUS, AF, DEFINITIEF, MISLUKT_RAIL,
    railInzenden, terugboeken, verwerkAfwikkeling } = ctx;

  /* Eén poging bij de rail. Slaagt hij, dan is de opdracht ingediend (of meteen
     afgewikkeld als de rail dat zelf al meldt). Mislukt hij, dan telt de poging
     en schuift de volgende kans op; bij de laatste poging gaat hij naar MISLUKT
     en volgt de terugboeking. De fout wordt altijd bewaard: een opdracht die
     zonder reden stilstaat is hetzelfde probleem als daarvoor.

     MAAR NIET ELKE FOUT IS EEN MISLUKKING (MONEY-012). Een time-out of een
     verbroken verbinding NA het versturen zegt niet dat er niets is betaald;
     hij zegt dat wij het niet weten. Terugboeken op zo'n fout maakt geld uit
     niets zodra de rail hem wel uitvoerde. Daarom telt alleen een fout die de
     rail zelf als `nietVerstuurd` merkt (hij kwam niet verder dan onze kant van
     de deur) mee voor opgeven-en-terugboeken. Elke andere fout -- en elke fout
     op een opdracht die de rail eerder al had AANGENOMEN -- maakt de uitkomst
     onbekend: na de laatste poging gaat hij naar ONBEKEND, blijft openstaan en
     wacht op een uitspraak van de rail. Onbekend is geen mislukt. */
  /* IN DRIE STAPPEN, elk met een eigen vastlegging (`stap`, ./aanbieden.js):

       1. de beurt nemen   de poging staat vast VOORDAT de rail iets hoort;
       2. de rail bellen   zonder dat er een vastlegging van de rij op wacht;
       3. de uitkomst      op de rij zoals zij er DAN voor staat.

     De beurt is van een proces tegelijk. Staat er na BEURT_MS nog een beurt van
     een ander, dan is die halverwege gestorven. Zijn poging kan de rail hebben
     bereikt, dus dan is de uitkomst onbekend en boekt deze rij niet meer uit
     zichzelf terug. Zonder dat zou een crash midden in een inzending als "niet
     verstuurd" tellen, en kwam geld terug dat misschien al weg was. */
  function neemBeurt(id) {
    const o = ctx.vind(id);
    if (!o) return { beeld: { status: 404, error: 'Die betaalopdracht bestaat niet.' } };
    if (AF.has(o.status) || (o.beurt && o.beurt.tot > nu())) return { beeld: publiek(o) };
    const voor = o.status;
    if (o.beurt) o.misschienVerstuurd = true;
    /* Aangenomen is aangenomen: dan is er niets aan te bieden, alleen na te vragen (./navraag.js). */
    if (o.status === STATUS.INGEDIEND) return { beeld: publiek(o) };
    if (o.misschienVerstuurd && nu() - (o.eersteVerzondAt || o.at) >= SLEUTEL_MS) {
      delete o.beurt;
      zet(o, STATUS.ONBEKEND, { volgendeAt: null });
      save();
      klacht('te lang geleden om veilig opnieuw aan te bieden; alleen de rail of het afschrift kan dit sluiten', { id: o.id });
      return { beeld: publiek(o) };
    }
    const wasAangenomen = !!o.settlementRef;
    // met de hand opnieuw: terug naar "geboekt", want de rail heeft nog niets aangenomen
    if (o.status === STATUS.MISLUKT) { o.status = STATUS.GEBOEKT; o.pogingen = 0; }
    if (!o.misschienVerstuurd) o.eersteVerzondAt = nu();
    o.pogingen += 1;
    o.laatstePogingAt = nu();
    o.beurt = { id: randomUUID(), tot: nu() + BEURT_MS };
    save();
    return { mag: true, id: o.id, beurt: o.beurt.id, voor, wasAangenomen, opdracht: Object.assign({}, o) };
  }

  async function inStappen(id, { stap = fn => fn() } = {}) {
    // kan de rail hem al hebben, dan eerst vragen; alleen zonder uitsluitsel volgt een nieuwe poging
    if (await ctx.navragen.vraag(id, { stap })) {
      const o = ctx.vind(id);
      if (o && o.status !== STATUS.GEBOEKT && o.status !== STATUS.ONBEKEND) return { gedaan: true, beeld: publiek(o) };
      if (o && o.verschil && !o.verschil.opgelostAt) return { beeld: publiek(o) };
    }
    const beurt = await stap(() => neemBeurt(id));
    if (!beurt || !beurt.mag) return { beeld: beurt && beurt.beeld };
    let r = null;
    try {
      r = await stap(async () => {
        try { return { uit: await railInzenden(beurt.opdracht) }; }
        catch (e) { return { fout: e || new Error('onbekende fout') }; }
      });
    } catch (e) { r = { fout: e }; }
    // geen antwoord van de stap zelf: de rail kan gebeld zijn, dus dit is onbekend en geen mislukking
    if (!r) r = { fout: new Error('de uitkomst van de rail is niet vastgelegd') };
    const beeld = await stap(() => verwerk(beurt, r.uit, r.fout));
    return { gedaan: true, voor: beurt.voor, beeld };
  }

  async function verwerk(beurt, uit, fout) {
    const o = ctx.vind(beurt.id);
    if (!o) return undefined;
    const mijn = !!o.beurt && o.beurt.id === beurt.beurt;
    if (mijn) delete o.beurt;
    /* Intussen anders beslist (een webhook, een afstemming): dat blijft staan. */
    if (AF.has(o.status) || o.status === STATUS.MISLUKT) {
      if (!fout) klacht('de rail nam een opdracht aan die intussen al was gesloten', { id: o.id, status: o.status, settlementRef: (uit && uit.id) || null });
      if (mijn) save();
      return publiek(o);
    }
    if (fout) {
      o.laatsteFout = String((fout && fout.message) || fout || 'onbekende fout').slice(0, 300);
      /* `misschienVerstuurd` gaat nooit meer uit. Daarom blijft een ONBEKENDE
         opdracht die met de hand opnieuw wordt aangeboden en weer geen antwoord
         krijgt vanzelf ONBEKEND: hij kan via deze weg niet meer bij opgeven-en-
         terugboeken komen, alleen via een uitspraak van de rail (bevestig). */
      if (beurt.wasAangenomen || !(fout && fout.nietVerstuurd === true)) o.misschienVerstuurd = true;
      if (!mijn) { save(); return publiek(o); }   // een ander heeft de beurt: die plant en beslist
      if (o.pogingen >= maxPogingen && o.misschienVerstuurd) {
        zet(o, STATUS.ONBEKEND, { volgendeAt: null });
        save();
        klacht('betaalopdracht ONBEKEND na ' + o.pogingen + ' pogingen: de rail kan hem hebben uitgevoerd, er wordt NIET teruggeboekt', { id: o.id, ledgerRef: o.ledgerRef, fout: o.laatsteFout });
      } else if (o.pogingen >= maxPogingen) {
        zet(o, STATUS.MISLUKT, { volgendeAt: null });
        save();
        klacht('betaalopdracht opgegeven na ' + o.pogingen + ' pogingen, geld wordt teruggeboekt', { id: o.id, ledgerRef: o.ledgerRef, fout: o.laatsteFout });
        await draaiTerug(o);
      } else {
        o.volgendeAt = nu() + wacht(o.pogingen);
        save();
        klacht('betaalopdracht mislukt, nieuwe poging ingepland', { id: o.id, poging: o.pogingen, over: wacht(o.pogingen), fout: o.laatsteFout });
      }
      return publiek(o);
    }

    const railStatus = String((uit && uit.status) || '').toLowerCase();
    /* De rail weigert uitdrukkelijk: niet herhalen, meteen terug (./status.js). */
    if (MISLUKT_RAIL.has(railStatus)) {
      zet(o, STATUS.MISLUKT, { settlementRef: (uit && uit.id) || null, railStatus, volgendeAt: null,
        laatsteFout: 'de rail weigerde de uitbetaling (' + railStatus + ')' });
      save();
      await draaiTerug(o);
      return publiek(o);
    }
    /* Stond hij al op INGEDIEND (met de hand opnieuw, of nog eens gevraagd), dan is
       er geen overgang maar wel een referentie. Zonder die referentie vindt de
       webhook de opdracht nooit. */
    const velden = { settlementRef: (uit && uit.id) || o.settlementRef || null, railStatus, laatsteFout: null, volgendeAt: null };
    if (!zet(o, DEFINITIEF.has(railStatus) ? STATUS.AFGEWIKKELD : STATUS.INGEDIEND, velden)) Object.assign(o, velden);
    save();
    if (o.status === STATUS.AFGEWIKKELD) await verwerkAfwikkeling(o);
    return publiek(o);
  }

  /* De terugboeking na opgeven. De aanroeper levert hem, want alleen die weet
     welk grootboek en welke tegenrekening erbij horen. Slaagt hij niet, dan
     gaat de opdracht NIET dicht: hij blijft op MISLUKT en dus in openstaand(),
     zodat het kantoor het ziet in plaats van dat het geld zoekraakt. */
  async function draaiTerug(o) {
    let r = null, fout = null;
    try { r = await terugboeken(o); }
    catch (e) { fout = e; }
    if (fout || !r || r.error || r.ok === false) {
      o.terugboekFout = String((fout && fout.message) || (r && r.error) || 'de terugboeking lukte niet').slice(0, 300);
      save();
      klacht('TERUGBOEKING MISLUKT -- geld staat van de klant af zonder bestemming', { id: o.id, ledgerRef: o.ledgerRef, fout: o.terugboekFout });
      return false;
    }
    const voor = Object.assign({}, o);
    zet(o, STATUS.TERUGGEBOEKT, { terugboekRef: (r && r.boeking && r.boeking.id) || null, terugboekFout: null });
    try { save(); }
    catch (e) {
      /* De teruggang zelf hoort economisch idempotent te zijn. Zet bij een
         opslagfout de opdracht terug, zodat de retry diezelfde teruggang met
         dezelfde opdracht-id opnieuw kan bewijzen en daarna bewaren. */
      for (const sleutel of Object.keys(o)) if (!Object.prototype.hasOwnProperty.call(voor, sleutel)) delete o[sleutel];
      Object.assign(o, voor);
      throw e;
    }
    return true;
  }

  return { inStappen, draaiTerug };
};
