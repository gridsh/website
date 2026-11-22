#!/usr/bin/env node
// Checks that the site says only what is true of a Grid checkout (CMD-14).
//
//   node scripts/check-grid.mjs <path to a checkout of ongrid-arch/grid>
//
// 1. Every link into the Grid repository and every Grid path named in the page's text
//    exists in the checkout.
// 2. The status and licence lines match it: the licence, the number of packages, the
//    export formats, and "nothing is published" only while every package is private.
// 3. No sentence says a plan is correct, complies or is approved, and every part of the
//    page that mentions checks carries the label.
//
// It uses Node's own modules only, so the site keeps no build step. It exits 1 and lists
// every failure when one check fails.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const LABEL = 'General guidance, not your local rules'
const REPO = 'https://github.com/ongrid-arch/grid'
const PAGES = ['index.html']

// Files the person or their agent writes, named on the page; they are not in the repository.
const WRITTEN_BY_THE_PERSON = new Set(['plan.json'])

// Repository pages that are not files: the front page, its readme anchor and the issues.
const REPO_PAGES = new Set(['', '#readme', '/issues'])

const FORBIDDEN = [
  /\bcomplies\b/i,
  /\bcompliant\b/i,
  /\bcompliance\b/i,
  /\bapproved\b/i,
  /\bcertified\b/i,
  /\b(?:is|are) correct\b/i,
  /\bcorrect plans?\b/i,
  /\b(?:drawn|drawing it|draws it) right\b/i,
]

const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']

const gridArg = process.argv[2]
if (!gridArg) {
  console.error('usage: node scripts/check-grid.mjs <path to a checkout of ongrid-arch/grid>')
  process.exit(2)
}
const grid = resolve(gridArg)
if (!existsSync(join(grid, 'AGENTS.md')) || !existsSync(join(grid, 'packages'))) {
  console.error(`not a Grid checkout: ${gridArg}`)
  process.exit(2)
}

const site = resolve(new URL('..', import.meta.url).pathname)
const failures = []
const fail = (page, what) => failures.push(`${page}: ${what}`)

const decode = (text) =>
  text
    .replace(/&nbsp;/g, ' ')
    .replace(/&ldquo;|&rdquo;|&quot;/g, '"')
    .replace(/&lsquo;|&rsquo;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')

// The text a reader sees, or a search engine shows: tags dropped, the title and the
// description kept, scripts and styles left out.
function visibleText(html) {
  const metas = [...html.matchAll(/<meta[^>]+content="([^"]*)"/g)].map((m) => m[1])
  const body = html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/g, ' ')
    .replace(/<[^>]+>/g, '')
  return decode([...metas, body].join('\n')).replace(/[ \t]+/g, ' ')
}

// The parts of the page the label rule looks at: the head, each section and the footer.
function parts(html) {
  const out = []
  const head = html.match(/<head>[\s\S]*?<\/head>/)
  if (head) out.push(['the head', head[0]])
  for (const m of html.matchAll(/<section[^>]*>[\s\S]*?<\/section>/g)) {
    const title = m[0].match(/<h2>([\s\S]*?)<\/h2>/)
    out.push([`the section "${title ? title[1].trim() : '?'}"`, m[0]])
  }
  const foot = html.match(/<footer[\s\S]*?<\/footer>/)
  if (foot) out.push(['the footer', foot[0]])
  return out
}

const exists = (path) => existsSync(join(grid, path))

