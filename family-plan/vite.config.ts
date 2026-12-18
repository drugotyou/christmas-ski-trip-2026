import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'

/** Writes dist/sw.js with the list of every built file, so the phone can keep the whole app offline. */
function serviceWorker() {
  let out = 'dist'
  return {
    name: 'bozel-service-worker',
    apply: 'build' as const,
    configResolved(c: { build: { outDir: string } }) { out = c.build.outDir },
    closeBundle() {
      const dist = join(process.cwd(), out)
      const files: string[] = []
      const walk = (dir: string) => {
        for (const f of readdirSync(dir)) {
          const p = join(dir, f)
          if (statSync(p).isDirectory()) walk(p)
          else files.push('/' + relative(dist, p).split('\\').join('/'))
        }
      }
      try { walk(dist) } catch { return }
      const list = files.filter((f) => !['/sw.js', '/seed.enc', '/index.html'].includes(f) && !f.endsWith('.map')).sort()
      const hash = createHash('sha256')
      for (const f of ['/index.html', ...list]) hash.update(f).update(readFileSync(join(dist, f)))
      const src = readFileSync('src/sw.js', 'utf8')
        .replace('__PRECACHE__', JSON.stringify(['/', ...list]))
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
      writeFileSync(join(dist, 'sw.js'), src)
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorker()],
  build: { target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 900 },
  server: { port: 5173, strictPort: true, host: '127.0.0.1' },
  preview: { port: 4173, strictPort: true, host: '127.0.0.1' },
  test: { environment: 'jsdom', include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'], fileParallelism: false, setupFiles: ['tests/unit/setup.ts'] },
})
