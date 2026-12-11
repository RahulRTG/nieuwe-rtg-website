/* De bevoegdheid voor een stemming: documentniveau, leeftijd en herkomst.
   Deze toets registreert geen stem en wijzigt geen verkiezing. */
'use strict';
const { voldoet } = require('../betrouwbaarheid');
module.exports = ({ lidstandVan }) => {
  /* WIE ER MAG STEMMEN, en waarom die poort er staat.

     Hiervoor was de enige eis "ingelogd en geen gast". Daarmee stond een
     stemming open voor iedereen die een e-mailadres kon bedenken, en "een mens,
     een stem" was een aanname in plaats van iets dat werd nagegaan.

     DRIE EISEN, en ze doen elk iets anders:

       niveau     minstens A3: RTG heeft het identiteitsbewijs gezien. Zonder
                  dat is er geen grond om te geloven dat twee accounts twee
                  mensen zijn.
       leeftijd   18 of ouder -- de gewone ondergrens voor een stem.
       herkomst   die leeftijd moet van het DOCUMENT komen en niet uit het
                  aanmeldformulier. Dit is de plek waar dat verschil het meest
                  telt: een zelf ingetypte geboortedatum is precies zo hard als
                  de wens om mee te doen.

     DE EIS STAAT OP DE VERKIEZING en niet in deze functie: een raadgevend
     referendum onder leden mag lichter zijn dan een bindende stemming, en dat
     hoort de ambtenaar te kunnen zetten in plaats van een programmeur. Zonder
     opgave gelden de drie hierboven.

     DE UITKOMST GAAT ALTIJD MEE NAAR HET SCHERM, ook als hij nee is. Een
     stemknop die verdwijnt zonder uitleg leest als een storing; deze zegt wat
     er ontbreekt en wat eraan te doen is. */
  const EIS_STANDAARD = { niveau: 'A3', leeftijd: 18, uitDocument: true };
  function stemrecht(key, v) {
    const eis = Object.assign({}, EIS_STANDAARD, (v && v.eis) || {});
    if (!key) return { ok: false, reden: 'Log in om te kunnen stemmen.', eis };
    const st = typeof lidstandVan === 'function' ? lidstandVan(key) : null;
    if (!st) return { ok: false, reden: 'De ledenstand is niet op te halen; stemmen kan nu niet.', eis };
    const uit = { eis, niveau: st.niveau, leeftijd: st.leeftijd, leeftijdBron: st.leeftijdBron };
    if (!st.account) return Object.assign(uit, { ok: false,
      reden: 'Stemmen hoort bij een eigen RTG-account; een gast of demo-persona heeft er geen.' });
    if (!voldoet(st.niveau, eis.niveau)) return Object.assign(uit, { ok: false,
      reden: 'Voor deze stemming is niveau ' + eis.niveau + ' nodig en u staat op ' + st.niveau.id +
        ' (' + st.niveau.naam + '). Laat uw identiteitsbewijs door RTG controleren.' });
    if (st.leeftijd == null || st.leeftijd < eis.leeftijd) return Object.assign(uit, { ok: false,
      reden: 'Stemmen kan vanaf ' + eis.leeftijd + ' jaar.' });
    if (eis.uitDocument && st.leeftijdBron !== 'paspoort') return Object.assign(uit, { ok: false,
      reden: 'Uw geboortedatum staat nog zoals u hem zelf opgaf. Voor een stemming telt de datum van uw ' +
        'identiteitsbewijs; RTG neemt die over bij de controle.' });
    return Object.assign(uit, { ok: true, reden: null });
  }

  return { stemrecht };
};
