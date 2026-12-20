import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { deriveTheme, pickThemeColors } from './theme'

// Guards the one-error-colour rule: every validation or failure surface paints
// with the fixed --c-error-* palette, and no screen falls back to the tenant's
// themeable brand colour or to a Tailwind red of its own.

function sources(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) sources(path, out)
    else if (/\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path)) out.push(path)
  }
  return out
}

const files = sources('src').map((path) => ({ path, text: readFileSync(path, 'utf8') }))
const css = readFileSync('src/index.css', 'utf8')

describe('one error colour', () => {
  it('defines the fixed error palette outside the themeable brand scale', () => {
    for (const shade of ['50', '100', '200', '300', '600', '700']) {
      expect(css).toContain(`--c-error-${shade}:`)
    }
  })

  it('never lets the tenant theme rewrite the error palette', () => {
    const colors = pickThemeColors({ primary: '#1F7A3D', secondary: '#14251A', accent: '#D9B45A' })
    expect(colors).not.toBeNull()
    const vars = deriveTheme(colors!)
    expect(Object.keys(vars).some((key) => key.startsWith('--c-error'))).toBe(false)
    // A green brand stays green for the brand scale; errors stay red regardless
    expect(vars['--c-brand-600']).toBe('31 122 61')
  })

  it('has no Tailwind red left anywhere: red is the error token now', () => {
    const offenders = files
      .filter(({ text }) => /\bred-(50|100|200|300|400|500|600|700|800|900)\b/.test(text))
      .map(({ path }) => path)
    expect(offenders).toEqual([])
  })

  it('paints every alert surface with the error palette, not the brand colour', () => {
    const offenders = files.flatMap(({ path, text }) =>
      text
        .split('\n')
        .filter((line) => line.includes('role="alert"'))
        .filter((line) => /brand-(50|100|200|300|400|500|600|700)|red-/.test(line))
        .map((line) => `${path}: ${line.trim().slice(0, 120)}`),
    )
    expect(offenders).toEqual([])
  })

  it('keeps warnings gold and successes mint', () => {
    const gold = files.filter(({ text }) => text.includes('bg-gold-50 text-gold-800'))
    expect(gold.length).toBeGreaterThan(0)
    const mint = files.filter(({ text }) => text.includes('bg-mint-100'))
    expect(mint.length).toBeGreaterThan(0)
  })
})
