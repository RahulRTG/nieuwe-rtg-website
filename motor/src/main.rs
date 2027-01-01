/* RTG Motor — binaire. Zet de HTTP/1.1-motor om de money-engine en spreekt
   exact dezelfde routes als server/routes/pay.js, zodat De Beproeving (die
   HTTP bestookt) er niets van merkt. Zero-dependency: alleen std.

   Omgeving:
     RTG_MOTOR_ADDR     luisteradres (standaard 127.0.0.1:3100)
     RTG_MOTOR_MAXCONN  plafond gelijktijdige verbindingen (standaard 1024)
     RTG_MOTOR_DATA     snapshot-bestand (standaard ./motor-data/state.json)
     RTG_MOTOR_SALDI    =1 opent /api/motor/saldi zodat de gepaarde server zijn
                        spiegel uit de motor-snapshot kan reconcilen (cutover)
     RTG_MOTOR_TOKEN    gedeeld geheim; is het gezet, dan moet ELK verzoek het
                        meesturen (X-RTG-Motor-Token of Authorization: Bearer).
                        Zonder token luistert de motor alleen op loopback.

   Rol-scheiding (welk lid mag wat) zit in de Node-poort ervoor; de motor is het
   grootboek en krijgt codenaam/supplier als velden in de body. Maar dat maakt de
   motor zelf geen open deur: wie hem rechtstreeks bereikt, kan zonder token
   /api/kluis/onthul lezen en met /api/pay/boek rauw boeken. Vandaar de
   poortwacht hieronder -- een tweede slot naast de Node-poort, zodat een SSRF of
   een willekeurig lokaal proces niet meteen bij het geld en de identiteiten kan.
   /api/leeft blijft altijd open, maar geeft niets anders dan {"ok":true}. */
use rtg_motor::http::{self, Request, Response};
use rtg_motor::json::{self, Json};
use rtg_motor::ledengids::{self, Gids};
use rtg_motor::pay::{Resp, State};
use rtg_motor::duurzaam::{self, Stand as DuurzaamStand};
use rtg_motor::snapshotkluis::Ring as SnapshotRing;
use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Mutex, RwLock};
use std::thread;
use std::time::Duration;

fn env(key: &str, standaard: &str) -> String {
    std::env::var(key).unwrap_or_else(|_| standaard.to_string())
}

fn data_pad() -> PathBuf {
    PathBuf::from(env("RTG_MOTOR_DATA", "motor-data/state.json"))
}

fn snapshot_sleutel_pad() -> Result<PathBuf, String> {
    let pad = std::env::var("RTG_MOTOR_STATE_KEY_FILE").map(PathBuf::from)
        .map_err(|_| "RTG_MOTOR_STATE_KEY_FILE ontbreekt (aparte geldsnapshotsleutel is verplicht)".to_string())?;
    if !pad.is_absolute() { return Err("RTG_MOTOR_STATE_KEY_FILE moet een absoluut pad zijn".into()); }
    Ok(pad)
}

fn verwacht_genesis() -> Result<String, String> {
    let id = std::env::var("RTG_MOTOR_EXPECT_GENESIS")
        .map_err(|_| "RTG_MOTOR_EXPECT_GENESIS ontbreekt; bind startup aan de geïnitialiseerde geldvolume".to_string())?;
    if id.len() != 34 || !id.starts_with("g-") || !id[2..].bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)) {
        return Err("RTG_MOTOR_EXPECT_GENESIS heeft geen geldige g-<32 hex>-vorm".into());
    }
    Ok(id)
}

/* Luistert dit adres alleen op de eigen machine? Zonder token is dat de enige
   plek waar de motor mag staan.

   Eerst het hele adres als SocketAddr proberen -- dat dekt "127.0.0.1:3100" en
   "[::1]:3100" in een keer -- dan als los IP, en pas daarna met de hand de host
   afsplitsen (voor "localhost:3100"). Onbekende namen gelden NIET als loopback:
   bij twijfel dicht. */
fn is_loopback(addr: &str) -> bool {
    use std::net::{IpAddr, SocketAddr};
    if let Ok(sa) = addr.parse::<SocketAddr>() {
        return sa.ip().is_loopback();
    }
    if let Ok(ip) = addr.parse::<IpAddr>() {
        return ip.is_loopback();
    }
    let host = match addr.rfind(':') {
        Some(i) => &addr[..i],
        None => addr,
    };
    if host.eq_ignore_ascii_case("localhost") {
        return true;
    }
    match host.parse::<IpAddr>() {
        Ok(ip) => ip.is_loopback(),
        Err(_) => false,
    }
}

/* De poortwacht: is er een token geconfigureerd, dan moet elk verzoek het
   meesturen. Constant-time vergeleken, zodat de tijd niet verraadt hoeveel
   tekens al klopten. /api/leeft is de enige uitzondering (kale liveness). */
fn mag_erdoor(token_verwacht: &str, req: &Request) -> bool {
    if token_verwacht.is_empty() {
        return true; // geen token geconfigureerd: alleen loopback, zie main()
    }
    if req.path == "/api/leeft" {
        return true;
    }
    rtg_motor::aead::ct_eq(req.token.as_bytes(), token_verwacht.as_bytes())
}

fn gids_pad() -> PathBuf {
    PathBuf::from(env("RTG_MOTOR_GIDS", "motor-data/gids.bin"))
}

/* Open de kluis. Lukt dat niet, dan blijft hij dicht en draait de motor door: het
   geld in dit proces hangt niet aan de kluis. Er komt nooit stil een lege kluis
   voor in de plaats; elke kluisroute antwoordt 503 met de reden (zie main) en het
   log zegt wat er te doen is. */
fn open_kluis() -> Result<rtg_motor::kluis::Kluis, String> {
    let sleutel = PathBuf::from(env("RTG_KLUIS_KEY_FILE", "motor-data/secret.key"));
    let data = PathBuf::from(env("RTG_KLUIS_DATA", "motor-data/kluis.json"));
    if let Some(dir) = data.parent() {
        let _ = fs::create_dir_all(dir);
    }
    let k = rtg_motor::kluis::Kluis::open(&sleutel, &data).inspect_err(|e| {
        eprintln!("[motor] KLUIS DICHT: {}.", e);
        eprintln!("[motor] De geldroutes draaien door; /api/kluis/* antwoordt 503. Er is niets overschreven.");
        if fs::symlink_metadata(&data).is_err() {
            eprintln!("[motor] Er is geen {} te vinden. Kijk eerst of pad, volume en rechten kloppen.", data.display());
            eprintln!("[motor] Is er nog nooit iets in de kluis bewaard, zet {} dan opzij en start opnieuw.", sleutel.display());
            return;
        }
        eprintln!("[motor] Herstel de rechten, of zet {} en {} samen terug uit een back-up, en start opnieuw.",
            sleutel.display(), data.display());
        eprintln!("[motor] Haal zelf geen regel of bestand weg: een record vindt zijn sleutel op de plaats in de ring.");
    })?;
    eprintln!("[motor] kluis actief: XChaCha20-Poly1305, sleutel-vingerafdruk {}", k.vingerafdruk());
    if k.geknoeid {
        eprintln!("[motor] kluis GEKNOEID: {}. Lezen mag, schrijven en wissen is geweigerd.", k.afwijking);
        eprintln!("[motor] Kijk eerst of {} en {} bij elkaar horen, en zet anders de juiste terug uit een back-up.",
            sleutel.display(), data.display());
        eprintln!("[motor] Is de stand verklaard, maak dan een kopie van beide bestanden en start met RTG_KLUIS_NEGEER_GEKNOEID=1 tot de eerste schrijfactie een vers manifest heeft gezet.");
        eprintln!("[motor] Een record dat niet opengaat blijft ook dan staan, en houdt de kluis op GEKNOEID tot het gewist is.");
    }
    Ok(k)
}

