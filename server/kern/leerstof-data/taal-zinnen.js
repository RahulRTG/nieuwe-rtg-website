/* RTG School, leerlijn taal: de zinnen waaruit ../leerstof-gen-lezen.js zijn
   opgaven bouwt.

   ALLE ZINNEN ZIJN VAN RTG. Er staat geen regel uit een bestaand boek of gedicht
   in: dat werk is van een ander. Een / is een regeleinde. */
const NAMEN = ['Mila', 'Joris', 'Samira', 'Timo', 'Noor', 'Emre', 'Lotte', 'Kofi'];
const WENS = ['een weggelopen hond terugvinden', 'een vlieger uit de boom halen', 'een oude brief bezorgen', 'een verdwaald lammetje thuisbrengen', 'een vuurtoren weer laten branden'];
const PLEK = ['bij een oude molen', 'op een leeg strand', 'in een donker bos', 'in een stille haven', 'op de zolder van een kasteel'];
// [zoals het in het verhaal staat, zoals het in een antwoord staat]
const TIJD = [['Het is avond.', '\'s avonds'], ['Het is vroeg in de ochtend.', '\'s ochtends vroeg'], ['Het is midden in de nacht.', 'midden in de nacht'], ['Het is een koude winterdag.', 'op een koude winterdag']];
const SPANNING = ['Dan kraakt er iets, vlak achter hen.', 'Dan wordt het plotseling doodstil.', 'Dan klinken er voetstappen, maar er is niemand te zien.', 'Dan gaat de lamp plotseling uit.'];
const SOORT = ['een gedicht', 'een verhaal', 'een toneeltekst'];
const FRAGMENT = [
  ['De maan hangt stil boven de sloot, / een eend droomt zacht van kruimelbrood.', 0],
  ['Ssst, zegt de sneeuw, / ik val zo zacht, / ik dek de straat toe / voor de nacht.', 0],
  ['Mijn jas is nat, mijn sok is zoek, / er woont een plas in mijn broek.', 0],
  ['Toen Emre de doos openmaakte, was hij leeg. Dat kon niet, dacht hij, want gisteren zat de kat er nog in.', 1],
  ['Lotte rende de trap af en vergat haar schoenen. Buiten stond de bus al te brommen.', 1],
  ['Er was eens een kok die geen zout kon vinden. Hij zocht in elke kast en vond alleen een slapende muis.', 1],
  ['KONING (boos): Wie heeft mijn kroon gepakt? / NAR: Ik niet, sire. Hij staat op uw hoofd.', 2],
  ['MOEDER: Doe de deur dicht! / TIM (rilt): Hij zit al dicht. Dat is het raam.', 2],
  ['BAKKER (kijkt rond): Is daar iemand? / STEM: Alleen het brood, meneer.', 2]];
// [regel, rijmwoord, twee woorden die passen maar niet rijmen]
const RIJM = [
  ['De kat zit rustig op de mat / en wast haar poot, want die is ...', 'nat', ['vies', 'koud']],
  ['Ik zag een mier met een paraplu, / die zei: het regent, en wel ...', 'nu', ['straks', 'hard']],
  ['De trein vertrekt, ik zwaai nog gauw, / de lucht is wijd en helderblauw. / Mijn handen worden rood van ...', 'kou', ['wind', 'vorst']],
  ['Een slak die liep de hele nacht / en kwam niet verder dan de ...', 'gracht', ['sloot', 'stoep']],
  ['Opa zoekt zijn bril, o jee, / hij neemt hem in de douche ...', 'mee', ['op', 'weer']],
  ['De beer die slaapt de winter door / met een muts op en een sok in zijn ...', 'oor', ['poot', 'bed']]];
const BEELD = [
  ['Het regent pijpenstelen.', 'Het regent heel hard.', ['Er vallen pijpen uit de lucht.', 'Het regent bijna niet.']],
  ['Zij is zo snel als de wind.', 'Zij kan heel hard rennen.', ['Zij waait weg.', 'Zij heeft het koud.']],
  ['Hij heeft vlinders in zijn buik.', 'Hij is verliefd of zenuwachtig.', ['Hij heeft een vlinder opgegeten.', 'Hij heeft honger.']],
  ['De klas was zo stil als een muis.', 'Je hoorde bijna niets.', ['Er liep een muis door de klas.', 'De klas was leeg.']],
  ['Dat was een fluitje van een cent.', 'Dat was heel makkelijk.', ['Dat kostte een cent.', 'Dat maakte veel lawaai.']],
  ['Zij heeft een hart van goud.', 'Zij is heel lief voor anderen.', ['Zij draagt een gouden ketting.', 'Zij is heel rijk.']]];
