mod api;
mod assets;
mod portinfo;
mod store;
mod version;

use crate::api::AppState;
use axum::{
    routing::{get, post},
    Router,
};
use clap::Parser;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::Arc;
use tokio::net::TcpListener;

#[derive(Parser, Debug)]
#[command(name = "newpci-rust", about = "NEWPCI suite in Rust - single binary, offline, glibc 2.31 safe")]
struct Cli {
    #[arg(long = "port", default_value_t = version::DEFAULT_PORT)]
    port: u16,
    #[arg(long = "data")]
    data: Option<String>,
    #[arg(long = "db")]
    db: Option<String>,
    #[arg(long = "import")]
    import_path: Option<String>,
    #[arg(long = "no-window", default_value_t = false)]
    no_window: bool,
    #[arg(long = "version", default_value_t = false)]
    show_version: bool,
}

fn resolve_data_dir(flag_data: Option<String>) -> String {
    if let Some(d) = flag_data { return d; }
    // portable: folder samping binary/data jika bisa ditulis
    if let Ok(exe) = std::env::current_exe() {
        let exe = std::fs::canonicalize(&exe).unwrap_or(exe);
        if let Some(dir) = exe.parent() {
            let probe = dir.join(".newpci-write-test");
            if std::fs::write(&probe, b"").is_ok() {
                let _ = std::fs::remove_file(&probe);
                return dir.join("data").to_string_lossy().to_string();
            }
        }
    }
    if let Some(cfg) = dirs_next_data_dir() {
        return cfg;
    }
    ".".to_string()
}

fn dirs_next_data_dir() -> Option<String> {
    // simple: $HOME/.config/newpci or $HOME/.newpci
    std::env::var("HOME").ok().map(|h| format!("{}/.config/newpci", h))
}

#[tokio::main]
async fn main() {
    let cli = Cli::parse();
    if cli.show_version {
        println!("{}", version::app_version_string());
        return;
    }
    if cli.port < version::PORT_MIN || cli.port > version::PORT_MAX {
        eprintln!("port harus 5 digit ({}-{})", version::PORT_MIN, version::PORT_MAX);
        std::process::exit(1);
    }

    let data_dir = resolve_data_dir(cli.data);
    if let Err(e) = std::fs::create_dir_all(&data_dir) {
        eprintln!("gagal membuat folder data {}: {}", data_dir, e);
        std::process::exit(1);
    }
    let db_path = cli.db.unwrap_or_else(|| format!("{}/newpci.db", data_dir));
    let store = match store::Store::open(&PathBuf::from(&db_path)) {
        Ok(s) => s,
        Err(e) => { eprintln!("gagal membuka DB {}: {}", db_path, e); std::process::exit(1); }
    };

    if let Some(src) = cli.import_path {
        match run_import(&src, &store) {
            Ok(reports) => {
                let mut all_ok = true;
                for r in &reports {
                    let ok = r.source == r.synced && r.source == r.target;
                    if !ok { all_ok = false; }
                    println!("{:<32} sumber={:<7} tersinkron={:<7} target={:<7} {}",
                        r.table, r.source, r.synced, r.target, if ok { "OK" } else { "TIDAK COCOK" });
                }
                if !all_ok { std::process::exit(2); }
                return;
            }
            Err(e) => { eprintln!("impor gagal: {}", e); std::process::exit(1); }
        }
    }

    let token = portinfo::new_token();
    let exe = std::env::current_exe().ok().and_then(|p| p.to_str().map(|s| s.to_string())).unwrap_or_default();
    let info = portinfo::PortInfo {
        port: cli.port,
        pid: std::process::id(),
        token: token.clone(),
        exe,
        started_at: now_rfc3339(),
        version: version::APP_VERSION.to_string(),
    };
    let port_path = portinfo::port_info_path(&data_dir);
    let _ = portinfo::write(&port_path, &info);

    let st = Arc::new(AppState { store, token: token.clone(), data_dir: data_dir.clone() });
    let app = Router::new()
        .route("/healthz", get(api::healthz))
        .route("/api/v1/state", get(api::state))
        .route("/api/v1/tables", get(api::tables_api))
        .route("/api/v1/t/{table}", get(api::list_table))
        .route("/api/v1/t/{table}/sync", post(api::sync_table))
        .route("/api/v1/t/{table}/delete", post(api::delete_table))
        .route("/api/v1/t/{table}/wipe", post(api::wipe_table))
        .fallback(get(api::serve_static))
        .with_state(st);

    let addr = SocketAddr::from(([127, 0, 0, 1], cli.port));
    let listener = match TcpListener::bind(addr).await {
        Ok(l) => l,
        Err(e) => { eprintln!("gagal bind {}: {}", addr, e); std::process::exit(1); }
    };
    println!("🚀 NEWPCI-rust (build {}) — http://127.0.0.1:{}", version::BUILD_STAMP, cli.port);
    if !cli.no_window {
        let url = format!("http://127.0.0.1:{}", cli.port);
        tokio::spawn(async move {
            tokio::time::sleep(std::time::Duration::from_millis(250)).await;
            open_window(&url);
        });
    }
    let _ = axum::serve(listener, app).await;
    let _ = portinfo::remove(&port_path);
}