/* Write-behind voor de kluis: elke ~500 ms een versleutelde snapshot als er iets
   veranderde. De klaartekst raakt de schijf nooit. Een storing melden we één keer en
   niet twee keer per seconde; de status toont hem zolang hij duurt. */
fn start_kluis_flusher(kluis: Arc<std::sync::Mutex<rtg_motor::kluis::Kluis>>) {
    let mut gemeld = false;
    thread::spawn(move || loop {
        thread::sleep(Duration::from_millis(500));
        match rtg_motor::kluis::Kluis::flush(&kluis) {
            Ok(()) => {
                if gemeld {
                    eprintln!("[motor] kluis staat weer op schijf.");
                }
                gemeld = false;
            }
            Err(e) => {
                if !gemeld {
                    eprintln!("[motor] kluis NIET weggeschreven: {}. De vorige stand blijft staan en er komt niets nieuws bij; elke halve seconde een nieuwe poging.", e);
                }
                gemeld = true;
            }
        }
    });
}

fn kluis_route(kluis: &std::sync::Mutex<rtg_motor::kluis::Kluis>, req: &Request) -> Response {
    if req.path == "/api/kluis/status" {
        let k = kluis.lock().unwrap();
        let mut b = Json::obj();
        b.set("ok", Json::Bool(true))
            .set("records", Json::Num(k.aantal() as f64))
            .set("crypto", Json::Str("XChaCha20-Poly1305 (24-byte nonce), codenaam-gebonden (AAD), lengte-verhuld, versleuteld op schijf".into()))
            .set("sleutelversies", Json::Num(k.sleutelversies() as f64))
            .set("integriteit", Json::Str(match (k.geknoeid, k.noodgreep) {
                (true, _) => format!("GEKNOEID: {}", k.afwijking),
                (_, true) => format!("vrijgegeven met RTG_KLUIS_NEGEER_GEKNOEID=1; bij het openen: {}", k.afwijking),
                _ => "ok: manifest sluit (anti-wis + anti-terugrol)".into(),
            }))
            .set("geknoeid", Json::Bool(k.geknoeid))
            .set("noodgreep", Json::Bool(k.noodgreep))
            .set("laatsteSchrijfFout", k.schrijf_fout.clone().map(Json::Str).unwrap_or(Json::Null))
            .set("sleutelVingerafdruk", Json::Str(k.vingerafdruk().to_string()));
        return Response { status: 200, body: b.dump() };
    }
    if req.method != "POST" {
        return fout(404, "Onbekende route.");
    }
    let body = match json::parse(if req.body.is_empty() { "{}" } else { &req.body }) {
        Ok(v) => v,
        Err(_) => return fout(400, "Kapotte JSON."),
    };
    let key = body.str_at("key").unwrap_or("");
    match req.path.as_str() {
        // bewaar de echte gegevens (versleuteld). `data` mag JSON-tekst zijn.
        "/api/kluis/bewaar" => {
            // geen lege tekst ervan maken: dan is het vorige dossier weg
            let Some(data) = body.str_at("data") else { return fout(400, "Geef 'data' als tekst.") };
            let mut k = kluis.lock().unwrap();
            match k.bewaar(key, data) {
                Ok(()) => {
                    let mut b = Json::obj();
                    b.set("ok", Json::Bool(true));
                    Response { status: 200, body: b.dump() }
                }
                Err(e) => fout(400, &e),
            }
        }
        // onthul (de gevoelige handeling; in productie zit hier de eigenaar-poort voor)
        "/api/kluis/onthul" => {
            let k = kluis.lock().unwrap();
            match k.onthul(key) {
                Some(d) => {
                    let mut b = Json::obj();
                    b.set("ok", Json::Bool(true)).set("data", Json::Str(d));
                    Response { status: 200, body: b.dump() }
                }
                None => match k.waarom_niet(key) {
                    Some(reden) => fout(503, &reden),
                    None => fout(404, "Niets gevonden."),
                },
            }
        }
        "/api/kluis/wis" => {
            let mut k = kluis.lock().unwrap();
            match k.wis(key) {
                Ok(weg) => {
                    let mut b = Json::obj();
                    b.set("ok", Json::Bool(true)).set("gewist", Json::Bool(weg));
                    Response { status: 200, body: b.dump() }
                }
                Err(e) => fout(400, &e),
            }
        }
        // roteer de kluissleutel: verse sleutel, alle records hersleuteld.
        // Crash-veilig via de keyring (nieuwe sleutel eerst duurzaam op schijf).
        "/api/kluis/roteer" => {
            let mut k = kluis.lock().unwrap();
            match k.roteer_sleutel() {
                Ok(n) => {
                    let mut b = Json::obj();
                    b.set("ok", Json::Bool(true))
                        .set("hersleuteld", Json::Num(n as f64))
                        .set("sleutelversies", Json::Num(k.sleutelversies() as f64))
                        .set("sleutelVingerafdruk", Json::Str(k.vingerafdruk().to_string()));
                    Response { status: 200, body: b.dump() }
                }
                Err(e) => fout(400, &e),
            }
        }
        _ => fout(404, "Onbekende route."),
    }
}

/* Write-behind: elke ~200 ms een atomische snapshot als er iets veranderd is
   (temp-bestand + rename). Coalesced, buiten de aanvraag om — net als de
   write-behind flush aan de Node-kant. */
fn start_flusher(state: Arc<RwLock<State>>, bestand_slot: Arc<Mutex<()>>,
                 duurzame_stand: Arc<Mutex<DuurzaamStand>>, ring: Arc<SnapshotRing>) {
    thread::spawn(move || {
        let pad = data_pad();
        if let Some(dir) = pad.parent() {
            let _ = fs::create_dir_all(dir);
        }
        loop {
            thread::sleep(Duration::from_millis(200));
            // Bouw de snapshot onder een KORTE lock en serialiseer daarna BUITEN
            // de lock — de dure string-opbouw blokkeert dan geen enkele boeking.
            let (tekst, revisie) = {
                let mut s = state.write().unwrap();
                if !s.vuil {
                    continue;
                }
                s.vuil = false;
                (s.snapshot().dump(), s.revisie)
            };
            if let Err(e) = duurzaam::schrijf_indien_nieuwer(&pad, &tekst, revisie, &ring,
                &bestand_slot, &duurzame_stand) {
                state.write().unwrap().vuil = true;
                eprintln!("[motor] snapshot niet duurzaam: {}", e);
            }
        }
    });
}

fn json_resp(r: Resp) -> Response {
    Response { status: r.status, body: r.body.dump() }
}
fn fout(status: u16, msg: &str) -> Response {
    let mut b = Json::obj();
    b.set("error", Json::Str(msg.into()));
    Response { status, body: b.dump() }
}

