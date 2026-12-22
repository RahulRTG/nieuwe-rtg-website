/* De kluis in hetzelfde proces als het geld, met een echte motor en echte
   bestanden. Gaat de kluis niet open, dan moet het geld doorlopen, moet elke
   kluisroute zeggen waarom, en mag er geen byte van de kluis veranderen. */
use rtg_motor::json::{self, Json};
use std::fs;
use std::io::{self, Read, Write};
use std::net::{Shutdown, TcpListener, TcpStream};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::{Mutex, MutexGuard};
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
struct Motor { kind: Child, adres: String }

impl Motor {
    fn start(mut opdracht: Command) -> Motor {
        let adres = TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap().to_string();
        let kind = opdracht.env("RTG_MOTOR_ADDR", &adres).stderr(Stdio::piped()).spawn().unwrap();
        let mut m = Motor { kind, adres };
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
    fn log(&mut self) -> String {
        let mut log = String::new();
        self.kind.stderr.take().unwrap().read_to_string(&mut log).unwrap();
        log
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
    use std::os::unix::fs::{chown, MetadataExt, PermissionsExt};
    use std::os::unix::process::CommandExt;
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

    /* Het motorproces mag de ring niet meer lezen, maar wel in de map schrijven:
       precies de stand waarin er vroeger een verse sleutel overheen ging. Root leest
       door rechten heen; dan draait de motor als `nobody`, anders bewijst dit niets. */
    ring_mag(0o000);
    let mut zonder_leesrecht = p.motor();
    if fs::metadata(&p.map).unwrap().uid() == 0 {
        for e in fs::read_dir(&p.map).unwrap().map(|e| e.unwrap().path()).filter(|e| *e != ring) {
            chown(e, Some(65534), Some(65534)).unwrap();
        }
        chown(&p.map, Some(65534), Some(65534)).unwrap();
        zonder_leesrecht.uid(65534).gid(65534);
    }
    let m = Motor::start(zonder_leesrecht);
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

/* Een weggehaald manifest (hier: de hele datafile) mag niet als verse kluis
   doorgaan. En de weg terug die het log noemt, moet ook echt werken. */
#[test]
fn kluis_zonder_manifest_weigert_schrijven_tot_de_operator_hem_vrijgeeft() {
    let p = Proef::nieuw("manifest");
    let data = p.pad("kluis.json");
    let bewaar = r#"{"key":"SPOOK","data":"dossier van spook"}"#;
    let m = Motor::start(p.motor());
    assert_eq!(m.vraag("/api/kluis/bewaar", bewaar).0, 200);
    p.wacht_op_generatie(1);
    m.stop();
    fs::remove_file(&data).unwrap();

    let m = Motor::start(p.motor());
    assert!(m.vraag("/api/kluis/status", "{}").1.bool_at("geknoeid"));
    assert_eq!(m.vraag("/api/kluis/bewaar", bewaar).0, 400);
    let log = m.stop();
    assert!(log.contains("kluis GEKNOEID") && log.contains("RTG_KLUIS_NEGEER_GEKNOEID=1"), "{}", log);
    assert!(!data.exists(), "er komt geen vers kluisbestand voor in de plaats");

    let mut vrijgegeven = p.motor();
    vrijgegeven.env("RTG_KLUIS_NEGEER_GEKNOEID", "1");
    let m = Motor::start(vrijgegeven);
    assert_eq!(m.vraag("/api/kluis/bewaar", bewaar).0, 200);
    p.wacht_op_generatie(2);
    m.stop();
    let m = Motor::start(p.motor());
    assert!(!m.vraag("/api/kluis/status", "{}").1.bool_at("geknoeid"), "daarna kan de vlag er weer af");
    assert_eq!(m.vraag("/api/kluis/onthul", r#"{"key":"SPOOK"}"#).1.str_at("data"), Some("dossier van spook"));
}
