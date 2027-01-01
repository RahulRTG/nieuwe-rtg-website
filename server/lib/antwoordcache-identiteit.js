'use strict';
// Identiteitslezingen bereiken steeds de actuele domeinpoort en bron.
// Schrijfherhalingen hieronder blijven bij hun bestaande domeineigenaar.
module.exports = Object.freeze([
  // De bijlesmotor bewaart vraagontvangsten bij het actuele gesprek.
  'POST /api/bijles/vraag',
  'POST /api/foundation/school/bijles/vraag',
  'POST /api/bijles/gesprek',
  'POST /api/foundation/school/bijles/gesprek',
  'POST /api/auth/me',
  'POST /api/privacy/export',
  'POST /api/mijn/gegevens',
  'POST /api/mijn/sessies',
  'POST /api/member/naam/lijst',
  'POST /api/member/naam/wie',
  'POST /api/chat/history',
  'POST /api/chat/send',
  'POST /api/ai',
  // Gezinscontacten herlezen het profieltoken; commDm bewaakt schrijfretries.
  'POST /api/rtf/social/dm',
  'POST /api/rtf/social/dm/send',
  'POST /api/rtf/social/connections',
  'POST /api/rtf/social/find',
  'POST /api/rtf/social/pin',
  'POST /api/rtf/social/pin/zoek',
  'POST /api/rtf/social/pin/connect',
  'POST /api/rtf/social/pin/live',
  'POST /api/rtf/social/pin/live/kijk',
  'POST /api/rtf/social/pin/live/verbind',
  'POST /api/rtf/social/connect',
  'POST /api/rtf/social/respond',
  'POST /api/rtf/social/oudervoeg',
  'POST /api/rtf/social/connect/intrek',
  'POST /api/rtf/link/los',
  'POST /api/rtf/link/koppelingen',

  // Chat en contacten herlezen toegang; commDm bezit de schrijfretry.
  'POST /api/member/dm',
  'POST /api/member/dm/send',
  'POST /api/member/connections',
  'POST /api/member/find',
  'POST /api/office/inzage', // iedere naamlezing vraagt actuele sessie en tijdelijk recht
  // Werkgeversinzage vraagt opnieuw bevoegdheid en naamvrijgave, ook bij retries.
  'POST /api/supplier/metier/naam',
  // Naamaflevering en toestemming worden bij iedere retry opnieuw beoordeeld.
  'POST /api/member/naam/delen/bereid',
  'POST /api/member/naam/delen/activeer',
  'POST /api/member/naam/delen/lees',
]);