// Opt-in paarlezing: dezelfde State-guard omvat bron, gereedheid en beide
// bestaande eigenaarlezingen. Geen schrijfpad of losse readiness-handshake.
fn paar_velden(j: &Json, nodig: &[&str], extra: &[&str]) -> bool {
    match j {
        Json::Obj(m) => nodig.iter().all(|k| m.contains_key(*k)) &&
            m.keys().all(|k| nodig.contains(&k.as_str()) || extra.contains(&k.as_str())),
        _ => false,
    }
}
fn paar_u64(j: &Json) -> Option<u64> {
    let tekst = j.as_str()?;
    let n = tekst.parse::<u64>().ok()?;
    if n.to_string() == tekst { Some(n) } else { None }
}
fn paar_regel(j: &Json) -> bool {
    use rtg_motor::grootboek::{MIN_CENTEN, MAX_CENTEN};
    if !paar_velden(j, &["economischeSleutel", "van", "naar", "centen", "soort", "ref"], &["boekingId"]) {
        return false;
    }
    let sleutel = j.str_at("economischeSleutel").unwrap_or("");
    let hash = rtg_motor::pay::ECONOMISCHE_SOORTEN.iter()
        .find_map(|s| sleutel.strip_prefix(s).and_then(|r| r.strip_prefix(':')));
    hash.map(|h| h.len() == 64 && h.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))).unwrap_or(false) &&
        ["van", "naar", "soort"].iter().all(|k| j.str_at(k).map(|s| !s.is_empty()).unwrap_or(false)) &&
        j.str_at("van") != j.str_at("naar") &&
        j.i64_at("centen").map(|c| (MIN_CENTEN..=MAX_CENTEN).contains(&c)).unwrap_or(false) &&
        (j.get("ref") == Some(&Json::Null) || j.str_at("ref").map(|s| !s.is_empty()).unwrap_or(false)) &&
        j.get("boekingId").map(|v| v.as_str().map(|s| !s.is_empty()).unwrap_or(false)).unwrap_or(true)
}
fn boek_paar_bekend(state: &RwLock<State>, stand: Option<&Mutex<DuurzaamStand>>, body: &Json) -> Response {
    if !paar_velden(body, &["paar"], &[]) { return fout(400, "Ongeldige paarleesvorm."); }
    let p = body.get("paar").unwrap();
    if !paar_velden(p, &["genesisId", "boekingen"], &["minRevisie"]) {
        return fout(400, "Volledige paarleesbinding is verplicht.");
    }
    let genesis = match p.str_at("genesisId") {
        Some(g) if g.len() == 34 && g.starts_with("g-") &&
            g[2..].bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)) => g,
        _ => return fout(400, "Oorspronkelijke genesis ontbreekt of is ongeldig."),
    };
    let minimum = match p.get("minRevisie") {
        Some(j) => match paar_u64(j) { Some(n) => n, None => return fout(400, "Revisie is geen exacte u64-tekst.") },
        None => 0,
    };
    let rijen = match p.get("boekingen") {
        Some(Json::Arr(v)) if v.len() == 2 && v.iter().all(paar_regel) &&
            v[0].str_at("economischeSleutel") != v[1].str_at("economischeSleutel") => v,
        _ => return fout(400, "Precies twee verschillende volledige geldregels zijn verplicht."),
    };
    let s = match state.read() { Ok(s) => s, Err(_) => return fout(503, "Motorstand is niet bevestigd.") };
    let d = match stand {
        Some(m) => match m.lock() { Ok(d) => d, Err(_) => return fout(503, "Duurzame motorstand is niet bevestigd.") },
        None => return fout(503, "Duurzame motorstand ontbreekt."),
    };
    if !d.gereed(s.revisie, s.vuil) || !s.gezond().0 || !s.bank_gezond().0 {
        return fout(503, "Motorbron is niet gereed.");
    }
    if d.genesis_id.as_deref() != Some(genesis) || d.laatste_duurzame_revisie < minimum {
        return fout(409, "Motorbron wijkt af van de verwachte binding.");
    }
    let mut uit = Vec::new();
    let mut ids = Vec::new();
    for r in rijen {
        let antwoord = s.boek_guard_bekend(r.str_at("van").unwrap(), r.str_at("naar").unwrap(),
            r.i64_at("centen").unwrap(), r.str_at("soort").unwrap(), r.str_at("ref"), r.str_at("economischeSleutel"));
        if antwoord.status != 200 { return fout(antwoord.status, "Het volledige motorpaar is niet bevestigd."); }
        if !antwoord.body.bool_at("ok") { return fout(503, "Motorregel mist positieve bevestiging."); }
        let b = match antwoord.body.get("boeking") {
            Some(b) => b, None => return fout(503, "Motorregel ontbreekt."),
        };
        let id = match b.str_at("id") {
            Some(id) if !id.is_empty() => id, _ => return fout(503, "Motorregel mist identiteit."),
        };
        if r.str_at("boekingId").map(|v| v != id).unwrap_or(false) || ids.contains(&id.to_string()) {
            return fout(409, "Motorregel wijkt af van de verwachte identiteit.");
        }
        ids.push(id.to_string());
        let mut regel = Json::obj();
        for k in ["id", "van", "naar", "centen", "soort", "ref"] {
            match b.get(k) { Some(v) => { regel.set(k, v.clone()); }, None => return fout(503, "Motorregel is onvolledig.") }
        }
        let mut rij = Json::obj();
        rij.set("economischeSleutel", r.get("economischeSleutel").unwrap().clone()).set("boeking", regel);
        uit.push(rij);
    }
    let mut bron = Json::obj();
    bron.set("genesisId", Json::Str(genesis.into()))
        .set("revisie", Json::Str(d.laatste_duurzame_revisie.to_string()));
    let mut b = Json::obj();
    b.set("ok", Json::Bool(true)).set("schema", Json::Str("rtg-pay-boekingpaar-v1".into()))
        .set("bron", bron).set("boekingen", Json::Arr(uit));
    Response { status: 200, body: b.dump() }
}

/* De Ontsmetter-routes (malware-scanner). /api/av/scan haalt een payload
   (base64 in `data`, of rauwe `tekst`) door de scanner en telt het verdict mee;
   /api/av/status geeft de tellingen + het aantal definities. Zelfde verdicten
   als de Node-scanner (pariteit). */
#[derive(Default)]
struct AvStand {
    totaal: u64,
    besmet: u64,
    verdacht: u64,
    schoon: u64,
}

