/* De identiteitskluis in Rust. Privacy by design: de rest van het systeem draait
   op codenamen; hier -- en alleen hier -- wonen de echte persoonsgegevens, en ze
   staan VERSLEUTELD op schijf. De sleutel staat gescheiden van de data (aparte
   bestanden), precies zoals de Node-kant (accounts.js + vault.key).

   Crypto: onze eigen XChaCha20-Poly1305 (AEAD) uit `aead.rs` -- ChaCha20-Poly1305
   uit RFC 8439 + HChaCha20 (24-byte nonce), byte-voor-byte geverifieerd tegen de
   officiele testvectoren. GEEN externe crate: de hele motor is zero-dependency.
   Per record een verse willekeurige nonce (uit de OS-CSPRNG, /dev/urandom). Een
   gewijzigd of afgeknipt blob faalt de authenticatie en levert niets op. De
   sleutel wordt nooit gelogd of teruggegeven; de status toont alleen een
   niet-omkeerbare vingerafdruk.

   Drie harde garanties bovenop de encryptie zelf:

   1. CONTEXT-BINDING (AAD). Elk record wordt verzegeld met zijn eigen sleutel/
      codenaam als "additional authenticated data". Een blob dat onder codenaam
      NEVEL is opgeslagen kan daardoor NIET naar het slot van SPOOK worden
      verplaatst: de AEAD-authenticatie faalt zodra de codenaam niet meer klopt.
      Zo is record-verwisseling binnen de kluis onmogelijk, ook voor wie het
      versleutelde bestand op schijf kan bewerken.

   2. CRASH-VEILIGE SLEUTELROTATIE (keyring). De sleutel is niet één waarde maar
      een keyring: een geordende lijst sleutels. Elk blob draagt in zijn eerste
      byte de VERSIE (index in de keyring) waarmee het is verzegeld. Bij rotatie
      schrijven we EERST de nieuwe keyring naar schijf (fsync) en pas daarna
      hersleutelen we de records. Crasht de motor halverwege, dan wijst elk blob
      nog steeds naar een sleutel die op schijf staat -- niets wordt onleesbaar.
      De actieve (nieuwste) sleutel is altijd de laatste in de keyring.

   3. DICHT BIJ TWIJFEL. Alleen een echte eerste start (geen sleutelbestand EN
      geen datafile) maakt een verse keyring. Is de ring of de datafile als geheel
      niet te lezen, dan gaat de kluis niet open en blijven de bestanden zoals ze
      zijn: een nieuwe sleutel over een kapotte ring heen maakt elk record
      voorgoed onleesbaar. De motor draait dan door zonder kluis (zie main.rs).
      Gaat hij wel open maar klopt het manifest niet of is een record niet te
      openen, dan mag er alleen gelezen worden. */
use crate::aead;
use crate::duurzaam::sync_dir;
use crate::json::Json;
use crate::sha256;
use crate::snapshotkluis::schrijf_sync;
use std::collections::HashMap;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

const NONCE_LEN: usize = 24; // XChaCha20: 24-byte nonce -> geen collision-zorg
const SLEUTEL_LEN: usize = 32;
const MAX_SLEUTELS: usize = 255; // versie past in 1 byte (0..=254)
const PAD_BUCKET: usize = 64; // klaartekst wordt naar een veelvoud hiervan gepad
const MANIFEST_KEY: &str = "__manifest__"; // gereserveerde sleutel: geen record
const MANIFEST_AAD: &[u8] = b"rtg-kluis-manifest-v2\n"; // het regeleinde: zie toets_naam
const MANIFEST_AAD_V1: &str = "rtg-kluis-manifest-v1"; // alleen nog om te lezen

pub struct Kluis {
    sleutels: Vec<[u8; SLEUTEL_LEN]>, // keyring; actief = laatste
    sleutel_pad: PathBuf,
    vingerafdruk: String,
    store: HashMap<String, Vec<u8>>, // key -> [versie:1] || nonce:24 || ciphertext+tag
    pad: PathBuf,
    generatie: u64,      // monotone teller; leeft ook in het sleutelbestand
    willekeur: fn(&mut [u8]) -> io::Result<()>, // aead::os_random; een veld zodat een toets hem kan laten falen
    pub geknoeid: bool,  // true = er klopt iets niet (zie `afwijking`), dus alleen lezen
    pub vuil: bool,
    duurzaam: u64,       // de generatie die zeker in de datafile staat; alleen die mag in de ring
    in_ring: u64,        // de generatie die nu in de ring op schijf staat
    ring_beproefd: bool, // dit proces heeft de ring zelf weten te schrijven
    pub schrijf_fout: Option<String>, // waarom de laatste poging niet op schijf kwam
    pub afwijking: String, // wat er bij het openen niet klopte; leeg = niets
    pub noodgreep: bool,   // er klopte iets niet, maar een operator gaf de kluis vrij
}

fn naar_hex(b: &[u8]) -> String {
    let mut s = String::with_capacity(b.len() * 2);
    const H: &[u8; 16] = b"0123456789abcdef";
    for &x in b {
        s.push(H[(x >> 4) as usize] as char);
        s.push(H[(x & 0xf) as usize] as char);
    }
    s
}

fn van_hex(s: &str) -> Option<Vec<u8>> {
    if s.len() % 2 != 0 {
        return None;
    }
    let b = s.as_bytes();
    let mut uit = Vec::with_capacity(s.len() / 2);
    let waarde = |c: u8| -> Option<u8> {
        match c {
            b'0'..=b'9' => Some(c - b'0'),
            b'a'..=b'f' => Some(c - b'a' + 10),
            b'A'..=b'F' => Some(c - b'A' + 10),
            _ => None,
        }
    };
    let mut i = 0;
    while i < b.len() {
        uit.push((waarde(b[i])? << 4) | waarde(b[i + 1])?);
        i += 2;
    }
    Some(uit)
}

/* Mag een record zo heten? Records en manifest gebruiken dezelfde sleutels; alleen de
   AAD houdt ze uit elkaar, en bij een record is dat de naam. Een record dat precies zo
   heet als de AAD van het manifest levert dus een blob op dat ook als manifest geldt.
   Vandaar dat die AAD op een regeleinde eindigt en een naam er geen mag hebben. De AAD
   van v1 was wel een gewone naam; die weigeren we apart. */
fn toets_naam(key: &str) -> Result<(), String> {
    if key.is_empty() {
        return Err("Geen sleutel.".into());
    }
    if key == MANIFEST_KEY || key == MANIFEST_AAD_V1 {
        return Err("Gereserveerde sleutel.".into());
    }
    if key.contains('\n') {
        return Err("Een sleutel mag geen regeleinde bevatten.".into());
    }
    Ok(())
}

/* Lengte-verhulling: pad de klaartekst tot een veelvoud van PAD_BUCKET met een
   4-byte lengteprefix, zodat de ciphertext-lengte alleen de emmer verraadt en
   niet de exacte recordgrootte (een BSN, een naam en een heel dossier zien er op
   schijf even groot uit binnen dezelfde emmer). */
fn pad_klaar(data: &[u8]) -> Vec<u8> {
    let netto = 4 + data.len();
    let vol = ((netto + PAD_BUCKET - 1) / PAD_BUCKET) * PAD_BUCKET;
    let mut uit = Vec::with_capacity(vol);
    uit.extend_from_slice(&(data.len() as u32).to_le_bytes());
    uit.extend_from_slice(data);
    uit.resize(vol, 0);
    uit
}
fn unpad_klaar(padded: &[u8]) -> Option<Vec<u8>> {
    if padded.len() < 4 {
        return None;
    }
    let len = u32::from_le_bytes([padded[0], padded[1], padded[2], padded[3]]) as usize;
    if 4 + len > padded.len() {
        return None;
    }
    Some(padded[4..4 + len].to_vec())
}

/* Niet-omkeerbare vingerafdruk van de ACTIEVE sleutel voor de status (nooit de
   sleutel zelf). Dit gaat via aead::sleutel_afdruk (een ChaCha20-blok onder een
   vaste nonce), niet via een FNV-mix: de afdruk staat in /api/kluis/status en in
   het opstartlog, dus hij moet echt niets over de sleutel prijsgeven. Genoeg om
   "draaien we nog op dezelfde sleutel?" te zien. */
fn vingerafdruk(sleutel: &[u8; SLEUTEL_LEN]) -> String {
    naar_hex(&aead::sleutel_afdruk(sleutel))
}

/* Wis een sleutel uit het geheugen. black_box zorgt dat de compiler dat niet
   wegoptimaliseert (de bytes worden immers daarna niet meer gelezen). */
fn wis_sleutel(sleutel: &mut [u8; SLEUTEL_LEN]) {
    for b in sleutel.iter_mut() {
        *b = 0;
    }
    std::hint::black_box(&*sleutel);
}

/* Vervang een bestand in één keer, en zo dat het een stroomuitval overleeft: eerst
   de inhoud op schijf, dan de naam, dan de map. Zonder de eerste stap staat er na een
   uitval een leeg bestand onder de goede naam.

   Het tijdelijke bestand is altijd vers en van ons (`create_new`, rechten 600). Wat
   er al onder die naam staat gaat eerst weg: heeft een ander het klaargezet, dan zou
   de sleutelring in een bestand komen dat van hem blijft. De naam is de hele
   bestandsnaam plus .tmp; met `with_extension` delen `kluis.key` en `kluis.json` er
   een en kan de ring in de datafile belanden. */
fn vervang(pad: &Path, tekst: &str) -> Result<(), String> {
    let mut tmp = pad.as_os_str().to_os_string();
    tmp.push(".tmp");
    let tmp = PathBuf::from(tmp);
    if staat_er(&tmp, "tijdelijk bestand")? {
        fs::remove_file(&tmp).map_err(|e| format!("tijdelijk bestand is niet weg te halen: {}", e))?;
    }
    schrijf_sync(&tmp, tekst, true)?;
    fs::rename(&tmp, pad).and_then(|_| sync_dir(pad)).map_err(|e| e.to_string())
}

/* Schrijf de keyring naar schijf: alle sleutels als hex, één per regel, oudste
   eerst. Hij staat er nooit half (zie `vervang`). Dit MOET slagen vóór we
   records hersleutelen, anders zou een crash een blob naar een sleutel laten
   wijzen die de schijf niet kent. */
fn schrijf_keyring(pad: &Path, sleutels: &[[u8; SLEUTEL_LEN]], generatie: u64) -> Result<(), String> {
    let mut tekst = String::with_capacity(sleutels.len() * (SLEUTEL_LEN * 2 + 1) + 16);
    for k in sleutels {
        tekst.push_str(&naar_hex(k));
        tekst.push('\n');
    }
    // de generatie is het anti-terugrol-anker: hij leeft NAAST de datafile, zodat
    // een teruggerolde datafile (met een oudere manifest-generatie) opvalt.
    tekst.push_str(&format!("gen {}\n", generatie));
    vervang(pad, &tekst)
}

/* Staat er iets op dit pad? Bewust niet `Path::exists`: dat zegt ook "nee" als we
   er niet bij mogen of als een koppeling nergens heen wijst. "Nee" betekent hier
   dat er een nieuwe sleutel mag komen, dus twijfel is een fout en geen nee. */
fn staat_er(pad: &Path, wat: &str) -> Result<bool, String> {
    match fs::symlink_metadata(pad) {
        Ok(_) => Ok(true),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(false),
        Err(e) => Err(format!("{} is niet te bereiken: {}", wat, e)),
    }
}

/* Laad de keyring uit het sleutelbestand (hex, één sleutel per regel, de generatie
   als laatste regel), of maak er bij een eerste start een met de OS-CSPRNG.
   Backwards-compatibel: een oud bestand met één sleutel (geen newline, geen
   generatie) leest gewoon als keyring met lengte 1 op generatie 0.

   Alles wat geen geldige regel is, is een fout; er wordt niets overgeslagen en
   niets overschreven. Een blob vindt zijn sleutel op POSITIE: wie één regel
   overslaat, laat alle volgende blobs naar de verkeerde sleutel wijzen. De melding
   noemt alleen het regelnummer. De regel zelf kan een bijna hele sleutel zijn, en
   deze tekst gaat naar het log en naar de 503. */
