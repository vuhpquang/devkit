//! Anonymous usage events to Pulse (`pulse.vuhpquang.com`): app launches, updates and the tools you open.
//!
//! Same behaviour as app-shell's TelemetryKit (the Swift apps), wire format from the Pulse spec
//! (`projects/pulse/docs/superpowers/specs/2026-12-20-pulse-design.md` in the hub):
//! - Events wait in `<app data>/pulse-queue.json` (≤ 1000, oldest dropped first; ≤ 500 events per install per
//!   UTC day) and are sent 10 s after launch, then at most hourly and at quit, ≤ 100 per request.
//! - 2xx removes them; a 4xx other than 429 drops the batch (bad data never retries forever); network errors,
//!   5xx and 429 keep them and back off 1 min → 6 h. Offline = the queue just waits; nothing is ever shown.
//! - Off ("Share anonymous usage data", synced from the page by `pulse_configure`): nothing is queued and the
//!   queue file is deleted.
//! - The install id is a random UUID made on first use (`pulse-state.json`), never a hardware id. No tool
//!   input or output, no names, paths or content: only the event name, a time and a tool id.
//! - Debug builds (`npm run tauri dev`) send nothing and write nothing unless `DEVKIT_PULSE_SEND=1`.
//!   `DEVKIT_PULSE_URL` (debug only) points them at another server, e.g. a local Pulse.

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

pub const SOURCE: &str = "devkit";
pub const ENDPOINT: &str = "https://pulse.vuhpquang.com/e";

pub const MAX_QUEUE: usize = 1000;
pub const MAX_PER_DAY: u32 = 500;
pub const BATCH_SIZE: usize = 100;
const SECOND: u64 = 1000;
pub const FIRST_FLUSH_MS: u64 = 10 * SECOND;
pub const FLUSH_INTERVAL_MS: u64 = 3600 * SECOND;
pub const MIN_FLUSH_INTERVAL_MS: u64 = 60 * SECOND;
pub const FIRST_RETRY_MS: u64 = 60 * SECOND;
pub const MAX_RETRY_MS: u64 = 6 * 3600 * SECOND;
const TICK: Duration = Duration::from_secs(30);
const REQUEST_TIMEOUT: Duration = Duration::from_secs(20);
const QUIT_TIMEOUT: Duration = Duration::from_secs(2);

const STATE_FILE: &str = "pulse-state.json";
const QUEUE_FILE: &str = "pulse-queue.json";

// ------------------------------------------------------------------------------------------- Model

/// One queued event. `seq` identifies it while a batch is in flight; it never goes on the wire.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Queued {
    pub seq: u64,
    pub name: String,
    pub at: String,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub props: BTreeMap<String, String>,
}

#[derive(Serialize)]
struct WireEvent<'a> {
    name: &'a str,
    at: &'a str,
    #[serde(skip_serializing_if = "BTreeMap::is_empty")]
    props: &'a BTreeMap<String, String>,
}

/// The `client` object of a request. Only the random install id says which copy sent it.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Client {
    pub id: String,
    pub version: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub build: Option<String>,
    pub os: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub os_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub model: Option<String>,
    pub arch: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub locale: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tz: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub screen: Option<String>,
}

#[derive(Serialize)]
struct Payload<'a> {
    source: &'a str,
    client: &'a Client,
    events: Vec<WireEvent<'a>>,
}

/// What survives a restart besides the queue.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct State {
    pub enabled: bool,
    pub install_id: String,
    pub last_version: Option<String>,
    /// Days since 1970-01-01 (UTC) and how many events were queued on it.
    pub day: u64,
    pub day_count: u32,
}

impl Default for State {
    fn default() -> Self {
        State { enabled: true, install_id: String::new(), last_version: None, day: 0, day_count: 0 }
    }
}

/// A batch handed to the transport: the JSON body and the events it carries.
#[derive(Debug)]
pub struct Job {
    pub seqs: Vec<u64>,
    pub body: String,
}

/// 2xx = delivered; 4xx except 429 = the server will never take it (dropped). Anything else retries.
pub fn is_done(status: u16) -> bool {
    (200..300).contains(&status) || ((400..500).contains(&status) && status != 429)
}

