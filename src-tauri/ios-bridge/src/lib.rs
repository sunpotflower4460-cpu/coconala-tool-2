#![cfg(target_os = "ios")]

use tauri::{
    plugin::{Builder, PluginHandle, TauriPlugin},
    Manager, Runtime,
};

tauri::ios_plugin_binding!(init_plugin_mitsumori_ios);

pub struct IosBridge<R: Runtime>(pub PluginHandle<R>);

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("mitsumori-ios")
        .setup(|app, api| {
            app.manage(IosBridge(
                api.register_ios_plugin(init_plugin_mitsumori_ios)?,
            ));
            Ok(())
        })
        .build()
}
