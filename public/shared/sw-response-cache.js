/* Cache Storage handhaaft Cache-Control niet. Deze grens bezit het bewaren
   van netwerkantwoorden; navigatie en offline terugval blijven bij sw.js. */
'use strict';
self.RTGCacheResponse = async function (naam, request, response) {
  if (!response || !response.ok) return response;
  const beleid = response.headers.get('cache-control') || '';
  const prive = /(?:^|,)\s*(?:no-store|private)(?:\s|=|,|$)/i.test(beleid);
  try {
    const cache = await caches.open(naam);
    if (prive) await cache.delete(request);
    else await cache.put(request, response.clone());
  } catch (_) { /* Een cachefout verandert een netwerkantwoord niet. */ }
  return response;
};
