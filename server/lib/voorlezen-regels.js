/* Klassieke Nederlandse formantsynthese, ook in RTG_AI_UIT. Geen browser-
   stem, shell, model of netwerkfallback. Tekst gaat alleen via stdin; niets
   wordt op schijf gezet. Beheer installeert eSpeak NG op de RTG-server. */
'use strict';
const { execFile } = require('node:child_process');
let bezig = 0;
async function voorlezen(tekst) {
  if (typeof tekst !== 'string' || !tekst.trim() || tekst.length > 1800)
    return { status: 400, error: 'Voorlezen vraagt 1 tot en met 1800 tekens.' };
  if (bezig >= 2) return { status: 429, error: 'De voorlezer is bezet. Probeer het zo opnieuw.' };
  bezig++;
  try {
    const geluid = await new Promise((resolve, reject) => {
      const kind = execFile(process.env.RTG_ESPEAK_NG_BIN || 'espeak-ng',
        ['--stdout', '--stdin', '-v', 'nl', '-s', '165'],
        { encoding: 'buffer', timeout: 15000, maxBuffer: 16 * 1024 * 1024, windowsHide: true },
        (fout, uit) => fout ? reject(fout) : resolve(uit));
      kind.stdin.on('error', () => {}); // ontbrekende executable kan stdin sluiten
      kind.stdin.end(tekst);
    });
    if (geluid.length < 44 || geluid.toString('ascii', 0, 4) !== 'RIFF' ||
        geluid.toString('ascii', 8, 12) !== 'WAVE' || geluid.toString('ascii', 36, 40) !== 'data')
      return { status: 503, error: 'De klassieke voorlezer leverde geen geldig geluid.' };
    // stdout heeft een onbekende streamlengte; maak de WAV-lengtes definitief.
    geluid.writeUInt32LE(geluid.length - 8, 4);
    geluid.writeUInt32LE(geluid.length - 44, 40);
    return { status: 200, ai: false, bron: 'espeak-ng-formant', mime: 'audio/wav',
      audio: geluid.toString('base64') };
  } catch (e) {
    return { status: 503, error: 'Klassiek voorlezen is hier niet beschikbaar. Er wordt geen andere spraakdienst gebruikt.' };
  } finally { bezig--; }
}
module.exports = { voorlezen };