fn laad_of_maak_keyring(pad: &Path, heeft_data: bool) -> Result<(Vec<[u8; SLEUTEL_LEN]>, u64), String> {
    /* De keyring krijgt direct zijn maximale capaciteit. Dat is geen
       micro-optimalisatie maar hygiene: zou de Vec later hergroeien (bij
       `roteer_sleutel`), dan kopieert hij zijn inhoud naar een nieuwe buffer en
       geeft de OUDE ongewist vrij -- met alle sleutels er nog in. Drop wist
       alleen de buffer die de Vec op dat moment vasthoudt. Met de capaciteit
       vooraf gebeurt die hergroei nooit. 255 x 32 byte is 8 KB, verwaarloosbaar. */
    let mut ring = Vec::with_capacity(MAX_SLEUTELS);
    if !staat_er(pad, "sleutelring")? {
        if heeft_data {
            return Err("sleutelring ontbreekt terwijl er wel een kluisbestand staat".into());
        }
        let mut k = [0u8; SLEUTEL_LEN];
        aead::os_random(&mut k).map_err(|e| format!("geen willekeur voor een sleutel: {}", e))?;
        ring.push(k);
        /* Eerst de naam, dan pas de sleutel. Van twee motoren die tegelijk voor het
           eerst starten krijgt er zo maar één de naam; anders houden ze elk een eigen
           sleutel, en één daarvan staat nergens op schijf. Lukt het schrijven niet, dan
           komt de naam weer vrij voor een volgende start. Na een harde stop ertussen staat
           er een lege ring zonder data; het log zegt dan dat die opzij mag. */
        schrijf_sync(pad, "", true)
            .and_then(|_| schrijf_keyring(pad, &ring, 0).inspect_err(|_| { let _ = fs::remove_file(pad); }))
            .map_err(|e| format!("nieuwe sleutelring is niet te schrijven: {}", e))?;
        return Ok((ring, 0));
    }
    let tekst = fs::read_to_string(pad).map_err(|e| format!("sleutelring is niet leesbaar: {}", e))?;
    let mut generatie: Option<u64> = None;
    for (n, regel) in tekst.lines().enumerate() {
        let regel = regel.trim();
        if regel.is_empty() {
            continue;
        }
        let kapot = || format!("sleutelring is beschadigd op regel {}", n + 1);
        if generatie.is_some() {
            return Err(kapot()); // de generatie is altijd de laatste regel
        }
        if let Some(g) = regel.strip_prefix("gen ") {
            generatie = Some(g.trim().parse().map_err(|_| kapot())?);
            continue;
        }
        let k: [u8; SLEUTEL_LEN] = van_hex(regel).and_then(|b| b.try_into().ok()).ok_or_else(kapot)?;
        // een dubbele sleutel schuift de posities op, net als een ontbrekende
        if ring.len() == MAX_SLEUTELS || ring.contains(&k) {
            return Err(kapot());
        }
        ring.push(k);
    }
    if ring.is_empty() {
        return Err("sleutelring is leeg".into());
    }
    Ok((ring, generatie.unwrap_or(0)))
}

impl Kluis {
    /* Open de kluis, of zeg waarom dat niet kan. Een datafile die er staat maar
       niet te lezen is, is geen lege kluis: wie hem zo opent, schrijft hem bij de
       eerstvolgende flush leeg. Eerst de ring lezen, dan de datafile: de flusher
       schrijft andersom, dus een flush ertussen lijkt nooit op een terugrol. */
    pub fn open(sleutel_pad: &Path, data_pad: &Path) -> Result<Kluis, String> {
        /* Het echte, volledige pad. Schrijven vervangt een bestand, en dat moet het
           bestand zelf zijn en niet de koppeling ernaartoe. Een leeg pad ketst hier af. */
        let volledig = |pad: &Path, wat: &str| fs::canonicalize(pad).or_else(|_| std::path::absolute(pad))
            .map_err(|e| format!("pad van {} is niet te gebruiken: {}", wat, e));
        let sleutel_pad = volledig(sleutel_pad, "de sleutelring")?;
        let data_pad = volledig(data_pad, "het kluisbestand")?;
        let heeft_data = staat_er(&data_pad, "kluisbestand")?;
        let (sleutels, keyring_gen) = laad_of_maak_keyring(&sleutel_pad, heeft_data)?;
        let vaf = vingerafdruk(&sleutels[sleutels.len() - 1]);
        // nu al in `k`: ketst de datafile hieronder af, dan wist Drop de sleutels
        let mut k = Kluis {
            sleutels,
            sleutel_pad,
            vingerafdruk: vaf,
            store: HashMap::new(),
            pad: data_pad,
            generatie: keyring_gen,
            willekeur: aead::os_random,
            geknoeid: false,
            vuil: false,
            duurzaam: keyring_gen,
            in_ring: keyring_gen,
            ring_beproefd: false,
            schrijf_fout: None,
            afwijking: String::new(),
            noodgreep: false,
        };
        let mut manifest_blob: Option<Vec<u8>> = None;
        if heeft_data {
            let tekst = fs::read_to_string(&k.pad).map_err(|e| format!("kluisbestand is niet leesbaar: {}", e))?;
            let m = match crate::json::parse(&tekst) {
                Ok(Json::Obj(m)) => m,
                _ => return Err("kluisbestand is beschadigd: geen geldige JSON".into()),
            };
            for (key, v) in m {
                // Geen hex is een beschadigd record en geen ontbrekend record. De tekst zelf
                // blijft bewaard: open gaat hij niet, maar een flush laat hem niet verdwijnen.
                let b = v.as_str().and_then(van_hex).unwrap_or_else(|| v.dump().into_bytes());
                if key == MANIFEST_KEY {
                    manifest_blob = Some(b);
                } else {
                    k.store.insert(key, b);
                }
            }
        }
        // Integriteit van de HELE kluis (niet alleen per record): controleer het
        // gezegelde manifest. Zo valt op als iemand met schijftoegang een record
        // WIST, TOEVOEGT, VERVANGT of TERUGZET, of de hele datafile TERUGROLT naar een
        // oudere snapshot. Geen manifest is alleen goed bij een eerste start: generatie
        // nul en een lege kluis. Elke flush schrijft er een mee, dus daarna is een
        // ontbrekend manifest een weggehaald manifest.
        //
        // Daarnaast moet elk record echt opengaan. Hoort de sleutelring niet bij de data,
        // of is een oudere sleutel beschadigd, dan kan het manifest nog gewoon sluiten.
        let mut afwijking: Vec<String> = Vec::new();
        let dicht = k.store.keys().filter(|key| k.onthul(key).is_none()).count();
        if dicht > 0 {
            afwijking.push(format!("niet te openen met deze sleutelring: {} van {} records", dicht, k.store.len()));
        }
        if k.store.keys().any(|key| toets_naam(key).is_err()) {
            afwijking.push("er staat een record in met een naam die de kluis niet aanneemt".into());
        }
        match manifest_blob.map(|blob| k.verifieer_manifest(&blob, keyring_gen)) {
            Some(Some(gen)) => { k.generatie = gen; k.duurzaam = gen; }
            Some(None) => afwijking.push("het manifest klopt niet (record gewist, toegevoegd, vervangen of teruggezet)".into()),
            None if k.store.is_empty() && keyring_gen == 0 => {}
            None => afwijking.push("het manifest ontbreekt".into()),
        }
        k.geknoeid = !afwijking.is_empty();
        k.afwijking = afwijking.join("; ");
        /* Bewuste ontsnapping voor de operator: na onderzoek (of bij een bekende,
           verklaarde afwijking) kan de kluis weer schrijfbaar worden gezet. Dit
           is expliciet en luid, niet stil -- en het is de enige weg terug. */
        if k.geknoeid && std::env::var("RTG_KLUIS_NEGEER_GEKNOEID").as_deref() == Ok("1") {
            eprintln!("[kluis] LET OP: {}. RTG_KLUIS_NEGEER_GEKNOEID=1 staat aan, dus schrijven blijft toegestaan.", k.afwijking);
            k.geknoeid = false;
            k.noodgreep = true;
        }
        Ok(k)
    }

    fn actieve_versie(&self) -> usize {
        self.sleutels.len() - 1
    }

    /* Het schrijfslot. Klopte er bij het openen iets niet (record gewist, vervangen of
       onleesbaar, of de datafile teruggerold), dan staat de kluis op read-only.

       Waarom dat moet: `momentopname` bumpt de generatie en zegelt een VERS
       manifest over de huidige recordset. Zonder dit slot zou de eerste flush na
       een manipulatie dus een geldig manifest over de gemanipuleerde stand
       schrijven -- de detectie wist dan haar eigen bewijs uit en de kluis meldt
       weer "ok". Lezen blijft wel gewoon werken: een valse melding mag het
       platform niet stilleggen, en `onthul` verandert niets op schijf.

       Vrijgeven doet een operator bewust, met RTG_KLUIS_NEGEER_GEKNOEID=1 (dat
       zet `geknoeid` bij het openen niet).

       Hetzelfde slot houdt tegen wat toch niet op schijf komt. Een aangenomen record
       staat eerst alleen in het geheugen, dus na een mislukte schrijfactie nemen we
       niets meer aan tot het weer lukt. En de ring moet in dit proces één keer
       geschreven zijn: kan dat niet, dan blijft zijn generatie staan en lijkt een
       weggehaalde datafile later op een eerste start. */
    fn schrijfslot(&mut self) -> Result<(), String> {
        if self.geknoeid {
            return Err(format!("Kluis staat op GEKNOEID ({}): schrijven en wissen geweigerd om het bewijs te bewaren. Het log van de motor zegt wat er te doen is.", self.afwijking));
        }
        let fout = match &self.schrijf_fout {
            None if !self.ring_beproefd => self.schrijf_ring().err(),
            fout => fout.clone(),
        };
        match fout {
            Some(e) => Err(format!("Kluis neemt niets aan zolang hij niet op schijf komt: {}.", e)),
            None => Ok(()),
        }
    }

    /* Zet de sleutels op schijf, met de generatie die zeker in de datafile staat. Dus
       nooit `generatie` zelf: die loopt al vooruit terwijl de flusher nog schrijft, en
       een ring die voorloopt leest bij het openen als een teruggerolde datafile. */
    fn schrijf_ring(&mut self) -> Result<(), String> {
        let uit = schrijf_keyring(&self.sleutel_pad, &self.sleutels, self.duurzaam)
            .map_err(|e| format!("sleutelring is niet te schrijven: {}", e));
        if uit.is_ok() {
            self.in_ring = self.duurzaam;
            self.ring_beproefd = true;
        }
        self.schrijf_fout = uit.as_ref().err().cloned();
        uit
    }

    /// Mag er naar schijf geschreven worden? De flusher vraagt dit voor hij zegelt.
    pub fn mag_schrijven(&self) -> bool {
        !self.geknoeid
    }

    /* Canonieke manifest-bytes: generatie (8 LE), dan per record op naam gesorteerd de
       lengte van de naam (4 LE), de naam en de SHA-256 van zijn blob. Dit is wat we
       verzegelen en bij open weer natellen. Door de hash telt ook de inhoud mee: een
       oude kopie van één record is op zichzelf een echt blob, maar niet dat blob. */
    fn manifest_bytes(&self, generatie: u64) -> Vec<u8> {
        let mut records: Vec<_> = self.store.iter().collect();
        records.sort();
        let mut uit = generatie.to_le_bytes().to_vec();
        for (key, blob) in records {
            uit.extend_from_slice(&(key.len() as u32).to_le_bytes());
            uit.extend_from_slice(key.as_bytes());
            uit.extend_from_slice(&sha256::digest(blob));
        }
        uit
    }

    /* De eerste vorm: alleen de namen, met \n ertussen. Die zegt niets over de inhoud.
       Alleen nog om een bestaande kluis te openen; de eerstvolgende flush schrijft er
       een in de nieuwe vorm, met een hogere generatie, en daarna is deze een terugrol. */
    fn manifest_bytes_v1(&self, generatie: u64) -> Vec<u8> {
        let mut keys: Vec<&str> = self.store.keys().map(|k| k.as_str()).collect();
        keys.sort();
        let mut uit = generatie.to_le_bytes().to_vec();
        uit.extend_from_slice(keys.join("\n").as_bytes());
        uit
    }