/// Event names `^[a-z][a-z0-9_]{1,47}$` (the server's rule).
pub fn is_valid_name(name: &str) -> bool {
    let b = name.as_bytes();
    (2..=48).contains(&b.len())
        && b[0].is_ascii_lowercase()
        && b.iter().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || *c == b'_')
}

/// Feature ids are snake_case words (`json_format`, from the tool registry): never user data.
pub fn is_valid_feature(feature: &str) -> bool {
    is_valid_name(feature)
}

// -------------------------------------------------------------------------------------------- Core

/// The queue and its rules, without threads, clocks or network (`now` = ms since the epoch), so it is
/// testable. `Pulse` wraps it in a mutex and drives it.
pub struct Core {
    dir: PathBuf,
    pub state: State,
    pub queue: Vec<Queued>,
    pub client: Client,
    version: String,
    next_seq: u64,
    retry_ms: u64,
    pub next_attempt: Option<u64>,
    last_flush: Option<u64>,
    flushing: bool,
    /// When the background loop flushes next: 10 s after launch, then hourly or when a retry is due.
    pub scheduled: u64,
}

impl Core {
    /// Loads state and queue from `dir` (created if missing) and makes the install id on first use.
    pub fn load(dir: &Path, version: &str, now: u64) -> Core {
        let _ = std::fs::create_dir_all(dir);
        let mut state: State = read_json(&dir.join(STATE_FILE)).unwrap_or_default();
        if !is_uuid(&state.install_id) {
            state.install_id = random_uuid();
        }
        let mut queue: Vec<Queued> = if state.enabled { read_json(&dir.join(QUEUE_FILE)).unwrap_or_default() } else { Vec::new() };
        queue.retain(|e| is_valid_name(&e.name));
        let next_seq = queue.iter().map(|e| e.seq).max().map_or(0, |m| m + 1);
        let client = Client {
            id: state.install_id.clone(),
            version: version.to_string(),
            os: "macOS".into(),
            arch: arch().into(),
            ..Client::default()
        };
        let core = Core {
            dir: dir.to_path_buf(),
            state,
            queue,
            client,
            version: version.to_string(),
            next_seq,
            retry_ms: 0,
            next_attempt: None,
            last_flush: None,
            flushing: false,
            scheduled: now + FIRST_FLUSH_MS,
        };
        core.save_state();
        if !core.state.enabled {
            let _ = std::fs::remove_file(core.dir.join(QUEUE_FILE));
        }
        core
    }

    /// `app_launched`; before it, `app_updated {from, to}` when the version differs from the previous
    /// launch. The first run records only the launch.
    pub fn record_launch(&mut self, now: u64) {
        let last = self.state.last_version.replace(self.version.clone());
        self.save_state();
        if let Some(from) = last.filter(|v| *v != self.version) {
            let props = BTreeMap::from([("from".to_string(), from), ("to".to_string(), self.version.clone())]);
            self.track("app_updated", props, now);
        }
        self.track("app_launched", BTreeMap::new(), now);
    }

    /// Queues one event. False when it was dropped (off, bad name, daily cap reached).
    pub fn track(&mut self, name: &str, props: BTreeMap<String, String>, now: u64) -> bool {
        if !self.state.enabled || !is_valid_name(name) {
            return false;
        }
        let day = now / (86_400 * SECOND);
        if self.state.day != day {
            self.state.day = day;
            self.state.day_count = 0;
        }
        if self.state.day_count >= MAX_PER_DAY {
            return false;
        }
        self.state.day_count += 1;
        let props = props.into_iter().map(|(k, v)| (k, v.chars().take(200).collect())).collect();
        self.queue.push(Queued { seq: self.next_seq, name: name.to_string(), at: iso_time(now), props });
        self.next_seq += 1;
        if self.queue.len() > MAX_QUEUE {
            let extra = self.queue.len() - MAX_QUEUE;
            self.queue.drain(..extra);
        }
        self.save_state();
        self.save_queue();
        true
    }

    /// The Settings switch. Off clears the queue and deletes its file.
    pub fn set_enabled(&mut self, on: bool) {
        if self.state.enabled == on {
            return;
        }
        self.state.enabled = on;
        if !on {
            self.queue.clear();
            self.retry_ms = 0;
            self.next_attempt = None;
        }
        self.save_state();
        self.save_queue();
    }