fn av_route(stand: &std::sync::Mutex<AvStand>, req: &Request) -> Response {
    if req.path == "/api/av/status" {
        let s = stand.lock().unwrap();
        let mut b = Json::obj();
        b.set("ok", Json::Bool(true))
            .set("definities", Json::Num(rtg_motor::ontsmetter::aantal_definities() as f64))
            .set("totaal", Json::Num(s.totaal as f64))
            .set("besmet", Json::Num(s.besmet as f64))
            .set("verdacht", Json::Num(s.verdacht as f64))
            .set("schoon", Json::Num(s.schoon as f64))
            .set("scanner", Json::Str("De Ontsmetter (Rust): handtekeningen + heuristiek + entropie".into()));
        return Response { status: 200, body: b.dump() };
    }
    if req.method != "POST" || req.path != "/api/av/scan" {
        return fout(404, "Onbekende route.");
    }
    let body = match json::parse(if req.body.is_empty() { "{}" } else { &req.body }) {
        Ok(v) => v,
        Err(_) => return fout(400, "Kapotte JSON."),
    };
    let mime = body.str_at("mime").unwrap_or("application/octet-stream").to_string();
    let naam = body.str_at("naam").unwrap_or("(upload)").to_string();
    let buf: Vec<u8> = if let Some(d) = body.str_at("data") {
        rtg_motor::ontsmetter::base64_decode(d)
    } else if let Some(t) = body.str_at("tekst") {
        t.as_bytes().to_vec()
    } else {
        return fout(400, "Geef 'data' (base64) of 'tekst'.");
    };
    let v = rtg_motor::ontsmetter::scan(&buf, &naam, &mime);
    {
        let mut s = stand.lock().unwrap();
        s.totaal += 1;
        match v.verdict {
            "besmet" => s.besmet += 1,
            "verdacht" => s.verdacht += 1,
            _ => s.schoon += 1,
        }
    }
    let redenen = Json::Arr(v.redenen.iter().map(|r| Json::Str(r.clone())).collect());
    let mut b = Json::obj();
    b.set("ok", Json::Bool(true))
        .set("verdict", Json::Str(v.verdict.into()))
        .set("bytes", Json::Num(v.bytes as f64))
        .set("entropie", Json::Num(v.entropie))
        .set("redenen", redenen);
    Response { status: 200, body: b.dump() }
}

fn reken_route(req: &Request) -> Response {
    if req.method != "POST" || !["/api/reken/magnaat/markt", "/api/reken/edge/plan"].contains(&req.path.as_str()) {
        return fout(404, "Onbekende rekenroute.");
    }
    let body = match json::parse(if req.body.is_empty() { "{}" } else { &req.body }) {
        Ok(v) => v,
        Err(_) => return fout(400, "Kapotte JSON."),
    };
    match if req.path == "/api/reken/edge/plan" { rtg_motor::edge::plan(&body) } else { rtg_motor::magnaat::bereken_markt(&body) } {
        Ok(v) => Response { status: 200, body: v.dump() },
        Err(e) => fout(400, &e),
    }
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    if args.get(1).map(String::as_str) == Some("capability-scan") {
        let root = match args.get(2) {
            Some(p) => std::path::Path::new(p),
            None => {
                eprintln!("gebruik: rtg-motor capability-scan <projectroot>");
                std::process::exit(2);
            }
        };
        match rtg_motor::capabilities::scan(root) {
            Ok(uit) => {
                println!("{}", uit.dump());
                return;
            }
            Err(fout) => {
                eprintln!("[capability-scan] {}", fout);
                std::process::exit(1);
            }
        }
    }
    if args.get(1).map(String::as_str) == Some("init-state") {
        let sleutelpad = snapshot_sleutel_pad().unwrap_or_else(|e| { eprintln!("[init-state] {}", e); std::process::exit(2) });
        let ring = SnapshotRing::laad(&sleutelpad).unwrap_or_else(|e| { eprintln!("[init-state] {}", e); std::process::exit(2) });
        let verwacht = verwacht_genesis().unwrap_or_else(|e| { eprintln!("[init-state] {}", e); std::process::exit(2) });
        let genesis = duurzaam::initialiseer(&data_pad(), &ring, &verwacht).unwrap_or_else(|e| { eprintln!("[init-state] {}", e); std::process::exit(1) });
        println!("geldvolume expliciet geïnitialiseerd: {} (keyId {}, genesisId {})", data_pad().display(), ring.actief_id(), genesis);
        return;
    }
    let addr = env("RTG_MOTOR_ADDR", "127.0.0.1:3100");
    let maxconn: usize = env("RTG_MOTOR_MAXCONN", "1024").parse().unwrap_or(1024);

    /* Startguard: naar buiten luisteren mag alleen met een token. Anders staat
       de kluis (onthul/wis) en het rauwe boeken open voor iedereen die het
       adres kan bereiken. Liever niet starten dan stil open staan. */
    let token = env("RTG_MOTOR_TOKEN", "");
    if token.is_empty() && !is_loopback(&addr) {
        eprintln!("[motor] WEIGER TE STARTEN: {} is geen loopback-adres en RTG_MOTOR_TOKEN is niet gezet.", addr);
        eprintln!("[motor] Zonder token staan /api/kluis/onthul en /api/pay/boek open voor elke bereiker.");
        eprintln!("[motor] Zet RTG_MOTOR_TOKEN, of luister op 127.0.0.1.");
        std::process::exit(1);
    }
    if token.is_empty() {
        eprintln!("[motor] let op: geen RTG_MOTOR_TOKEN gezet; alleen loopback, geen tweede slot.");
    } else if token.len() < 16 {
        eprintln!("[motor] WEIGER TE STARTEN: RTG_MOTOR_TOKEN is te kort ({} tekens, minimaal 16).", token.len());
        std::process::exit(1);
    } else {
        eprintln!("[motor] poortwacht actief: elk verzoek behalve /api/leeft heeft een geldig token nodig.");
    }

    let sleutelpad = snapshot_sleutel_pad().unwrap_or_else(|e| {
        eprintln!("[motor] WEIGER TE STARTEN: {}", e); std::process::exit(1)
    });
    let snapshot_ring = Arc::new(SnapshotRing::laad(&sleutelpad).unwrap_or_else(|e| {
        eprintln!("[motor] WEIGER TE STARTEN: geldsnapshotsleutel ongeldig: {}", e); std::process::exit(1)
    }));
    let mut beginstand = State::new();
    let geladen = match duurzaam::laad(&data_pad(), &snapshot_ring, &mut beginstand) {
        Ok(v) => v,
        Err(e) => {
            eprintln!("[motor] WEIGER TE STARTEN: geldsnapshot vereist herstel: {}", e);
            std::process::exit(1);
        }
    };
    let verwacht = verwacht_genesis().unwrap_or_else(|e| { eprintln!("[motor] WEIGER TE STARTEN: {}", e); std::process::exit(1) });
    if geladen.genesis_id.as_deref() != Some(verwacht.as_str()) {
        eprintln!("[motor] WEIGER TE STARTEN: geldsnapshot hoort bij een andere genesis dan RTG_MOTOR_EXPECT_GENESIS");
        std::process::exit(1);
    }
    if geladen.snapshot_geladen {
        eprintln!("[motor] geldsnapshot geldig geladen uit {}", data_pad().display());
    }
    let state = Arc::new(RwLock::new(beginstand));
    let duurzame_stand = Arc::new(Mutex::new(geladen));
    let bestand_slot = Arc::new(Mutex::new(()));
    start_flusher(Arc::clone(&state), Arc::clone(&bestand_slot), Arc::clone(&duurzame_stand), Arc::clone(&snapshot_ring));

    // ledengids: open een bestaande gids als die er is (out-of-RAM, O(1) geheugen)
    let gids: Arc<RwLock<Option<Gids>>> = Arc::new(RwLock::new(None));
    {
        let pad = gids_pad();
        if pad.exists() {
            if let Ok(g) = Gids::open(&pad) {
                eprintln!("[motor] ledengids geopend: {} leden ({:.1} MB op schijf), lezen via {}",
                    g.aantal(), g.bestandsbytes() as f64 / 1e6, if g.via_kaart() { "mmap (RAM-snelheid)" } else { "seek+read" });
                *gids.write().unwrap() = Some(g);
            }
        }
    }

    // kluis: identiteitskluis met onze eigen ChaCha20-Poly1305 (zero-dep)
    let router_kluis = open_kluis().map(|k| {
        let k = Arc::new(std::sync::Mutex::new(k));
        start_kluis_flusher(Arc::clone(&k));
        k
    });

    // De Ontsmetter: malware-scanner (zero-dep, byte-scan in een enkele pass)
    let router_av = Arc::new(std::sync::Mutex::new(AvStand::default()));
    eprintln!("[motor] Ontsmetter actief: {} handtekeningen (Rust)", rtg_motor::ontsmetter::aantal_definities());

    eprintln!("[motor] RTG-motor luistert op {} (max {} verbindingen)", addr, maxconn);

    let router_state = Arc::clone(&state);
    let router_bestand_slot = Arc::clone(&bestand_slot);
    let router_duurzame_stand = Arc::clone(&duurzame_stand);
    let router_gids = Arc::clone(&gids);
    let router_snapshot_ring = Arc::clone(&snapshot_ring);
    let resultaat = http::serve(&addr, maxconn, move |req: &Request| {
        // kale liveness: altijd open, verraadt niets over geld of leden
        if req.path == "/api/leeft" {
            let mut b = Json::obj();
            b.set("ok", Json::Bool(true));
            return Response { status: 200, body: b.dump() };
        }
        if !mag_erdoor(&token, req) {
            return fout(403, "Geen geldig motor-token.");
        }
        if req.path.starts_with("/api/gids/") {
            return gids_route(&router_gids, req);
        }
        if req.path.starts_with("/api/kluis/") {
            return match &router_kluis {
                Ok(k) => kluis_route(k, req),
                Err(reden) => fout(503, &format!("De kluis is dicht: {}.", reden)),
            };
        }
        if req.path.starts_with("/api/av/") {
            return av_route(&router_av, req);
        }
        if req.path.starts_with("/api/reken/") {
            return reken_route(req);
        }
        route_met_opslag(&router_state, req, Some(&router_bestand_slot), Some(&router_duurzame_stand), Some(&router_snapshot_ring))
    });
    if let Err(e) = resultaat {
        eprintln!("[motor] kon niet starten: {}", e);
        std::process::exit(1);
    }
}

