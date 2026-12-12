/** Local Desktop packaging additions kept outside the upstream electron-builder factory. */
import { fileURLToPath } from 'node:url'

const DARWIN_TRAY_RESOURCES = [
  {
    from: fileURLToPath(new URL('../resources/tray-darwin.png', import.meta.url)),
    to: 'tray-darwin.png',
  },
  {
    from: fileURLToPath(new URL('../resources/tray-darwin@2x.png', import.meta.url)),
    to: 'tray-darwin@2x.png',
  },
]

/**
 * Add fork-owned resources after the upstream configuration factory has resolved a target.
 * @param {object} config - Upstream electron-builder configuration.
 * @param {NodeJS.ProcessEnv | undefined} env - Packaging environment.
 * @param {NodeJS.Platform | undefined} hostPlatform - Build-host platform.
 * @returns {object} Configuration with local resources for a macOS target.
 */
export function withLocalDesktopResources(config, env, hostPlatform) {
  const platform = env?.DSH_DESKTOP_TARGET_PLATFORM ?? hostPlatform ?? process.platform
  if (platform !== 'darwin') return config
  return {
    ...config,
    extraResources: [...(config.extraResources ?? []), ...DARWIN_TRAY_RESOURCES],
  }
}