    /// The next batch to send, or None: off, empty, a send already running, a retry still backing off, or
    /// sent less than 60 s ago. `continuing` = the previous batch of this flush just went through.
    pub fn take_batch(&mut self, now: u64, continuing: bool) -> Option<Job> {
        if !self.state.enabled || self.flushing || self.queue.is_empty() {
            return None;
        }
        if !continuing {
            if self.next_attempt.is_some_and(|t| now < t) {
                return None;
            }
            if self.last_flush.is_some_and(|t| now < t + MIN_FLUSH_INTERVAL_MS) {
                return None;
            }
        }
        let batch = &self.queue[..self.queue.len().min(BATCH_SIZE)];
        let payload = Payload {
            source: SOURCE,
            client: &self.client,
            events: batch.iter().map(|e| WireEvent { name: &e.name, at: &e.at, props: &e.props }).collect(),
        };
        let body = serde_json::to_string(&payload).ok()?;
        let seqs = batch.iter().map(|e| e.seq).collect();
        self.flushing = true;
        self.last_flush = Some(now);
        Some(Job { seqs, body })
    }

    /// The transport's answer for a batch (`None` = no answer: offline, timeout). True when the next batch
    /// may go right away.
    pub fn finish(&mut self, seqs: &[u64], status: Option<u16>, now: u64) -> bool {
        self.flushing = false;
        match status {
            Some(s) if is_done(s) => {
                self.queue.retain(|e| !seqs.contains(&e.seq));
                self.retry_ms = 0;
                self.next_attempt = None;
                self.save_queue();
                !self.queue.is_empty()
            }
            _ => {
                self.retry_ms = if self.retry_ms == 0 { FIRST_RETRY_MS } else { (self.retry_ms * 2).min(MAX_RETRY_MS) };
                self.next_attempt = Some(now + self.retry_ms);
                false
            }
        }
    }

    /// After a scheduled flush: the next one is when the retry is due, or in an hour.
    pub fn reschedule(&mut self, now: u64) {
        self.scheduled = self.next_attempt.unwrap_or(now + FLUSH_INTERVAL_MS);
    }

    fn save_state(&self) {
        write_json(&self.dir.join(STATE_FILE), &self.state);
    }

    fn save_queue(&self) {
        let path = self.dir.join(QUEUE_FILE);
        if self.queue.is_empty() {
            let _ = std::fs::remove_file(path);
        } else {
            write_json(&path, &self.queue);
        }
    }
}

fn read_json<T: for<'de> Deserialize<'de>>(path: &Path) -> Option<T> {
    serde_json::from_slice(&std::fs::read(path).ok()?).ok()
}

/// Write to a temp file, then rename, so a crash never leaves half a file.
fn write_json<T: Serialize>(path: &Path, value: &T) {
    let Ok(bytes) = serde_json::to_vec(value) else { return };
    let tmp = path.with_extension("json.tmp");
    if std::fs::write(&tmp, bytes).is_ok() {
        let _ = std::fs::rename(&tmp, path);
    }
}

// ------------------------------------------------------------------------------------ Small helpers

pub fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as u64)
}

/// `2026-12-20T06:00:00.000Z` for ms since the epoch (UTC; civil-from-days, H. Hinnant).
pub fn iso_time(ms: u64) -> String {
    let secs = ms / 1000;
    let days = (secs / 86_400) as i64;
    let rem = secs % 86_400;
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + i64::from(m <= 2);
    format!("{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}.{:03}Z", rem / 3600, rem % 3600 / 60, rem % 60, ms % 1000)
}

/// A random version-4 UUID from the system's random source. Never derived from the hardware.
pub fn random_uuid() -> String {
    let mut b = [0u8; 16];
    let ok = std::fs::File::open("/dev/urandom").and_then(|mut f| std::io::Read::read_exact(&mut f, &mut b)).is_ok();
    if !ok {
        // RandomState is seeded randomly per process: good enough when /dev/urandom can't be read.
        use std::hash::{BuildHasher, Hasher};
        for chunk in b.chunks_mut(8) {
            let mut h = std::collections::hash_map::RandomState::new().build_hasher();
            h.write_u64(now_ms());
            chunk.copy_from_slice(&h.finish().to_le_bytes()[..chunk.len()]);
        }
    }
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    let h: String = b.iter().map(|x| format!("{x:02x}")).collect();
    format!("{}-{}-{}-{}-{}", &h[0..8], &h[8..12], &h[12..16], &h[16..20], &h[20..32])
}

