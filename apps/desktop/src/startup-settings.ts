/** Persistence for optional Electron shell startup preferences, independent of Host and update settings. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** Current generation of the dedicated startup preference file. */
export const DESKTOP_STARTUP_SETTINGS_VERSION = '1' as const

/** Launch behaviour of the shell itself: login-item registration and whether that launch raises a window. */
export interface DesktopStartupSettings {
  /** Register the shell with the operating system's login items. */
  readonly launchAtLogin: boolean
  /** Start a login-item launch without showing a window; the tray stays as the way back. */
  readonly startSilently: boolean
}

const DEFAULTS: DesktopStartupSettings = { launchAtLogin: false, startSilently: false }

type StartupRead =
  | { readonly kind: 'missing' }
  | { readonly kind: 'valid'; readonly settings: DesktopStartupSettings }
  | { readonly kind: 'invalid' }

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function warn(path: string, error: Error): void {
  try {
    console.warn(`desktop startup settings: ${path}: using defaults because settings could not be loaded`, error)
  } catch (_logError) {
    // Optional startup settings must not become fatal because diagnostic output is unavailable.
  }
}

function asError(value: unknown): Error {
  return value instanceof Error ? value : new Error(String(value))
}

function resolve(value: Record<string, unknown>, path: string): DesktopStartupSettings | undefined {
  const launchAtLogin = value.launchAtLogin
  const startSilently = value.startSilently
  if (launchAtLogin !== undefined && typeof launchAtLogin !== 'boolean') {
    warn(path, new Error('launchAtLogin must be true or false'))
    return undefined
  }
  if (startSilently !== undefined && typeof startSilently !== 'boolean') {
    warn(path, new Error('startSilently must be true or false'))
    return undefined
  }
  return { launchAtLogin: launchAtLogin ?? false, startSilently: startSilently ?? false }
}

function readDedicated(path: string): StartupRead {
  let raw: string
  try {
    raw = readFileSync(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { kind: 'missing' }
    warn(path, asError(error))
    return { kind: 'invalid' }
  }
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch (error) {
    warn(path, asError(error))
    return { kind: 'invalid' }
  }
  if (!record(value) || (value.version !== undefined && value.version !== DESKTOP_STARTUP_SETTINGS_VERSION)) {
    warn(path, new Error(`expected version ${DESKTOP_STARTUP_SETTINGS_VERSION} or an unversioned document`))
    return { kind: 'invalid' }
  }
  const settings = resolve(value, path)
  return settings === undefined ? { kind: 'invalid' } : { kind: 'valid', settings }
}

function readLegacy(path: string): DesktopStartupSettings | undefined {
  let value: unknown
  try {
    value = JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') warn(path, asError(error))
    return undefined
  }
  if (!record(value) || value.startup === undefined) return undefined
  if (!record(value.startup)) {
    warn(path, new Error('startup must be an object'))
    return undefined
  }
  return resolve(value.startup, path)
}

function startupSettingsPath(userData: string): string {
  return join(userData, 'desktop', 'startup.json')
}

/**
 * Read startup preferences, falling back to the legacy startup section while users migrate.
 * @param userData - Electron userData, independent of DSH_HOME.
 * @returns Valid startup preferences, or the false defaults with a diagnostic on failure.
 */
export function readDesktopStartupSettings(userData: string): DesktopStartupSettings {
  const path = startupSettingsPath(userData)
  const dedicated = readDedicated(path)
  if (dedicated.kind === 'valid') return dedicated.settings
  if (dedicated.kind === 'invalid') return DEFAULTS
  return readLegacy(join(userData, 'desktop', 'settings.json')) ?? DEFAULTS
}

/**
 * Persist startup preferences in their dedicated document without touching update settings.
 * @param userData - Electron userData, independent of DSH_HOME.
 * @param startup - Launch behaviour to store.
 */
export function writeDesktopStartupSettings(userData: string, startup: DesktopStartupSettings): void {
  const path = startupSettingsPath(userData)
  mkdirSync(join(userData, 'desktop'), { recursive: true, mode: 0o700 })
  const document = { version: DESKTOP_STARTUP_SETTINGS_VERSION, ...startup }
  writeFileSync(path, `${JSON.stringify(document, null, 2)}\n`, { mode: 0o600 })
}
