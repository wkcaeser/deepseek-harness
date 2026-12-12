/** Ordinary release entry; qualification imports the environment-independent factory. */
import { createElectronBuilderConfig as createUpstreamConfig } from './scripts/electron-builder-config.mjs'
import { withLocalDesktopResources } from './scripts/local-desktop-resources.mjs'

/**
 * Add fork-owned Desktop resources after resolving the upstream configuration.
 * @param {...Parameters<typeof createUpstreamConfig>} args - Upstream factory arguments.
 * @returns {ReturnType<typeof createUpstreamConfig>} Resolved configuration.
 */
export function createElectronBuilderConfig(...args) {
  return withLocalDesktopResources(createUpstreamConfig(...args), args[0], args[1])
}

export default createElectronBuilderConfig()
