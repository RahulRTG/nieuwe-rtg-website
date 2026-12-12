/* Eenmalige toelating bij een Foundation-activiteit. Toetst actuele
   inschrijving, oudertoestemming en code binnen dezelfde collectietransactie. */
'use strict';
module.exports = ({ bearer, transactie, open, beeld, DOEL, SCOPE, nu }) => {
  /* Elke weigering een eigen zin: aan de deur is "er ging iets mis" onbruikbaar.
     Zoeken vergelijkt elke hash (timingSafeEqual) en stopt niet bij een treffer. */
  function inchecken(req, id, checkinCode) {
    const gezocht = bearer.hash(String(checkinCode || '').slice(0, 80));
    return transactie(staat => {
      const o = open(req, id, staat);
      if (!o.ok) return o;
      const a = o.a;
      let i = null;
      for (const x of a.inschrijvingen || [])
        if (bearer.zelfdeHash(x && x.checkin_toegang && x.checkin_toegang.code_hash, gezocht)) i = x;
      if (!i) return { status: 404, error: 'Deze incheckcode hoort niet bij deze activiteit.' };
      if (i.status === 'afgemeld') return { status: 400, error: i.codenaam + ' heeft zich afgemeld voor deze activiteit.' };
      if (i.status === 'wachtlijst') {
        return { status: 403, error: i.codenaam + ' staat op de wachtlijst en heeft nog geen plek. Meld iemand af of verhoog de capaciteit.' };
      }
      if (i.minderjarig && !i.oudertoestemming) {
        return { status: 403, error: 'Voor ' + i.codenaam + ' staat geen toestemming van de ouders vastgelegd. Zonder die toestemming doet een minderjarige niet mee.' };
      }
      if (i.status === 'aanwezig') return { ok: true, alBinnen: true, activiteit: beeld(a), bericht: i.codenaam + ' was al ingecheckt.' };
      const t = i.checkin_toegang, onderwerp = (t && t.onderwerp) || {};
      const reden = onderwerp.activiteit !== a.id || onderwerp.inschrijving !== i.id ? 'verkeerd-onderwerp'
        : bearer.reden(t, { doel: DOEL, scope: SCOPE });
      if (reden) return { status: 403, error: 'Deze incheckcode is niet meer geldig (' + reden + '). Maak een nieuwe code voor ' + i.codenaam + '.' };
      bearer.gebruik(t);
      i.status = 'aanwezig';
      i.binnenAt = nu();
      if (a.status === 'open' || a.status === 'vol') a.status = 'bezig';
      return { ok: true, activiteit: beeld(a),
        fototoestemming: !!i.fototoestemming,
        bericht: i.codenaam + ' is binnen.' +
          (i.fototoestemming ? '' : ' Let op: geen toestemming voor foto\'s.') };
    });
  }

  return { inchecken };
};
