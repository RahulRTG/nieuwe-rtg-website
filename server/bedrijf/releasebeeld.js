/* Releasehistorie lezen verandert geen opslag. Ook teruggedraaide releases
   blijven meetellen; de bestaande grens van 200 geldt alleen voor de rijen. */
'use strict';
module.exports = (releases, omgeving, omgevingen) => {
  const rijen = Object.values(releases || {})
    .filter(r => !omgeving || r.omgeving === String(omgeving))
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
  return { ok: true, aantal: rijen.length, releases: rijen.slice(0, 200),
    teruggedraaid: rijen.filter(r => r.teruggedraaid).length, omgevingen };
};
