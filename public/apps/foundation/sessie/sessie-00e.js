/* Eigen toestelwerk in de bestaande profielopslag. De eigenaar bepaalt het
   schema; Edge ontvangt nooit de inhoud. Geen account- of domeinvervanging. */
  function lokaalWerk(naam, valideer) {
    if (!/^[a-z][a-z-]{0,40}$/.test(naam) || naam !== paginaSleutel() || typeof valideer !== 'function')
      throw new Error('Ongeldige eigenaar voor toestelwerk');
    var s = lees(), identiteit = profielSleutel(s), key = s && s.profiel && s.profiel.id && s.code && s.token
      ? 'rtf_' + naam + '_' + s.code + '_' + s.profiel.id : null;
    var versie = null, onzeker = null, geladen = false, ongeldig = false;
    function eigenaarActueel() { return !!key && identiteit === profielSleutel(lees()); }
    function geldig() {
      return eigenaarActueel() && !!toegangBewijs &&
        toegangBewijs.identiteit === identiteit && toegangBewijs.app === naam;
    }
    return {
      geldig: geldig, eigenaarActueel: eigenaarActueel,
      lees: function () {
        if (!geldig()) throw new Error('Toegang tot eigen werk is niet bevestigd');
        try {
          var raw = localStorage.getItem(key);
          if (raw !== null && raw.length > 65536) throw new Error('Bewaard werk is te groot');
          var value = raw === null ? null : JSON.parse(raw);
          if (raw !== null && (raw.length > 65536 || !valideer(value))) throw new Error('Ongeldig bewaard werk');
          versie = raw; geladen = true; return value;
        } catch (e) { ongeldig = true; throw e; }
      },
      bewaar: function (value) {
        if (!geldig() || !geladen || ongeldig) return false;
        try {
          if (!valideer(value)) return false;
          var raw = JSON.stringify(value);
          if (raw.length > 65536) return false;
          var huidig = localStorage.getItem(key);
          // Controleer een onbevestigde lokale schrijf vóór enige herhaling.
          // Alleen de exacte eigen poging kan als alsnog bewaard gelden.
          if (onzeker !== null) {
            if (huidig === onzeker) { versie = huidig; onzeker = null; }
            else if (huidig === versie) onzeker = null;
            else return false;
          }
          if (huidig !== versie) return false;
          if (raw === versie) return true;
          onzeker = raw;
          localStorage.setItem(key, raw);
          if (localStorage.getItem(key) !== raw) return false;
          versie = raw; onzeker = null; return true;
        } catch (e) { return false; }
      }
    };
  }