fn is_uuid(s: &str) -> bool {
    s.len() == 36
        && s.char_indices().all(|(i, c)| if [8, 13, 18, 23].contains(&i) { c == '-' } else { c.is_ascii_hexdigit() })
}

fn arch() -> &'static str {
    match std::env::consts::ARCH {
        "aarch64" => "arm64",
        other => other,
    }
}

/// macOS version, `hw.model`, locale and time zone of this Mac (no hardware ids). Runs two tiny programs
/// once, off the main thread.
fn mac_details() -> (Option<String>, Option<String>, Option<String>, Option<String>) {
    let run = |prog: &str, args: &[&str]| -> Option<String> {
        let out = std::process::Command::new(prog).args(args).output().ok()?;
        out.status.success().then(|| String::from_utf8_lossy(&out.stdout).trim().to_string())
    };
    let clip = |s: String, max: usize| -> Option<String> { (!s.is_empty()).then(|| s.chars().take(max).collect()) };
    let sysctl = run("/usr/sbin/sysctl", &["-n", "kern.osproductversion", "hw.model"]).unwrap_or_default();
    let mut lines = sysctl.lines();
    let os_version = lines.next().and_then(|s| clip(s.trim().into(), 40));
    let model = lines.next().and_then(|s| clip(s.trim().into(), 60));
    let locale = run("/usr/bin/defaults", &["read", "-g", "AppleLocale"]).and_then(|s| clip(s, 35));
    let tz = std::fs::read_link("/etc/localtime")
        .ok()
        .and_then(|p| p.to_string_lossy().split_once("zoneinfo/").map(|(_, z)| z.to_string()))
        .and_then(|s| clip(s, 60));
    (os_version, model, locale, tz)
}

// ------------------------------------------------------------------------------------- Tauri glue

/// Managed state: `None` when nothing may be sent (debug build without `DEVKIT_PULSE_SEND=1`, or no data dir).
pub struct Pulse {
    core: Mutex<Option<Core>>,
    http: Option<tauri_plugin_http::reqwest::Client>,
    endpoint: String,
    user_agent: String,
}

impl Pulse {
    fn new(core: Option<Core>, version: &str) -> Pulse {
        let endpoint = if cfg!(debug_assertions) {
            std::env::var("DEVKIT_PULSE_URL").unwrap_or_else(|_| ENDPOINT.into())
        } else {
            ENDPOINT.into()
        };
        // Pulse's web bot filter drops bare "Name/1.0" agents, so this one says what it is.
        let user_agent = format!("DevKit/{version} (Macintosh; macOS; {}) DevKitPulse/1", arch());
        let http = core.as_ref().and_then(|_| tauri_plugin_http::reqwest::Client::builder().build().ok());
        Pulse { core: Mutex::new(core), http, endpoint, user_agent }
    }

    fn with<R>(&self, f: impl FnOnce(&mut Core) -> R) -> Option<R> {
        self.core.lock().ok()?.as_mut().map(f)
    }

    async fn post(&self, body: String, timeout: Duration) -> Option<u16> {
        let http = self.http.as_ref()?;
        let res = http
            .post(&self.endpoint)
            .header("content-type", "application/json")
            .header("user-agent", &self.user_agent)
            .timeout(timeout)
            .body(body)
            .send()
            .await
            .ok()?;
        Some(res.status().as_u16())
    }

    /// Sends batches until the queue is empty, a send fails, or nothing may be sent now.
    async fn flush(&self) {
        let mut continuing = false;
        loop {
            let Some(job) = self.with(|c| c.take_batch(now_ms(), continuing)).flatten() else { return };
            let status = self.post(job.body, REQUEST_TIMEOUT).await;
            continuing = self.with(|c| c.finish(&job.seqs, status, now_ms())).unwrap_or(false);
            if !continuing {
                return;
            }
        }
    }
}