    /* Een verse nonce, of een fout. Nooit de nullen waar de buffer mee begint: twee
       keer dezelfde nonce onder dezelfde sleutel geeft de inhoud van beide prijs en
       maakt ze na te maken, en dan betrapt het manifest een manipulatie niet meer. */
    fn verse_nonce(&self) -> Result<[u8; NONCE_LEN], String> {
        let mut nonce = [0u8; NONCE_LEN];
        (self.willekeur)(&mut nonce).map_err(|e| format!("Geen willekeur voor een nonce: {}", e))?;
        Ok(nonce)
    }

    // Verzegel het manifest met de actieve sleutel (AAD = vaste domeinscheider).
    fn verzegel_manifest(&self, generatie: u64) -> Result<Vec<u8>, String> {
        let versie = self.actieve_versie();
        let nonce = self.verse_nonce()?;
        let ct = aead::xseal(&self.sleutels[versie], &nonce, MANIFEST_AAD, &self.manifest_bytes(generatie));
        let mut blob = Vec::with_capacity(1 + NONCE_LEN + ct.len());
        blob.push(versie as u8);
        blob.extend_from_slice(&nonce);
        blob.extend_from_slice(&ct);
        Ok(blob)
    }

    /* Verifieer het manifest tegen de huidige recordset en de keyring-generatie.
       Geeft de manifest-generatie terug als alles klopt, anders None (geknoeid).

       Anti-terugrol: `manifest.gen >= keyring.gen`. De keyring bewaart de hoogste
       generatie die ooit duurzaam bedoeld was; we schrijven eerst de datafile en
       daarna pas de keyring, dus na een crash kan de datafile VOOR lopen (dat is
       OK), maar nooit ACHTER (dat = terugrol). Een oudere datafile
       terugzetten valt zo op. (Restrisico: wie ook de keyring-sidecar terugrolt
       naar exact dezelfde oude generatie krijgt een oude-maar-consistente stand;
       forgen of records uit verschillende standen mengen lukt daarmee nog steeds
       niet. Bij een manifest in de eerste vorm wel: dat ziet geen inhoud.) */
    fn verifieer_manifest(&self, blob: &[u8], keyring_gen: u64) -> Option<u64> {
        if blob.len() < 1 + NONCE_LEN {
            return None;
        }
        let versie = blob[0] as usize;
        let sleutel = self.sleutels.get(versie)?;
        let mut n = [0u8; NONCE_LEN];
        n.copy_from_slice(&blob[1..1 + NONCE_LEN]);
        let ct = &blob[1 + NONCE_LEN..];
        let nieuw = aead::xopen(sleutel, &n, MANIFEST_AAD, ct);
        let eerste_vorm = nieuw.is_none();
        let klaar = nieuw.or_else(|| aead::xopen(sleutel, &n, MANIFEST_AAD_V1.as_bytes(), ct))?; // vervalst -> None
        if klaar.len() < 8 {
            return None;
        }
        let gen = u64::from_le_bytes([klaar[0], klaar[1], klaar[2], klaar[3], klaar[4], klaar[5], klaar[6], klaar[7]]);
        if gen < keyring_gen {
            return None; // terugrol
        }
        let verwacht = if eerste_vorm { self.manifest_bytes_v1(gen) } else { self.manifest_bytes(gen) };
        if klaar != verwacht {
            return None; // record gewist/toegevoegd/verwisseld/teruggezet
        }
        Some(gen)
    }

    /* Bewaar (of overschrijf) de echte gegevens voor een sleutel/codenaam,
       versleuteld met de ACTIEVE sleutel en gebonden aan de codenaam (AAD). De
       klaartekst raakt de schijf nooit onversleuteld. */
    pub fn bewaar(&mut self, key: &str, klaartekst: &str) -> Result<(), String> {
        self.schrijfslot()?;
        toets_naam(key)?;
        let versie = self.actieve_versie();
        let blob = self.verzegel_record(versie, key, klaartekst.as_bytes())?;
        self.store.insert(key.to_string(), blob);
        self.vuil = true;
        Ok(())
    }

    /* Verzegel één record: pad de klaartekst (lengte-verhulling), versleutel met
       de opgegeven sleutelversie en bind hem aan de codenaam (AAD). Gedeeld door
       `bewaar` en de rotatie, zodat de padding overal consistent is. */
    fn verzegel_record(&self, versie: usize, key: &str, data: &[u8]) -> Result<Vec<u8>, String> {
        let nonce = self.verse_nonce()?;
        // eigen XChaCha20-Poly1305 (24-byte nonce -> nonce-hergebruik praktisch
        // onmogelijk bij willekeurige nonces). De codenaam gaat als AAD mee, zodat
        // het blob niet naar een ander slot te verplaatsen is. De klaartekst is
        // eerst gepad naar een emmer zodat de lengte niets verraadt.
        let ct = aead::xseal(&self.sleutels[versie], &nonce, key.as_bytes(), &pad_klaar(data));
        let mut blob = Vec::with_capacity(1 + NONCE_LEN + ct.len());
        blob.push(versie as u8);
        blob.extend_from_slice(&nonce);
        blob.extend_from_slice(&ct);
        Ok(blob)
    }

    /* Ontsleutel één blob met de keyring en de codenaam als AAD, en haal de
       padding eraf. Los gehouden van `onthul` zodat de rotatie hem kan hergebruiken
       zonder de String-omweg. */
    fn ontcijfer(&self, key: &str, blob: &[u8]) -> Option<Vec<u8>> {
        if blob.len() < 1 + NONCE_LEN {
            return None;
        }
        let versie = blob[0] as usize;
        let sleutel = self.sleutels.get(versie)?;
        let nonce = &blob[1..1 + NONCE_LEN];
        let ct = &blob[1 + NONCE_LEN..];
        let mut n = [0u8; NONCE_LEN];
        n.copy_from_slice(nonce);
        let gepad = aead::xopen(sleutel, &n, key.as_bytes(), ct)?;
        unpad_klaar(&gepad)
    }

    /* Onthul de echte gegevens (de gevoelige handeling; in productie zit hier de
       eigenaar-/toestemmingspoort van de Node-laag voor). Een gewijzigd blob, of
       een blob dat onder een andere codenaam is verzegeld, faalt de
       AEAD-authenticatie en geeft None. */
    pub fn onthul(&self, key: &str) -> Option<String> {
        let blob = self.store.get(key)?;
        let pt = self.ontcijfer(key, blob)?;
        String::from_utf8(pt).ok()
    }

    /* Waarom `onthul` niets gaf, als dat iets anders is dan "er is niets onder deze naam".
       Een dossier dat niet opengaat, of dat weggehaald kan zijn, mag voor wie leest niet
       lijken op een lid zonder dossier. */
    pub fn waarom_niet(&self, key: &str) -> Option<String> {
        if self.store.contains_key(key) {
            return Some("Het record staat er, maar gaat niet open met deze sleutelring.".into());
        }
        self.geknoeid.then(|| format!("Niet gevonden, maar de kluis staat op GEKNOEID ({}): het record kan weggehaald zijn.", self.afwijking))
    }

    /* Roteer de sleutel: genereer een verse sleutel, zet hem als nieuwe actieve
       sleutel, en hersleutel ALLE records ernaartoe. Crash-veilig: de nieuwe
       keyring gaat EERST naar schijf (fsync) voordat we ook maar één record
       aanraken. Elke tussenstand is leesbaar, want elk blob draagt zijn eigen
       versie-byte en alle versies staan op schijf.

       Records die -- om welke reden dan ook -- niet meer ontsleutelen (corrupt,
       of onder een verdwenen versie) laten we ongemoeid op hun oude blob staan:
       rotatie mag nooit data vernietigen. */
    pub fn roteer_sleutel(&mut self) -> Result<usize, String> {
        self.schrijfslot()?;
        if self.sleutels.len() >= MAX_SLEUTELS {
            return Err(format!(
                "Keyring vol ({} sleutels); versie past in 1 byte. Comprimeer eerst.",
                MAX_SLEUTELS
            ));
        }
        self.sleutels.push([0u8; SLEUTEL_LEN]);
        let versie = self.actieve_versie();

        // 1) keyring EERST duurzaam op schijf -- vóór enig record hersleuteld is.
        //    Lukt dat niet, dan gaat de nieuwe sleutel er meteen weer uit. Bleef hij
        //    de actieve, dan was elk record van daarna na een herstart onleesbaar.
        let gezet = aead::os_random(&mut self.sleutels[versie]).map_err(|e| e.to_string())
            .and_then(|_| self.schrijf_ring());
        if let Err(e) = gezet {
            wis_sleutel(&mut self.sleutels[versie]);
            self.sleutels.pop();
            return Err(e);
        }
        self.vingerafdruk = vingerafdruk(&self.sleutels[versie]);
        self.vuil = true;

        // 2) hersleutel elk record naar de nieuwe versie, gebonden aan zijn codenaam.
        let keys: Vec<String> = self.store.keys().cloned().collect();
        let mut hersleuteld = 0usize;
        for key in keys {
            let oud = match self.store.get(&key) {
                Some(b) => b.clone(),
                None => continue,
            };
            let klaar = match self.ontcijfer(&key, &oud) {
                Some(pt) => pt,
                None => continue, // onleesbaar record: niet aanraken (nooit data verliezen)
            };
            let blob = self.verzegel_record(versie, &key, &klaar)?;
            self.store.insert(key, blob);
            hersleuteld += 1;
        }
        Ok(hersleuteld)
    }

    /* Wis een record en zeg of er een stond. Kan de kluis niet schrijven, dan is dat een
       fout en geen "er was niets": wie een dossier laat wissen, moet weten dat het er nog
       staat. Elke naam mag, ook een die `bewaar` weigert: zo'n record moet weg kunnen. */
    pub fn wis(&mut self, key: &str) -> Result<bool, String> {
        self.schrijfslot()?;
        let weg = self.store.remove(key).is_some();
        if weg {
            self.vuil = true;
        }
        Ok(weg)
    }

    pub fn aantal(&self) -> usize {
        self.store.len()
    }
    pub fn vingerafdruk(&self) -> &str {
        &self.vingerafdruk
    }
    /* Aantal sleutels in de keyring (= hoogste versie + 1). Voor de status. */
    pub fn sleutelversies(&self) -> usize {
        self.sleutels.len()
    }

    // Rauwe records-dump zonder manifest (voor tests/inspectie). Nooit klaartekst.
    pub fn snapshot(&self) -> Json {
        let mut o = Json::obj();
        if let Json::Obj(m) = &mut o {
            for (k, blob) in &self.store {
                m.insert(k.clone(), Json::Str(naar_hex(blob)));
            }
        }
        o
    }

    /* De durabele momentopname: bump de generatie en zegel een vers manifest mee.
       Schrijft de keyring NIET (dat doet `anker`, ná de datafile) -- zo loopt de
       datafile na een crash hooguit vóór op de keyring, nooit achter (geen valse
       terugrol-melding). Geeft de JSON die de flusher naar schijf schrijft.

       Lukt het zegelen niet, dan is er geen momentopname en telt de generatie niet
       door. */
    pub fn momentopname(&mut self) -> Result<Json, String> {
        let manifest = self.verzegel_manifest(self.generatie + 1)?;
        self.generatie += 1;
        let mut o = Json::obj();
        if let Json::Obj(m) = &mut o {
            for (k, blob) in &self.store {
                m.insert(k.clone(), Json::Str(naar_hex(blob)));
            }
            m.insert(MANIFEST_KEY.to_string(), Json::Str(naar_hex(&manifest)));
        }
        Ok(o)
    }

    /* Anker de generatie: schrijf de keyring met de huidige generatie als hoogste
       waarmerk. Roep dit ná het wegschrijven van de datafile aan. */
    pub fn anker(&mut self) -> Result<(), String> {
        self.duurzaam = self.generatie;
        self.schrijf_ring()
    }

