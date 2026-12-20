'use strict';
/* DE INGANG VAN DE CACHE van ./audit-sqlite.js: leesBinnen maakt per lezing
   een ingang { meta, beeld, waarde, root, pending }, en die gaat ook naar
   buiten (auditMotor().snapshots()). De opslag leest waarde daarna nog op
   veel plekken (vernieuw, publiceer, bezit, vervangingen, pasToe, de
   bundel). Belofte: waarde ligt vast, niet schrijfbaar en niet
   configureerbaar. Wie de ingang in handen krijgt, kan er dus geen andere
   lezing en geen accessor op zetten: een toewijzing in strikte code en
   Object.defineProperty gooien, Reflect.set en Reflect.defineProperty
   geven false en een toewijzing in slordige code doet niets; de ingang
   houdt haar lezing. Getoetst: test/sqlite-audit-rijen.test.js ('een
   vervangen lezing of versie op de ingang (...)', de helper vervangLezing,
   ook de accessor die eerst een vreemde lezing geeft). Wat de ingang
   verder draagt (meta, root, pending) ligt niet vast. */
const VAST = Object.freeze({ __proto__: null, writable: false, configurable: false });
module.exports = (meta, beeld, waarde) => Object.defineProperty({ meta, beeld, waarde, root: null, pending: null }, 'waarde', VAST);
