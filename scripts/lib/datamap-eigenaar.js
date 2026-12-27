/* DRAAIT EEN BEHEEROPDRACHT ALS DE GEBRUIKER VAN DE APP?

   Een bestand dat hier (opnieuw) wordt neergezet krijgt de gebruiker van dit proces,
   ook de wachtrij die SQLite naast zijn database zet. Als root over de datamap van de
   app kan zij haar eigen gegevens daarna niet meer lezen.

   Geeft de reden om te stoppen, of niets. */
'use strict';
const fs = require('node:fs');
module.exports = map => {
  if (!process.getuid || !fs.existsSync(map)) return null;
  const eigenaar = fs.statSync(map).uid, ik = process.getuid();
  return eigenaar === ik ? null : 'De datamap ' + map + ' is van gebruiker ' + eigenaar + ' en dit draait als ' + ik + '. Draai het als die gebruiker.';
};
