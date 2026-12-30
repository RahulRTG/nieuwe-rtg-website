/* Foundation OS, deel "vergeet": wat er bij de RTFoundation weggaat als een lid zijn account
   laat wissen (../vergeten.js). Elk deel weet zelf wat van het lid is en wat van een ander
   blijft; hier staat alleen wie er aan de beurt is. */
'use strict';
module.exports = ({ gift, aanmelding }) => ({
  vergeet(key, codenaam) {
    if (codenaam) gift.maand.vergeet(codenaam);
    if (key) aanmelding.vergeet(key);
  }
});
