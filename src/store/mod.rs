use rusqlite::{params, Connection};
use serde_json::Value;
use std::path::Path;
use std::sync::{Arc, Mutex};

pub const APPS: &[&str] = &[
    "pcirekondisidmp", "pcimaterialtransactionsp", "pcionhandsp", "pcinotag",
    "pciviewreceiving", "pcidetailtransaction", "pcibonasset", "pciinterorg",
    "pcimaterialtransactionmould", "pciadjsp", "pcisj", "pcidetailtransactionmould",
    "pcionhandmould", "pcidetailtransactionperitem", "pcitodo", "pciadjmould",
    "pcishift", "pciba", "pciviewissuing", "pcibonmanual", "pcimouldretak",
    "pcipdfimage",
];
pub const SUFFIXES: &[&str] = &["", "master", "temp", "trash", "fuzzy"];

pub fn valid_table(name: &str) -> bool {
    for app in APPS {
        for suf in SUFFIXES {
            if name.len() == app.len() + suf.len() && name.starts_with(app) && name.ends_with(suf) {
                // exact match
                let t = format!("{}{}", app, suf);
                if t == name { return true; }
            }
        }
    }
    false
}

pub fn tables() -> Vec<String> {
    let mut out = Vec::with_capacity(APPS.len() * SUFFIXES.len());
    for app in APPS { for suf in SUFFIXES { out.push(format!("{}{}", app, suf)); } }
    out.sort();
    out
}

#[derive(Clone)]
pub struct Store {
    conn: Arc<Mutex<Connection>>,
}

impl Store {
    pub fn open(path: &Path) -> Result<Self, String> {
        if let Some(parent) = path.parent() { std::fs::create_dir_all(parent).map_err(|e| e.to_string())?; }
        let conn = Connection::open(path).map_err(|e| e.to_string())?;
        conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA synchronous=NORMAL;")
            .map_err(|e| e.to_string())?;
        Ok(Self { conn: Arc::new(Mutex::new(conn)) })
    }

    fn ensure_table(conn: &Connection, table: &str) -> Result<(), String> {
        if !valid_table(table) { return Err(format!("tabel tidak terdaftar: {}", table)); }
        let sql = format!("CREATE TABLE IF NOT EXISTS \"{}\" (uid TEXT PRIMARY KEY, record_data TEXT NOT NULL)", table);
        conn.execute(&sql, []).map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list(&self, table: &str) -> Result<Vec<Value>, String> {
        if !valid_table(table) { return Err(format!("tabel tidak terdaftar: {}", table)); }
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        Self::ensure_table(&conn, table)?;
        let sql = format!("SELECT record_data FROM \"{}\" ORDER BY rowid", table);
        let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
        let mut rows = stmt.query([]).map_err(|e| e.to_string())?;
        let mut out = Vec::new();
        while let Some(row) = rows.next().map_err(|e| e.to_string())? {
            let raw: String = row.get(0).map_err(|e| e.to_string())?;
            let v: Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
            out.push(v);
        }
        Ok(out)
    }

    pub fn sync(&self, table: &str, records: &[Value]) -> Result<usize, String> {
        if !valid_table(table) { return Err(format!("tabel tidak terdaftar: {}", table)); }
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        Self::ensure_table(&conn, table)?;
        let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
        let sql = format!("REPLACE INTO \"{}\" (uid, record_data) VALUES (?, ?)", table);
        let mut synced = 0usize;
        {
            let mut stmt = tx.prepare(&sql).map_err(|e| e.to_string())?;
            for rec in records {
                let uid = rec.get("uid").and_then(|v| v.as_str()).unwrap_or("").trim();
                if uid.is_empty() { continue; }
                let raw = serde_json::to_string(rec).map_err(|e| e.to_string())?;
                stmt.execute(params![uid, raw]).map_err(|e| e.to_string())?;
                synced += 1;
            }
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(synced)
    }

    pub fn delete(&self, table: &str, uids: &[String]) -> Result<usize, String> {
        if !valid_table(table) { return Err(format!("tabel tidak terdaftar: {}", table)); }
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        Self::ensure_table(&conn, table)?;
        let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
        let sql = format!("DELETE FROM \"{}\" WHERE uid = ?", table);
        let mut deleted = 0usize;
        {
            let mut stmt = tx.prepare(&sql).map_err(|e| e.to_string())?;
            for uid in uids {
                deleted += stmt.execute(params![uid]).map_err(|e| e.to_string())?;
            }
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(deleted)
    }

    pub fn wipe(&self, table: &str) -> Result<(), String> {
        if !valid_table(table) { return Err(format!("tabel tidak terdaftar: {}", table)); }
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        Self::ensure_table(&conn, table)?;
        conn.execute(&format!("DELETE FROM \"{}\"", table), []).map_err(|e| e.to_string())?;
        conn.execute("VACUUM", []).map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn count(&self, table: &str) -> Result<i64, String> {
        if !valid_table(table) { return Err(format!("tabel tidak terdaftar: {}", table)); }
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        Self::ensure_table(&conn, table)?;
        let n: i64 = conn.query_row(&format!("SELECT COUNT(*) FROM \"{}\"", table), [], |r| r.get(0))
            .map_err(|e| e.to_string())?;
        Ok(n)
    }
}