fn sending_allowed() -> bool {
    !cfg!(debug_assertions) || std::env::var("DEVKIT_PULSE_SEND").as_deref() == Ok("1")
}

/// Called from `setup`: loads the queue, records the launch, manages the state, starts the background flushes.
pub fn start(app: &tauri::AppHandle) {
    use tauri::Manager;
    let version = app.package_info().version.to_string();
    let core = if sending_allowed() {
        app.path().app_data_dir().ok().map(|dir| Core::load(&dir, &version, now_ms()))
    } else {
        None
    };
    let pulse = Pulse::new(core, &version);
    pulse.with(|c| {
        c.record_launch(now_ms());
        if let Some(m) = app.primary_monitor().ok().flatten() {
            let size = m.size().to_logical::<f64>(m.scale_factor());
            c.client.screen = Some(format!("{}x{}", size.width.round(), size.height.round()));
        }
    });
    let sends = pulse.http.is_some();
    app.manage(pulse);
    if sends {
        let handle = app.clone();
        tauri::async_runtime::spawn(async move {
            let (os_version, model, locale, tz) = tauri::async_runtime::spawn_blocking(mac_details).await.unwrap_or_default();
            let pulse = handle.state::<Pulse>();
            pulse.with(|c| {
                c.client.os_version = os_version;
                c.client.model = model;
                c.client.locale = locale;
                c.client.tz = tz;
            });
            loop {
                let due = pulse.with(|c| now_ms() >= c.scheduled).unwrap_or(false);
                if due {
                    pulse.flush().await;
                    pulse.with(|c| c.reschedule(now_ms()));
                }
                tokio::time::sleep(TICK).await;
            }
        });
    }
}

/// The app is quitting: one batch, for at most 2 s, unless a send is running or a retry is backing off.
pub fn flush_on_quit(pulse: &Pulse) {
    let Some(job) = pulse.with(|c| c.take_batch(now_ms(), false)).flatten() else { return };
    let status = tauri::async_runtime::block_on(pulse.post(job.body, QUIT_TIMEOUT));
    pulse.with(|c| c.finish(&job.seqs, status, now_ms()));
}

/// The page tells Rust the Settings switch and the build number (commit count, baked into the page).
#[tauri::command]
pub fn pulse_configure(state: tauri::State<'_, Pulse>, enabled: bool, build: String) {
    let build = (!build.is_empty() && build.len() <= 40 && build.bytes().all(|b| b.is_ascii_digit())).then_some(build);
    state.with(|c| {
        c.set_enabled(enabled);
        if build.is_some() {
            c.client.build = build;
        }
    });
}

/// A tool was opened. `feature` is its registry id in snake_case; anything else is refused.
#[tauri::command]
pub fn pulse_feature_opened(state: tauri::State<'_, Pulse>, feature: String) -> Result<(), String> {
    if !is_valid_feature(&feature) {
        return Err("invalid feature id".into());
    }
    state.with(|c| c.track("feature_opened", BTreeMap::from([("feature".to_string(), feature)]), now_ms()));
    Ok(())
}

// ------------------------------------------------------------------------------------------- Tests

#[cfg(test)]
mod tests {
    use super::*;