const VORM = [
  ['korte regels met veel wit eromheen', 'een gedicht'], ['tekstballonnen in getekende vakjes', 'een strip'],
  ['namen in hoofdletters voor elke regel, en tussen haakjes wat iemand doet', 'een toneeltekst'], ['hoofdstukken met lange alinea\'s over dezelfde hoofdpersoon', 'een leesboek']];
const FEIT = ['Een week heeft zeven dagen.', 'Een spin heeft acht poten.', 'Water bevriest bij nul graden.', 'De bus naar het centrum vertrekt om negen uur.', 'Dit boek telt 120 bladzijden.', 'Het zwembad is op maandag dicht.'];
const MENING = ['Maandag is de saaiste dag van de week.', 'Spinnen zijn eng.', 'IJs smaakt het lekkerst in de zomer.', 'De bus is fijner dan de trein.', 'Dit boek is veel te lang.', 'Het zwembad is de leukste plek van de stad.'];
const HELPT = [
  ['hoe laat het zwembad opengaat', 'de openingstijden bij de ingang', ['een gedicht over zwemmen', 'een verhaal over een dolfijn']],
  ['hoe je een band plakt', 'een stappenplan met plaatjes', ['een reclame voor fietsen', 'een verhaal over een fietstocht']],
  ['wat vossen eten', 'een informatieve tekst over bosdieren', ['een sprookje over een slimme vos', 'een liedje over het bos']],
  ['of een boek spannend is', 'een recensie van iemand die het las', ['de prijs van het boek', 'een lijst met alle boeken']]];
const HERKOMST = [['cadeau', 'Frans'], ['paraplu', 'Frans'], ['restaurant', 'Frans'], ['computer', 'Engels'], ['team', 'Engels'], ['weekend', 'Engels'], ['pizza', 'Italiaans'], ['spaghetti', 'Italiaans']];
const OUD = [['rijwiel', 'fiets'], ['ijskast', 'koelkast'], ['weldra', 'binnenkort'], ['thans', 'nu'], ['wederom', 'opnieuw'], ['gelaat', 'gezicht'], ['schoeisel', 'schoenen']];
const PLAATS = [
  ['Een arts zegt "fractuur" in plaats van "botbreuk"', 'vaktaal'], ['Een meester zegt "persoonsvorm" als hij een zin uitlegt', 'vaktaal'], ['Een timmerman vraagt om een "waterpas"', 'vaktaal'],
  ['Iemand uit Groningen groet met "moi"', 'streektaal'], ['Iemand uit Brabant zegt "houdoe" bij het afscheid', 'streektaal'],
  ['Vrienden hebben een eigen woord bedacht dat alleen zij snappen', 'groepstaal'], ['Een team heeft een geheim woord voor een slimme pass', 'groepstaal']];
const SOORTEN_TAAL = ['vaktaal', 'streektaal', 'groepstaal'];
const MAKER = [
  ['of snoep slecht is voor je tanden', 'een tandarts', ['een snoepfabriek', 'iemand die veel snoept']],
  ['welke fiets het sterkst is', 'iemand die tien fietsen heeft getest', ['de winkel die een van de fietsen verkoopt', 'iemand die nooit fietst']],
  ['hoe een bij honing maakt', 'een bioloog die bijen onderzoekt', ['een stripheld die een bij is', 'een reclame voor honing']],
  ['hoe het vroeger op school was', 'iemand die toen zelf leerling was', ['een film over de toekomst', 'een winkel met schooltassen']]];
const ACTUEEL = ['hoeveel mensen er nu in je dorp wonen', 'welke bus er nu voor je school stopt', 'wat een treinkaartje nu kost', 'wie nu de burgemeester is'];
const MISLEID = ['Dokters staan versteld: met dit sap ben je morgen nooit meer moe!', 'Iedereen weet al lang dat dit de beste schoenen ter wereld zijn!', 'Deel dit snel, voordat ze het weghalen!', 'Dit geheim willen scholen niet dat jij kent!'];
const NEUTRAAL = ['In dit sap zitten appel en wortel.', 'De schoenen zijn er in maat 30 tot en met 42.', 'Het bericht is geschreven op 3 mei.', 'De school begint om half negen.', 'Het museum is op maandag gesloten.'];

module.exports = { NAMEN, WENS, PLEK, TIJD, SPANNING, SOORT, FRAGMENT, RIJM, BEELD, VORM,
  FEIT, MENING, HELPT, HERKOMST, OUD, PLAATS, SOORTEN_TAAL, MAKER, ACTUEEL, MISLEID, NEUTRAAL };
