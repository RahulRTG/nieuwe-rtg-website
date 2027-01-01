/* Het gesprek van Rahul (kern/fluister): fluisterZeg verstaat de vraag,
   antwoordt (Claude of eigen regels) en handelt met de drempel: alles met
   geld of een poolclaim wordt eerst een voorstel dat u met "ja" bevestigt.
   Verbatim afgesplitst uit acties.js; voerUit komt via de context binnen. */
const { bevoegdheidswacht, metBroncontrole } = require('../../ai-context');
const { isAiVrij } = require('../../lib/ai-vrij');
const wisopdracht = require('./wisopdracht');
const { voorModel, bewaak } = require('./gesprekscontext');

module.exports = (ctx) => {
  const { db, save, schoon, anthropic, notify, reserveerTafel, annuleerReservering,
    assetGebruik, zorgVoor, pay, acties, nu, wieBen, lijsten, van, kijk,
    geheugenBron, modelContextBron, fluisterOnthoud, fluisterVergeet, teSnel, fluisterSeintjes, standVan, topFocus, eur, datumInZin,
    rahulExtra, voerReisUit, voerKledingUit, voerUit, sparHouding, sparParkeer, zaakAntwoord } = ctx;
  // sparren: waaraan Rahul herkent dat je wil meedenken over een idee
  const SPAR = /\b(spar(ren)?|brainstorm|denk (even )?met me mee|wat vind je van (mijn |het )?idee|help me (na)?denken)\b/i;
  const intent = require('./intent')(ctx);
  const modelAntwoord = require('./gesprek-model')(ctx);
  const handmatigeSpar = require('./gesprek-handmatig');
  /* Het gesprek. Eerst de eigen commando's (onthouden, opvragen, vergeten);
     daarna Claude met het volledige persoonlijke beeld, of de eigen regels. */
  async function fluisterZeg(key, codenaam, qIn, sess, scherm, gezag) {
    const bevoegd = bevoegdheidswacht(); bevoegd();
    const q = String(qIn || '').trim().slice(0, 600);
    if (!q) return { status: 400, error: 'Zeg iets.' };
    if (teSnel(key)) return { status: 429, error: 'Even op adem komen: te veel berichten achter elkaar. Probeer het over een minuutje weer.' };
    const gedeeld = geheugenBron(key);
    const p = van(key);
    const bron = bewaak(p, key, kijk);
    const geheugen = () => { bevoegd(); return bron(); };
    const { klaar, klaarStil } = require('./gesprek-bewaren')({ p, q, geheugen, save, nu });
    if (/^onthoud\b/i.test(q)) {
      const r = fluisterOnthoud(key, q);
      if (r.error) return r;
      return { ok: true, antwoord: 'Onthouden: "' + r.weetjes[r.weetjes.length - 1].tekst + '". U kunt dit altijd terugzien of wissen met "wat weet je over mij".', geleerd: true, pakte: true };
    }
    const wis = await wisopdracht(qIn, key, fluisterVergeet);
    bevoegd();
    if (wis) return wis;
    if (/wat (weet|onthoud) je (over|van) mij/i.test(q)) {
      const regels = [];
      if (p.weetjes.length) regels.push('U vertelde me: ' + p.weetjes.map(w => '"' + w.tekst + '"').join(', ') + '.');
      const top = topFocus(p, 3);
      if (top.length) regels.push('En ik zie dat u het meest werkt met: ' + top.join(', ') + '.');
      if (!regels.length) regels.push('Nog niets. Vertel me iets met "onthoud dat..." of gebruik de app; ik leer vanzelf wat u belangrijk vindt.');
      if (p.gesprek.length) regels.push('Verder onthoud ik alleen de laatste ' + p.gesprek.length + ' beurt(en) van ons gesprek om op door te gaan.');
      if (p.gesprek.length) regels.push('Van deze beurten gaan er ' + voorModel(p.gesprek).length / 2 + ' mee naar het model; oudere of onvolledige beurten blijven daarbuiten.');
      if (sess && sess.account && sess.account.tier === 'rtg') regels.push('Onze beurten staan ook in uw chat in de app; wist u iets, dan verdwijnen ze ook daar.');
      regels.push('Wissen kan per weetje of alles; daarbij vervalt ook ons korte gesprek.');
      return { ok: true, antwoord: regels.join(' '), pakte: true };
    }
    // "wat kun je": een eerlijk overzicht van alles wat hij kan
    if (/\bwat (kun|kan) (je|jij|u)\b/i.test(q) || /^help[!?.]?$/i.test(q)) {
      const basis = 'Ik onthoud wat u vertelt ("onthoud dat..."), vertel precies wat ik weet ("wat weet je over mij"), wis alles op verzoek en geef seintjes bij alles wat nadert.';
      if (!sess) return { ok: true, antwoord: basis + ' Vraag me gerust naar de actuele stand van uw dienst.', pakte: true };
      return { ok: true, antwoord: basis + ' En ik regel het ook: zoeken door het hele aanbod ("zoek sushi"), uw dag plannen ("plan mijn dag"), een tafel reserveren of annuleren, bestellen en afrekenen ("bestel 2 sangria bij Sunset Ibiza"), tickets boeken ("boek 2 tickets voor de sunset cruise morgen"), een behandeling in de spa of kliniek boeken ("boek een massage bij Zenith morgen om 15:00"), een taxi of transfer regelen, uw 24-uursblok plannen, uw saldo opvragen, een Tik sturen, en betaalverzoeken maken, tonen en betalen. Alles met geld of een poolclaim vraagt altijd eerst uw "ja".', pakte: true };
    }
    /* Sparren: Rahul denkt mee om het idee samen beter te maken, niet om zijn
       gelijk te halen. De gedachte wordt geparkeerd, zodat hij er op een rustig
       moment (thuis, lege agenda) uit zichzelf op terug kan komen. */
    let sparModus = false;
    if (SPAR.test(q)) {
      sparModus = true;
      const idee = q.replace(SPAR, '').replace(/^\s*(kun je|wil je|kunnen we|laten we|even|met me|over)\b/gi, '').replace(/\s+/g, ' ').trim().slice(0, 200);
      if (sparParkeer && idee) try { sparParkeer(key, idee, 'gesprek'); } catch (e) {}
      if (isAiVrij() || !anthropic) {
        const handmatig = handmatigeSpar(idee);
        return Object.assign(klaar(handmatig.antwoord), handmatig);
      }
    }
    /* Hoe staat mijn onderneming ervoor: uit de boeken, nooit uit een model. Alleen voor
       het lid zelf (kern/onderneming/antwoord.js). */
    const zaak = sess && !sparModus && zaakAntwoord ? zaakAntwoord(key, q) : null;
    // bedrijfscijfers blijven buiten het geheugen, het model en de chat
    if (zaak) return { ok: true, antwoord: zaak, pakte: true, geleerd: true };
    /* De reislaag (kern/fluister/reis.js): een hele reis op een vraag,
       kleding en voorspellen voor leden, en de servicedag voor zaak en
       personeel (zonder sessie). "ja"/"nee" matcht hier bewust niet, dus
       de bevestigingsdrempel hieronder blijft de baas. */
    if (rahulExtra) {
      const extra = await rahulExtra(q, p, sess, klaar, key);
      bevoegd();
      if (extra) return extra;
    }
    /* ---- doen: Fluister voert het ook echt uit, alleen voor het lid zelf
       (sess reist alleen mee op de leden-route, nooit voor personeel).
       Boven de drempel (geld, of een claim op een gedeeld object) eerst
       een voorstel; pas op "ja" gebeurt het echt. ---- */
    if (sess && !sparModus) {
      // de doe-laag (kern/fluister/intent.js): loopt de intent-handlers langs
      // en voert uit (met de bevestigingsdrempel voor geld/poolclaims); geeft
      // null terug als geen handler pakt, dan valt dit door naar de AI hieronder.
      // In sparmodus slaan we dit over: dan wil je meedenken, niet iets doen.
      const gedaan = await intent.doeActie({ q, p, klaar, klaarStil, key, codenaam, sess, gezag });
      bevoegd();
      if (gedaan) return gedaan;
    }

    const metModel = !isAiVrij() && !!anthropic;
    const context = metModel ? modelContextBron(key) : null;
    const stand = standVan(key);
    const seintjes = fluisterSeintjes(key);
    // EDGE.md 14.4, niet bewaard
    const sch = scherm && scherm.regel ? scherm : null;
    /* EEN AANGEWEZEN OBJECT GAAT EERST NAAR DE STUURLUS (besluit van de eigenaar,
       12 oktober 2026; EDGE.md par. 14.4). Alleen als de server het object ZELF
       vond en geen eigen regel of handeling de vraag pakte. Niets in het
       geheugen: de route vraagt het gesprek opnieuw als de stuurlus niets zegt. */
    // wijst de vraag naar het object en noemt hij iets anders: vragen, niet raden
    if (sch && sch.verduidelijk && !sparModus) return Object.assign(klaar(sch.verduidelijk), { verduidelijking: true });
    if (sch && sch.stuurEerst && !sparModus) return { ok: true, pakte: false, stuurEerst: true };
    if (geheugen()) return geheugen();
    let tekst;
    const modelBron = () => !geheugen() && (!metModel || (gedeeld() && context()));
    modelBron.ververs = async () => !geheugen() && (!metModel || (await gedeeld.actueel() && await context.actueel()));
    const gewijzigd = () => ({ status: 409, error: 'Uw geheugen is gewijzigd. Stel uw vraag opnieuw.' });
    try {
      tekst = await metBroncontrole(modelBron,
        () => modelAntwoord({ key, codenaam, q, p, stand, seintjes, sch }));
    } catch (e) {
      const gewist = geheugen();
      if (gewist) return gewist;
      if (!await modelBron.ververs()) return gewijzigd();
      throw e;
    }
    if (geheugen()) return geheugen();
    if (!await modelBron.ververs()) return gewijzigd();
    // Alleen deze laag weet of het model antwoordde; de routermeting leest viaModel.
    if (tekst !== null) return Object.assign(klaar(tekst), { viaModel: true });
    // de eigen regels: persoonlijk waar het kan, eerlijk waar het moet
    const groet = p.weetjes.length ? 'Ik denk aan uw ' + p.weetjes.length + ' weetje(s). ' : '';
    const fluistert = seintjes.length ? ' Mijn seintjes: ' + seintjes.map(x => x.tekst).join(' | ') + '.' : '';
    if (stand.length || seintjes.length) return klaar(groet + (stand.length ? 'Dit speelt er nu voor u: ' + stand.join('; ') + '.' : 'Er staat niets open.') + fluistert + ' Vraag gerust door, of leer me iets met "onthoud dat...".');
    // niets persoonlijks te melden: pakte=false, zodat de app dit gesprek
    // aan de gewone gesprekslaag kan geven (het brein deed hier niets mee)
    const r = klaar(groet + 'Ik ben ' + wieBen(key) + '. Leer me kennen met "onthoud dat..." en vraag "wat weet je over mij" wanneer u wilt; wissen kan altijd. Ik kan ook zoeken en regelen: reserveren, uw 24 uur plannen, een Tik of een betaalverzoek.');
    r.pakte = false;
    return r;
  }



  return { fluisterZeg };
};