    const T0: u64 = 1_766_210_400_000; // 2025-12-20T06:00:00.000Z

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("devkit-pulse-{name}-{}", random_uuid()));
        let _ = std::fs::remove_dir_all(&dir);
        dir
    }

    fn feature(c: &mut Core, f: &str, now: u64) -> bool {
        c.track("feature_opened", BTreeMap::from([("feature".to_string(), f.to_string())]), now)
    }

    #[test]
    fn iso_time_formats_utc_with_millis() {
        assert_eq!(iso_time(0), "1970-01-01T00:00:00.000Z");
        assert_eq!(iso_time(T0 + 123), "2025-12-20T06:00:00.123Z");
        assert_eq!(iso_time(951_782_400_000), "2000-02-29T00:00:00.000Z");
        assert_eq!(iso_time(1_798_761_599_999), "2026-12-31T23:59:59.999Z");
    }

    #[test]
    fn install_id_is_a_random_v4_uuid_kept_across_loads() {
        let a = random_uuid();
        assert!(is_uuid(&a));
        assert_eq!(&a[14..15], "4");
        assert_ne!(a, random_uuid());
        let dir = temp_dir("id");
        let id = Core::load(&dir, "1.0.0", T0).state.install_id;
        assert!(is_uuid(&id));
        assert_eq!(Core::load(&dir, "1.0.0", T0).state.install_id, id);
    }

    #[test]
    fn first_launch_records_only_app_launched_then_updates_are_recorded() {
        let dir = temp_dir("launch");
        let mut c = Core::load(&dir, "0.6.0", T0);
        c.record_launch(T0);
        assert_eq!(c.queue.iter().map(|e| e.name.as_str()).collect::<Vec<_>>(), ["app_launched"]);

        let mut c = Core::load(&dir, "0.6.0", T0); // same version again: no update
        c.queue.clear();
        c.record_launch(T0);
        assert_eq!(c.queue.iter().map(|e| e.name.as_str()).collect::<Vec<_>>(), ["app_launched"]);

        let mut c = Core::load(&dir, "0.7.0", T0);
        c.queue.clear();
        c.record_launch(T0);
        assert_eq!(c.queue.iter().map(|e| e.name.as_str()).collect::<Vec<_>>(), ["app_updated", "app_launched"]);
        assert_eq!(c.queue[0].props["from"], "0.6.0");
        assert_eq!(c.queue[0].props["to"], "0.7.0");
    }

    #[test]
    fn queue_survives_a_restart() {
        let dir = temp_dir("persist");
        let mut c = Core::load(&dir, "1.0.0", T0);
        feature(&mut c, "json_format", T0);
        feature(&mut c, "base64", T0 + 1);
        let c2 = Core::load(&dir, "1.0.0", T0);
        assert_eq!(c2.queue, c.queue);
        let mut c2 = c2;
        assert!(feature(&mut c2, "jwt", T0 + 2));
        assert!(c2.queue[2].seq > c2.queue[1].seq);
    }

    #[test]
    fn queue_keeps_the_newest_1000_and_the_day_caps_at_500() {
        let dir = temp_dir("caps");
        let mut c = Core::load(&dir, "1.0.0", T0);
        for i in 0..600 {
            feature(&mut c, "uuid", T0 + i);
        }
        assert_eq!(c.queue.len(), 500, "500 events per day");
        assert!(!feature(&mut c, "uuid", T0 + 700));
        let next_day = T0 + 86_400_000;
        for i in 0..600 {
            feature(&mut c, "uuid", next_day + i);
        }
        assert_eq!(c.queue.len(), MAX_QUEUE);
        assert_eq!(c.queue.last().unwrap().at, iso_time(next_day + 499));
        assert_eq!(c.queue.first().unwrap().at, iso_time(T0), "oldest dropped first");
        let mut c3 = Core::load(&dir, "1.0.0", T0);
        for i in 0..10 {
            feature(&mut c3, "uuid", next_day * 2 + i);
        }
        assert_eq!(c3.queue.len(), MAX_QUEUE);
        assert_eq!(c3.queue.first().unwrap().at, iso_time(T0 + 10));
    }

    #[test]
    fn bad_names_are_refused() {
        assert!(is_valid_name("feature_opened"));
        assert!(is_valid_feature("json_format"));
        for bad in ["", "a", "Feature", "json-format", "1abc", "has space", &"x".repeat(49)] {
            assert!(!is_valid_name(bad), "{bad}");
        }
        let mut c = Core::load(&temp_dir("names"), "1.0.0", T0);
        assert!(!c.track("Bad-Name", BTreeMap::new(), T0));
        assert!(c.queue.is_empty());
    }

    #[test]
    fn payload_matches_the_wire_format() {
        let mut c = Core::load(&temp_dir("wire"), "0.6.1", T0);
        c.client.build = Some("312".into());
        c.client.os_version = Some("26.2".into());
        c.client.screen = Some("1512x982".into());
        c.record_launch(T0);
        feature(&mut c, "json_format", T0 + 5);
        let job = c.take_batch(T0 + FIRST_FLUSH_MS, false).unwrap();
        let v: serde_json::Value = serde_json::from_str(&job.body).unwrap();
        assert_eq!(v["source"], "devkit");
        let client = &v["client"];
        assert_eq!(client["id"], c.state.install_id.as_str());
        assert_eq!(client["version"], "0.6.1");
        assert_eq!(client["build"], "312");
        assert_eq!(client["os"], "macOS");
        assert_eq!(client["osVersion"], "26.2");
        assert_eq!(client["screen"], "1512x982");
        assert!(client.get("model").is_none(), "unknown fields are left out, not null");
        assert_eq!(
            v["events"],
            serde_json::json!([
                { "name": "app_launched", "at": "2025-12-20T06:00:00.000Z" },
                { "name": "feature_opened", "at": "2025-12-20T06:00:00.005Z", "props": { "feature": "json_format" } }
            ])
        );
        assert!(!job.body.contains("seq"), "queue bookkeeping stays local");
    }

    #[test]
    fn batches_carry_at_most_100_and_success_removes_them() {
        let mut c = Core::load(&temp_dir("batch"), "1.0.0", T0);
        for i in 0..250 {
            feature(&mut c, "uuid", T0 + i);
        }
        let job = c.take_batch(T0 + 10_000, false).unwrap();
        assert_eq!(job.seqs.len(), 100);
        assert!(c.take_batch(T0 + 10_000, false).is_none(), "one send at a time");
        feature(&mut c, "jwt", T0 + 10_001); // queued while the batch is in flight
        assert!(c.finish(&job.seqs, Some(202), T0 + 10_500));
        assert_eq!(c.queue.len(), 151);
        let job = c.take_batch(T0 + 10_600, true).unwrap();
        assert!(c.finish(&job.seqs, Some(202), T0 + 10_700));
        let job = c.take_batch(T0 + 10_800, true).unwrap();
        assert_eq!(job.seqs.len(), 51);
        assert!(!c.finish(&job.seqs, Some(202), T0 + 10_900));
        assert!(c.queue.is_empty());
    }

    #[test]
    fn sends_at_most_once_a_minute() {
        let mut c = Core::load(&temp_dir("minute"), "1.0.0", T0);
        feature(&mut c, "uuid", T0);
        let job = c.take_batch(T0, false).unwrap();
        c.finish(&job.seqs, Some(202), T0);
        feature(&mut c, "jwt", T0 + 1);
        assert!(c.take_batch(T0 + 59_000, false).is_none());
        assert!(c.take_batch(T0 + 60_000, false).is_some());
    }

    #[test]
    fn client_errors_drop_the_batch_server_errors_and_offline_back_off() {
        assert!(is_done(200) && is_done(202) && is_done(400) && is_done(413));
        assert!(!is_done(429) && !is_done(500) && !is_done(503));

        let mut c = Core::load(&temp_dir("retry"), "1.0.0", T0);
        feature(&mut c, "uuid", T0);
        let job = c.take_batch(T0, false).unwrap();
        c.finish(&job.seqs, Some(400), T0);
        assert!(c.queue.is_empty(), "the server will never take it");

        feature(&mut c, "uuid", T0);
        let mut now = T0 + 60_000;
        let mut delays = vec![];
        for status in [None, Some(500), Some(429), None, None, None, None, None, None, None] {
            let job = c.take_batch(now, false).expect("due");
            c.finish(&job.seqs, status, now);
            let next = c.next_attempt.unwrap();
            delays.push((next - now) / 60_000);
            assert!(c.take_batch(next - 1, false).is_none(), "still backing off");
            now = next;
        }
        assert_eq!(delays, [1, 2, 4, 8, 16, 32, 64, 128, 256, 360]);
        assert_eq!(c.queue.len(), 1, "kept for later");
        c.reschedule(now - 1);
        assert_eq!(c.scheduled, now, "the loop wakes up for the retry");

        let job = c.take_batch(now, false).unwrap();
        c.finish(&job.seqs, Some(202), now);
        assert_eq!(c.next_attempt, None);
        c.reschedule(now);
        assert_eq!(c.scheduled, now + FLUSH_INTERVAL_MS, "then hourly");
    }

    #[test]
    fn first_flush_is_ten_seconds_after_launch() {
        let c = Core::load(&temp_dir("first"), "1.0.0", T0);
        assert_eq!(c.scheduled, T0 + FIRST_FLUSH_MS);
    }

    #[test]
    fn off_queues_nothing_and_deletes_the_queue() {
        let dir = temp_dir("off");
        let mut c = Core::load(&dir, "1.0.0", T0);
        feature(&mut c, "uuid", T0);
        assert!(dir.join(QUEUE_FILE).exists());
        c.set_enabled(false);
        assert!(c.queue.is_empty());
        assert!(!dir.join(QUEUE_FILE).exists());
        assert!(!feature(&mut c, "uuid", T0 + 1));
        c.record_launch(T0 + 2);
        assert!(c.queue.is_empty());
        assert!(c.take_batch(T0 + 100_000, false).is_none());

        let mut c = Core::load(&dir, "1.0.0", T0);
        assert!(!c.state.enabled, "the switch survives a restart");
        c.set_enabled(true);
        assert!(feature(&mut c, "uuid", T0 + 3));
    }

    #[test]
    fn a_corrupt_queue_file_starts_empty() {
        let dir = temp_dir("corrupt");
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join(QUEUE_FILE), b"{not json").unwrap();
        std::fs::write(dir.join(STATE_FILE), b"[]").unwrap();
        let c = Core::load(&dir, "1.0.0", T0);
        assert!(c.queue.is_empty());
        assert!(c.state.enabled);
    }

    /// The real HTTP path against a local one-shot server: method, headers and body arrive as sent.
    #[test]
    fn posts_json_with_a_descriptive_user_agent() {
        use std::io::{Read, Write};
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();
        let server = std::thread::spawn(move || {
            let (mut s, _) = listener.accept().unwrap();
            s.set_read_timeout(Some(Duration::from_secs(5))).unwrap();
            let mut buf = Vec::new();
            let mut chunk = [0u8; 4096];
            loop {
                let n = s.read(&mut chunk).unwrap_or(0);
                buf.extend_from_slice(&chunk[..n]);
                let text = String::from_utf8_lossy(&buf);
                if let Some(end) = text.find("\r\n\r\n") {
                    let len = text[..end]
                        .lines()
                        .find_map(|l| l.to_ascii_lowercase().strip_prefix("content-length:").map(|v| v.trim().parse::<usize>().unwrap()))
                        .unwrap_or(0);
                    if buf.len() >= end + 4 + len || n == 0 {
                        break;
                    }
                }
                if n == 0 {
                    break;
                }
            }
            s.write_all(b"HTTP/1.1 202 Accepted\r\ncontent-length: 14\r\nconnection: close\r\n\r\n{\"accepted\":1}").unwrap();
            String::from_utf8_lossy(&buf).to_string()
        });

        let mut core = Core::load(&temp_dir("http"), "0.6.1", T0);
        feature(&mut core, "json_format", T0);
        let mut pulse = Pulse::new(Some(core), "0.6.1");
        pulse.endpoint = format!("http://{addr}/e");
        tauri::async_runtime::block_on(pulse.flush());
        let request = server.join().unwrap();

        assert!(request.starts_with("POST /e HTTP/1.1"));
        let lower = request.to_ascii_lowercase();
        assert!(lower.contains("content-type: application/json"));
        assert!(lower.contains("user-agent: devkit/0.6.1 (macintosh; macos;"));
        assert!(request.contains("\"source\":\"devkit\""));
        assert!(request.contains("\"feature\":\"json_format\""));
        assert!(pulse.with(|c| c.queue.is_empty()).unwrap(), "202 removed the batch");
    }

    #[test]
    fn offline_keeps_the_queue() {
        let mut core = Core::load(&temp_dir("offline"), "0.6.1", T0);
        feature(&mut core, "uuid", T0);
        let mut pulse = Pulse::new(Some(core), "0.6.1");
        // Nothing listens on port 9 of localhost: the connection is refused at once.
        pulse.endpoint = "http://127.0.0.1:9/e".into();
        tauri::async_runtime::block_on(pulse.flush());
        assert_eq!(pulse.with(|c| c.queue.len()).unwrap(), 1);
        assert!(pulse.with(|c| c.next_attempt.is_some()).unwrap());
    }
}
