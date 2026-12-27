/* De kluis in hetzelfde proces als het geld, met een echte motor en echte
   bestanden. Gaat de kluis niet open, dan moet het geld doorlopen, moet elke
   kluisroute zeggen waarom, en mag er geen byte van de kluis veranderen. Gaat hij
   wel open maar komt hij niet op schijf, dan moet dat ook te zien zijn. */
use rtg_motor::json::{self, Json};
use std::fs;
use std::io::{self, BufRead, BufReader, Read, Write};
use std::net::{Shutdown, TcpListener, TcpStream};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex, MutexGuard};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

const TOKEN: &str = "token-van-deze-toets";

/* Eén proef tegelijk. Een kindproces erft tussen fork en exec alles wat dit proces
   open heeft; met twee proeven door elkaar houdt de ene start de poort of de net
   gekopieerde motor van de andere nog even bezet. */
static BEURT: Mutex<()> = Mutex::new(());

struct Proef { map: PathBuf, _beurt: MutexGuard<'static, ()> }

impl Proef {
    /// Een ingericht geldvolume; van de kluis bestaat nog niets.
    fn nieuw(naam: &str) -> Proef {
        let beurt = BEURT.lock().unwrap_or_else(|e| e.into_inner());
        let map = std::env::temp_dir().join(format!("rtg-kluis-startup-{}-{}", std::process::id(), naam));
        fs::create_dir_all(&map).unwrap();
        let p = Proef { map, _beurt: beurt };
        // een kopie in de map, want de bouwmap is voor een andere gebruiker vaak dicht
        fs::copy(env!("CARGO_BIN_EXE_rtg-motor"), p.pad("rtg-motor")).unwrap();
        fs::write(p.pad("money.key"), format!("k-proef:{}\n", "ab".repeat(32))).unwrap();
        let init = p.motor().arg("init-state").output().unwrap();
        assert!(init.status.success(), "{}", String::from_utf8_lossy(&init.stderr));
        p
    }
    fn pad(&self, naam: &str) -> PathBuf { self.map.join(naam) }
    /// Haal een regel uit de datafile of zet er iets anders neer, zoals iemand met schijftoegang.
    fn knoei(&self, key: &str, blob: Option<&str>) {
        let Json::Obj(mut m) = json::parse(&fs::read_to_string(self.pad("kluis.json")).unwrap()).unwrap() else { panic!("geen kluisbestand") };
        m.retain(|k, _| k != key);
        m.extend(blob.map(|b| (key.to_string(), Json::Str(b.into()))));
        fs::write(self.pad("kluis.json"), Json::Obj(m).dump()).unwrap();
    }
    fn motor(&self) -> Command {
        let mut c = Command::new(self.pad("rtg-motor"));
        c.env("RTG_MOTOR_STATE_KEY_FILE", self.pad("money.key"))
            .env("RTG_MOTOR_DATA", self.pad("state.json"))
            .env("RTG_MOTOR_EXPECT_GENESIS", "g-33333333333333333333333333333333")
            .env("RTG_MOTOR_GIDS", self.pad("gids.bin"))
            .env("RTG_KLUIS_KEY_FILE", self.pad("secret.key"))
            .env("RTG_KLUIS_DATA", self.pad("kluis.json"))
            .env("RTG_MOTOR_TOKEN", TOKEN).env_remove("RTG_KLUIS_NEGEER_GEKNOEID");
        c
    }
    fn motor_met_noodgreep(&self) -> Command {
        let mut c = self.motor();
        c.env("RTG_KLUIS_NEGEER_GEKNOEID", "1");
        c
    }
    /* Root leest en schrijft door bestandsrechten heen. Draait de toets als root, dan
       draait de motor als `nobody` en is alles in de proefmap van hem; anders bewijst
       een toets met rechten niets. */
    #[cfg(unix)]
    fn motor_zonder_voorrechten(&self) -> Command {
        use std::os::unix::{fs::{chown, MetadataExt}, process::CommandExt};
        let mut c = self.motor();
        if fs::metadata(&self.map).unwrap().uid() == 0 {
            let mut alles = vec![self.map.clone()];
            while let Some(pad) = alles.pop() {
                chown(&pad, Some(65534), Some(65534)).unwrap();
                if pad.is_dir() { alles.extend(fs::read_dir(&pad).unwrap().map(|e| e.unwrap().path())); }
            }
            c.uid(65534).gid(65534);
        }
        c
    }
    /// De flusher schrijft eerst de datafile en zet dan pas de generatie in de ring.
    fn wacht_op_generatie(&self, n: u32) {
        wacht("de flush van de kluis", || fs::read_to_string(self.pad("secret.key")).unwrap().ends_with(&format!("\ngen {}\n", n)));
    }
}
impl Drop for Proef {
    fn drop(&mut self) { let _ = fs::remove_dir_all(&self.map); }
}

fn wacht(waarop: &str, mut klaar: impl FnMut() -> bool) {
    let begin = Instant::now();
    while !klaar() {
        assert!(begin.elapsed() < Duration::from_secs(20), "te lang gewacht op {}", waarop);
        std::thread::sleep(Duration::from_millis(20));
    }
}

/// Een draaiende motor. Drop stopt hem, dus ook als een toets halverwege zakt.
struct Motor { kind: Child, adres: String, log: Arc<Mutex<String>>, lezer: Option<JoinHandle<()>> }

impl Motor {
    fn start(mut opdracht: Command) -> Motor {
        let adres = TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap().to_string();
        let mut kind = opdracht.env("RTG_MOTOR_ADDR", &adres).stderr(Stdio::piped()).spawn()
            .expect("de motor start niet; draait deze toets als root, dan moet gebruiker 65534 de proefmap kunnen betreden (zet TMPDIR anders op een map waar dat mag)");
        let log = Arc::new(Mutex::new(String::new()));
        let (uit, naar) = (kind.stderr.take().unwrap(), Arc::clone(&log));
        let lezer = std::thread::spawn(move || for regel in BufReader::new(uit).lines().map_while(Result::ok) {
            naar.lock().unwrap().push_str(&(regel + "\n"));
        });
        let mut m = Motor { kind, adres, log, lezer: Some(lezer) };
        wacht("een antwoord van de motor", || {
            if let Some(uit) = m.kind.try_wait().unwrap() { panic!("de motor stopte ({}): {}", uit, m.log()) }
            // 403 is een ander proces op deze poort: alleen onze motor kent dit token
            matches!(m.verzoek(TOKEN, "/api/motor/status", "{}"), Ok((200 | 503, _)))
        });
        m
    }
    fn verzoek(&self, token: &str, pad: &str, body: &str) -> io::Result<(u16, Json)> {
        let mut s = TcpStream::connect(&self.adres)?;
        write!(s, "POST {} HTTP/1.1\r\nX-RTG-Motor-Token: {}\r\nContent-Length: {}\r\n\r\n{}", pad, token, body.len(), body)?;
        s.shutdown(Shutdown::Write)?; // er komt geen tweede verzoek: de motor sluit na dit antwoord
        let mut uit = String::new();
        s.read_to_string(&mut uit)?;
        let (kop, inhoud) = uit.split_once("\r\n\r\n").ok_or(io::ErrorKind::UnexpectedEof)?;
        Ok((kop.split(' ').nth(1).unwrap().parse().unwrap(), json::parse(inhoud).unwrap()))
    }
    fn vraag(&self, pad: &str, body: &str) -> (u16, Json) { self.verzoek(TOKEN, pad, body).unwrap() }
    /// Een kluisroute voor één naam. Een weigering komt terug als zijn reden.
    fn kluis(&self, route: &str, key: &str) -> (u16, String) {
        let (status, body) = self.vraag(&format!("/api/kluis/{}", route), &format!(r#"{{"key":"{}","data":"dossier van {}"}}"#, key, key));
        (status, body.str_at("error").map(String::from).unwrap_or_else(|| body.dump()))
    }
    /// geknoeid, noodgreep, en wat de status over de integriteit zegt.
    fn integriteit(&self) -> (bool, bool, String) {
        let stand = self.vraag("/api/kluis/status", "{}").1;
        (stand.bool_at("geknoeid"), stand.bool_at("noodgreep"), stand.str_at("integriteit").unwrap().to_string())
    }
    /// Wacht tot dit in het log staat, terwijl de motor draait.
    fn wacht_op_log(&self, wat: &str) { wacht(wat, || self.log.lock().unwrap().contains(wat)); }
    /// Het hele log van een motor die gestopt is.
    fn log(&mut self) -> String {
        self.lezer.take().unwrap().join().unwrap();
        self.log.lock().unwrap().clone()
    }
    /// Stop hem hard, zoals een crash, en geef zijn log.
    fn stop(mut self) -> String { self.kind.kill().unwrap(); self.kind.wait().unwrap(); self.log() }
}
impl Drop for Motor {
    fn drop(&mut self) { let _ = self.kind.kill(); let _ = self.kind.wait(); }
}

#[cfg(unix)]
#[test]
fn kluis_die_niet_open_kan_houdt_het_geld_niet_tegen_en_verliest_niets() {
    use std::os::unix::fs::PermissionsExt;
    let p = Proef::nieuw("dicht");
    let (ring, data) = (p.pad("secret.key"), p.pad("kluis.json"));
    let ring_mag = |mode| fs::set_permissions(&ring, fs::Permissions::from_mode(mode)).unwrap();

    // eerste start: er komt een ring, en de flusher zet het record op schijf
    let m = Motor::start(p.motor());
    assert_eq!(m.vraag("/api/kluis/bewaar", r#"{"key":"NEVEL","data":"dossier van nevel"}"#).0, 200);
    p.wacht_op_generatie(1);
    let log = m.stop();
    assert!(!log.contains("KLUIS DICHT") && !log.contains("GEKNOEID"), "{}", log);
    let voor = (fs::read(&ring).unwrap(), fs::read(&data).unwrap());

    // Het motorproces mag de ring niet meer lezen, maar wel in de map schrijven:
    // precies de stand waarin er vroeger een verse sleutel overheen ging.
    ring_mag(0o000);
    let m = Motor::start(p.motor_zonder_voorrechten());
    assert_eq!(m.vraag("/api/pay/registreer", r#"{"codenaam":"NEVEL"}"#).0, 200);
    let (status, op) = m.vraag("/api/pay/oplaad", r#"{"codenaam":"NEVEL","centen":2500,"idem":"a"}"#);
    assert_eq!((status, op.i64_at("saldo")), (200, Some(2500)), "het geld draait door");
    wacht("een duurzame geldstand", || m.vraag("/api/ready", "{}").0 == 200);
    for route in ["status", "bewaar", "onthul", "wis", "roteer"] {
        let (status, body) = m.vraag(&format!("/api/kluis/{}", route), r#"{"key":"NEVEL","data":"nieuw"}"#);
        let reden = body.str_at("error").unwrap_or("");
        assert_eq!(status, 503, "{}: {}", route, body.dump());
        assert!(reden.starts_with("De kluis is dicht: sleutelring is niet leesbaar"), "{}: {}", route, reden);
    }
    let (status, body) = m.verzoek("verkeerd-token", "/api/kluis/status", "{}").unwrap();
    assert!(status == 403 && !body.dump().contains("sleutelring"), "zonder token ook geen reden");
    let log = m.stop();
    assert!(log.contains("KLUIS DICHT: sleutelring is niet leesbaar"), "{}", log);
    assert!(log.contains("terug uit een back-up") && log.contains(ring.to_str().unwrap()), "wat te doen: {}", log);

    // rechten hersteld: geen byte veranderd, het record leest weer en het geld staat er nog
    ring_mag(0o600);
    assert!((fs::read(&ring).unwrap(), fs::read(&data).unwrap()) == voor, "de kluis is aangeraakt");
    let m = Motor::start(p.motor());
    assert_eq!(m.vraag("/api/kluis/onthul", r#"{"key":"NEVEL"}"#).1.str_at("data"), Some("dossier van nevel"));
    let (status, stand) = m.vraag("/api/kluis/status", "{}");
    assert!(status == 200 && !stand.bool_at("geknoeid"));
    assert_eq!(m.vraag("/api/pay/overzicht", r#"{"codenaam":"NEVEL"}"#).1.i64_at("saldo"), Some(2500));
}

/* Een weggehaald manifest mag niet als verse kluis doorgaan: niet als de hele datafile weg
   is, en niet als de records er nog staan. Geen enkele route mag dan doen of er niets aan
   de hand is. En de weg terug die het log noemt, moet ook echt werken. */
#[test]
fn kluis_zonder_manifest_weigert_schrijven_tot_de_operator_hem_vrijgeeft() {
    for alles_weg in [true, false] {
        let p = Proef::nieuw(if alles_weg { "datafile-weg" } else { "manifest-weg" });
        let m = Motor::start(p.motor());
        assert_eq!(m.kluis("bewaar", "SPOOK").0, 200);
        p.wacht_op_generatie(1);
        m.stop();
        if alles_weg { fs::remove_file(p.pad("kluis.json")).unwrap() } else { p.knoei("__manifest__", None) }
        let voor = fs::read(p.pad("kluis.json")).ok();

        let m = Motor::start(p.motor());
        assert_eq!(m.integriteit(), (true, false, "GEKNOEID: het manifest ontbreekt".into()));
        for route in ["bewaar", "wis", "roteer"] {
            let (status, reden) = m.kluis(route, "SPOOK");
            assert!(status == 400 && reden.starts_with("Kluis staat op GEKNOEID (het manifest ontbreekt)"), "{}: {} {}", route, status, reden);
        }
        for (key, staat_er) in [("SPOOK", !alles_weg), ("NEVEL", false)] {
            let (status, uit) = m.kluis("onthul", key);
            if staat_er {
                assert!(status == 200 && uit.contains("dossier van SPOOK"), "lezen mag, en wissen heeft echt niets gewist: {} {}", status, uit);
            } else {
                assert!(status == 503 && uit.contains("GEKNOEID"), "{} lijkt een lid zonder dossier: {} {}", key, status, uit);
            }
        }
        let log = m.stop();
        assert!(log.contains("kluis GEKNOEID") && log.contains("RTG_KLUIS_NEGEER_GEKNOEID=1"), "{}", log);
        assert!(fs::read(p.pad("kluis.json")).ok() == voor, "er komt geen vers kluisbestand voor in de plaats");

        let m = Motor::start(p.motor_met_noodgreep());
        let (geknoeid, noodgreep, tekst) = m.integriteit();
        assert!(!geknoeid && noodgreep && !tekst.starts_with("ok") && tekst.contains("het manifest ontbreekt"), "{}", tekst);
        assert_eq!(m.kluis("onthul", "NEVEL"), (404, "Niets gevonden.".into()), "vrijgegeven: dan telt wat er staat");
        assert_eq!(m.kluis("bewaar", "SPOOK").0, 200);
        p.wacht_op_generatie(2);
        m.stop();
        let m = Motor::start(p.motor());
        assert_eq!(m.integriteit(), (false, false, "ok: manifest sluit (anti-wis + anti-terugrol)".into()), "daarna kan de vlag er weer af");
        assert!(m.kluis("onthul", "SPOOK").1.contains("dossier van SPOOK"));
        for gewist in ["true", "false"] {
            assert_eq!(m.kluis("wis", "SPOOK"), (200, format!(r#"{{"gewist":{},"ok":true}}"#, gewist)));
        }
        assert_eq!(m.kluis("onthul", "SPOOK").0, 404);
    }
}

/* De ring is een kopie van voor de rotatie, of een record is beschadigd. Het log zegt dan
   eerst dat het aan de sleutels kan liggen. Wie toch de noodgreep pakt raakt niets kwijt:
   wat niet opengaat blijft staan, en houdt de kluis op geknoeid tot iemand het wist. */
#[test]
fn record_dat_niet_opengaat_blijft_staan_tot_iemand_het_wist() {
    let p = Proef::nieuw("ring");
    let ring = p.pad("secret.key");
    let m = Motor::start(p.motor());
    assert_eq!(m.kluis("bewaar", "NEVEL").0, 200);
    p.wacht_op_generatie(1);
    let oude_ring = fs::read(&ring).unwrap();
    assert_eq!(m.kluis("roteer", "").0, 200);
    p.wacht_op_generatie(2);
    m.stop();
    let echte_ring = fs::read(&ring).unwrap();

    fs::write(&ring, &oude_ring).unwrap();
    let m = Motor::start(p.motor());
    let (status, reden) = m.kluis("onthul", "NEVEL");
    assert!(status == 503 && reden.contains("gaat niet open met deze sleutelring"), "{} {}", status, reden);
    let log = m.stop();
    let plek = |wat: &str| log.find(wat).unwrap_or_else(|| panic!("{} staat niet in het log: {}", wat, log));
    let raad = [plek("GEKNOEID: niet te openen met deze sleutelring: 1 van 1 records"), plek("zet anders de juiste terug"),
        plek("maak dan een kopie van beide bestanden"), plek("RTG_KLUIS_NEGEER_GEKNOEID=1")];
    assert!(raad.is_sorted(), "de noodgreep komt pas na de ring en de kopie: {}", log);

    // toch vrijgegeven, en er is ook nog een record dat geen hex meer is
    p.knoei("SPOOK", Some("dit was ooit een blob"));
    let m = Motor::start(p.motor_met_noodgreep());
    assert_eq!(m.kluis("bewaar", "MIST").0, 200);
    p.wacht_op_generatie(2);
    wacht("het nieuwe record op schijf", || fs::read_to_string(p.pad("kluis.json")).unwrap().contains("MIST"));
    m.stop();
    let m = Motor::start(p.motor());
    assert_eq!(m.integriteit().2, "GEKNOEID: niet te openen met deze sleutelring: 2 van 3 records");
    m.stop();
    fs::write(&ring, &echte_ring).unwrap();
    let m = Motor::start(p.motor());
    for key in ["NEVEL", "MIST"] { assert!(m.kluis("onthul", key).1.contains("dossier van"), "{} is weer te lezen", key); }
    assert_eq!(m.kluis("onthul", "SPOOK").0, 503);
    m.stop();
    let m = Motor::start(p.motor_met_noodgreep());
    assert!(m.kluis("wis", "SPOOK").1.contains(r#""gewist":true"#));
    p.wacht_op_generatie(3);
    m.stop();
    assert!(!Motor::start(p.motor()).integriteit().0, "gewist, dus de kluis is weer in orde");
}

/* Wie het dossier als object stuurt in plaats van als tekst, vergist zich. Er een lege
   tekst van maken kost het dossier dat er al stond. */
#[test]
fn bewaar_zonder_tekst_laat_het_vorige_dossier_staan() {
    let p = Proef::nieuw("tekst");
    let m = Motor::start(p.motor());
    assert_eq!(m.kluis("bewaar", "NEVEL").0, 200);
    for data in [r#","data":{"naam":"x"}"#, r#","data":7"#, r#","data":null"#, ""] {
        let (status, body) = m.vraag("/api/kluis/bewaar", &format!(r#"{{"key":"NEVEL"{}}}"#, data));
        assert_eq!((status, body.str_at("error")), (400, Some("Geef 'data' als tekst.")), "{}", data);
    }
    assert!(m.kluis("onthul", "NEVEL").1.contains("dossier van NEVEL"));
}

/* Elke installatie heeft een sleutelring, ook als de kluis nooit is gebruikt. Raakt die ring
   stuk, dan is er geen back-up om terug te zetten en helpt alleen opzij zetten. Het log moet
   dat zeggen, en het moet ook werken. */
#[test]
fn kapotte_ring_van_een_ongebruikte_kluis_is_opzij_te_zetten() {
    let p = Proef::nieuw("ongebruikt");
    let ring = p.pad("secret.key");
    Motor::start(p.motor()).stop();
    fs::write(&ring, "").unwrap();
    let m = Motor::start(p.motor());
    assert_eq!(m.kluis("onthul", "NEVEL"), (503, "De kluis is dicht: sleutelring is leeg.".into()));
    let log = m.stop();
    assert!(log.contains("Kijk eerst of pad, volume en rechten kloppen") && !log.contains("uit een back-up"), "{}", log);
    assert!(log.contains(&format!("nooit iets in de kluis bewaard, zet {} dan opzij", ring.display())), "{}", log);
    fs::rename(&ring, p.pad("secret.key.kapot")).unwrap();
    let m = Motor::start(p.motor());
    assert_eq!((m.integriteit().0, m.kluis("bewaar", "NEVEL").0), (false, 200));
}

/* Een record krijgt antwoord voordat het op schijf staat. Lukt het schrijven niet, dan
   moeten de aanroeper, de status en het log dat zeggen, draait het geld door, en komt
   het vanzelf goed zodra de schijf weer meewerkt. */
#[cfg(unix)]
#[test]
fn storing_bij_het_schrijven_is_te_zien_en_gaat_vanzelf_over() {
    use std::os::unix::fs::PermissionsExt;
    let p = Proef::nieuw("storing");
    let (map, ring, data) = (p.pad("sleutels"), p.pad("sleutels/secret.key"), p.pad("kluis.json"));
    let map_mag = |mode| fs::set_permissions(&map, fs::Permissions::from_mode(mode)).unwrap();
    let bewaar = |m: &Motor, key: &str| m.vraag("/api/kluis/bewaar", &format!(r#"{{"key":"{}","data":"dossier"}}"#, key));
    let schrijf_fout = |m: &Motor| m.vraag("/api/kluis/status", "{}").1.str_at("laatsteSchrijfFout").unwrap_or("").to_string();
    let motor = || { let mut c = p.motor_zonder_voorrechten(); c.env("RTG_KLUIS_KEY_FILE", &ring); c };

    // de ring op een eigen plek waar de motor hem wel mag lezen maar niet mag bijschrijven
    fs::create_dir(&map).unwrap();
    fs::write(&ring, "5a".repeat(32)).unwrap();
    map_mag(0o500);
    let m = Motor::start(motor());
    assert_eq!(schrijf_fout(&m), "", "zolang niemand iets bewaart is er niets mis");
    for _ in 0..2 {
        let (status, body) = bewaar(&m, "NEVEL");
        assert!(status == 400 && body.dump().contains("sleutelring is niet te schrijven"), "{} {}", status, body.dump());
    }
    assert!(schrijf_fout(&m).starts_with("sleutelring is niet te schrijven"));
    assert_eq!(m.vraag("/api/pay/registreer", r#"{"codenaam":"NEVEL"}"#).0, 200, "het geld draait door");
    m.wacht_op_log("kluis NIET weggeschreven: sleutelring is niet te schrijven");
    assert!(!data.exists());
    map_mag(0o700);
    wacht("een kluis die weer aanneemt", || bewaar(&m, "NEVEL").0 == 200);

    // en dan de datafile: het record is al aangenomen voordat dat mislukt
    wacht("het eerste record op schijf", || fs::read_to_string(&ring).unwrap().ends_with("\ngen 1\n"));
    fs::create_dir(p.pad("kluis.json.tmp")).unwrap();
    assert_eq!(bewaar(&m, "SPOOK").0, 200);
    m.wacht_op_log("kluis NIET weggeschreven: kluisbestand is niet te schrijven");
    assert!(schrijf_fout(&m).starts_with("kluisbestand is niet te schrijven"));
    assert_eq!(bewaar(&m, "MIST").0, 400, "er komt niets bij wat de schijf niet haalt");
    std::thread::sleep(Duration::from_millis(1200)); // nog minstens twee mislukte rondes, die niets meer mogen melden
    fs::remove_dir(p.pad("kluis.json.tmp")).unwrap();
    wacht("het tweede record op schijf", || schrijf_fout(&m).is_empty() && fs::read_to_string(&data).unwrap().contains("SPOOK"));
    wacht("het einde van beide storingen in het log", || m.log.lock().unwrap().matches("kluis staat weer op schijf.").count() == 2);
    let log = m.stop();
    assert_eq!(log.matches("kluis NIET weggeschreven").count(), 2, "een regel per storing: {}", log);
    let m = Motor::start(motor());
    for key in ["NEVEL", "SPOOK"] {
        assert_eq!(m.vraag("/api/kluis/onthul", &format!(r#"{{"key":"{}"}}"#, key)).1.str_at("data"), Some("dossier"));
    }
}

/* Een harde stop tussen de eerste datafile en het anker. Nagebootst door de ring van voor
   die flush terug te zetten: dat is wat er dan op schijf staat. Blijft hij zo staan, dan
   gaat een weggehaalde datafile door voor een eerste start. */
#[test]
fn harde_stop_voor_het_anker_verbergt_geen_weggehaalde_datafile() {
    let p = Proef::nieuw("anker");
    let geknoeid = |m: &Motor| m.vraag("/api/kluis/status", "{}").1.bool_at("geknoeid");
    let m = Motor::start(p.motor());
    let ring = fs::read(p.pad("secret.key")).unwrap();
    assert_eq!(m.vraag("/api/kluis/bewaar", r#"{"key":"NEVEL","data":"dossier"}"#).0, 200);
    p.wacht_op_generatie(1);
    m.stop();
    fs::write(p.pad("secret.key"), ring).unwrap();
    let m = Motor::start(p.motor());
    assert!(!geknoeid(&m), "een datafile die voorloopt is geen terugrol");
    p.wacht_op_generatie(1);
    m.stop();
    fs::remove_file(p.pad("kluis.json")).unwrap();
    assert!(geknoeid(&Motor::start(p.motor())));
}
