/* Eén minimale inhoudsprojectie voor gevoelige meldingen, zowel vóór opslag
   als bij uitlezen en aflevering van oudere records. Geen trefwoordfilter:
   deze scopes kunnen willekeurige persoonlijke tekst bevatten. */
'use strict';
const { metDoel } = require('./meldingsdoel');
function projecteer(note) {
  if (note?.scope === 'identiteit') return { icon: 'schild', title: 'RTG', body: 'Er staat een nieuw bericht over uw identiteit voor u klaar.', scope: 'identiteit' };
  if (note?.scope === 'care') return { icon: 'pas', title: 'RTG', body: 'Er staat een nieuw bericht voor u klaar.', scope: 'care' };
  if (note?.scope === 'fluister') return { icon: 'berichten', title: 'Rahul',
    body: 'Open Rahul om verder te sparren of je herinneringen te bekijken.', scope: 'fluister' };
  return note;
}
function gelezen(note) {
  const inhoud = projecteer(note);
  if (inhoud === note) return note;
  // Alleen bestaande bezorgmetadata; geen verspreiding van onbekende velden.
  const uit = { ...inhoud };
  if (typeof note.id === 'string' || typeof note.id === 'number') uit.id = note.id;
  if (typeof note.at === 'string') uit.at = note.at;
  if (typeof note.read === 'boolean') uit.read = note.read;
  if (note.broadcast === true) uit.broadcast = true;
  return uit;
}
function event(naam, data) {
  if (naam === 'notify' || naam === 'veilig') return metDoel(gelezen(data));
  if (naam === 'hello' && Array.isArray(data?.unread)) return { ...data, unread: data.unread.map(n => metDoel(gelezen(n))) };
  return data;
}
// Buiten de aangemelde app is ieder domein inhoudsarm, ook onbekende scopes.
// Geen codenaam, doel, route of tag in een providerpayload of op het slotscherm.
function push() {
  return { title: 'RTG', body: 'Er staat een nieuw bericht voor u klaar.', icon: '/icon.svg' };
}
const persoonlijk = note => ['care', 'fluister', 'identiteit'].includes(note?.scope);
module.exports = Object.assign(projecteer, { gelezen, event, push, persoonlijk });