    /* Eén ronde van de flusher: zet op schijf wat er veranderd is. Eerst de datafile,
       dan pas het anker, zodat een crash ertussen geen valse terugrol-melding geeft.
       De datafile schrijven we buiten het slot; lezen wacht dus niet op de schijf.

       Lukt iets niet, dan blijft het staan en probeert de volgende ronde het opnieuw.
       Dat geldt ook voor een ring die achterloopt: na een harde stop tussen datafile
       en anker trekt de eerste ronde hem bij. Niet al bij het openen, want een tweede
       motor die op de bezette poort afketst mag de ring niet aanraken.

       Er is één flusher. Twee tegelijk zouden elkaars tijdelijke bestand pakken. */
    pub fn flush(kluis: &Mutex<Kluis>) -> Result<(), String> {
        let mut k = kluis.lock().unwrap();
        if !k.mag_schrijven() {
            return Ok(()); // een vers manifest over een gemanipuleerde stand wist het bewijs uit
        }
        if k.vuil {
            // zonder willekeur geen nonce: er gaat niets naar schijf, en `vuil` blijft staan
            let tekst = match k.momentopname() {
                Ok(stand) => stand.dump(),
                Err(e) => { k.schrijf_fout = Some(e.clone()); return Err(e); }
            };
            let pad = k.pad.clone();
            k.vuil = false;
            drop(k);
            let uit = vervang(&pad, &tekst).map_err(|e| format!("kluisbestand is niet te schrijven: {}", e));
            k = kluis.lock().unwrap();
            if uit.is_err() {
                k.vuil = true;
                k.schrijf_fout = uit.as_ref().err().cloned();
                return uit;
            }
            return k.anker();
        }
        if k.in_ring < k.duurzaam || k.schrijf_fout.is_some() {
            return k.schrijf_ring();
        }
        Ok(())
    }
}

