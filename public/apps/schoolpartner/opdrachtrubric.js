/* RTG School Partner: een opdracht beginnen vanuit een leerdoel, en de rubric
   als tekst. Hoort bij ./opdrachten.js, dat het formulier tekent. */
window.SPart = window.SPart || {};
(function () {
  /* De rubric als tekst: een criterium per regel, "naam | niveau=punten,
     niveau=punten". Sneller te typen dan twintig vakjes. */
  function naarTekst(rubric) {
    return rubric.map(function (c) {
      return c.naam + ' | ' + c.niveaus.map(function (n) { return n.naam.replace(/,/g, '') + '=' + n.punten; }).join(', ');
    }).join('\n');
  }
  function naarRubric(tekst) {
    return tekst.split('\n').filter(function (r) { return r.trim(); }).map(function (r) {
      var ix = r.lastIndexOf('|');
      return { naam: (ix < 0 ? r : r.slice(0, ix)).trim(), niveaus: ix < 0 ? [] : r.slice(ix + 1).split(',').map(function (n) {
        var i = n.lastIndexOf('=');
        return { naam: (i < 0 ? n : n.slice(0, i)).trim(), punten: i < 0 ? NaN : Number(n.slice(i + 1)) };
      }) };
    });
  }

  window.SPart.naarRubric = naarRubric;
  // wat de leraar al schreef, blijft staan; alleen lege velden worden gevuld
  window.SPart.opdrachtBegin = function (q, kl, meld) {
    function begin() {
      kl('/school/opdracht/rubric-concept', { doel: q('opdDoel').value.trim() }).then(function (r) {
        if (r.body.error) return meld(r.body.error);
        q('opdRubric').value = naarTekst(r.body.rubric);
        q('opdTitel').value = q('opdTitel').value || r.body.titel;
        q('opdUitleg').value = q('opdUitleg').value || r.body.opdracht;
        q('opdVak').value = q('opdVak').value || r.body.vak;
        q('opdLet').textContent = r.body.let || '';
        meld(r.body.uitleg);
      });
    }
    q('opdConcept').addEventListener('click', begin);
    /* Vanuit de lijst met leerdoelen. Staat er al iets in het formulier, dan
       vraagt dit eerst of dat weg mag. */
    window.SPart.opdrachtVoor = function (doel) {
      var velden = ['opdTitel', 'opdUitleg', 'opdVak', 'opdRubric'];
      if (velden.some(function (id) { return q(id).value.trim(); }) &&
        !window.confirm('Er staat al een opdracht in het formulier. Die vervangen?')) return;
      velden.forEach(function (id) { q(id).value = ''; });
      q('opdDoel').value = doel; begin(); q('opdVorm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  };
})();
