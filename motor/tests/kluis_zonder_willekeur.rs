/* De kluis bij een echte storing: de draaiende motor kan /dev/urandom niet meer
   openen. `prlimit` (util-linux) zet daarvoor het aantal open bestanden van het
   proces op nul; de verbinding die er al is, blijft werken.

   Zonder willekeur is er geen nonce, dus mag er niets naar schijf. De wijziging
   mag daardoor niet verdwijnen: zodra de bron er weer is, moet zij alsnog landen.
   Dat er geen manifest onder een nonce van nullen komt, staat in src/kluis.rs
   (`zonder_willekeur_geen_manifest`); hier gaat het om de schrijver in main.rs. */
#![cfg(target_os = "linux")]
use std::fs;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const GENESIS: &str = "g-11111111111111111111111111111111";

struct Motor { kind: Child, poort: u16, log: Arc<Mutex<String>> }
impl Drop for Motor {
    fn drop(&mut self) { let _ = self.kind.kill(); let _ = self.kind.wait(); }
}

fn opdracht(dir: &Path, poort: u16) -> Command {
    let mut c = Command::new(env!("CARGO_BIN_EXE_rtg-motor"));
    c.env("RTG_MOTOR_STATE_KEY_FILE", dir.join("money.key")).env("RTG_MOTOR_DATA", dir.join("state.json"))
        .env("RTG_MOTOR_EXPECT_GENESIS", GENESIS).env("RTG_MOTOR_ADDR", format!("127.0.0.1:{}", poort))
        .env("RTG_MOTOR_GIDS", dir.join("gids.bin")).env("RTG_KLUIS_KEY_FILE", dir.join("kluis.key"))
        .env("RTG_KLUIS_DATA", dir.join("kluis.json")).env_remove("RTG_MOTOR_TOKEN").env_remove("RTG_KLUIS_NEGEER_GEKNOEID");
    c
}

fn start(dir: &Path) -> Motor {
    let poort = TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap().port();
    let mut kind = opdracht(dir, poort).stdout(Stdio::null()).stderr(Stdio::piped()).spawn().unwrap();
    let log = Arc::new(Mutex::new(String::new()));
    let (uit, naar) = (kind.stderr.take().unwrap(), Arc::clone(&log));
    std::thread::spawn(move || for regel in BufReader::new(uit).lines().map_while(Result::ok) {
        naar.lock().unwrap().push_str(&(regel + "\n"));
    });
    Motor { kind, poort, log }
}

fn verbind(m: &Motor) -> TcpStream {
    let einde = Instant::now() + Duration::from_secs(10);
    loop {
        if let Ok(s) = TcpStream::connect(("127.0.0.1", m.poort)) { return s; }
        assert!(Instant::now() < einde, "de motor kwam niet op: {}", m.log.lock().unwrap());
        std::thread::sleep(Duration::from_millis(25));
    }
}

fn vraag(s: &mut TcpStream, pad: &str, body: &str) -> (u16, String) {
    write!(s, "POST {} HTTP/1.1\r\nHost: m\r\nContent-Length: {}\r\n\r\n{}", pad, body.len(), body).unwrap();
    let mut lees = BufReader::new(s);
    let (mut kop, mut lengte) = (String::new(), 0usize);
    loop {
        let mut regel = String::new();
        lees.read_line(&mut regel).unwrap();
        if regel.trim().is_empty() { break; }
        if let Some(n) = regel.to_ascii_lowercase().strip_prefix("content-length:") { lengte = n.trim().parse().unwrap(); }
        kop.push_str(&regel);
    }
    let mut lijf = vec![0u8; lengte];
    lees.read_exact(&mut lijf).unwrap();
    (kop.split(' ').nth(1).unwrap().parse().unwrap(), String::from_utf8(lijf).unwrap())
}

fn wacht_op(wat: &str, mut klopt: impl FnMut() -> bool) {
    let einde = Instant::now() + Duration::from_secs(8);
    while !klopt() {
        assert!(Instant::now() < einde, "duurt te lang: {}", wat);
        std::thread::sleep(Duration::from_millis(50));
    }
}

fn open_bestanden(m: &Motor, zacht: u32) {
    let uit = Command::new("prlimit").arg("--pid").arg(m.kind.id().to_string()).arg(format!("--nofile={}:", zacht))
        .status().expect("prlimit (util-linux) is nodig voor deze proef");
    assert!(uit.success());
}

#[test]
fn zonder_willekeur_gaat_er_niets_naar_schijf_en_verdwijnt_er_niets() {
    let tik = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
    let dir: PathBuf = std::env::temp_dir().join(format!("rtg-motor-willekeur-{}-{}", std::process::id(), tik));
    fs::create_dir_all(&dir).unwrap();
    fs::write(dir.join("money.key"), b"k-proof:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef\n").unwrap();
    assert!(opdracht(&dir, 0).arg("init-state").output().unwrap().status.success());
    let stand = || fs::read_to_string(dir.join("kluis.json")).unwrap_or_default();

    let m = start(&dir);
    let mut s = verbind(&m);
    for key in ["BLIJFT", "WEG"] {
        assert_eq!(vraag(&mut s, "/api/kluis/bewaar", &format!("{{\"key\":\"{}\",\"data\":\"x\"}}", key)).0, 200);
    }
    wacht_op("de eerste stand op schijf", || stand().contains("BLIJFT") && stand().contains("WEG"));
    std::thread::sleep(Duration::from_millis(600)); // tot de schrijver stil is

    open_bestanden(&m, 0);
    let voor = stand();
    let (code, tekst) = vraag(&mut s, "/api/kluis/bewaar", "{\"key\":\"NIEUW\",\"data\":\"x\"}");
    assert!(code == 400 && tekst.contains("Geen willekeur"), "een record weigert: {} {}", code, tekst);
    assert!(vraag(&mut s, "/api/kluis/wis", "{\"key\":\"WEG\"}").1.contains("true"), "wissen vraagt geen nonce en slaagt");
    std::thread::sleep(Duration::from_millis(1700)); // een ronde of drie
    assert_eq!(stand(), voor, "zonder nonce blijft de vorige stand staan");
    let log = m.log.lock().unwrap().clone();
    assert_eq!(log.matches("kluis NIET weggeschreven: Geen willekeur").count(), 1, "een keer gemeld: {}", log);

    open_bestanden(&m, 1024);
    wacht_op("de wissing alsnog op schijf", || !stand().is_empty() && !stand().contains("WEG"));
    std::thread::sleep(Duration::from_millis(300)); // het anker komt na de datafile
    drop(m);

    let na = start(&dir);
    let status = vraag(&mut verbind(&na), "/api/kluis/status", "").1;
    assert!(status.contains("\"geknoeid\":false") && status.contains("\"records\":1"), "{}", status);
    drop(na);
    fs::remove_dir_all(&dir).unwrap();
}
