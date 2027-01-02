/* Genootschap (deelmodule): eruit gaan. Zelf vertrekken, eruit gezet worden, of een
   uitnodiging niet aannemen.

   WIE WEG IS, HOUDT GEEN STOEL BEZET. Zijn antwoord op een bijeenkomst die nog komt gaat mee,
   zodat zijn plaats vrij is voor een ander. Een wachtlijst is er met opzet niet (zie
   bijeenkomst.js). Wat geweest is blijft staan: dat was zo. */
'use strict';
const tijdzone = require('../tijdzone');
module.exports = ({ S, groepMet, isLid, save, codenaamVan, notify, melding }) => {
  const meld = (key, body) => { try { if (notify) notify(key, { title: 'Genootschap', body }); } catch (e) {} };

  function neemLidWeg(gr, key) {
    gr.leden = (gr.leden || []).filter(l => l.key !== key);
    const vandaag = tijdzone.datumIn();
    for (const b of S().bijeenkomst[gr.id] || []) if (b.datum >= vandaag && b.antwoorden) delete b.antwoorden[key];
  }

  /* Vertrekken. De laatste beheerder kan niet weg zonder eerst iemand anders
     beheerder te maken -- anders blijft er een groep achter die niemand meer
     kan opruimen. */
  function genootschapVerlaten(sess, id) {
    const gr = groepMet(id);
    if (!gr) return { error: 'Dit genootschap bestaat niet.' };
    if (!isLid(gr, sess.key)) return { error: 'Je bent hier geen lid van.' };
    const beheerders = (gr.leden || []).filter(l => l.rol === 'beheerder');
    if (beheerders.length === 1 && beheerders[0].key === sess.key && gr.leden.length > 1) {
      return { error: 'Je bent de enige beheerder. Maak eerst iemand anders beheerder.' };
    }
    neemLidWeg(gr, sess.key);
    if (!gr.leden.length) {
      const g = S();
      g.groepen = g.groepen.filter(x => x.id !== gr.id);
      delete g.prikbord[gr.id];
      delete g.bijeenkomst[gr.id];
      if (melding) melding.plekWeg('prikbord', gr.id + '-');
    }
    save();
    return { ok: true };
  }

  // Eruit gezet door een beheerder; wie dat mag staat in beheer.js. Hij hoort het zelf ook.
  function haalEruit(gr, key) {
    neemLidWeg(gr, key);
    save();
    meld(key, 'Een beheerder heeft je lidmaatschap beëindigd: ' + gr.naam);
  }

  /* Een uitnodiging niet aannemen. De beheerders wachtten op een antwoord en krijgen het een
     keer; opnieuw uitnodigen kan, en dan beslist het lid opnieuw. */
  function slaAf(sess, id) {
    const gr = groepMet(id);
    if (!gr || !(gr.uitnodigingen || []).includes(sess.key)) return { error: 'Er ligt hier geen uitnodiging voor je.', status: 404 };
    gr.uitnodigingen = gr.uitnodigingen.filter(k => k !== sess.key);
    save();
    for (const l of gr.leden || []) if (l.rol === 'beheerder') meld(l.key, codenaamVan(sess.key) + ' neemt de uitnodiging niet aan: ' + gr.naam);
    return { ok: true };
  }

  return { vertrek: genootschapVerlaten, haalEruit, slaAf };
};
