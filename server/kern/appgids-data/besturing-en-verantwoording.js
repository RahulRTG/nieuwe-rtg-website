/* App-gids voor RTG-besturing, afdelingen en controleerbare routedossiers. */
const G = require('./entry');
module.exports = {
  '/apps/rtgkantoor.html': G('Het RTG Kantoor: het huis van de eigen RTG AI, die meeleest, zichzelf traint en pas na uw knop het roer krijgt.',
    ['Volg de gereedheid: dekking en ervaring groeien door mee te lezen', 'De AI meldt zelf wanneer hij er klaar voor is', 'Geef het roer met de knop; daarna draait het routinewerk automatisch door, en de terug-knop is altijd van u'],
    'De AI adviseert, de mens beslist: overnemen kan alleen via uw knop, en aan het roer doet hij uitsluitend het veilige routinewerk.'),
  '/apps/routedekking.html': G('De routedekking: elke route die dit huis heeft, en of een toets hem ooit echt heeft aangeroepen.',
    ['Lees de stand: in orde, niet 100% of niet gemeten',
     'Zoek een route op, of filter op alleen de routes zonder toets',
     'Kijk per domein waar de gaten zitten'],
    'Het cijfer is geen bewaard getal maar een vergelijking: het bewijsstuk van de laatste testronde naast de routes die deze server nu registreert. Een route erbij zonder toets valt hier meteen op.'),
  '/apps/routedossier.html': G('Het routedossier: wat we van elke route werkelijk weten, over elf schakels.',
    ['Lees per schakel hoeveel routes bewezen zijn en hoeveel ongemeten',
     'Klik een schakel aan om alleen de routes te zien waar die schakel op staat',
     'Open een route voor zijn volledige dossier, met per schakel de bron en de reden'],
    'Ongemeten betekent niet onveilig: het betekent dat niemand het heeft nagevraagd. Twee schakels staan voor elke route op ongemeten omdat er nog geen instrument voor bestaat, en dat zegt het scherm er zelf bij.'),
  '/apps/kantoren.html': G('RTG Kantoren: alle afdelingen en de boardroom, met de zelfzorg van het systeem.',
    ['Loop de afdelingen langs met hun KPI\'s', 'Schakel in de boardroom wat aan of uit moet', 'Bekijk opruimen, beschermen, repareren en upgraden'],
    'De boardroom kan alles zien en alles schakelen; grote knoppen vragen om een tweede blik.'),
  '/apps/boardroom.html': G('De boardroom: het hoogste overzicht, alles zien en alles kunnen schakelen.',
    ['Bekijk het hele systeem in één oogopslag', 'Zet regie-schakelaars om', 'Laat Rahul voorstellen doen en beslis zelf'],
    'De AI adviseert, de boardroom beslist; die volgorde is een principe, geen toeval.')
};
