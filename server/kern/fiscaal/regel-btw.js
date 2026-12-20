'use strict';
const { btwCenten } = require('../afgeleid');
// Eén regellezing voor aangifte, herkomst en toezicht. Gewone facturen volgen
// dezelfde afrondregel als de maandboekhouding. De canonieke creditmotor
// bewaart de cumulatieve verdeling: opnieuw afronden per deelcredit kan bij
// volledige correctie een cent laten staan. Gewone factuurinvoer kan dat
// vastgelegde veld niet aanleveren.
module.exports = r => {
  const inclC = Math.round((Number(r.incl) || 0) * 100), tarief = Number(r.btw) || 0;
  const vast = Number.isSafeInteger(r.btwVastCenten) && inclC < 0 &&
    r.btwVastCenten <= 0 && r.btwVastCenten >= inclC;
  return { inclC, btwC: vast ? r.btwVastCenten : btwCenten(r.incl, tarief), tarief };
};
