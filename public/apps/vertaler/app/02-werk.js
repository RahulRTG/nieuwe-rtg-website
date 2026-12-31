  // De Vertaler bezit de inhoud; Edge krijgt uitsluitend een checkpoint-ID.
  // Oude, ongebonden toestelgeschiedenis wordt niet aan een account toegewezen.
  var werkGewijzigd = false, werkGereed = false;
  function bewaarWerk() {
    werkVeilig = false;
    if (!werkGereed || !werkKey || !zelfdeSessie()) return false;
    try {
      var value = JSON.stringify({ version: 1, hist: hist, vast: vast,
        draft: { text: $('#invoer').value, van: $('#taalVan').value, naar: $('#taalNaar').value } });
      if (value.length > 262144) return false;
      // Een tweede venster mag nieuwere invoer niet met een oud concept vervangen.
      var huidig = localStorage.getItem(werkKey);
      if (werkOnzeker !== null) {
        if (huidig === werkOnzeker) { werkVersie = huidig; werkOnzeker = null; }
        else if (huidig === werkVersie) werkOnzeker = null;
        else return false;
      }
      if (huidig !== werkVersie) return false;
      if (value === werkVersie) { werkVeilig = true; return true; }
      werkOnzeker = value;
      localStorage.setItem(werkKey, value);
      werkVeilig = localStorage.getItem(werkKey) === value;
      if (werkVeilig) { werkVersie = value; werkOnzeker = null; }
    } catch (e) { werkVeilig = false; }
    return werkVeilig;
  }
  function openWerk() {
    return fetch('/api/auth/me', { method: 'POST', signal: transport.signal,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: '{}' })
      .then(function (r) { if (!r.ok) throw new Error('access-denied'); return r.json(); })
      .then(function (j) {
        if (!zelfdeSessie()) throw new Error('owner-missing');
        // Een gast mag de bestaande vertaalfunctie gebruiken, maar bezit geen
        // aantoonbaar account voor het openen of bewaren van toestelgegevens.
        if (!j.user || j.user.account !== true || !Number.isSafeInteger(j.user.id)) return;
        werkKey = 'rtg_vertaal_eigen_v1:' + j.user.id;
        var raw = localStorage.getItem(werkKey);
        werkVersie = raw;
        if (!raw) return;
        if (raw.length > 262144) throw new Error('invalid-work');
        var saved = JSON.parse(raw);
        function rows(value, max) {
          if (!Array.isArray(value) || value.length > max || value.some(function (r) {
            return !r || typeof r.van !== 'string' || typeof r.naar !== 'string';
          })) throw new Error('invalid-work');
          return value;
        }
        if (saved.version !== 1 || !saved.draft || ['text','van','naar'].some(function (k) { return typeof saved.draft[k] !== 'string'; })) throw new Error('invalid-work');
        hist = rows(saved.hist, 20); vast = rows(saved.vast, 50); hersteld = saved.draft;
      });
  }
  function sluitSessie() {
    if (zelfdeSessie()) return;
    transport.abort(); clearTimeout(wacht); clearTimeout(meldT);
    if (spraak) spraak.abort();
    wisResultaat(); hist = []; vast = []; werkKey = null; hersteld = null; werkVeilig = false; werkOnzeker = null;
    $('#invoer').value = ''; $('#uitPaneel').textContent = ''; tekenLijsten();
    meld('Uw toegang is veranderd. Open Vertaler opnieuw.');
  }
  window.addEventListener('storage', sluitSessie);
  window.addEventListener('rtf-session-changed', sluitSessie);
  window.addEventListener('pagehide', function () {
    clearTimeout(wacht); wisResultaat();
    if (spraak) { var actief = spraak; spraak = null; actief.abort(); }
  });
  window.addEventListener('pageshow', function (e) { if (e.persisted && zelfdeSessie()) vertaal(); });
  window.addEventListener('beforeunload', function (e) {
    if (zelfdeSessie() && $('#invoer').value && !bewaarWerk()) { e.preventDefault(); e.returnValue = ''; }
  });
  window.RTGVertaler = { edgeCheckpoint: function () {
    if (spraak || !zelfdeSessie() || !bewaarWerk()) return { saved: false };
    return { saved: true, id: 'vertaler:werk:v1' };
  } };
