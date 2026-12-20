// Content checks: trading guidance, measures, calendar, FAQ, glossary and crop artwork.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { crops, cropArt } from '../shared.js'
import { units, guides, harvestMonths, safety, faq, glossary, gettingStarted } from '../src/content.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const keys = Object.keys(crops)
const lists = ['grading','storage','packaging','transport','buyersLookFor']
const filled = s => typeof s === 'string' && s.trim().length > 0

test('every crop has trade measures with positive approximate weights', () => {
  assert.equal(keys.length, 18)
  for (const crop of keys) {
    const list = units[crop]
    assert.ok(Array.isArray(list) && list.length >= 1, crop+': no units')
    const names = new Set()
    for (const u of list) {
      // A sensible name: short, trimmed, starts with a capital or a figure, and says nothing about precision.
      assert.ok(filled(u.name) && u.name === u.name.trim() && u.name.length <= 40 && /^[A-Z0-9]/.test(u.name) && !/exact/i.test(u.name), crop+': odd unit name '+u.name)
      assert.ok(typeof u.kg === 'number' && Number.isFinite(u.kg) && u.kg > 0 && u.kg <= 5000, crop+': bad kg for '+u.name)
      assert.ok(!names.has(u.name.toLowerCase()), crop+': duplicate unit '+u.name)
      names.add(u.name.toLowerCase())
    }
  }
  assert.deepEqual(Object.keys(units).sort(), [...keys].sort(), 'units has keys that are not crops')
})

test('every crop has a complete guide', () => {
  for (const crop of keys) {
    const g = guides[crop]
    assert.ok(g, crop+': no guide')
    assert.ok(filled(g.summary) && filled(g.season), crop+': summary/season missing')
    for (const k of lists) {
      assert.ok(Array.isArray(g[k]) && g[k].length >= 2, crop+': '+k+' too short')
      for (const line of g[k]) assert.ok(filled(line) && /[.!?]$/.test(line.trim()), crop+': '+k+' line should be a sentence: '+line)
    }
  }
  assert.deepEqual(Object.keys(guides).sort(), [...keys].sort())
})

test('harvest months are whole months 1-12 without repeats', () => {
  for (const crop of keys) {
    const months = harvestMonths[crop]
    assert.ok(Array.isArray(months) && months.length >= 1, crop+': no months')
    for (const m of months) assert.ok(Number.isInteger(m) && m >= 1 && m <= 12, crop+': bad month '+m)
    assert.equal(new Set(months).size, months.length, crop+': repeated month')
  }
})

test('every crop image exists under public/', () => {
  for (const crop of keys) {
    const file = root+'public'+cropArt(crop)
    assert.ok(existsSync(file), crop+': missing '+cropArt(crop))
  }
})

test('illustrated SVG tiles are small, self-contained and script-free', () => {
  const svgs = keys.map(cropArt).filter(p => p.endsWith('.svg'))
  assert.equal(svgs.length, 9)
  for (const path of svgs) {
    const file = root+'public'+path
    const text = readFileSync(file, 'utf8')
    assert.ok(statSync(file).size < 25*1024, path+' is too large')
    assert.match(text, /^<svg[^>]*viewBox="0 0 506 335"/, path+' needs the 506x335 viewBox')
    assert.doesNotMatch(text, /<script|\bon[a-z]+\s*=|javascript:/i, path+' contains script')
    assert.doesNotMatch(text, /(href|src)\s*=\s*["'](?!#)|url\(\s*['"]?(?!#)|@import|<foreignObject|<image/i, path+' references something external')
    assert.doesNotMatch(text, /<text\b/i, path+' contains text')
  }
})

test('FAQ, glossary, safety and getting started are filled in', () => {
  assert.ok(faq.length >= 14)
  const ids = new Set()
  for (const f of faq) {
    assert.ok(filled(f.q) && f.q.trim().endsWith('?'), 'question: '+f.q)
    assert.ok(filled(f.a) && f.a.length > 40, 'answer too short: '+f.q)
    assert.ok(filled(f.id) && /^[a-z0-9-]+$/.test(f.id) && !ids.has(f.id), 'faq id: '+f.id)
    ids.add(f.id)
  }
  assert.ok(glossary.length >= 15)
  const terms = glossary.map(g => g.term)
  assert.deepEqual(terms, [...terms].sort((a,b)=>a.localeCompare(b,'en',{sensitivity:'base'})), 'glossary is not alphabetical')
  assert.equal(new Set(terms.map(t=>t.toLowerCase())).size, terms.length, 'glossary has duplicate terms')
  for (const g of glossary) assert.ok(filled(g.term) && filled(g.def) && g.def.length > 20, 'glossary: '+g.term)
  for (const k of ['buyers','sellers','both','farmlink']) assert.ok(safety[k].length >= 3 && safety[k].every(filled), 'safety.'+k)
  assert.ok(filled(safety.intro))
  for (const k of ['sellers','buyers']) assert.ok(gettingStarted[k].length >= 3 && gettingStarted[k].every(s=>filled(s.title)&&filled(s.text)))
})

test('no placeholder text is left in the content or the pages', () => {
  for (const file of ['src/content.js','src/learn.jsx','src/prices.jsx','src/pages.css']) {
    const text = readFileSync(root+file, 'utf8')
    assert.doesNotMatch(text, /\bTODO\b|\bFIXME\b|lorem|ipsum|\bSTUB\b|coming soon/i, file+' has placeholder text')
  }
})
