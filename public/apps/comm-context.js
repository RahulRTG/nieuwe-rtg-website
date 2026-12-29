/* Het geselecteerde gesprek gebruikt dezelfde Edge-context en objectpoort.
   Berichtinhoud, deelnemers en concepttekst blijven bij Communicatie. */
(function (w, d) {
  'use strict';
  function token() { try { return w.localStorage.getItem('rtg_member_token') || ''; } catch (e) { return ''; } }
  var object = null, titel = d.title, beginToken = token();
  function sessieActueel() { return !!beginToken && beginToken === token(); }
  function publiceer() {
    if (!sessieActueel()) { object = null; d.title = titel; }
    if (w.RTGAdaptief) w.RTGAdaptief.context({ bron: 'sociaal.comm', titel: object ? d.title : titel,
      acties: ['sociaal.context'], object: object });
  }
  w.RTGCommContext = { sessieActueel: sessieActueel, publiceer: publiceer, zet: function (gesprek) {
    object = gesprek && /^gsp_[a-f0-9]{16}$/.test(gesprek.id || '') && sessieActueel()
      ? { soort: 'gesprek', id: gesprek.id } : null;
    d.title = object ? gesprek.titel || titel : titel;
    if (object) {
      var url = new URL(w.location.href); url.searchParams.set('gesprek', object.id);
      w.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
    publiceer();
  } };
  w.addEventListener('storage', publiceer);
})(window, document);