fn now_rfc3339() -> String {
    let secs = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_secs();
    api_format_rfc3339(secs)
}

fn api_format_rfc3339(secs: u64) -> String {
    // reuse logic from api::state formatting
    let days = (secs / 86400) as i64;
    let rem = secs % 86400;
    let h = rem / 3600; let m = (rem % 3600) / 60; let s = rem % 60;
    let (y, mo, d) = civil_from_days(days);
    format!("{:04}-{:02}-{:02}T{:02}:{:02}:{:02}Z", y, mo, d, h, m, s)
}
fn civil_from_days(mut days: i64) -> (i64,i64,i64) {
    days += 719468;
    let era = if days >= 0 { days } else { days - 146096 } / 146097;
    let doe = (days - era * 146097) as u64;
    let yoe = (doe - doe/1460 + doe/36524 - doe/146096) / 365;
    let y = yoe as i64 + era * 400;
    let doy = doe - (365*yoe + yoe/4 - yoe/100);
    let mp = (5*doy + 2)/153;
    let d = (doy - (153*mp+2)/5 + 1) as i64;
    let mo = if mp < 10 { mp as i64 + 3 } else { mp as i64 - 9 };
    let year = y + if mo <= 2 { 1 } else { 0 };
    (year, mo, d)
}

#[derive(Debug)]
struct ImportReport { table: String, source: i64, synced: i64, target: i64 }

fn run_import(src_path: &str, dst: &store::Store) -> Result<Vec<ImportReport>, String> {
    let src = rusqlite::Connection::open_with_flags(src_path, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)
        .map_err(|e| format!("buka database acuan: {}", e))?;
    src.execute_batch("PRAGMA busy_timeout=5000;").map_err(|e| e.to_string())?;
    let mut stmt = src.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'pci%' ORDER BY name")
        .map_err(|e| e.to_string())?;
    let mut names = Vec::new();
    let mut rows = stmt.query([]).map_err(|e| e.to_string())?;
    while let Some(r) = rows.next().map_err(|e| e.to_string())? {
        let n: String = r.get(0).map_err(|e| e.to_string())?;
        names.push(n);
    }
    if names.is_empty() { return Err(format!("tidak ada tabel pci* di {}", src_path)); }
    let mut reports = Vec::new();
    for table in names {
        if !store::valid_table(&table) { return Err(format!("tabel acuan {} tidak terdaftar di whitelist store — tambahkan dulu", table)); }
        let source: i64 = src.query_row(&format!("SELECT COUNT(*) FROM \"{}\"", table), [], |r| r.get(0)).map_err(|e| e.to_string())?;
        let mut q = src.prepare(&format!("SELECT record_data FROM \"{}\" ORDER BY rowid", table)).map_err(|e| e.to_string())?;
        let mut rows = q.query([]).map_err(|e| e.to_string())?;
        let mut batch: Vec<serde_json::Value> = Vec::new();
        let mut synced: i64 = 0;
        while let Some(r) = rows.next().map_err(|e| e.to_string())? {
            let raw: Option<String> = r.get(0).map_err(|e| e.to_string())?;
            if let Some(s) = raw {
                let s = s.trim();
                if s.is_empty() { continue; }
                if let Ok(v) = serde_json::from_str::<serde_json::Value>(s) { batch.push(v); }
                if batch.len() >= 1000 {
                    synced += dst.sync(&table, &batch)? as i64;
                    batch.clear();
                }
            }
        }
        if !batch.is_empty() { synced += dst.sync(&table, &batch)? as i64; }
        let target = dst.count(&table)?;
        reports.push(ImportReport { table, source, synced, target });
    }
    Ok(reports)
}

#[cfg(unix)]
fn open_window(url: &str) {
    let _ = std::process::Command::new("xdg-open").arg(url).spawn();
}
#[cfg(windows)]
fn open_window(url: &str) {
    let _ = std::process::Command::new("cmd").args(["/c", "start", "", url]).spawn();
}
