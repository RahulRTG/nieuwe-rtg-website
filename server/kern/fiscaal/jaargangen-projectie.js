/* De actuele fiscale tabel projecteren uit haar vaste basis en jaargangen.
   De eigenaar van de jaargangen levert de lezers; deze module bewaart niets. */
'use strict';
const { isDatum, diep, opVolgorde } = require('./jaargangen-tijdlijn');
module.exports = ({ TABEL, BASIS, bak, lijstVan, vandaag, voegSamen }) => {
  /* ---------- projecteren ---------- */
  /* De huidige stand op de GEDEELDE tabel zetten. Dit is wat de Regelwacht
     voorheen `herstelOverlay` noemde, met een verschil dat ertoe doet: een
     wijziging die pas volgende maand ingaat, ligt klaar en doet nog niets --
     dezelfde eigenschap als een payroll-jaargang 2027 die in november binnenkomt.
     Dat was voorheen onmogelijk: de overlay kende geen ingangsdatum, dus alles
     wat binnenkwam gold meteen. */
  function projecteer(datum) {
    const d = isDatum(datum) ? String(datum).slice(0, 10) : vandaag();
    let landen = 0, wachtend = 0;
    for (const l of Object.keys(bak())) {
      if (!TABEL[l] || !BASIS[l]) continue;
      const lijst = opVolgorde(lijstVan(l));
      const actief = lijst.filter(j => j.geldigVanaf <= d);
      wachtend += lijst.length - actief.length;
      /* Terug naar de basis en opnieuw opbouwen, en niet "het verschil erbij".
         Een wijziging die is ingetrokken of een ingangsdatum die is verzet, moet
         ook echt kunnen VERDWIJNEN uit het beeld; stapelen op wat er staat laat
         een teruggedraaide wijziging voor altijd staan.

         Daarom wordt een land met NUL actieve wijzigingen hier niet
         overgeslagen. Dat deed dit blok wel, en dan bleef juist het geval waar
         het om gaat -- de laatste wijziging valt weg -- op de oude stand staan.
         Gevonden door test/fiscaal-jaargangen.test.js, die precies dat doet. */
      voegSamen(TABEL[l], diep(BASIS[l]));
      for (const j of actief) voegSamen(TABEL[l], j.wijzigingen);
      if (actief.length) landen++;
    }
    return { landen, wachtend, op: d };
  }

  return { projecteer };
};
