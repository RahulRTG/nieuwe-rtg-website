/* De Theater-videostroom: een begrensd sessieticket en byte-ranges.
   Elke opening toetst opnieuw de sessie en de toegang tot deze video. */
'use strict';
const fs = require('fs');
const rem = require('../../rem');
module.exports = ({ app, resolveSession, sessiestroom, theaterStreamVan }) => {
  const kijkRem = rem({ windowMs: 60000, limit: 240,
    handler: (req, res) => res.status(429).end() });
  /* Kijken: het video-element kan geen Authorization-header sturen. De sessie
     stond daarom als ?token= in het adres; nu ruilt het scherm hem eerst voor
     een KIJKTICKET (POST /api/stroom/ticket, stroom `theater-kijk`, id = de
     video) en staat alleen dat ticket in het adres. Een <video> vraagt
     hetzelfde adres meerdere keren op (laden, spoelen: Range-verzoeken), dus dit
     ticket is niet eenmalig maar BEGRENSD: vijf minuten, een geteld aantal
     openingen, en alleen voor DEZE video van DEZE sessie -- en bij elke opening
     wordt de sessie opnieuw getoetst. Een volledig token in ?token= krijgt 401.
     Met een Range-header komt precies het gevraagde stuk terug (206): soepel
     spoelen, byte voor byte het origineel. */
  /* Het ticket vraagt alleen een LEDENsessie; of deze video voor dit lid
     bestaat beslist de deur zelf bij het openen (404, zoals altijd) -- zo
     verraadt de ruil niet welke ids er zijn. */
  const kijkSessie = (raw) => {
    const sess = resolveSession(raw);
    return sess && sess.tier !== 'guest' ? sess : null;
  };
  sessiestroom.soort('theater-kijk', { geldig: raw => !!kijkSessie(raw), metBij: true,
    geldigMs: 5 * 60000, maxGebruik: 600 });
  app.get('/api/theater/kijk/:id', kijkRem, async (req, res) => {
    if (req.query.token !== undefined) return res.status(401).end();
    const id = String(req.params.id || '');
    const uit = await sessiestroom.open('theater-kijk', req.query.ticket, id);
    if (!uit.ok) return res.status(uit.status || 401).end();
    const sess = kijkSessie(uit.token);
    if (!sess) return res.status(401).end();
    const v = theaterStreamVan(id, sess.key);
    if (!v) return res.status(404).end();
    const range = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ''));
    if (range && (range[1] || range[2])) {
      const start = range[1] ? Number(range[1]) : Math.max(0, v.bytes - Number(range[2]));
      const eind = range[1] && range[2] ? Math.min(Number(range[2]), v.bytes - 1) : v.bytes - 1;
      if (!(start >= 0 && start <= eind)) return res.status(416).setHeader('Content-Range', 'bytes */' + v.bytes).end();
      res.writeHead(206, { 'Content-Type': v.type, 'Accept-Ranges': 'bytes',
        'Content-Length': eind - start + 1, 'Content-Range': 'bytes ' + start + '-' + eind + '/' + v.bytes });
      return fs.createReadStream(v.pad, { start, end: eind }).pipe(res);
    }
    res.writeHead(200, { 'Content-Type': v.type, 'Accept-Ranges': 'bytes', 'Content-Length': v.bytes });
    fs.createReadStream(v.pad).pipe(res);
  });

};