impl Drop for Kluis {
    /* Wis ALLE sleutels uit het geheugen bij afsluiten, zodat ze niet in een
       core-dump of vrijgegeven geheugen blijven staan. */
    fn drop(&mut self) {
        self.sleutels.iter_mut().for_each(wis_sleutel);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp() -> PathBuf {
        let suffix = super::naar_hex(&[rand_byte(), rand_byte(), rand_byte(), rand_byte()]);
        let d = std::env::temp_dir().join(format!("kluis-test-{}-{}", std::process::id(), suffix));
        std::fs::create_dir_all(&d).unwrap();
        d
    }
    fn rand_byte() -> u8 {
        let mut b = [0u8; 1];
        super::aead::os_random(&mut b).unwrap();
        b[0]
    }

    #[test]
    fn versleutel_ontsleutel_rondrit() {
        let d = tmp();
        let mut k = Kluis::open(&d.join("secret.key"), &d.join("kluis.json")).unwrap();
        k.bewaar("NEVEL", r#"{"naam":"Jan Jansen","bsn":"123456789"}"#).unwrap();
        assert_eq!(k.onthul("NEVEL").unwrap(), r#"{"naam":"Jan Jansen","bsn":"123456789"}"#);
        assert!(k.onthul("SPOOK").is_none());
        std::fs::remove_dir_all(&d).ok();
    }

    #[test]
    fn blob_op_schijf_bevat_geen_klaartekst() {
        let d = tmp();
        let dp = d.join("kluis.json");
        let mut k = Kluis::open(&d.join("secret.key"), &dp).unwrap();
        k.bewaar("MIST", "Jan Jansen woont in Amsterdam").unwrap();
        std::fs::write(&dp, k.snapshot().dump()).unwrap();
        let rauw = std::fs::read_to_string(&dp).unwrap();
        assert!(!rauw.contains("Jan Jansen"), "klaartekst mag NOOIT op schijf staan");
        assert!(!rauw.contains("Amsterdam"));
        std::fs::remove_dir_all(&d).ok();
    }

    #[test]
    fn andere_sleutel_kan_niet_ontsleutelen() {
        let d = tmp();
        let dp = d.join("kluis.json");
        {
            let mut k = Kluis::open(&d.join("a.key"), &dp).unwrap();
            k.bewaar("X", "geheim").unwrap();
            std::fs::write(&dp, k.snapshot().dump()).unwrap();
        }
        // open met een ANDERE sleutel (uit een eigen kluis): de blobs zijn onleesbaar
        drop(Kluis::open(&d.join("b.key"), &d.join("b.json")).unwrap());
        let k2 = Kluis::open(&d.join("b.key"), &dp).unwrap();
        assert!(k2.onthul("X").is_none(), "een andere sleutel mag niets kunnen onthullen");
        std::fs::remove_dir_all(&d).ok();
    }

    #[test]
    fn gewijzigd_blob_faalt_authenticatie() {
        let d = tmp();
        let mut k = Kluis::open(&d.join("secret.key"), &d.join("kluis.json")).unwrap();
        k.bewaar("Y", "origineel").unwrap();
        // knoei met het opgeslagen blob
        let blob = k.store.get_mut("Y").unwrap();
        let laatste = blob.len() - 1;
        blob[laatste] ^= 0xff;
        assert!(k.onthul("Y").is_none(), "een gewijzigd blob mag de AEAD-authenticatie niet halen");
        std::fs::remove_dir_all(&d).ok();
    }

    /* Context-binding: een blob dat onder codenaam A is verzegeld mag NIET onder
       codenaam B te lezen zijn, ook niet als een aanvaller het versleutelde blob
       letterlijk naar het andere slot kopieert. De codenaam zit als AAD in de
       authenticatie. */
    #[test]
    fn blob_verplaatsen_naar_ander_slot_faalt() {
        let d = tmp();
        let mut k = Kluis::open(&d.join("secret.key"), &d.join("kluis.json")).unwrap();
        k.bewaar("NEVEL", "dossier van nevel").unwrap();
        k.bewaar("SPOOK", "dossier van spook").unwrap();
        // kopieer het blob van NEVEL letterlijk naar het slot van SPOOK
        let nevel_blob = k.store.get("NEVEL").unwrap().clone();
        k.store.insert("SPOOK".to_string(), nevel_blob);
        // NEVEL leest nog gewoon...
        assert_eq!(k.onthul("NEVEL").unwrap(), "dossier van nevel");
        // ...maar onder SPOOK faalt de AAD-authenticatie: geen record-verwisseling.
        assert!(k.onthul("SPOOK").is_none(), "een verplaatst blob mag onder een andere codenaam niet te lezen zijn");
        std::fs::remove_dir_all(&d).ok();
    }

    /* Rotatie: na roteren stijgt de versie, blijven alle records leesbaar, en
       overleeft alles een dicht/open-cyclus met de op schijf bewaarde keyring. */
    #[test]
    fn rotatie_behoudt_data_en_verhoogt_versie() {
        let d = tmp();
        let kp = d.join("secret.key");
        let dp = d.join("kluis.json");
        {
            let mut k = Kluis::open(&kp, &dp).unwrap();
            k.bewaar("NEVEL", "geheim een").unwrap();
            k.bewaar("SPOOK", "geheim twee").unwrap();
            assert_eq!(k.sleutelversies(), 1);
            let vaf_voor = k.vingerafdruk().to_string();

            let n = k.roteer_sleutel().unwrap();
            assert_eq!(n, 2, "beide records hersleuteld");
            assert_eq!(k.sleutelversies(), 2, "keyring is gegroeid");
            assert_ne!(k.vingerafdruk(), vaf_voor, "actieve sleutel is veranderd");
            // meteen na rotatie nog steeds leesbaar (nu onder de nieuwe versie)
            assert_eq!(k.onthul("NEVEL").unwrap(), "geheim een");
            assert_eq!(k.onthul("SPOOK").unwrap(), "geheim twee");
            // de nieuwe blobs dragen versie 1
            assert_eq!(k.store.get("NEVEL").unwrap()[0], 1);
            std::fs::write(&dp, k.snapshot().dump()).unwrap();
        }
        // heropen puur van schijf: de keyring (2 sleutels) is bewaard, alles leest.
        let k2 = Kluis::open(&kp, &dp).unwrap();
        assert_eq!(k2.sleutelversies(), 2, "keyring van schijf herladen");
        assert_eq!(k2.onthul("NEVEL").unwrap(), "geheim een");
        assert_eq!(k2.onthul("SPOOK").unwrap(), "geheim twee");
        std::fs::remove_dir_all(&d).ok();
    }

    /* Crash-veiligheid: een record dat onder een OUDE versie is opgeslagen (voor
       de rotatie) blijft leesbaar zolang die oude sleutel in de keyring staat.
       Zo overleeft een crash midden in een rotatie: de keyring staat al op schijf
       en oude blobs wijzen naar sleutels die er nog zijn. */
    #[test]
    fn oude_versie_blijft_leesbaar_na_rotatie() {
        let d = tmp();
        let kp = d.join("secret.key");
        let dp = d.join("kluis.json");
        let mut k = Kluis::open(&kp, &dp).unwrap();
        k.bewaar("NEVEL", "onder versie nul").unwrap();
        assert_eq!(k.store.get("NEVEL").unwrap()[0], 0);
        // simuleer "crash na keyring-schrijven, voor hersleutelen": voeg met de hand
        // een nieuwe sleutel toe en schrijf de keyring, maar laat het blob op v0.
        let mut nieuw = [0u8; SLEUTEL_LEN];
        aead::os_random(&mut nieuw).unwrap();
        k.sleutels.push(nieuw);
        super::schrijf_keyring(&kp, &k.sleutels, 0).unwrap();
        std::fs::write(&dp, k.snapshot().dump()).unwrap();
        drop(k);
        // heropen: v0-blob wijst nog naar keyring[0], dus leesbaar.
        let k2 = Kluis::open(&kp, &dp).unwrap();
        assert_eq!(k2.sleutelversies(), 2);
        assert_eq!(k2.onthul("NEVEL").unwrap(), "onder versie nul", "een oud blob moet leesbaar blijven zolang de sleutel in de keyring staat");
        std::fs::remove_dir_all(&d).ok();
    }

    /* Lengte-verhulling: een kort en een lang record binnen dezelfde emmer zijn
       op schijf even groot. Zo verraadt de blob-lengte niet hoe groot het dossier
       is (een leeg profiel vs een vol dossier). */
    #[test]
    fn padding_verhult_lengte() {
        let d = tmp();
        let mut k = Kluis::open(&d.join("secret.key"), &d.join("kluis.json")).unwrap();
        k.bewaar("A", "x").unwrap();               // 1 byte
        k.bewaar("B", "xxxxxxxxxxxxxxxxxxxx").unwrap(); // 20 bytes, zelfde emmer (<64)
        assert_eq!(k.store.get("A").unwrap().len(), k.store.get("B").unwrap().len(),
            "records in dezelfde emmer moeten even groot zijn op schijf");
        assert_eq!(k.onthul("A").unwrap(), "x");
        assert_eq!(k.onthul("B").unwrap(), "xxxxxxxxxxxxxxxxxxxx");
        std::fs::remove_dir_all(&d).ok();
    }

    /* Manifest: na een momentopname met manifest detecteert open() dat een record
       op schijf is GEWIST (record-set klopt niet meer). */
    #[test]
    fn manifest_betrapt_gewist_record() {
        let d = tmp();
        let kp = d.join("secret.key");
        let dp = d.join("kluis.json");
        {
            let mut k = Kluis::open(&kp, &dp).unwrap();
            k.bewaar("NEVEL", "een").unwrap();
            k.bewaar("SPOOK", "twee").unwrap();
            let json = k.momentopname().unwrap().dump();
            std::fs::write(&dp, json).unwrap();
            k.anker().unwrap();
        }
        // schone heropen: niet geknoeid
        assert_eq!(Kluis::open(&kp, &dp).unwrap().geknoeid, false);
        // wis met de hand een record uit de datafile (attacker met schijftoegang)
        let tekst = std::fs::read_to_string(&dp).unwrap();
        if let Ok(Json::Obj(mut m)) = crate::json::parse(&tekst) {
            m.remove("SPOOK");
            let mut o = Json::obj();
            if let Json::Obj(nw) = &mut o { *nw = m; }
            std::fs::write(&dp, o.dump()).unwrap();
        }
        let k2 = Kluis::open(&kp, &dp).unwrap();
        assert!(k2.geknoeid, "een gewist record moet als geknoeid opvallen");
        std::fs::remove_dir_all(&d).ok();
    }

    /* Manifest: een TERUGGEROLDE datafile (oude generatie, keyring is verder)
       valt op als geknoeid. */
    #[test]
    fn manifest_betrapt_terugrol() {
        let d = tmp();
        let kp = d.join("secret.key");
        let dp = d.join("kluis.json");
        let oud_bestand;
        {
            let mut k = Kluis::open(&kp, &dp).unwrap();
            k.bewaar("NEVEL", "versie een").unwrap();
            std::fs::write(&dp, k.momentopname().unwrap().dump()).unwrap();
            k.anker().unwrap();
            oud_bestand = std::fs::read_to_string(&dp).unwrap(); // generatie 1
            // nog een momentopname -> generatie 2, keyring ankert op 2
            k.bewaar("NEVEL", "versie twee").unwrap();
            std::fs::write(&dp, k.momentopname().unwrap().dump()).unwrap();
            k.anker().unwrap();
        }
        // normaal heropenen: niet geknoeid
        assert_eq!(Kluis::open(&kp, &dp).unwrap().geknoeid, false);
        // rol de datafile terug naar generatie 1 (keyring staat nog op 2)
        std::fs::write(&dp, oud_bestand).unwrap();
        let k2 = Kluis::open(&kp, &dp).unwrap();
        assert!(k2.geknoeid, "een teruggerolde datafile moet als geknoeid opvallen");
        std::fs::remove_dir_all(&d).ok();
    }

    /* Sleutel-hygiene: de keyring mag nooit hergroeien, want dan blijft de oude
       buffer met alle sleutels ongewist in de vrijgegeven heap achter (Drop wist
       alleen de huidige buffer). Na een reeks rotaties moet de capaciteit dus nog
       steeds de oorspronkelijke zijn, en moet elke sleutel nog werken. */
    #[test]
    fn keyring_hergroeit_nooit_bij_rotatie() {
        let d = tmp();
        let mut k = Kluis::open(&d.join("secret.key"), &d.join("kluis.json")).unwrap();
        let cap_begin = k.sleutels.capacity();
        assert!(cap_begin >= MAX_SLEUTELS, "keyring start met volle capaciteit");
        k.bewaar("NEVEL", "geheim").unwrap();
        for _ in 0..12 {
            k.roteer_sleutel().unwrap();
        }
        assert_eq!(k.sleutels.capacity(), cap_begin, "de buffer mag niet zijn verhuisd");
        assert_eq!(k.sleutelversies(), 13);
        assert_eq!(k.onthul("NEVEL").unwrap(), "geheim", "record blijft leesbaar na rotaties");
        std::fs::remove_dir_all(&d).ok();
    }

    /* Een geknoeide kluis gaat op read-only. Zonder dat slot zou de eerstvolgende
       momentopname een GELDIG manifest over de gemanipuleerde recordset zegelen:
       de detectie wist dan haar eigen bewijs uit en na een herstart meldt de
       kluis weer "ok" -- met de wissing van de aanvaller er stilletjes in
       gebakken. Lezen moet wel blijven werken. */
    #[test]
    fn geknoeide_kluis_is_read_only_en_wist_geen_bewijs() {
        let d = tmp();
        let kp = d.join("secret.key");
        let dp = d.join("kluis.json");
        {
            let mut k = Kluis::open(&kp, &dp).unwrap();
            k.bewaar("NEVEL", "een").unwrap();
            k.bewaar("SPOOK", "twee").unwrap();
            std::fs::write(&dp, k.momentopname().unwrap().dump()).unwrap();
            k.anker().unwrap();
        }
        // aanvaller met schijftoegang wist SPOOK uit de datafile
        let tekst = std::fs::read_to_string(&dp).unwrap();
        if let Ok(Json::Obj(mut m)) = crate::json::parse(&tekst) {
            m.remove("SPOOK");
            let mut o = Json::obj();
            if let Json::Obj(nw) = &mut o { *nw = m; }
            std::fs::write(&dp, o.dump()).unwrap();
        }

        let mut k2 = Kluis::open(&kp, &dp).unwrap();
        assert!(k2.geknoeid, "de wissing moet opvallen");
        assert!(!k2.mag_schrijven(), "een geknoeide kluis mag niet meer schrijven");

        // lezen blijft werken (een valse melding mag het platform niet stilleggen)
        assert_eq!(k2.onthul("NEVEL").unwrap(), "een");

        // en elke schrijfweg is dicht
        assert!(k2.bewaar("NIEUW", "x").is_err(), "bewaar moet geweigerd worden");
        assert!(k2.wis("NEVEL").is_err(), "wissen moet geweigerd worden");
        assert!(k2.roteer_sleutel().is_err(), "roteren moet geweigerd worden");
        assert!(k2.onthul("NEVEL").is_some(), "het record staat er nog");

        // heropenen blijft geknoeid melden: het bewijs is niet weggepoetst
        drop(k2);
        assert!(Kluis::open(&kp, &dp).unwrap().geknoeid, "na heropenen nog steeds geknoeid");
        std::fs::remove_dir_all(&d).ok();
    }

    /* Zonder willekeur geen manifest. Vroeger ging het zegelen dan door met een nonce
       van nullen, elke ronde dezelfde. Nu komt er niets, blijft de generatie staan,
       en gaat het daarna gewoon verder met een verse nonce. */
    #[test]
    fn zonder_willekeur_geen_manifest() {
        fn manifest(j: &Json) -> Vec<u8> {
            match j { Json::Obj(m) => van_hex(m[MANIFEST_KEY].as_str().unwrap()).unwrap(), _ => panic!("geen object") }
        }
        let d = tmp();
        let (kp, dp) = (d.join("secret.key"), d.join("kluis.json"));
        let mut k = Kluis::open(&kp, &dp).unwrap();
        k.bewaar("NEVEL", "een").unwrap();
        let echt = k.willekeur;
        k.willekeur = |_| Err(io::Error::new(io::ErrorKind::Other, "de bron is weg"));
        for _ in 0..3 {
            let fout = k.momentopname().unwrap_err();
            assert!(fout.contains("Geen willekeur") && fout.contains("de bron is weg"), "{}", fout);
        }
        assert_eq!(k.generatie, 0, "een mislukte momentopname verbruikt geen generatie");
        assert!(k.bewaar("SPOOK", "twee").is_err(), "een record deed dit al zo");
        assert_eq!(k.aantal(), 1);

        k.willekeur = echt;
        let (een, twee) = (k.momentopname().unwrap(), k.momentopname().unwrap());
        let (a, b) = (manifest(&een), manifest(&twee));
        assert_ne!(a[1..1 + NONCE_LEN], [0u8; NONCE_LEN]);
        assert_ne!(a[1..1 + NONCE_LEN], b[1..1 + NONCE_LEN], "elk manifest een eigen nonce");
        std::fs::write(&dp, twee.dump()).unwrap();
        k.anker().unwrap();
        drop(k);
        let na = Kluis::open(&kp, &dp).unwrap();
        assert!(!na.geknoeid, "na de storing sluit het manifest gewoon weer");
        assert_eq!((na.generatie, na.onthul("NEVEL").unwrap().as_str()), (2, "een"));
        std::fs::remove_dir_all(&d).ok();
    }

    /* Een rotatie tijdens zo'n storing zet geen generatie in de keyring die de
       datafile niet heeft: anders meldt de kluis zich na een herstart geknoeid. */
    #[test]
    fn mislukte_momentopname_geeft_geen_valse_terugrolmelding() {
        let d = tmp();
        let (kp, dp) = (d.join("secret.key"), d.join("kluis.json"));
        let mut k = Kluis::open(&kp, &dp).unwrap();
        k.bewaar("NEVEL", "een").unwrap();
        std::fs::write(&dp, k.momentopname().unwrap().dump()).unwrap();
        k.anker().unwrap();
        let echt = k.willekeur;
        k.willekeur = |_| Err(io::Error::new(io::ErrorKind::Other, "de bron is weg"));
        assert!(k.momentopname().is_err());
        k.willekeur = echt;
        k.roteer_sleutel().unwrap();
        drop(k); // herstart voordat er weer iets is weggeschreven
        let na = Kluis::open(&kp, &dp).unwrap();
        assert!(!na.geknoeid);
        assert_eq!(na.onthul("NEVEL").unwrap(), "een");
        std::fs::remove_dir_all(&d).ok();
    }

    /* Manifest overleeft een crash TUSSEN datafile en keyring-anker: de datafile
       loopt dan één generatie voor -> dat is geen terugrol en mag niet als
       geknoeid gelden. */
    #[test]
    fn manifest_geen_valse_melding_bij_crash_voor_anker() {
        let d = tmp();
        let kp = d.join("secret.key");
        let dp = d.join("kluis.json");
        {
            let mut k = Kluis::open(&kp, &dp).unwrap();
            k.bewaar("NEVEL", "een").unwrap();
            // schrijf WEL de datafile (generatie 1) maar anker de keyring NIET
            std::fs::write(&dp, k.momentopname().unwrap().dump()).unwrap();
            // (geen k.anker() -> simuleert crash voor het anker)
        }
        let k2 = Kluis::open(&kp, &dp).unwrap();
        assert_eq!(k2.geknoeid, false, "datafile één generatie voor is normaal na een crash, geen terugrol");
        assert_eq!(k2.onthul("NEVEL").unwrap(), "een");
        std::fs::remove_dir_all(&d).ok();
    }

    /* Een kluis zoals de motor hem schreef vóór hij dichtging bij twijfel: via
       /api/kluis/bewaar en de flusher, met de code van commit a06a4fca. NEVEL staat
       onder sleutel 0, SPOOK en het manifest onder sleutel 1, generatie 2. De twee
       sleutels zijn met opzet een zichtbaar patroon en beschermen niets. */
    const OUDE_RING: &str = "\
         000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f\n\
         202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f\n\
         gen 2\n";
    const OUDE_DATA: &str = "\
         {\"NEVEL\":\"007afce4169405ce188ff863749c4901acc290dc99904a4e0600586778838c55be4a4833df2a2053275a7d2e5d78358c\
         6f6fd98b216c3a2571c10814fb898f9df0c5e259ba86c382077f9a0c97666dc8ceaa22ef2b0dea0a5914977d38683176\
         d8ff2cc9c897ad68bd\",\
         \"SPOOK\":\"012dbfd5b45f3d819eb73c59652b2ab34abc86ce3af41ac791351c8cf7b56b85136a8ddb9aacd7a57e7d04e3943cf335\
         6d9d450bf2f48ea7c6bc865dc3f1e4daf2d1277f1ca2767543c6972f5186c4a9659d4460583b630d595d8e4d11e0703a\
         d22dea580bb0e0ff4d\",\
         \"__manifest__\":\"01f9f940b99466413c37cb7c316e205f2a305a6d33744ecea386ca4baefab1d89871f05b7800c0c82f5e3ff914358d61\
         69ea4bd0bfb973a8f77636cd\"}";

    // Dezelfde kluis nadat deze motor er één keer in schreef: generatie 3, en het manifest in
    // de huidige vorm. De andere toetsen lezen wat dezelfde code net schreef en merken een
    // gewijzigde vorm dus niet; een kluis op schijf gaat er wel van op geknoeid.
    const HUIDIGE_DATA: &str = "\
         {\"NEVEL\":\"007afce4169405ce188ff863749c4901acc290dc99904a4e0600586778838c55be4a4833df2a2053275a7d\
         2e5d78358c6f6fd98b216c3a2571c10814fb898f9df0c5e259ba86c382077f9a0c97666dc8ceaa22ef2b0dea0a591497\
         7d38683176d8ff2cc9c897ad68bd\",\
         \"SPOOK\":\"014e2dccb41899432f4d611977470094021be67de99c017341a4ef1d34351e3a40d2bac45be0b510d4c4e3\
         ca32e167ec637fee6b5fe98a570b4fbd26856e264e160ca196a3612fe5dadd6fdd3a846af3ed2cfebfe928713166b8b6\
         a9ea6b74f802fba8041dfafaad5c\",\
         \"__manifest__\":\"016c2bc32d60a3b263e0bc2f2865742f535595f6f6b40a911e278e9caffc5af5fb665b51632a4b6\
         7866ac32f47a28822ac530c86e240c46589d50ff37cdde8bd7a73ab0ecc8466e6a15aedbe775b08d6c08103f3790f930\
         a26eabdc0d1f78597e989b38c302bf5b535bdac042d2da2076aab433920b5561c46cc83cffcecf6de35ac20\"}";

    /// De datafile zoals iemand met schijftoegang hem achterlaat: zonder deze regels, en
    /// met deze erbij of eroverheen.
    fn met_knoei(data: &str, weg: &[&str], erbij: &[(&str, &str)]) -> String {
        let mut j = crate::json::parse(data).unwrap();
        if let Json::Obj(m) = &mut j {
            m.retain(|k, _| !weg.contains(&k.as_str()));
        }
        for (key, blob) in erbij {
            j.set(key, Json::Str(blob.to_string()));
        }
        j.dump()
    }

    /// Een verse map met deze twee bestanden; `None` = dat bestand is er niet.
    fn leg_neer(ring: Option<&[u8]>, data: Option<&str>) -> (PathBuf, PathBuf, PathBuf) {
        let d = tmp();
        let (kp, dp) = (d.join("secret.key"), d.join("kluis.json"));
        if let Some(r) = ring { std::fs::write(&kp, r).unwrap(); }
        if let Some(t) = data { std::fs::write(&dp, t).unwrap(); }
        (d, kp, dp)
    }

    /// Alles wat er in de map staat, zodat "er is niets geschreven" na te tellen is. Met het
    /// inodenummer: een bestand vervangen door dezelfde inhoud is ook schrijven.
    fn inhoud(d: &Path) -> Vec<(PathBuf, u64, Option<Vec<u8>>)> {
        #[cfg(unix)]
        let nummer = |p: &Path| std::os::unix::fs::MetadataExt::ino(&std::fs::symlink_metadata(p).unwrap());
        #[cfg(not(unix))]
        let nummer = |_: &Path| 0;
        let mut uit: Vec<_> = std::fs::read_dir(d).unwrap().map(|e| e.unwrap().path())
            .map(|p| (p.clone(), nummer(&p), std::fs::read(&p).ok())).collect();
        uit.sort();
        uit
    }

    /// Een kluis zoals main.rs hem draait: achter een slot, met `Kluis::flush` als schrijver.
    fn in_bedrijf(kp: &Path, dp: &Path) -> Mutex<Kluis> { Mutex::new(Kluis::open(kp, dp).unwrap()) }

    /// Openen moet mislukken en op schijf niets veranderen. Geeft de reden terug.
    fn blijft_dicht(d: &Path, kp: &Path, dp: &Path, wat: &str) -> String {
        let voor = inhoud(d);
        let reden = Kluis::open(kp, dp).err().unwrap_or_else(|| panic!("{}: de kluis ging open", wat));
        assert_eq!(inhoud(d), voor, "{}: er is iets op schijf veranderd", wat);
        reden
    }

    #[test]
    fn bestaande_kluis_gaat_zonder_extra_stap_open() {
        for (gen, data) in [(2, OUDE_DATA), (3, HUIDIGE_DATA)] {
            let (d, kp, dp) = leg_neer(Some(OUDE_RING.replace("gen 2", &format!("gen {}", gen)).as_bytes()), Some(data));
            let voor = inhoud(&d);
            let mut k = Kluis::open(&kp, &dp).unwrap();
            assert!(!k.geknoeid && k.mag_schrijven(), "generatie {}: {}", gen, k.afwijking);
            assert_eq!((k.sleutelversies(), k.aantal(), k.generatie), (2, 2, gen));
            assert_eq!(k.onthul("NEVEL").unwrap(), "dossier van nevel", "onder de eerste sleutel");
            assert_eq!(k.onthul("SPOOK").unwrap(), "dossier van spook", "onder de nieuwste sleutel");
            Kluis::flush(&in_bedrijf(&kp, &dp)).unwrap();
            assert_eq!(inhoud(&d), voor, "openen schrijft niets, en een ronde zonder wijziging ook niet");
            k.bewaar("MIST", "kan er gewoon bij").unwrap();
            std::fs::remove_dir_all(&d).ok();
        }

        // de oudste vorm: één sleutel, geen newline, geen generatie, nog geen data
        let (d, kp, dp) = leg_neer(Some(&OUDE_RING.as_bytes()[..64]), None);
        let voor = inhoud(&d);
        let k = Kluis::open(&kp, &dp).unwrap();
        assert!(!k.geknoeid);
        assert_eq!((k.sleutelversies(), k.generatie), (1, 0));
        assert_eq!(inhoud(&d), voor);
        std::fs::remove_dir_all(&d).ok();
    }

    /* Eerste start: er komt een ring, en de volgende start gebruikt DIE ring. Zo
       staat een installatie erbij waar nog niets in de kluis is gezet. */
    #[test]
    fn eerste_start_maakt_een_ring_en_de_tweede_houdt_hem() {
        let d = tmp();
        let (kp, dp) = (d.join("nieuw").join("secret.key"), d.join("nieuw").join("kluis.json"));
        let k = Kluis::open(&kp, &dp).unwrap();
        assert!(!k.geknoeid && k.mag_schrijven());
        let ring = std::fs::read_to_string(&kp).unwrap();
        assert_eq!((ring.lines().next().unwrap().len(), ring.lines().nth(1)), (64, Some("gen 0")));
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(std::fs::metadata(&kp).unwrap().permissions().mode() & 0o777, 0o600);
        }
        let k2 = Kluis::open(&kp, &dp).unwrap();
        assert!(!k2.geknoeid && k2.mag_schrijven());
        assert_eq!(k2.vingerafdruk(), k.vingerafdruk(), "de tweede start houdt dezelfde sleutel");
        assert_eq!(std::fs::read_to_string(&kp).unwrap(), ring);
        std::fs::remove_dir_all(&d).ok();

        // een ring die niet op schijf komt, is geen ring: na een herstart is hij weg
        let (d, kp, dp) = leg_neer(None, None);
        std::fs::create_dir(d.join("secret.key.tmp")).unwrap();
        assert!(blijft_dicht(&d, &kp, &dp, "tijdelijk bestand bezet").starts_with("nieuwe sleutelring is niet te schrijven"));
        std::fs::remove_dir_all(&d).ok();
    }

    /* Een regel overslaan schuift alle sleutels erna op, en een verse ring maakt
       elk record voorgoed onleesbaar. De reden is hier letterlijk nageteld: er mag
       geen stuk van de regel zelf in staan, want dat is sleutelmateriaal. */
    #[test]
    fn beschadigde_sleutelring_is_een_fout_en_blijft_staan() {
        let (nul, een) = (&OUDE_RING[..64], &OUDE_RING[65..129]);
        let te_veel: String = (0..=MAX_SLEUTELS).map(|i| format!("{:064x}\n", i)).collect();
        for (wat, ring, reden) in [
            ("eerste sleutel met een vreemd teken", OUDE_RING.replacen("00", "0z", 1), "sleutelring is beschadigd op regel 1"),
            ("tweede sleutel een teken te kort", OUDE_RING.replace("3f\n", "3\n"), "sleutelring is beschadigd op regel 2"),
            ("tweede sleutel een byte te kort", OUDE_RING.replace("3f\n", "\n"), "sleutelring is beschadigd op regel 2"),
            ("een regel die niets is", format!("\n# sleutels\n{}", OUDE_RING), "sleutelring is beschadigd op regel 2"),
            ("een dubbele sleutel", format!("{}\n{}", nul, OUDE_RING), "sleutelring is beschadigd op regel 2"),
            ("meer sleutels dan een versie kan aanwijzen", te_veel, "sleutelring is beschadigd op regel 256"),
            ("een generatie die geen getal is", OUDE_RING.replace("gen 2", "gen z"), "sleutelring is beschadigd op regel 3"),
            ("een tweede, lagere generatie", format!("{}gen 0\n", OUDE_RING), "sleutelring is beschadigd op regel 4"),
            ("een sleutel na de generatie", format!("{}\ngen 2\n{}\n", nul, een), "sleutelring is beschadigd op regel 3"),
            ("een leeg bestand", String::new(), "sleutelring is leeg"),
            ("alleen witregels", "\n  \n".into(), "sleutelring is leeg"),
            ("alleen een generatie", "gen 2\n".into(), "sleutelring is leeg"),
        ] {
            for data in [Some(OUDE_DATA), None] {
                let (d, kp, dp) = leg_neer(Some(ring.as_bytes()), data);
                assert_eq!(blijft_dicht(&d, &kp, &dp, wat), reden, "{}", wat);
                std::fs::remove_dir_all(&d).ok();
            }
        }
    }

    /* "Niet te lezen" is iets anders dan "niet aanwezig". Foute rechten staan in
       tests/kluis_startup.rs: root leest daar doorheen, dus dat vraagt een eigen
       proces onder een andere gebruiker. */
    #[cfg(unix)]
    #[test]
    fn onleesbare_sleutelring_is_geen_eerste_start() {
        for data in [Some(OUDE_DATA), None] {
            let (d, kp, dp) = leg_neer(Some(&[0xff; 65]), data);
            assert!(blijft_dicht(&d, &kp, &dp, "geen tekst").starts_with("sleutelring is niet leesbaar"));
            std::fs::remove_file(&kp).unwrap();
            std::fs::create_dir(&kp).unwrap();
            assert!(blijft_dicht(&d, &kp, &dp, "een map").starts_with("sleutelring is niet leesbaar"));
            std::fs::remove_dir(&kp).unwrap();
            std::os::unix::fs::symlink(d.join("volume/secret.key"), &kp).unwrap();
            assert!(blijft_dicht(&d, &kp, &dp, "een koppeling naar niets").starts_with("sleutelring is niet leesbaar"));
            assert!(std::fs::symlink_metadata(&kp).unwrap().file_type().is_symlink(), "de koppeling staat er nog");
            std::fs::remove_dir_all(&d).ok();
        }
    }

    #[test]
    fn verdwenen_sleutelring_krijgt_geen_vervanger_zolang_er_data_is() {
        let (d, kp, dp) = leg_neer(None, Some(OUDE_DATA));
        assert_eq!(blijft_dicht(&d, &kp, &dp, "ring weg"), "sleutelring ontbreekt terwijl er wel een kluisbestand staat");
        // zet hem terug en alles is er weer
        std::fs::write(&kp, OUDE_RING).unwrap();
        let k = Kluis::open(&kp, &dp).unwrap();
        assert!(!k.geknoeid);
        assert_eq!(k.onthul("NEVEL").unwrap(), "dossier van nevel");
        std::fs::remove_dir_all(&d).ok();
    }

    /* Wie een record wist, kan het manifest net zo goed meewissen. Dan mag de kluis
       niet doen alsof hij nieuw is: de generatie in de ring, of wat er nog in de
       datafile staat, zegt dat er een manifest hoort te zijn. */
    #[test]
    fn weggehaald_manifest_telt_als_geknoeid() {
        let gen0 = OUDE_RING.replace("gen 2", "gen 0");
        let zonder = met_knoei(OUDE_DATA, &[MANIFEST_KEY, "SPOOK"], &[]);
        for (wat, ring, data, nevel_leest) in [
            ("manifest en record weg", OUDE_RING, Some(zonder.as_str()), true),
            ("alles weg uit de datafile", OUDE_RING, Some("{}"), false),
            ("datafile weg", OUDE_RING, None, false),
            ("records zonder manifest op generatie 0", &gen0, Some(&zonder), true),
            ("alleen een onleesbaar record op generatie 0", &gen0, Some(r#"{"NEVEL":"geen hex"}"#), false),
            ("ring afgekapt op een regelgrens", &OUDE_RING[..65], Some(OUDE_DATA), true),
        ] {
            let (d, kp, dp) = leg_neer(Some(ring.as_bytes()), data);
            let voor = inhoud(&d);
            let mut k = Kluis::open(&kp, &dp).unwrap();
            assert!(k.geknoeid && !k.mag_schrijven(), "{}: moet opvallen", wat);
            assert!(k.bewaar("NIEUW", "x").is_err(), "{}: schrijven moet geweigerd zijn", wat);
            assert_eq!(k.onthul("NEVEL").is_some(), nevel_leest, "{}: lezen blijft werken", wat);
            k.vuil = true; // en al stond er iets klaar: de flusher zegelt er niets overheen
            Kluis::flush(&Mutex::new(k)).unwrap();
            assert_eq!(inhoud(&d), voor, "{}: het bewijs blijft staan", wat);
            std::fs::remove_dir_all(&d).ok();
        }
        // generatie nul en er staat nog niets in: dat is wel een eerste start
        let (d, kp, dp) = leg_neer(Some(gen0.as_bytes()), Some("{}"));
        assert!(!Kluis::open(&kp, &dp).unwrap().geknoeid);
        std::fs::remove_dir_all(&d).ok();
    }

    /* Een datafile die er staat maar niet te lezen is, opende eerst als een lege,
       schrijfbare kluis. De eerstvolgende flush schreef de oude records dan weg. */
    #[test]
    fn onleesbaar_kluisbestand_is_geen_lege_kluis() {
        for ring in [OUDE_RING, &OUDE_RING.replace("gen 2", "gen 0")] {
            for data in ["", "{", &OUDE_DATA[..300], "[]", "null"] {
                let (d, kp, dp) = leg_neer(Some(ring.as_bytes()), Some(data));
                assert_eq!(blijft_dicht(&d, &kp, &dp, data), "kluisbestand is beschadigd: geen geldige JSON");
                std::fs::remove_dir_all(&d).ok();
            }
            let (d, kp, dp) = leg_neer(Some(ring.as_bytes()), None);
            std::fs::create_dir(&dp).unwrap();
            assert!(blijft_dicht(&d, &kp, &dp, "een map").starts_with("kluisbestand is niet leesbaar"));
            std::fs::remove_dir_all(&d).ok();
        }
        // weten we niet of hij er is, dan is dat ook geen eerste start: geen nieuwe ring
        let (d, kp, geen_map) = leg_neer(None, Some("een bestand waar een map hoort"));
        let reden = blijft_dicht(&d, &kp, &geen_map.join("kluis.json"), "pad loopt dood");
        assert!(reden.starts_with("kluisbestand is niet te bereiken"), "{}", reden);
        std::fs::remove_dir_all(&d).ok();
    }

    /* Een record krijgt antwoord voordat het op schijf staat. Komt de datafile er dan
       niet, dan mag dat niet stil blijven: het record blijft klaarstaan, er komt niets
       nieuws bij, en zodra schrijven weer lukt staat het er alsnog. */
    #[test]
    fn mislukte_datafile_blijft_klaarstaan_en_houdt_nieuwe_records_tegen() {
        let (d, kp, dp) = leg_neer(Some(OUDE_RING.as_bytes()), Some(OUDE_DATA));
        let bezet = d.join("kluis.json.tmp");
        std::fs::create_dir(&bezet).unwrap();
        let k = in_bedrijf(&kp, &dp);
        k.lock().unwrap().bewaar("MIST", "een").unwrap();
        for _ in 0..2 {
            let fout = Kluis::flush(&k).unwrap_err();
            assert!(fout.starts_with("kluisbestand is niet te schrijven"), "{}", fout);
            let mut k = k.lock().unwrap();
            assert_eq!(k.schrijf_fout.as_ref(), Some(&fout));
            assert!(k.bewaar("LATER", "x").unwrap_err().contains(&fout));
            assert_eq!(k.aantal(), 3, "het eerste record staat nog klaar, het tweede is geweigerd");
        }
        assert_eq!(std::fs::read_to_string(&dp).unwrap(), OUDE_DATA, "de vorige stand staat er nog");
        std::fs::remove_dir(&bezet).unwrap();
        Kluis::flush(&k).unwrap();
        k.lock().unwrap().bewaar("LATER", "twee").unwrap();
        Kluis::flush(&k).unwrap();
        let na = Kluis::open(&kp, &dp).unwrap();
        assert!(!na.geknoeid);
        assert_eq!((na.onthul("MIST").as_deref(), na.onthul("LATER").as_deref()), (Some("een"), Some("twee")));
        std::fs::remove_dir_all(&d).ok();
    }

    /* Kan de motor de ring niet schrijven, dan blijft de generatie daarin staan en is een
       weggehaalde datafile later niet van een eerste start te onderscheiden. Dat moet
       blijken voor het eerste record en niet erna. */
    #[test]
    fn ring_die_niet_te_schrijven_is_neemt_geen_record_aan() {
        let (d, kp, dp) = leg_neer(Some(OUDE_RING.as_bytes()), Some(OUDE_DATA));
        let bezet = d.join("secret.key.tmp");
        std::fs::create_dir(&bezet).unwrap();
        let voor = inhoud(&d);
        let k = in_bedrijf(&kp, &dp);
        for _ in 0..2 {
            let fout = k.lock().unwrap().bewaar("MIST", "een").unwrap_err();
            assert!(fout.contains("sleutelring is niet te schrijven"), "{}", fout);
            assert!(Kluis::flush(&k).is_err(), "de flusher meldt het en blijft het proberen");
        }
        {
            let mut k = k.lock().unwrap();
            assert!(k.roteer_sleutel().is_err());
            assert_eq!((k.aantal(), k.sleutelversies()), (2, 2), "niets aangenomen");
            assert_eq!(k.onthul("NEVEL").unwrap(), "dossier van nevel", "lezen blijft werken");
        }
        assert_eq!(inhoud(&d), voor);
        std::fs::remove_dir(&bezet).unwrap();
        Kluis::flush(&k).unwrap();
        k.lock().unwrap().bewaar("MIST", "een").unwrap();
        Kluis::flush(&k).unwrap();
        assert!(std::fs::read_to_string(&kp).unwrap().ends_with("\ngen 3\n"));
        std::fs::remove_dir_all(&d).ok();
    }

    /* Een harde stop tussen de eerste datafile en het anker laat de ring op generatie nul
       achter. Trekt niemand hem bij, dan gaat een weggehaalde datafile daarna door voor
       een eerste start. */
    #[test]
    fn ring_die_achterloopt_wordt_bijgetrokken() {
        let (d, kp, dp) = leg_neer(Some(OUDE_RING.replace("gen 2", "gen 0").as_bytes()), Some(OUDE_DATA));
        let voor = inhoud(&d);
        let k = in_bedrijf(&kp, &dp);
        assert!(!k.lock().unwrap().geknoeid, "een datafile die voorloopt is geen terugrol");
        assert_eq!(inhoud(&d), voor, "openen zelf schrijft niets");
        Kluis::flush(&k).unwrap();
        assert_eq!(std::fs::read_to_string(&kp).unwrap(), OUDE_RING);
        std::fs::remove_file(&dp).unwrap();
        assert!(Kluis::open(&kp, &dp).unwrap().geknoeid);
        std::fs::remove_dir_all(&d).ok();
    }

    /* Staat de inhoud op schijf voordat de naam wisselt? De kernel telt per thread hoeveel
       nog niet weggeschreven data er met een bestand verdwijnt. Halen we het meteen weg en
       loopt die teller op, dan had een stroomuitval een leeg bestand achtergelaten. Op een
       tmpfs telt hij nooit: daar bewijst deze toets niets. */
    #[cfg(target_os = "linux")]
    #[test]
    fn weggeschreven_bestand_overleeft_een_stroomuitval() {
        fn verdwijnt(weg: &Path) -> Option<u64> {
            let teller = || std::fs::read_to_string("/proc/thread-self/io").ok()?.lines()
                .find_map(|r| r.strip_prefix("cancelled_write_bytes: ")?.parse::<u64>().ok());
            let voor = teller()?;
            std::fs::remove_file(weg).ok()?;
            Some(teller()? - voor)
        }
        let (d, _, dp) = leg_neer(None, Some(OUDE_DATA));
        if verdwijnt(&dp).unwrap_or(0) == 0 {
            eprintln!("niet getoetst: {} houdt niet bij wat er nog niet op schijf staat", d.display());
            return;
        }
        super::vervang(&dp, OUDE_DATA).unwrap();
        assert_eq!(verdwijnt(&dp), Some(0));
        std::fs::remove_dir_all(&d).ok();
    }

    /* Wie in de map mag schrijven kan het tijdelijke bestand klaarzetten: als eigen bestand
       dat hij al open heeft, of als koppeling naar elders. De sleutels horen in geen van
       beide terecht te komen. */
    #[cfg(unix)]
    #[test]
    fn tijdelijk_bestand_van_een_ander_krijgt_de_sleutels_niet() {
        use std::io::Read;
        use std::os::unix::fs::PermissionsExt;
        let (d, kp, dp) = leg_neer(Some(OUDE_RING.as_bytes()), Some(OUDE_DATA));
        let elders = d.join("elders");
        std::fs::write(&elders, "van een ander").unwrap();
        for koppeling in [false, true] {
            // de tweede naam is die van de vorige motor
            let klaargezet = ["secret.key.tmp", "secret.tmp"].map(|naam| {
                let _ = std::fs::remove_file(d.join(naam));
                if koppeling { std::os::unix::fs::symlink(&elders, d.join(naam)).unwrap() } else { std::fs::write(d.join(naam), "").unwrap() }
                std::fs::File::open(d.join(naam)).unwrap()
            });
            let k = in_bedrijf(&kp, &dp);
            k.lock().unwrap().bewaar("MIST", "een").unwrap();
            Kluis::flush(&k).unwrap();
            for mut greep in klaargezet {
                let mut gelezen = String::new();
                greep.read_to_string(&mut gelezen).unwrap();
                assert_eq!(gelezen, if koppeling { "van een ander" } else { "" }, "de ring kwam bij een ander terecht");
            }
            let ring = std::fs::symlink_metadata(&kp).unwrap();
            assert!(ring.is_file() && ring.permissions().mode() & 0o777 == 0o600);
        }
        std::fs::remove_dir_all(&d).ok();
    }

    /* `kluis.key` naast `kluis.json` is een gewone keuze. Delen ze een tijdelijk bestand,
       dan kan een rotatie tijdens een flush de sleutels in de datafile zetten. */
    #[test]
    fn ring_en_datafile_delen_geen_tijdelijk_bestand() {
        let d = tmp();
        let (kp, dp) = (d.join("kluis.key"), d.join("kluis.json"));
        let bezet = |naam: &str| std::fs::create_dir(d.join(naam)).unwrap();
        bezet("kluis.tmp");
        let k = in_bedrijf(&kp, &dp);
        k.lock().unwrap().bewaar("NEVEL", "een").unwrap();
        Kluis::flush(&k).unwrap();
        bezet("kluis.json.tmp");
        assert!(super::vervang(&dp, "{}").is_err());
        super::vervang(&kp, OUDE_RING).unwrap();
        std::fs::remove_dir_all(&d).ok();
    }

    /* Twee motoren die tegelijk voor het eerst starten: wie opengaat, heeft de sleutel die
       op schijf staat. */
    #[test]
    fn gelijktijdige_eerste_start_houdt_een_sleutel_over() {
        for _ in 0..25 {
            let (d, kp, dp) = leg_neer(None, None);
            let samen = std::sync::Barrier::new(6);
            let een = || { samen.wait(); Kluis::open(&kp, &dp).ok().map(|k| k.vingerafdruk().to_string()) };
            let open: Vec<Option<String>> = std::thread::scope(|s| {
                let alle: Vec<_> = (0..6).map(|_| s.spawn(een)).collect();
                alle.into_iter().map(|t| t.join().unwrap()).collect()
            });
            let op_schijf = Kluis::open(&kp, &dp).unwrap().vingerafdruk().to_string();
            assert!(open.iter().flatten().count() > 0, "er moet er een gewoon starten");
            assert!(open.iter().flatten().all(|v| *v == op_schijf), "{:?} naast {}", open, op_schijf);
            std::fs::remove_dir_all(&d).ok();
        }
    }

    /* Een sleutelring op een eigen volume staat er vaak als koppeling. Schrijven moet dan
       daar gebeuren: anders komt er een los bestand voor in de plaats en mist het volume
       de volgende sleutel. */
    #[cfg(unix)]
    #[test]
    fn koppeling_naar_de_ring_blijft_een_koppeling() {
        let (d, kp, dp) = leg_neer(None, Some(OUDE_DATA));
        let volume = d.join("volume");
        std::fs::create_dir(&volume).unwrap();
        std::fs::write(volume.join("secret.key"), OUDE_RING).unwrap();
        std::os::unix::fs::symlink(volume.join("secret.key"), &kp).unwrap();
        let k = in_bedrijf(&kp, &dp);
        k.lock().unwrap().bewaar("MIST", "een").unwrap();
        Kluis::flush(&k).unwrap();
        assert!(std::fs::symlink_metadata(&kp).unwrap().file_type().is_symlink());
        assert!(std::fs::read_to_string(volume.join("secret.key")).unwrap().ends_with("\ngen 3\n"));
        std::fs::remove_dir_all(&d).ok();
    }

    /* Een lege omgevingsvariabele is een leeg pad. Dat leek te werken: elk record werd
       aangenomen en geen enkel kwam op schijf. */
    #[test]
    fn leeg_pad_gaat_niet_open() {
        let (d, kp, dp) = leg_neer(None, None);
        for (k, p, wat) in [(kp.as_path(), Path::new(""), "het kluisbestand"), (Path::new(""), dp.as_path(), "de sleutelring")] {
            assert!(blijft_dicht(&d, k, p, wat).starts_with(&format!("pad van {} is niet te gebruiken", wat)));
        }
        std::fs::remove_dir_all(&d).ok();
    }

    /* Komt de nieuwe sleutel niet op schijf, dan mag hij ook niet in gebruik blijven: alles
       wat daarna wordt verzegeld is na een herstart onleesbaar. */
    #[test]
    fn mislukte_rotatie_laat_geen_sleutel_achter() {
        let (d, kp, dp) = leg_neer(Some(OUDE_RING.as_bytes()), Some(OUDE_DATA));
        let k = in_bedrijf(&kp, &dp);
        k.lock().unwrap().bewaar("MIST", "een").unwrap(); // tot hier was de ring te schrijven
        let bezet = d.join("secret.key.tmp");
        std::fs::create_dir(&bezet).unwrap();
        {
            let mut k = k.lock().unwrap();
            let vaf = k.vingerafdruk().to_string();
            assert!(k.roteer_sleutel().unwrap_err().contains("sleutelring is niet te schrijven"));
            assert_eq!((k.sleutelversies(), k.vingerafdruk()), (2, vaf.as_str()));
            // de plek waar hij stond hoort niet meer bij de lijst, dus daar komt Drop niet
            let plek = k.sleutels.spare_capacity_mut()[0];
            assert_eq!(unsafe { plek.assume_init() }, [0u8; SLEUTEL_LEN], "de sleutel is ook gewist");
        }
        std::fs::remove_dir(&bezet).unwrap();
        Kluis::flush(&k).unwrap();
        k.lock().unwrap().bewaar("NEVEL", "bijgewerkt").unwrap();
        Kluis::flush(&k).unwrap();
        let na = Kluis::open(&kp, &dp).unwrap();
        assert!(!na.geknoeid && na.sleutelversies() == 2);
        for (key, wat) in [("NEVEL", "bijgewerkt"), ("MIST", "een"), ("SPOOK", "dossier van spook")] {
            assert_eq!(na.onthul(key).as_deref(), Some(wat), "{}", key);
        }
        std::fs::remove_dir_all(&d).ok();
    }

    /* Een rotatie terwijl de flusher nog met de datafile bezig is. Zet zij de generatie van
       die stand alvast in de ring, dan opent de kluis na een harde stop als geknoeid terwijl
       er niets mis is. */
    #[test]
    fn rotatie_tijdens_een_flush_geeft_geen_valse_melding() {
        let (d, kp, dp) = leg_neer(Some(OUDE_RING.as_bytes()), Some(OUDE_DATA));
        let mut k = Kluis::open(&kp, &dp).unwrap();
        k.bewaar("NEVEL", "bijgewerkt").unwrap();
        let _nooit_op_schijf = k.momentopname();
        k.roteer_sleutel().unwrap();
        drop(k);
        let na = Kluis::open(&kp, &dp).unwrap();
        assert!(!na.geknoeid && na.sleutelversies() == 3);
        assert_eq!(na.onthul("NEVEL").as_deref(), Some("dossier van nevel"));
        std::fs::remove_dir_all(&d).ok();
    }

    /// De oude kluis van hierboven na één ronde van deze motor: ring en datafile.
    fn verse_kluis() -> (String, String) {
        let (d, kp, dp) = leg_neer(Some(OUDE_RING.as_bytes()), Some(OUDE_DATA));
        let k = in_bedrijf(&kp, &dp);
        k.lock().unwrap().bewaar("NEVEL", "nieuw adres").unwrap();
        Kluis::flush(&k).unwrap();
        let uit = (std::fs::read_to_string(&kp).unwrap(), std::fs::read_to_string(&dp).unwrap());
        std::fs::remove_dir_all(&d).ok();
        uit
    }

    /* Wie alleen de datafile kan schrijven, blijft van ring en manifest af en knoeit met de
       records. Zolang het manifest alleen de namen bewaakte viel daar niets van op, zolang
       er maar dezelfde namen uit te lezen waren. */
    #[test]
    fn manifest_bewaakt_de_inhoud_en_niet_alleen_de_namen() {
        let (ring, data) = verse_kluis();
        let oud = crate::json::parse(OUDE_DATA).unwrap();
        for (wat, geknoeid, data) in [
            ("niets veranderd", false, data.clone()),
            ("record gewist", true, met_knoei(&data, &["SPOOK"], &[])),
            ("alles gewist, de namen samen in één nepregel", true, met_knoei(&data, &["NEVEL", "SPOOK"], &[("NEVEL\nSPOOK", "00")])),
            ("inhoud vervangen", true, met_knoei(&data, &[], &[("NEVEL", "00")])),
            ("één record terug naar een oudere kopie", true, met_knoei(&data, &[], &[("NEVEL", oud.str_at("NEVEL").unwrap())])),
            ("de hele datafile terug naar het eerste manifest", true, OUDE_DATA.to_string()),
        ] {
            let (d, kp, dp) = leg_neer(Some(ring.as_bytes()), Some(&data));
            let k = Kluis::open(&kp, &dp).unwrap();
            assert_eq!((k.geknoeid, k.afwijking.is_empty()), (geknoeid, !geknoeid), "{}: {}", wat, k.afwijking);
            std::fs::remove_dir_all(&d).ok();
        }
        // en bij een manifest in de eerste vorm tellen de namen nog steeds
        let (d, kp, dp) = leg_neer(Some(OUDE_RING.as_bytes()), Some(&met_knoei(OUDE_DATA, &["SPOOK"], &[])));
        assert!(Kluis::open(&kp, &dp).unwrap().geknoeid);
        std::fs::remove_dir_all(&d).ok();
    }

    /* Eén ander teken, waar dan ook in de ring of de datafile: de kluis blijft dicht, staat
       op geknoeid, of alles is nog precies te lezen. Een dossier dat stil verdwijnt is er
       nooit bij. Op een kluis van de vorige motor en op een van deze. */
    #[test]
    fn geen_enkel_beschadigd_teken_blijft_stil() {
        let vers = verse_kluis();
        for (ring, data, nevel) in [(OUDE_RING, OUDE_DATA, "dossier van nevel"), (&vers.0, &vers.1, "nieuw adres")] {
            let (d, kp, dp) = leg_neer(None, None);
            let toets = |ring: &str, data: &str, wat: String| {
                for (p, tekst) in [(&kp, ring), (&dp, data)] {
                    let _ = std::fs::remove_file(p); // overschrijven duurt op ext4 honderd keer zo lang
                    std::fs::write(p, tekst).unwrap();
                }
                match Kluis::open(&kp, &dp) {
                    Ok(k) if !k.geknoeid => {
                        assert_eq!((k.onthul("NEVEL").as_deref(), k.onthul("SPOOK").as_deref()), (Some(nevel), Some("dossier van spook")), "stil: {}", wat);
                        false
                    }
                    _ => true,
                }
            };
            assert!(!toets(ring, data, "onbeschadigd".into()));
            let (mut betrapt, mut proeven) = (0, 0);
            for (naam, tekst) in [("ring", ring), ("datafile", data)] {
                for i in 0..tekst.len() {
                    for nieuw in ["", "0", "f", "z", "\"", "\n"].into_iter().filter(|n| *n != &tekst[i..i + 1]) {
                        let kapot = format!("{}{}{}", &tekst[..i], nieuw, &tekst[i + 1..]);
                        let wat = format!("{} teken {} wordt {:?}", naam, i, nieuw);
                        betrapt += if naam == "ring" { toets(&kapot, data, wat) } else { toets(ring, &kapot, wat) } as usize;
                        proeven += 1;
                    }
                }
            }
            assert!(betrapt * 100 > proeven * 95, "{} van de {} betrapt", betrapt, proeven);
            std::fs::remove_dir_all(&d).ok();
        }
    }

    /* Voor de versleuteling verschilt het manifest van een record alleen in zijn naam. Mag een
       aanroeper een record onder die naam bewaren, dan maakt hij zelf een geldig manifest. */
    #[test]
    fn een_record_kan_niet_voor_manifest_doorgaan() {
        let (d, kp, dp) = leg_neer(None, None);
        let k = in_bedrijf(&kp, &dp);
        for naam in ["", MANIFEST_KEY, MANIFEST_AAD_V1, std::str::from_utf8(MANIFEST_AAD).unwrap(), "NEVEL\nSPOOK"] {
            assert!(k.lock().unwrap().bewaar(naam, "x").is_err(), "{:?}", naam);
        }
        assert_eq!(k.lock().unwrap().aantal(), 0);
        k.lock().unwrap().bewaar("Zoë, 2e\tnevel", "elke andere naam mag").unwrap();
        Kluis::flush(&k).unwrap();
        assert!(!Kluis::open(&kp, &dp).unwrap().geknoeid);
        // zo'n record van een vorige motor telt niet als goed, ook al sluit het manifest eromheen
        {
            let mut k = k.lock().unwrap();
            let blob = k.verzegel_record(0, MANIFEST_AAD_V1, b"x").unwrap();
            k.store.insert(MANIFEST_AAD_V1.into(), blob);
            k.vuil = true;
        }
        Kluis::flush(&k).unwrap();
        let na = Kluis::open(&kp, &dp).unwrap();
        assert!(na.geknoeid && na.afwijking.contains("naam"), "{}", na.afwijking);
        std::fs::remove_dir_all(&d).ok();
    }

    /* Een kopie van de sleutelring van voor een rotatie leest de records van daarna niet. De
       reden moet dat zeggen: wie alleen "manifest klopt niet" ziet, zoekt in de datafile. En
       bij een beschadigde oudere sleutel sluit het manifest zelfs nog. */
    #[test]
    fn verkeerde_sleutelring_is_te_herkennen() {
        for (ring, data, reden) in [
            (format!("{}\ngen 1\n", &OUDE_RING[..64]), verse_kluis().1.as_str(),
                "niet te openen met deze sleutelring: 2 van 2 records; het manifest klopt niet (record gewist, toegevoegd, vervangen of teruggezet)"),
            (OUDE_RING.replacen("0001", "0002", 1), OUDE_DATA, "niet te openen met deze sleutelring: 1 van 2 records"),
        ] {
            let (d, kp, dp) = leg_neer(Some(ring.as_bytes()), Some(data));
            let k = Kluis::open(&kp, &dp).unwrap();
            assert_eq!((k.geknoeid, k.afwijking.as_str()), (true, reden));
            std::fs::remove_dir_all(&d).ok();
        }
    }
}
