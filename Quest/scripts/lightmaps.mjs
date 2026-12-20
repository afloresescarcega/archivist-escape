// Converts the baked VaultN.uvmap files (LZFSE, written by Scripts/Bake.swift)
// into gzip streams the browser can open with DecompressionStream.
// Run on a Mac after rebaking: npm run lightmaps
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const resources = new URL('../../Game/Resources/', import.meta.url).pathname
const output = new URL('../lightmaps/', import.meta.url).pathname
const scratch = mkdtempSync(join(tmpdir(), 'last-index-'))
for (let i = 0; i < 5; i++) {
  const raw = join(scratch, `Vault${i}.bin`)
  execFileSync('/usr/bin/compression_tool', ['-decode', '-a', 'lzfse', '-i', join(resources, `Vault${i}.uvmap`), '-o', raw])
  const packed = gzipSync(readFileSync(raw), { level: 9 })
  writeFileSync(join(output, `Vault${i}.uvz`), packed)
  console.log(`Vault${i}.uvz  ${packed.length} bytes`)
}
