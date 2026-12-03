use crate::assets::WebAssets;
use crate::store::{self, Store};
use crate::version;
use axum::{
    body::{Body, Bytes},
    extract::{Path, Query, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use std::sync::Arc;

#[derive(Clone)]
pub struct AppState {
    pub store: Store,
    pub token: String,
    pub data_dir: String,
}

fn json_response(status: StatusCode, value: Value) -> Response {
    let mut resp = (status, Json(value)).into_response();
    resp.headers_mut().insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    resp.headers_mut().insert(header::CONTENT_TYPE, HeaderValue::from_static("application/json; charset=utf-8"));
    resp
}

fn err_json(status: StatusCode, msg: &str) -> Response {
    json_response(status, json!({"error": msg}))
}

fn check_token(headers: &HeaderMap, query: &Option<Query<TokenQ>>, token: &str) -> bool {
    if let Some(v) = headers.get("X-Token").and_then(|v| v.to_str().ok()) {
        if v == token { return true; }
    }
    if let Some(q) = query {
        if q.token.as_deref() == Some(token) { return true; }
    }
    false
}

#[derive(Deserialize, Default)]
pub struct TokenQ {
    pub token: Option<String>,
}

pub async fn healthz(State(st): State<Arc<AppState>>) -> Response {
    json_response(StatusCode::OK, json!({
        "app": version::APP_NAME,
        "version": version::APP_VERSION,
        "pid": std::process::id(),
        "token": st.token,
    }))
}

pub async fn state(State(st): State<Arc<AppState>>, headers: HeaderMap, Query(q): Query<TokenQ>) -> Response {
    if !check_token(&headers, &Some(Query(q)), &st.token) { return err_json(StatusCode::UNAUTHORIZED, "token tidak valid"); }
    let now = std::time::SystemTime::now();
    let secs = now.duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_secs();
    // RFC3339-ish UTC simple format
    let time_str = format_rfc3339(secs);
    json_response(StatusCode::OK, json!({
        "app": version::APP_NAME,
        "version": version::APP_VERSION,
        "build": version::BUILD_STAMP,
        "data_dir": st.data_dir,
        "pid": std::process::id(),
        "time": time_str,
    }))
}

fn format_rfc3339(secs: u64) -> String {
    // simple UTC formatter without chrono dependency
    let days = (secs / 86400) as i64;
    let rem = secs % 86400;
    let h = rem / 3600;
    let m = (rem % 3600) / 60;
    let s = rem % 60;
    // days since 1970-01-01
    let (y, mo, d) = days_to_ymd(days);
    format!("{:04}-{:02}-{:02}T{:02}:{:02}:{:02}Z", y, mo, d, h, m, s)
}

fn days_to_ymd(mut days: i64) -> (i64, i64, i64) {
    // civil_from_days (Howard Hinnant)
    days += 719468;
    let era = if days >= 0 { days } else { days - 146096 } / 146097;
    let doe = (days - era * 146097) as u64;
    let yoe = (doe - doe/1460 + doe/36524 - doe/146096) / 365;
    let y = yoe as i64 + era * 400;
    let doy = doe - (365*yoe + yoe/4 - yoe/100);
    let mp = (5*doy + 2)/153;
    let d = (doy - (153*mp+2)/5 + 1) as i64;
    let mo = if mp < 10 { mp as i64 + 3 } else { mp as i64 - 9 };
    let y = y + if mo <= 2 { 1 } else { 0 };
    (y, mo, d)
}

pub async fn tables_api(State(st): State<Arc<AppState>>, headers: HeaderMap, Query(q): Query<TokenQ>) -> Response {
    if !check_token(&headers, &Some(Query(q)), &st.token) { return err_json(StatusCode::UNAUTHORIZED, "token tidak valid"); }
    let t = store::tables();
    json_response(StatusCode::OK, Value::Array(t.into_iter().map(Value::String).collect()))
}

pub async fn list_table(
    State(st): State<Arc<AppState>>,
    Path(table): Path<String>,
    headers: HeaderMap,
    Query(q): Query<TokenQ>,
) -> Response {
    if !check_token(&headers, &Some(Query(q)), &st.token) { return err_json(StatusCode::UNAUTHORIZED, "token tidak valid"); }
    if !store::valid_table(&table) {
        return err_json(StatusCode::NOT_FOUND, &format!("tabel tidak terdaftar: {}", table));
    }
    match st.store.list(&table) {
        Ok(rows) => json_response(StatusCode::OK, Value::Array(rows)),
        Err(e) => err_json(StatusCode::INTERNAL_SERVER_ERROR, &e),
    }
}

pub async fn sync_table(
    State(st): State<Arc<AppState>>,
    Path(table): Path<String>,
    headers: HeaderMap,
    Query(q): Query<TokenQ>,
    body: Bytes,
) -> Response {
    if !check_token(&headers, &Some(Query(q)), &st.token) { return err_json(StatusCode::UNAUTHORIZED, "token tidak valid"); }
    if !store::valid_table(&table) {
        return err_json(StatusCode::NOT_FOUND, &format!("tabel tidak terdaftar: {}", table));
    }
    let parsed: Value = match serde_json::from_slice(&body) {
        Ok(v) => v,
        Err(_) => return err_json(StatusCode::BAD_REQUEST, "Expected a JSON array of records."),
    };
    let arr = match parsed.as_array() {
        Some(a) => a,
        None => return err_json(StatusCode::BAD_REQUEST, "Expected a JSON array of records."),
    };
    match st.store.sync(&table, arr) {
        Ok(n) => json_response(StatusCode::OK, json!({"status":"success","synced": n})),
        Err(e) => err_json(StatusCode::INTERNAL_SERVER_ERROR, &e),
    }
}

pub async fn delete_table(
    State(st): State<Arc<AppState>>,
    Path(table): Path<String>,
    headers: HeaderMap,
    Query(q): Query<TokenQ>,
    body: Bytes,
) -> Response {
    if !check_token(&headers, &Some(Query(q)), &st.token) { return err_json(StatusCode::UNAUTHORIZED, "token tidak valid"); }
    if !store::valid_table(&table) {
        return err_json(StatusCode::NOT_FOUND, &format!("tabel tidak terdaftar: {}", table));
    }
    let parsed: Value = match serde_json::from_slice(&body) {
        Ok(v) => v,
        Err(_) => return err_json(StatusCode::BAD_REQUEST, "Expected a JSON array of UIDs."),
    };
    let arr = match parsed.as_array() {
        Some(a) => a,
        None => return err_json(StatusCode::BAD_REQUEST, "Expected a JSON array of UIDs."),
    };
    let mut uids: Vec<String> = Vec::new();
    for v in arr {
        if let Some(s) = v.as_str() { uids.push(s.to_string()); }
        else { return err_json(StatusCode::BAD_REQUEST, "Expected a JSON array of UIDs."); }
    }
    match st.store.delete(&table, &uids) {
        Ok(n) => json_response(StatusCode::OK, json!({"status":"success","deleted": n})),
        Err(e) => err_json(StatusCode::INTERNAL_SERVER_ERROR, &e),
    }
}

pub async fn wipe_table(
    State(st): State<Arc<AppState>>,
    Path(table): Path<String>,
    headers: HeaderMap,
    Query(q): Query<TokenQ>,
) -> Response {
    if !check_token(&headers, &Some(Query(q)), &st.token) { return err_json(StatusCode::UNAUTHORIZED, "token tidak valid"); }
    if !store::valid_table(&table) {
        return err_json(StatusCode::NOT_FOUND, &format!("tabel tidak terdaftar: {}", table));
    }
    match st.store.wipe(&table) {
        Ok(_) => json_response(StatusCode::OK, json!({"status":"success","message": format!("{} purged.", table)})),
        Err(e) => err_json(StatusCode::INTERNAL_SERVER_ERROR, &e),
    }
}

// SPA / static serving
pub async fn serve_static(uri: axum::http::Uri) -> Response {
    let path = uri.path().trim_start_matches('/');
    let path = if path.is_empty() { "index.html" } else { path };
    serve_asset(path).await
}

async fn serve_asset(path: &str) -> Response {
    // exact asset
    if let Some(content) = WebAssets::get(path) {
        return asset_response(path, content.data.as_ref());
    }
    // SPA fallback
    if let Some(index) = WebAssets::get("index.html") {
        let mut body = String::from_utf8_lossy(index.data.as_ref()).to_string();
        body = body.replace("__VERSION__", version::APP_VERSION);
        let mut resp = Response::new(Body::from(body));
        resp.headers_mut().insert(header::CONTENT_TYPE, HeaderValue::from_static("text/html; charset=utf-8"));
        resp.headers_mut().insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
        return resp;
    }
    (StatusCode::NOT_FOUND, "not found").into_response()
}

fn asset_response(path: &str, data: &[u8]) -> Response {
    let mime = mime_from_path(path);
    let body: Vec<u8> = if path == "index.html" {
        let mut s = String::from_utf8_lossy(data).to_string();
        s = s.replace("__VERSION__", version::APP_VERSION);
        s.into_bytes()
    } else {
        data.to_vec()
    };
    let mut resp = Response::new(Body::from(body));
    resp.headers_mut().insert(header::CONTENT_TYPE, HeaderValue::from_str(mime).unwrap_or(HeaderValue::from_static("application/octet-stream")));
    resp.headers_mut().insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    resp
}

fn mime_from_path(path: &str) -> &'static str {
    if path.ends_with(".html") { "text/html; charset=utf-8" }
    else if path.ends_with(".js") { "application/javascript; charset=utf-8" }
    else if path.ends_with(".css") { "text/css; charset=utf-8" }
    else if path.ends_with(".json") { "application/json; charset=utf-8" }
    else if path.ends_with(".svg") { "image/svg+xml" }
    else if path.ends_with(".png") { "image/png" }
    else if path.ends_with(".ico") { "image/x-icon" }
    else if path.ends_with(".woff2") { "font/woff2" }
    else if path.ends_with(".woff") { "font/woff" }
    else { "application/octet-stream" }
}
