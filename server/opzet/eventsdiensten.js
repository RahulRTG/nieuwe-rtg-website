/* De zaakrouter krijgt eventhandelingen en een gebonden coachbeurt.
   Het procesgeheugen en interne planningshelpers blijven bij de eventdienst. */
'use strict';
module.exports = ({ crypto, sectiesForOrder }) => {
  const { maakEvents, ALT_IDEE } = require('../kern/events');
  const dienst = maakEvents({ crypto, sectiesForOrder });
  return require('./dienstinterface')({ ...dienst, ALT_IDEE }, [
    'ALT_IDEE', 'cateringDishes', 'coachBeurt', 'coachRules', 'eventCovers',
    'fallbackRunsheet', 'parseRunsheetText', 'runItem', 'sortRunsheet'
  ]);
};
