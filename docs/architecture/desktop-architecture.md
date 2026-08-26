# Desktop Architecture

Electron (`electron-main.cjs`) and Tauri (`src-tauri/`) share the React UI but are separate distribution targets. They call the versioned REST API and use the same JWT/refresh protocol; refresh material is stored in the OS credential store, not localStorage. CI produces signed Windows artifacts, staged channels, health/version checks, and rollback to the previous signed bundle. Updates are opt-in/staged with minimum supported API version enforcement. Firebase is not removed in A3 and no desktop build is changed.