for (const page of PAGES) {
  const html = readFileSync(join(site, page), 'utf8')
  const text = visibleText(html)

  // 1. Links into the repository.
  const named = new Set()
  for (const m of html.matchAll(/href="(https:\/\/github\.com\/ongrid-arch\/grid[^"]*)"/g)) {
    const rest = m[1].slice(REPO.length)
    if (REPO_PAGES.has(rest)) continue
    const file = rest.match(/^\/(?:blob|tree)\/main\/([^#?]+)$/)
    if (!file) {
      fail(page, `a link the check does not know how to resolve: ${m[1]}`)
      continue
    }
    named.add(decodeURIComponent(file[1]))
  }

  // 1. Grid paths in the text: a token under one of the checkout's top-level folders, or
  // a file name with an extension.
  const top = new Set(readdirSync(grid).filter((n) => !n.startsWith('.') && n !== 'node_modules'))
  for (const m of text.matchAll(/(?<![\w./-])([\w-]+(?:\/[\w.-]+)*(?:\.(?:md|ts|tsx|mjs|js|json))?)(?![\w/-])/g)) {
    const token = m[1].replace(/\.$/, '')
    const first = token.split('/')[0]
    const isPath = (token.includes('/') && top.has(first) && statSync(join(grid, first)).isDirectory()) ||
      /\.(?:md|ts|tsx|mjs|js|json)$/.test(token)
    if (!isPath || WRITTEN_BY_THE_PERSON.has(token)) continue
    named.add(token)
  }
  for (const path of [...named].sort()) {
    if (!exists(path)) fail(page, `names ${path}, which is not in the Grid checkout`)
  }

  // 2. The licence.
  const rootPackage = JSON.parse(readFileSync(join(grid, 'package.json'), 'utf8'))
  if (!exists('LICENSE')) fail(page, 'Grid has no LICENSE file')
  if (!text.includes(rootPackage.license)) {
    fail(page, `does not name Grid's licence, ${rootPackage.license}`)
  }
  if (/licen[cs]e has not been chosen|LICENSE-PENDING/i.test(html)) {
    fail(page, 'still says the licence is pending')
  }

  // 2. The packages.
  const packages = readdirSync(join(grid, 'packages')).filter((n) =>
    existsSync(join(grid, 'packages', n, 'package.json')),
  )
  const count = text.match(/\b(\w+) packages\b/)
  if (count && NUMBERS.indexOf(count[1].toLowerCase()) !== packages.length) {
    fail(page, `says ${count[1]} packages; Grid has ${packages.length}`)
  }
  for (const name of packages) {
    if (!html.includes(`/tree/main/packages/${name}"`)) fail(page, `does not link packages/${name}`)
  }

  // 2. The export formats, from the export command's row in docs/commands.md.
  const commands = readFileSync(join(grid, 'docs/commands.md'), 'utf8')
  const row = commands.match(/grid export[^|`]*--format ([a-z|\\]+)/)
  if (!row) {
    fail(page, 'could not read the export formats from docs/commands.md')
  } else {
    const formats = row[1].split(/\\?\|/).filter(Boolean)
    const words = text.match(/\b(\w+) (?:export )?formats\b/g) ?? []
    for (const w of words) {
      const n = w.split(' ')[0].toLowerCase()
      const said = /^\d+$/.test(n) ? Number(n) : NUMBERS.indexOf(n)
      if (said !== -1 && said !== formats.length) fail(page, `says "${w}"; grid export writes ${formats.length}`)
    }
    for (const f of formats) {
      if (!text.includes(`${f.toUpperCase()} ·`)) fail(page, `does not list the ${f.toUpperCase()} export`)
    }
  }

  // 2. Publishing: the page may say nothing is published only while every package is private.
  const manifests = [join(grid, 'package.json'), ...packages.map((n) => join(grid, 'packages', n, 'package.json'))]
  const published = manifests.filter((f) => JSON.parse(readFileSync(f, 'utf8')).private !== true)
  if (/nothing is published|no release/i.test(text) && published.length > 0) {
    fail(page, `says nothing is published, but ${published.length} package(s) are no longer private`)
  }
  if (!/nothing is published|no release/i.test(text) && published.length === 0) {
    fail(page, 'does not say that nothing is published yet')
  }

  // 3. No sentence says a plan is correct, complies or is approved.
  for (const re of FORBIDDEN) {
    const hit = text.match(re)
    if (hit) fail(page, `says "${hit[0]}"`)
  }

  // 3. The label wherever checks are mentioned.
  for (const [where, chunk] of parts(html)) {
    const words = visibleText(chunk)
    if (/\bcheck(?:s|ed|ing)?\b/i.test(words) && !words.includes(LABEL)) {
      fail(page, `${where} mentions checks without the label "${LABEL}"`)
    }
  }

  console.log(`${page}: ${named.size} Grid paths and links checked against ${gridArg}`)
  for (const path of [...named].sort()) console.log(`  ${exists(path) ? 'ok     ' : 'MISSING'} ${path}`)
}

if (failures.length > 0) {
  console.error(`\n${failures.length} failure(s):`)
  for (const f of failures) console.error(`  ${f}`)
  process.exit(1)
}
console.log('\nThe site matches the Grid checkout.')
