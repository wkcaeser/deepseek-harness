/** Startup policy for optional Electron shell preferences, independent of the Host. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DESKTOP_SETTINGS_VERSION, DesktopSettingsFile, type DesktopUpdatePreferences } from './settings-file.ts'

/** Launch behaviour of the shell itself: login-item registration and whether that launch raises a window. */
export interface DesktopStartupSettings {
  /** Register the shell with the operating system's login items. */
  readonly launchAtLogin: boolean
  /** Start a login-item launch without showing a window; the tray stays as the way back. */
  readonly startSilently: boolean
}

/** Resolved shell preferences; absent fields use the defaults without rewriting existing files. */
export interface DesktopSettings {
  readonly updates: Pick<DesktopUpdatePreferences, 'allowTestAuthPopupWindow'>
  readonly startup: DesktopStartupSettings
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Resolve startup fields independently so an invalid popup or channel setting cannot disable them. */
function readDesktopStartupSettings(document: unknown, path: string): DesktopStartupSettings {
  const defaults: DesktopStartupSettings = { launchAtLogin: false, startSilently: false }
  if (!record(document) || document.startup === undefined) return defaults
  if (!record(document.startup)) {
    warnDesktopSettings(path, new Error('startup must be an object'))
    return defaults
  }
  const launchAtLogin = document.startup.launchAtLogin
  const startSilently = document.startup.startSilently
  if (launchAtLogin !== undefined && typeof launchAtLogin !== 'boolean') {
    warnDesktopSettings(path, new Error('startup.launchAtLogin must be true or false'))
    return defaults
  }
  if (startSilently !== undefined && typeof startSilently !== 'boolean') {
    warnDesktopSettings(path, new Error('startup.startSilently must be true or false'))
    return defaults
  }
  return { launchAtLogin: launchAtLogin ?? false, startSilently: startSilently ?? false }
}

function warnDesktopSettings(path: string, error: Error): void {
  try {
    console.warn(`desktop settings: ${path}: using defaults because settings could not be loaded`, error)
  } catch (_logError) {
    // Optional shell settings must not become fatal because diagnostic output is unavailable.
  }
}

/**
 * Initialize the shared document explicitly at startup, then resolve popup and startup preferences.
 * @param userData - Electron userData, independent of DSH_HOME.
 * @returns Validated shell preferences, using defaults with a diagnostic on failure; changes require restart.
 */
export async function readDesktopSettings(userData: string): Promise<DesktopSettings> {
  const file = new DesktopSettingsFile(userData)
  const result = await file.initialize()
  const startup = readDesktopStartupSettings(result.kind === 'ready' ? result.document : undefined, file.path)
  const preference = result.kind === 'ready' ? result.fields.allowTestAuthPopupWindow : undefined
  if (preference?.kind === 'valid') {
    return { updates: { allowTestAuthPopupWindow: preference.value }, startup }
  }
  const error = result.kind === 'error' ? result.error : preference?.kind === 'invalid' ? preference.error : undefined
  if (error) warnDesktopSettings(file.path, error)
  return { updates: { allowTestAuthPopupWindow: false }, startup }
}

/**
 * Persist the startup preferences, leaving every other field of the user's document untouched.
 * @param userData - Electron's userData directory, independent of DSH_HOME.
 * @param startup - Launch behaviour to store.
 */
export function writeDesktopStartupSettings(userData: string, startup: DesktopStartupSettings): void {
  const directory = join(userData, 'desktop')
  const path = join(directory, 'settings.json')
  const document: Record<string, unknown> = {}
  try {
    const value: unknown = JSON.parse(readFileSync(path, 'utf8'))
    if (record(value)) Object.assign(document, value)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  // Unknown keys survive: the document belongs to the user and may hold fields this build ignores.
  if (document.version === undefined) document.version = DESKTOP_SETTINGS_VERSION
  document.startup = { ...(record(document.startup) ? document.startup : {}), ...startup }
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  writeFileSync(path, `${JSON.stringify(document, null, 2)}\n`, { mode: 0o600 })
}
