use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct PortInfo {
    pub port: u16,
    pub pid: u32,
    pub token: String,
    pub exe: String,
    pub started_at: String,
    pub version: String,
}

pub fn new_token() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    let nanos = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_nanos();
    // simple random-ish token; for parity better use rand, but keep simple for now
    format!("{:x}{:x}", nanos, std::process::id())
}

pub fn port_info_path(data_dir: &str) -> PathBuf {
    PathBuf::from(data_dir).join("newpci.port")
}

pub fn write(port_path: &PathBuf, info: &PortInfo) -> std::io::Result<()> {
    let b = serde_json::to_vec_pretty(info).unwrap_or_default();
    let tmp = port_path.with_extension("port.tmp");
    fs::write(&tmp, b)?;
    fs::rename(tmp, port_path)?;
    Ok(())
}

#[cfg(unix)]
pub fn read(port_path: &PathBuf) -> Option<PortInfo> {
    let b = fs::read(port_path).ok()?;
    serde_json::from_slice(&b).ok()
}

pub fn remove(port_path: &PathBuf) {
    let _ = fs::remove_file(port_path);
}
