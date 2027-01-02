/* De pending-outbox en de bevestigde Redis-intrekking zijn dezelfde keten.
   Een reeds gepubliceerde rij kan uit de outbox weg zijn; notificaties alleen
   bewijzen daarom geen actuele bevoegdheid. Lees de gevraagde sleutels gericht. */
'use strict';

module.exports = async ({ outbox, vinger, sid, goedeSid, lever, bus, prefix, geldig, gereed, actueel }) => {
  const onzeker = () => Object.assign(new Error('De gedeelde intrekkingsbron is niet controleerbaar.'),
    { code: 'INTREKOPSLAG_ONZEKER' });
  if (!outbox || typeof outbox.gedeeld !== 'function') throw onzeker();
  if (typeof vinger !== 'string' || !/^[a-f0-9]{64}$/.test(vinger)) throw onzeker();
  const sleutels = ['token:' + vinger];
  if (goedeSid(sid)) sleutels.push('sessie:' + sid);
  const pending = await outbox.gedeeld(sleutels);
  if (!actueel() || !Array.isArray(pending)) throw onzeker();
  for (const rij of pending) {
    const bericht = rij && { versie: 1, soort: rij.soort, waarde: rij.waarde, verloopt: rij.verloopt };
    if (!geldig(bericht) || !sleutels.includes(rij.soort + ':' + rij.waarde)) throw onzeker();
    lever(bericht);
  }
  if (!process.env.REDIS_URL && bus?.soort !== 'redis') return;
  try {
    if (!bus || bus.soort !== 'redis' || typeof bus.lees !== 'function' || !actueel() || !gereed()) throw onzeker();
    const rijen = await bus.lees(sleutels.map(k => prefix + k));
    if (!actueel() || !gereed() || !Array.isArray(rijen) || rijen.length !== sleutels.length) throw onzeker();
    for (let i = 0; i < rijen.length; i++) {
      const rij = rijen[i];
      if (rij === null) continue;
      if (!geldig(rij) || rij.soort + ':' + rij.waarde !== sleutels[i]) throw onzeker();
      lever(rij);
    }
  } catch (_) { throw onzeker(); }
};