/* De ledengids-routes: bouwen (demo-seed op schaal), zoeken (exact + prefix) en
   status. Out-of-RAM: het zoeken gebeurt met binair zoeken op schijf. */
fn gids_route(gids: &RwLock<Option<Gids>>, req: &Request) -> Response {
    if req.path == "/api/gids/status" {
        let g = gids.read().unwrap();
        let mut b = Json::obj();
        match &*g {
            Some(g) => {
                b.set("ok", Json::Bool(true))
                    .set("leden", Json::Num(g.aantal() as f64))
                    .set("bestandBytes", Json::Num(g.bestandsbytes() as f64))
                    .set("mmap", Json::Bool(g.via_kaart()))
                    .set("ramModel", Json::Str(
                        if g.via_kaart() { "O(1) heap - mmap, binair zoeken in de paginacache".into() }
                        else { "O(1) heap - binair zoeken met seek+read op schijf".into() }));
            }
            None => {
                b.set("ok", Json::Bool(true)).set("leden", Json::Num(0.0)).set("detail", Json::Str("nog niet gebouwd".into()));
            }
        }
        return Response { status: 200, body: b.dump() };
    }

    if req.method != "POST" {
        return fout(404, "Onbekende route.");
    }
    let body = match json::parse(if req.body.is_empty() { "{}" } else { &req.body }) {
        Ok(v) => v,
        Err(_) => return fout(400, "Kapotte JSON."),
    };

    match req.path.as_str() {
        "/api/gids/bouw" => {
            let n = body.i64_at("aantal").unwrap_or(0);
            if n <= 0 || n > 50_000_000 {
                return fout(400, "aantal moet 1..50000000 zijn.");
            }
            let pad = gids_pad();
            if let Some(dir) = pad.parent() {
                let _ = fs::create_dir_all(dir);
            }
            let rijen = ledengids::demo(n as usize);
            match ledengids::bouw(&pad, rijen) {
                Ok(m) => match Gids::open(&pad) {
                    Ok(g) => {
                        let bytes = g.bestandsbytes();
                        *gids.write().unwrap() = Some(g);
                        let mut b = Json::obj();
                        b.set("ok", Json::Bool(true)).set("leden", Json::Num(m as f64)).set("bestandBytes", Json::Num(bytes as f64));
                        Response { status: 200, body: b.dump() }
                    }
                    Err(e) => fout(500, &e.to_string()),
                },
                Err(e) => fout(500, &e.to_string()),
            }
        }
        "/api/gids/zoek" => {
            let naam = body.str_at("naam").unwrap_or("");
            let g = gids.read().unwrap();
            let g = match &*g {
                Some(g) => g,
                None => return fout(404, "De gids is nog niet gebouwd."),
            };
            let exact = g.exact(naam).unwrap_or(None);
            let pref = g.prefix(naam, 10).unwrap_or_default();
            let mut b = Json::obj();
            b.set("ok", Json::Bool(true));
            b.set("exact", exact.map(|r| r.to_json()).unwrap_or(Json::Null));
            b.set("suggesties", Json::Arr(pref.iter().map(|r| r.to_json()).collect()));
            Response { status: 200, body: b.dump() }
        }
        _ => fout(404, "Onbekende route."),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn req(path: &str, token: &str) -> Request {
        Request { method: "POST".into(), path: path.into(), body: "{}".into(), token: token.into() }
    }

    #[test]
    fn loopback_herkenning() {
        for a in ["127.0.0.1:3100", "localhost:3100", "[::1]:3100", "127.5.5.5:80", "::1"] {
            assert!(is_loopback(a), "{} is loopback", a);
        }
        for a in ["0.0.0.0:3100", "10.0.0.5:3100", "[2001:db8::1]:3100", "motor.intern:3100", "192.168.1.9:3100"] {
            assert!(!is_loopback(a), "{} is GEEN loopback", a);
        }
    }

    /* Met een token moet elk verzoek hem meesturen; zonder token laat de
       poortwacht alles door (dan staat de motor per startguard op loopback). */
    #[test]
    fn poortwacht_eist_token() {
        let t = "een-heel-lang-geheim-token";
        assert!(mag_erdoor(t, &req("/api/kluis/onthul", t)), "juist token mag erdoor");
        assert!(!mag_erdoor(t, &req("/api/kluis/onthul", "")), "geen token: weigeren");
        assert!(!mag_erdoor(t, &req("/api/kluis/onthul", "fout")), "fout token: weigeren");
        assert!(!mag_erdoor(t, &req("/api/pay/boek", "een-heel-lang-geheim-toke")), "bijna goed is niet goed");
        // liveness blijft open, de rest niet
        assert!(mag_erdoor(t, &req("/api/leeft", "")), "liveness is altijd open");
        assert!(!mag_erdoor(t, &req("/api/ready", "")), "status hoort achter het token");
        // zonder geconfigureerd token: geen slot (loopback-only, zie startguard)
        assert!(mag_erdoor("", &req("/api/kluis/onthul", "")));
    }

    #[test]
    fn status_noemt_de_native_motoren() {
        let state = RwLock::new(State::new());
        let antwoord = route(&state, &req("/api/motor/status", ""));
        assert_eq!(antwoord.status, 503, "zonder geladen versleutelde snapshot nooit ready");
        let body = json::parse(&antwoord.body).unwrap();
        let namen = match body.get("nativeMotoren") {
            Some(Json::Arr(v)) => v,
            _ => panic!("nativeMotoren ontbreekt"),
        };
        assert!(namen.iter().any(|n| n.as_str() == Some("magnaat-markt")));
        assert!(namen.iter().any(|n| n.as_str() == Some("capability-bronscan")));
        assert!(namen.iter().any(|n| n.as_str() == Some("identiteitskluis-xchacha")));
    }

    #[test]
    fn ready_toont_duurzaamheid_en_faalt_bij_balansbreuk() {
        let state = RwLock::new(State::new());
        let stand = Mutex::new(DuurzaamStand::vers());
        let rood_ongeinitialiseerd = route_met_opslag(&state, &req("/api/ready", ""), None, Some(&stand), None);
        assert_eq!(rood_ongeinitialiseerd.status, 503);
        let basis = std::env::temp_dir().join(format!("rtg-ready-{}-{}", std::process::id(), rtg_motor::rng::nu_ms()));
        let pad = basis.with_extension("json"); let sleutelpad = basis.with_extension("key");
        let ring = SnapshotRing::maak(&sleutelpad).unwrap();
        duurzaam::initialiseer(&pad, &ring, "g-00000000000000000000000000000003").unwrap();
        let mut geladen = State::new();
        let stand = Mutex::new(duurzaam::laad(&pad, &ring, &mut geladen).unwrap());
        let state = RwLock::new(geladen);
        let groen = route_met_opslag(&state, &req("/api/ready", ""), None, Some(&stand), None);
        assert_eq!(groen.status, 200);
        let body = json::parse(&groen.body).unwrap();
        assert!(body.bool_at("ok"));
        let duurzaam = body.get("duurzaam").expect("duurzaamheidscontract");
        assert!(duurzaam.bool_at("gereed"));
        assert!(duurzaam.bool_at("snapshotGeladen"));
        assert!(duurzaam.bool_at("versleuteld"));
        assert_eq!(duurzaam.str_at("algoritme"), Some("XChaCha20-Poly1305"));
        assert!(duurzaam.str_at("genesisId").unwrap_or("").starts_with("g-"));
        assert_eq!(duurzaam.get("laatsteSchrijfFout"), Some(&Json::Null));
        assert!(body.get("bank").is_some(), "bankbalans staat in dezelfde readiness");

        state.write().unwrap().grb.saldi.insert("geknoeid".into(), 1);
        let rood = route_met_opslag(&state, &req("/api/motor/status", ""), None, Some(&stand), None);
        assert_eq!(rood.status, 503);
        assert!(!json::parse(&rood.body).unwrap().bool_at("ok"));
        let _ = fs::remove_file(&pad); let _ = fs::remove_file(&sleutelpad);
        let _ = fs::remove_file(PathBuf::from(format!("{}.init", pad.display())));
    }

    // Gecontroleerde State/Stand-fixtures: lock- en precisiecontract, geen
    // fysiek opslagbewijs. De HTTP-proef met echte snapshots staat in Node.
    fn paar_fixture(keuze: &[usize]) -> (State, DuurzaamStand, Json) {
        let mut s = State::new();
        let mut rijen = Vec::new();
        for (i, naar) in ["lid:A", "lid:B"].iter().enumerate() {
            let sleutel = format!("pay-stap:{}", if i == 0 { "a" } else { "b" }.repeat(64));
            if keuze.contains(&i) {
                assert_eq!(s.boek_guard_eenmaal("extern:oplaad", naar, 125, "terug", "fixture",
                    Some("ref-1".into()), Some(&sleutel)).status, 200);
            }
            let mut r = Json::obj();
            r.set("economischeSleutel", Json::Str(sleutel)).set("van", Json::Str("extern:oplaad".into()))
                .set("naar", Json::Str(naar.to_string())).set("centen", Json::Num(125.0))
                .set("soort", Json::Str("terug".into())).set("ref", Json::Str("ref-1".into()));
            rijen.push(r);
        }
        s.vuil = false;
        let d = DuurzaamStand { snapshot_geladen: true, snapshot_geldig: true, laatste_schrijf_fout: None,
            laatste_duurzame_revisie: s.revisie, genesis_id: Some("g-00000000000000000000000000000009".into()),
            sleutel_id: Some("fixture".into()), versleuteld: true };
        let mut p = Json::obj();
        p.set("genesisId", Json::Str(d.genesis_id.clone().unwrap())).set("boekingen", Json::Arr(rijen));
        let mut body = Json::obj(); body.set("paar", p);
        (s, d, body)
    }

    #[test]
    fn paar_revisie_blijft_exact_en_onzekere_stand_blijft_dicht() {
        let (mut s, mut d, mut body) = paar_fixture(&[0, 1]);
        s.revisie = u64::MAX; d.laatste_duurzame_revisie = u64::MAX;
        if let Json::Obj(m) = &mut body { m.get_mut("paar").unwrap().set("minRevisie", Json::Str(u64::MAX.to_string())); }
        let state = RwLock::new(s); let stand = Mutex::new(d);
        let r = boek_paar_bekend(&state, Some(&stand), &body);
        assert_eq!(r.status, 200);
        let antwoord = json::parse(&r.body).unwrap();
        assert_eq!(antwoord.get("bron").unwrap().str_at("revisie"), Some("18446744073709551615"));
        assert!(antwoord.get("saldoVan").is_none());
        for fout in [Json::Num(9007199254740992.0), Json::Str("01".into()),
            Json::Str("18446744073709551616".into()), Json::Str("+1".into())] {
            let mut onjuist = body.clone();
            if let Json::Obj(m) = &mut onjuist { m.get_mut("paar").unwrap().set("minRevisie", fout); }
            assert_eq!(boek_paar_bekend(&state, Some(&stand), &onjuist).status, 400);
        }
        assert_eq!(boek_paar_bekend(&state, None, &body).status, 503);
        state.write().unwrap().vuil = true;
        assert_eq!(boek_paar_bekend(&state, Some(&stand), &body).status, 503);
        state.write().unwrap().vuil = false;
        stand.lock().unwrap().laatste_duurzame_revisie = u64::MAX - 1;
        assert_eq!(boek_paar_bekend(&state, Some(&stand), &body).status, 503);
        stand.lock().unwrap().laatste_duurzame_revisie = u64::MAX;
        stand.lock().unwrap().laatste_schrijf_fout = Some("opslagfout".into());
        assert_eq!(boek_paar_bekend(&state, Some(&stand), &body).status, 503);
    }

    #[test]
    fn paar_poison_geeft_geen_bevestiging() {
        let (s, d, body) = paar_fixture(&[0, 1]);
        let state = Arc::new(RwLock::new(s)); let stand = Mutex::new(d.clone());
        let kapot = Arc::clone(&state);
        assert!(thread::spawn(move || { let _w = kapot.write().unwrap(); panic!("fixture"); }).join().is_err());
        assert_eq!(boek_paar_bekend(&state, Some(&stand), &body).status, 503);
        let (s, _, _) = paar_fixture(&[0, 1]);
        let state = RwLock::new(s); let stand = Arc::new(Mutex::new(d)); let kapot = Arc::clone(&stand);
        assert!(thread::spawn(move || { let _w = kapot.lock().unwrap(); panic!("fixture"); }).join().is_err());
        assert_eq!(boek_paar_bekend(&state, Some(&stand), &body).status, 503);
    }

    #[test]
    fn paar_combineert_geen_afzonderlijke_state_momenten() {
        let (a, d, body) = paar_fixture(&[0]);
        let (b, _, _) = paar_fixture(&[1]);
        let state = Arc::new(RwLock::new(a.clone())); let stand = Mutex::new(d);
        let schrijver = Arc::clone(&state);
        let start = Arc::new(std::sync::Barrier::new(2)); let samen = Arc::clone(&start);
        let werk = thread::spawn(move || {
            samen.wait();
            for i in 0..1000 { *schrijver.write().unwrap() = if i % 2 == 0 { b.clone() } else { a.clone() }; thread::yield_now(); }
        });
        start.wait();
        for _ in 0..1000 {
            assert_eq!(boek_paar_bekend(&state, Some(&stand), &body).status, 404,
                "geen enkele State bevat beide regels, ook al zijn ze los eerder gezien");
            thread::yield_now();
        }
        werk.join().unwrap();
    }

    #[test]
    fn economische_snapshot_is_duurzaam_herhaalbaar() {
        let pad = std::env::temp_dir().join(format!("rtg-motor-economisch-{}-{}.json",
            std::process::id(), rtg_motor::rng::nu_ms()));
        let mut s = State::new();
        let sleutelpad = pad.with_extension("key");
        let ring = SnapshotRing::maak(&sleutelpad).unwrap();
        duurzaam::initialiseer(&pad, &ring, "g-00000000000000000000000000000004").unwrap();
        let sleutel = "payout-terug:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
        let a = s.boek_guard_eenmaal("extern:uitbetaald", "lid:A", 251, "terug", "x",
            Some("heen-2".into()), Some(sleutel));
        assert_eq!(a.status, 200);
        let slot = Mutex::new(());
        let mut leeg = State::new();
        let stand = Mutex::new(duurzaam::laad(&pad, &ring, &mut leeg).unwrap());
        duurzaam::schrijf_indien_nieuwer(&pad, &s.snapshot().dump(), s.revisie, &ring, &slot, &stand).unwrap();
        let mut herstart = State::new();
        duurzaam::laad(&pad, &ring, &mut herstart).unwrap();
        let b = herstart.boek_guard_eenmaal("extern:uitbetaald", "lid:A", 251, "terug", "retry",
            Some("heen-2".into()), Some(sleutel));
        assert_eq!(b.status, 200);
        assert_eq!(b.body.bool_at("herhaald"), true);
        assert_eq!(herstart.grb.saldo_van("lid:A"), 251);
        let marker = PathBuf::from(format!("{}.init", pad.display()));
        let _ = fs::remove_file(&pad);
        let _ = fs::remove_file(marker);
        let _ = fs::remove_file(sleutelpad);
    }
}

fn route(state: &RwLock<State>, req: &Request) -> Response {
    route_met_opslag(state, req, None, None, None)
}

fn route_met_opslag(state: &RwLock<State>, req: &Request, bestand_slot: Option<&Mutex<()>>,
                    duurzame_stand: Option<&Mutex<DuurzaamStand>>, snapshot_ring: Option<&SnapshotRing>) -> Response {
    // ---- lees-paden: read-lock, lezers blokkeren elkaar niet ----
    if req.path == "/api/pay/gezond" {
        let (klopt, _som) = state.read().unwrap().gezond();
        let mut b = Json::obj();
        b.set("klopt", Json::Bool(klopt));
        return Response { status: if klopt { 200 } else { 500 }, body: b.dump() };
    }
    if req.path == "/api/motor/saldi" {
        // De hele geldstand: alleen achter een expliciete vlag. RTG_MOTOR_DEBUG
        // voor het pariteitsharnas; RTG_MOTOR_SALDI zodat de gepaarde JS-server
        // zijn spiegel bij een herstart uit de motor-snapshot kan reconcilen
        // (cutover). Zonder een van beide: onvindbaar (404).
        let toe = std::env::var("RTG_MOTOR_DEBUG").as_deref() == Ok("1")
            || std::env::var("RTG_MOTOR_SALDI").as_deref() == Ok("1");
        if !toe {
            return fout(404, "Onbekende route.");
        }
        let s = state.read().unwrap();
        return Response { status: 200, body: s.saldi_json().dump() };
    }
    if req.path == "/api/ready" || req.path == "/api/motor/status" {
        let s = state.read().unwrap();
        let (klopt, som) = s.gezond();
        let (bank_klopt, bank_som) = s.bank_gezond();
        let duurzaam_json = match duurzame_stand {
            Some(d) => d.lock().unwrap().json(s.revisie, s.vuil),
            None => DuurzaamStand::vers().json(s.revisie, s.vuil),
        };
        let duurzaam_ok = duurzaam_json.bool_at("gereed");
        let gereed = klopt && bank_klopt && duurzaam_ok;
        let mut bank = Json::obj();
        bank.set("klopt", Json::Bool(bank_klopt))
            .set("som", Json::Num(bank_som as f64))
            .set("vingerafdruk", Json::Str(s.bank_vingerafdruk()));
        let mut b = Json::obj();
        b.set("ok", Json::Bool(gereed))
            .set("klopt", Json::Bool(klopt))
            .set("som", Json::Num(som as f64))
            .set("vingerafdruk", Json::Str(s.vingerafdruk()))
            .set("bank", bank)
            .set("duurzaam", duurzaam_json)
            .set("leden", Json::Num(s.ledental() as f64))
            .set("nativeMotoren", Json::Arr(vec![
                Json::Str("pay-grootboek".into()),
                Json::Str("bank-grootboek".into()),
                Json::Str("magnaat-markt".into()),
                Json::Str("capability-bronscan".into()),
                Json::Str("ledengids".into()),
                Json::Str("identiteitskluis-xchacha".into()),
                Json::Str("ontsmetter".into()),
            ]));
        return Response { status: if gereed { 200 } else { 503 }, body: b.dump() };
    }
    // Bank-grootboek (cutover stap 3): eigen som + vingerafdruk voor de drift-detector.
    if req.path == "/api/bank/status" {
        let s = state.read().unwrap();
        let (klopt, som) = s.bank_gezond();
        let mut b = Json::obj();
        b.set("ok", Json::Bool(klopt))
            .set("klopt", Json::Bool(klopt))
            .set("som", Json::Num(som as f64))
            .set("vingerafdruk", Json::Str(s.bank_vingerafdruk()));
        return Response { status: if klopt { 200 } else { 503 }, body: b.dump() };
    }
    // Volledige bank-saldi voor de herstart-reconcile (achter dezelfde vlag als /api/motor/saldi).
    if req.path == "/api/bank/saldi" {
        let toe = std::env::var("RTG_MOTOR_DEBUG").as_deref() == Ok("1")
            || std::env::var("RTG_MOTOR_SALDI").as_deref() == Ok("1");
        if !toe { return fout(404, "Onbekende route."); }
        let s = state.read().unwrap();
        let mut o = Json::obj();
        if let Json::Obj(m) = &mut o {
            for (k, v) in &s.bank.saldi { m.insert(k.clone(), Json::Num(*v as f64)); }
        }
        return Response { status: 200, body: o.dump() };
    }

    if req.method != "POST" {
        return fout(404, "Onbekende route.");
    }
    let body = match json::parse(if req.body.is_empty() { "{}" } else { &req.body }) {
        Ok(v) => v,
        Err(_) => return fout(400, "Kapotte JSON."),
    };

    if req.path == "/api/pay/boekbekend" && body.get("paar").is_some() {
        return boek_paar_bekend(state, duurzame_stand, &body);
    }

    // codenaam/supplier komen als veld mee (de Node-poort ervoor doet de auth)
    let codenaam = body.str_at("codenaam").unwrap_or("");
    let supplier = body.str_at("supplier").unwrap_or("");
    let idem = body.str_at("idem");

    /* Voor payout-teruggangen is `idem` een permanente economische sleutel.
       Mutatie + sleutel zitten onder dezelfde State-lock; vóór de 200 wordt die
       volledige stand met fsync vastgelegd. Mislukt dat, dan herstellen we de
       oude State en antwoorden fail-closed. */
    if idem.is_some() && (req.path == "/api/pay/boekguard" || req.path == "/api/bank/boek") {
        let slot = match bestand_slot { Some(v) => v, None => return fout(503, "Duurzame motoropslag ontbreekt.") };
        let stand = match duurzame_stand { Some(v) => v, None => return fout(503, "Duurzame motorstatus ontbreekt.") };
        let ring = match snapshot_ring { Some(v) => v, None => return fout(503, "Duurzame snapshotsleutel ontbreekt.") };
        let mut s = state.write().unwrap();
        let voor = s.clone();
        let r = if req.path == "/api/pay/boekguard" {
            s.boek_guard_eenmaal(body.str_at("van").unwrap_or(""), body.str_at("naar").unwrap_or(""),
                body.i64_at("centen").unwrap_or(0), body.str_at("soort").unwrap_or("boeking"),
                body.str_at("oms").unwrap_or(""), body.str_at("ref").map(|x| x.to_string()), idem)
        } else {
            s.bank_boek_eenmaal(body.str_at("van").unwrap_or(""), body.str_at("naar").unwrap_or(""),
                body.i64_at("centen").unwrap_or(0), body.str_at("soort").unwrap_or("boeking"),
                body.str_at("oms").unwrap_or(""), body.str_at("ref").map(|x| x.to_string()), idem)
        };
        if r.status < 300 {
            let tekst = s.snapshot().dump();
            let revisie = s.revisie;
            match duurzaam::schrijf_indien_nieuwer(&data_pad(), &tekst, revisie, ring, slot, stand) {
              Ok(true) => s.vuil = false,
              Ok(false) | Err(_) => {
                *s = voor;
                s.vuil = true;
                return fout(503, "De economische boeking kon niet duurzaam worden bevestigd.");
              }
            }
        }
        return json_resp(r);
    }

    // read-only endpoints met een body: alleen een read-lock
    match req.path.as_str() {
        "/api/pay/overzicht" => return json_resp(state.read().unwrap().overzicht(codenaam)),
        // alleen lezen: kent de motor deze sleutel al (zie State::boek_guard_bekend)
        "/api/pay/boekbekend" => return json_resp(state.read().unwrap().boek_guard_bekend(
            body.str_at("van").unwrap_or(""), body.str_at("naar").unwrap_or(""),
            body.i64_at("centen").unwrap_or(0), body.str_at("soort").unwrap_or("boeking"),
            body.str_at("ref"), idem)),
        "/api/supplier/pay/overzicht" => return json_resp(state.read().unwrap().partner_overzicht(supplier)),
        _ => {}
    }

    // schaduw-boekbatch: efficiënt veel spiegelingen tegelijk toepassen
    if req.path == "/api/pay/boekbatch" {
        let mut s = state.write().unwrap();
        let mut n = 0i64;
        if let Some(Json::Arr(rijen)) = body.get("boekingen") {
            for r in rijen {
                let van = r.str_at("van").unwrap_or("");
                let naar = r.str_at("naar").unwrap_or("");
                let centen = r.i64_at("centen").unwrap_or(0);
                if s.spiegel_boek(van, naar, centen, r.str_at("soort").unwrap_or("boeking"), r.str_at("oms").unwrap_or(""), r.str_at("ref").map(|x| x.to_string())).status < 300 {
                    n += 1;
                }
            }
        }
        let mut b = Json::obj();
        b.set("ok", Json::Bool(true)).set("toegepast", Json::Num(n as f64));
        return Response { status: 200, body: b.dump() };
    }

    // schrijf-paden: write-lock
    let mut s = state.write().unwrap();
    match req.path.as_str() {
        "/api/pay/registreer" => json_resp(s.registreer_lid(codenaam)),
        "/api/pay/boek" => json_resp(s.spiegel_boek(body.str_at("van").unwrap_or(""), body.str_at("naar").unwrap_or(""), body.i64_at("centen").unwrap_or(0), body.str_at("soort").unwrap_or("boeking"), body.str_at("oms").unwrap_or(""), body.str_at("ref").map(|x| x.to_string()))),
        "/api/pay/boekguard" => json_resp(s.boek_guard(body.str_at("van").unwrap_or(""), body.str_at("naar").unwrap_or(""), body.i64_at("centen").unwrap_or(0), body.str_at("soort").unwrap_or("boeking"), body.str_at("oms").unwrap_or(""), body.str_at("ref").map(|x| x.to_string()))),
        "/api/pay/oplaad" => json_resp(s.laad_op(codenaam, body.i64_at("centen"), idem)),
        "/api/pay/stuur" => json_resp(s.stuur(codenaam, body.str_at("aan").unwrap_or(""), body.i64_at("centen"), body.str_at("oms"), idem, "p2p")),
        "/api/pay/tikcode" => json_resp(s.tik_code(codenaam)),
        "/api/pay/tik" => json_resp(s.tik_betaal(codenaam, body.str_at("code").unwrap_or(""), body.i64_at("centen"), body.str_at("oms"), idem)),
        "/api/pay/kascode" => json_resp(s.kas_code(codenaam, body.i64_at("maxCenten"))),
        "/api/supplier/pay/in" => json_resp(s.kas_int(supplier, body.str_at("code").unwrap_or(""), body.i64_at("centen"), body.str_at("oms"), idem)),
        "/api/supplier/pay/uitbetaal" => json_resp(s.partner_uitbetaal(supplier, idem)),
        // Bank-grootboek (cutover stap 3): rauwe boeking — de rijke bodem/bevroren-guard blijft in JS.
        "/api/bank/boek" => json_resp(s.bank_boek(body.str_at("van").unwrap_or(""), body.str_at("naar").unwrap_or(""), body.i64_at("centen").unwrap_or(0), body.str_at("soort").unwrap_or("boeking"), body.str_at("oms").unwrap_or(""), body.str_at("ref").map(|x| x.to_string()))),
        _ => fout(404, "Onbekende route."),
    }
}
