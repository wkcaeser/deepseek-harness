import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import { readDesktopStartupSettings, writeDesktopStartupSettings } from '../src/startup-settings.ts'

beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}) })
afterEach(() => { vi.restoreAllMocks() })

function fixture() {
  const userData = mkdtempSync(join(tmpdir(), 'dsh-desktop-startup-settings-'))
  onTestFinished(() => { rmSync(userData, { recursive: true, force: true }) })
  const directory = join(userData, 'desktop')
  mkdirSync(directory)
  return { userData, directory, startup: join(directory, 'startup.json'), settings: join(directory, 'settings.json') }
}

it('defaults startup preferences when neither new nor legacy files exist', () => {
  const { userData } = fixture()
  expect(readDesktopStartupSettings(userData)).toEqual({ launchAtLogin: false, startSilently: false })
})

it('migrates the startup section from legacy shared settings on read', () => {
  const { userData, settings } = fixture()
  writeFileSync(settings, '{"version":"1","updates":{"allowTestAuthPopupWindow":true},'
    + '"startup":{"launchAtLogin":true,"startSilently":true}}')
  expect(readDesktopStartupSettings(userData)).toEqual({ launchAtLogin: true, startSilently: true })
})

it('prefers the dedicated file and does not combine fields from the legacy document', () => {
  const { userData, startup, settings } = fixture()
  writeFileSync(settings, '{"startup":{"launchAtLogin":true,"startSilently":true}}')
  writeFileSync(startup, '{"version":"1","launchAtLogin":false,"startSilently":true}')
  expect(readDesktopStartupSettings(userData)).toEqual({ launchAtLogin: false, startSilently: true })
})

it.each([
  '{',
  '[]',
  '{"version":"2"}',
  '{"launchAtLogin":"false"}',
  '{"startSilently":1}',
])('uses defaults instead of falling back to legacy data when the dedicated file is invalid: %s', (raw) => {
  const { userData, startup, settings } = fixture()
  writeFileSync(settings, '{"startup":{"launchAtLogin":true,"startSilently":true}}')
  writeFileSync(startup, raw)
  expect(readDesktopStartupSettings(userData)).toEqual({ launchAtLogin: false, startSilently: false })
  expect(console.warn).toHaveBeenCalledWith(expect.stringContaining(startup), expect.any(Error))
})

it('writes only the dedicated startup document and leaves update settings untouched', () => {
  const { userData, startup, settings } = fixture()
  const legacy = '{"version":"1","updates":{"allowTestAuthPopupWindow":true}}\n'
  writeFileSync(settings, legacy)
  writeDesktopStartupSettings(userData, { launchAtLogin: true, startSilently: false })
  expect(JSON.parse(readFileSync(startup, 'utf8')))
    .toEqual({ version: '1', launchAtLogin: true, startSilently: false })
  expect(readFileSync(settings, 'utf8')).toBe(legacy)
})

it('creates the dedicated document without creating the upstream update settings file', () => {
  const { userData, directory, startup, settings } = fixture()
  rmSync(directory, { recursive: true })
  writeDesktopStartupSettings(userData, { launchAtLogin: true, startSilently: true })
  expect(JSON.parse(readFileSync(startup, 'utf8')))
    .toEqual({ version: '1', launchAtLogin: true, startSilently: true })
  expect(existsSync(settings)).toBe(false)
})
