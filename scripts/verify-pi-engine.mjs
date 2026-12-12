#!/usr/bin/env node
// Replay the real installer in a disposable workspace, without touching the user's build.
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import config from './pi-upstream.json' with { type: 'json' }

const root = join(import.meta.dirname, '..')
const scratch = mkdtempSync(join(tmpdir(), 'gsd-verify-pi-'))
const stage = join(scratch, 'stage')
const packages = Object.values(config.packageMap)
try {
  execFileSync(process.execPath, [join(root, 'scripts/sync-pi-engine.cjs'), '--dest', stage], { stdio: 'inherit' })
  mkdirSync(join(scratch, 'scripts'))
  for (const script of ['install-pi-engine-from-dest.cjs', 'apply-gsd-pi-package-json.cjs', 'normalize-pi-imports.cjs']) {
    copyFileSync(join(root, 'scripts', script), join(scratch, 'scripts', script))
  }
  for (const pkg of packages) {
    mkdirSync(join(scratch, pkg), { recursive: true })
    copyFileSync(join(root, pkg, 'package.json'), join(scratch, pkg, 'package.json'))
  }
  execFileSync(process.execPath, [join(scratch, 'scripts/install-pi-engine-from-dest.cjs'), '--dest', stage], { stdio: 'inherit' })
  for (const pkg of packages) {
    for (const part of ['src', 'test', 'catalog', 'schemas', 'install-lock', 'package.json']) {
      const local = join(root, pkg, part)
      const rebuilt = join(scratch, pkg, part)
      if (existsSync(local) || existsSync(rebuilt)) execFileSync('diff', ['-qr', local, rebuilt], { stdio: 'inherit' })
    }
  }
  console.log(`Pi ${config.pinnedRef} reproduced all ${packages.length} engine packages.`)
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
