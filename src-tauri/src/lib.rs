use tauri::Manager;

#[tauri::command]
fn open_ecosystem_app(app_id: String) -> Result<(), String> {
    if app_id.is_empty()
        || app_id.len() > 64
        || !app_id
            .chars()
            .all(|character| character.is_ascii_lowercase() || character.is_ascii_digit() || character == '-')
    {
        return Err("Invalid ecosystem app id.".to_string());
    }
    let scheme = format!("limon-{app_id}");
    let app_uri = format!("{scheme}://open");

    #[cfg(target_os = "windows")]
    {
        use std::process::Command;
        use winreg::{enums::HKEY_CURRENT_USER, RegKey};

        let registry_path = format!(r"Software\Classes\{scheme}\shell\open\command");
        let current_user = RegKey::predef(HKEY_CURRENT_USER);
        let key = current_user
            .open_subkey(registry_path)
            .map_err(|_| format!("The Limon app '{app_id}' is not installed or has not been started on this device yet."))?;
        let registration_value: String = key
            .get_value("")
            .map_err(|error| format!("Could not read the app link for '{app_id}': {error}"))?;
        let executable = registration_value
            .strip_prefix('"')
            .and_then(|value| value.split_once('"').map(|(path, _)| path))
            .ok_or_else(|| format!("The app link for '{app_id}' is invalid."))?;
        let executable_path = std::path::Path::new(executable);
        if !executable_path.is_file()
            || !executable_path
                .file_name()
                .and_then(std::ffi::OsStr::to_str)
                .is_some_and(|name| name.eq_ignore_ascii_case(&format!("limon-{app_id}.exe")))
        {
            return Err(format!("The Limon app '{app_id}' is no longer installed at its registered location."));
        }

        Command::new("explorer.exe")
            .arg(app_uri)
            .spawn()
            .map_err(|error| format!("Could not open Limon app '{app_id}': {error}"))?;

        Ok(())
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = app_uri;
        Err("Opening connected apps is currently supported on Windows only.".to_string())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let window = app.get_webview_window("main").ok_or_else(|| {
                std::io::Error::new(std::io::ErrorKind::NotFound, "main window was not created")
            })?;
            let icon = tauri::image::Image::from_bytes(include_bytes!("../icons/icon.png"))?;
            window.set_icon(icon)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![open_ecosystem_app])
        .run(tauri::generate_context!())
        .expect("error while running Limon Notes");
}
