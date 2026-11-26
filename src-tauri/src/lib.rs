use tauri::Manager;

struct StorageStartupError(Option<String>);

#[tauri::command]
fn get_storage_warning(
    startup_error: tauri::State<'_, StorageStartupError>,
) -> Option<String> {
    startup_error.0.clone()
}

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
    let (context, storage_error) = prepare_storage_context();
    tauri::Builder::default()
        .manage(StorageStartupError(storage_error))
        .setup(|app| {
            let window = app.get_webview_window("main").ok_or_else(|| {
                std::io::Error::new(std::io::ErrorKind::NotFound, "main window was not created")
            })?;
            let icon = tauri::image::Image::from_bytes(include_bytes!("../icons/icon.png"))?;
            window.set_icon(icon)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            open_ecosystem_app,
            get_storage_warning
        ])
        .run(context)
        .expect("error while running Limon Notes");
}

fn prepare_storage_context() -> (tauri::Context<tauri::Wry>, Option<String>) {
    let mut context = tauri::generate_context!();

    #[cfg(target_os = "windows")]
    {
        match shared_storage_root() {
            Ok(Some(root)) => {
                let data_dir = root.join("Data").join("notes");
                match migrate_webview_data("tech.limon.digital.notes", &root, &data_dir) {
                    Ok(()) => {
                        context.config_mut().app.app_directories_override =
                            Some(tauri::utils::config::AppDirectoriesOverride::Root(data_dir));
                        return (context, None);
                    }
                    Err(error) => return (context, Some(error)),
                }
            }
            Ok(None) => {}
            Err(error) => return (context, Some(error)),
        }
    }

    (context, None)
}

#[cfg(target_os = "windows")]
fn shared_storage_root() -> Result<Option<std::path::PathBuf>, String> {
    use winreg::{enums::HKEY_CURRENT_USER, RegKey};

    let current_user = RegKey::predef(HKEY_CURRENT_USER);
    let key = match current_user
        .open_subkey(r"Software\Limon Digital Technologies\Ecosystem")
    {
        Ok(key) => key,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(format!("Could not read the Limon storage location: {error}")),
    };
    let root: String = key
        .get_value("RootPath")
        .map_err(|error| format!("Could not read the Limon storage location: {error}"))?;
    let root = std::path::PathBuf::from(root);
    if !root.is_absolute() {
        return Err("The configured Limon storage location is invalid.".to_string());
    }
    Ok(Some(root))
}

#[cfg(target_os = "windows")]
fn migrate_webview_data(
    identifier: &str,
    root: &std::path::Path,
    destination: &std::path::Path,
) -> Result<(), String> {
    use std::fs;

    let local_data = std::env::var_os("LOCALAPPDATA")
        .map(std::path::PathBuf::from)
        .ok_or_else(|| "Windows did not provide the local data directory.".to_string())?;
    let source = local_data.join(identifier);
    let marker = root.join("Data").join("notes.migration-complete");
    if marker.is_file() {
        return Ok(());
    }

    if destination.exists() {
        if source.exists() && fs::read_dir(destination)
            .map_err(|error| format!("Could not inspect Notes data: {error}"))?
            .next()
            .is_some()
        {
            return Err("Notes' shared data folder is not empty; migration was stopped.".to_string());
        }
        if source.exists() {
            fs::remove_dir(destination)
                .map_err(|error| format!("Could not prepare Notes data migration: {error}"))?;
        } else {
            fs::write(&marker, b"1")
                .map_err(|error| format!("Could not save Notes migration status: {error}"))?;
            return Ok(());
        }
    }

    if source.is_dir() {
        let staging = destination.with_extension("migrating");
        if staging.exists() {
            return Err("An incomplete Notes data migration was found; original data is intact.".to_string());
        }
        copy_directory(&source, &staging)
            .map_err(|error| format!("Could not copy Notes data: {error}"))?;
        fs::rename(&staging, destination)
            .map_err(|error| format!("Could not finish Notes data migration: {error}"))?;
    } else {
        fs::create_dir_all(destination)
            .map_err(|error| format!("Could not create Notes data folder: {error}"))?;
    }
    fs::write(&marker, b"1")
        .map_err(|error| format!("Could not save Notes migration status: {error}"))?;
    Ok(())
}

#[cfg(target_os = "windows")]
fn copy_directory(source: &std::path::Path, destination: &std::path::Path) -> std::io::Result<()> {
    use std::fs;

    fs::create_dir_all(destination)?;
    for entry in fs::read_dir(source)? {
        let entry = entry?;
        let source_path = entry.path();
        let destination_path = destination.join(entry.file_name());
        let file_type = entry.file_type()?;
        if file_type.is_symlink() {
            return Err(std::io::Error::new(
                std::io::ErrorKind::InvalidData,
                "WebView data contains a symbolic link.",
            ));
        }
        if file_type.is_dir() {
            copy_directory(&source_path, &destination_path)?;
        } else if file_type.is_file() {
            fs::copy(source_path, destination_path)?;
        }
    }
    Ok(())
}
