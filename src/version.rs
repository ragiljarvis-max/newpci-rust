pub const APP_VERSION: &str = "0.1.0";
pub const BUILD_STAMP: &str = "dev";
pub const APP_NAME: &str = "newpci-rust";
pub const DEFAULT_PORT: u16 = 40211;
pub const PORT_MIN: u16 = 10000;
pub const PORT_MAX: u16 = 65535;

pub fn app_version_string() -> String {
    format!("NEWPCI-rust v{}", APP_VERSION)
}
