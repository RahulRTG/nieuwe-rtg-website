/* Foundation OS, deel "vrijwilligerportaal": de vrijwilliger zelf.

   TOT NU TOE WAS DE VRIJWILLIGER EEN RIJ IN EEN REGISTER. Hij werd beheerd,
   gekoppeld, geëvalueerd en uitgeleend -- en hij kon nergens zelf kijken. Dat
   is niet alleen onaardig, het is ook slecht voor de organisatie: elke
   beschikbaarheid die iemand niet zelf kan bijwerken, wordt per WhatsApp
   doorgegeven en staat een maand later verkeerd in het systeem.

   DE CODE IS ZIJN INGANG, EN DAT BEPAALT WAT ER IN STAAT. Een vrijwilliger
   heeft geen RTG-account; hij krijgt een code van zijn coördinator (RTFV-...).
   Een code kan over een schouder worden meegelezen en op een gedeelde laptop
   blijven staan. Daarom staat er hier GEEN contactgegeven, geen adres en geen
   telefoonnummer -- ook niet dat van hemzelf. Hij weet zijn eigen nummer; het
   toevoegen levert hem niets op en levert een meelezer alles.

   WAT HIJ WEL ZIET: waar hij op staat, hoeveel uren er op zijn naam staan, of
   zijn VOG nog geldig is en wanneer die verloopt, en welke activiteiten
   eraan komen waar hij begeleider is.

   WAT HIJ NIET ZIET, EN WAAROM DAT ZO IS: de evaluaties die de organisatie
   over hem schrijft. Niet omdat hij er geen recht op heeft -- dat heeft hij,
   het is een persoonsgegeven -- maar omdat een inzageverzoek langs een mens
   hoort te lopen die het kan uitleggen, en niet langs een scherm dat een
   oordeel zonder context toont. Dat staat ook in het portaal zelf, met de weg
   ernaartoe. Stilzwijgend weglaten zou hier het verkeerde zijn.

   EN HIJ ZET ZIJN EIGEN VOG NIET. Dat is de grendel van deze module: een
   vrijwilliger die zijn eigen VOG-datum kan invullen, is precies geen VOG-
   controle meer. Beschikbaarheid, talen en vaardigheden zijn van hem; de
   VOG, de gedragscode en zijn status zijn van de organisatie. */

const { DAGDELEN } = require('./vrijwilligerdaden');

module.exports = (ctx) => {
  const { S, codelevenscyclus } = ctx;

  const DOEL = 'foundation-persoonsportaal';
  const SOORT = 'vrijwilliger';
  const SCOPE = {
    lezen: 'vrijwilliger:lezen', wijzigen: 'vrijwilliger:wijzigen', uren: 'vrijwilliger:uren'
  };
  const volg = (r, fn) => r && typeof r.then === 'function' ? r.then(fn) : fn(r);

  function vindCode(c, scope) {
    return volg(codelevenscyclus.controleer(c, { doel: DOEL, soort: SOORT, scope }, (staat, toegang) => {
      const bron = staat || S();
      const v = (bron.vrijwilligers || []).find(x =>
        x.id === toegang.onderwerp.id && x.persoonscode_id === toegang.id) || null;
      return v ? { v, staat: bron } : null;
    }), t => {
      if (!t.ok) return { fout: { status: t.status, error: t.error } };
      return { v: t.gebonden.v, staat: t.gebonden.staat, toegang: t.toegang };
    });
  }
  function metCode(c, scope, werk) {
    return codelevenscyclus.transactie(tx => {
      const staat = tx.staat || S();
      const t = tx.controleer(c, { doel: DOEL, soort: SOORT, scope }, (bron, toegang) =>
        ((bron || staat).vrijwilligers || []).find(x =>
          x.id === toegang.onderwerp.id && x.persoonscode_id === toegang.id) || null);
      if (!t.ok) return { status: t.status, error: t.error };
      return werk(staat, t.gebonden, t.toegang);
    });
  }
  const daden = require('./vrijwilligerdaden')(ctx);
  const { eigenBeeld, werkBij, urenDoor, urenVan } = daden;
  const aanmelding = require('./vrijwilligeraanmelding')(ctx, Object.assign({ DAGDELEN }, daden));

  function portaal(c) {
    return volg(vindCode(c, SCOPE.lezen), deur => {
      if (deur.fout) return deur.fout;
      const v = deur.v;
      if (v.status === 'gestopt') {
        return { status: 403, error: 'Uw vrijwilligerswerk bij RTF is afgerond. Wilt u weer meedoen, neem dan contact op met de afdeling.' };
      }
      return { ok: true, vrijwilliger: eigenBeeld(v, deur.staat) };
    });
  }

  // wat hij zelf mag bijwerken en doorgeven staat in ./vrijwilligerdaden.js
  const zetEigen = (c, b) => metCode(c, SCOPE.wijzigen, (staat, v) => werkBij(staat, v, b));
  const meldUren = (c, b) => metCode(c, SCOPE.uren, (staat, v) => urenDoor(staat, v, b));

  // stoppen met alleen een code; met een account gaat het via ./vrijwilligeraanmelding.js
  function stopMetCode(c) {
    let zeg = null;
    return volg(metCode(c, SCOPE.wijzigen, (staat, v) => {
      zeg = v.status === 'gestopt' ? null : aanmelding.stopRij(v, 'zelf', staat);
      return { ok: true, gestopt: true };
    }), r => { if (!r.error && zeg) zeg(); return r; });
  }

  /* De kantoorkant -- de code uitgeven en de gemelde uren bevestigen -- staat in
     ./vrijwilligerportaal-kantoor.js. Dat is de andere kant van dezelfde deur
     en het hoort bij elkaar; dit bestand liep tegen de 10 KB van
     keuringsregel 13. */
  const kantoor = require('./vrijwilligerportaal-kantoor')(ctx, { vindCode, urenVan, DOEL, SOORT, SCOPE });

  const account = require('./vrijwilligeraccount')(ctx, { metCode, deurIn: kantoor.deurIn, SCOPE });

  return { portaal, zetEigen, meldUren, account, codeVoor: kantoor.codeVoor,
    codeIntrekken: kantoor.codeIntrekken, codeRoteren: kantoor.codeRoteren,
    bevestigUren: kantoor.bevestigUren, weigerUren: kantoor.weigerUren, aanmelding, stopMetCode, vindCode, DAGDELEN, SCOPE };
};
module.exports.DAGDELEN = DAGDELEN;
