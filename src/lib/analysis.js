/**
 * Análises cruzadas do projeto: funções puras sobre `data` (codes, excerpts, transcripts).
 *
 * Unidade de análise = "citação" (um trecho selecionado; todas as linhas de `excerpts`
 * com o mesmo quoteId). Uma citação pode ter vários códigos.
 *
 * Geometria de uma citação:
 *  - texto: intervalo [start, end) em caracteres do corpo do documento;
 *  - PDF: retângulos normalizados (0–1) por página.
 */
import { descendantsOf } from './codes.js'

const GRID_X = 64
const GRID_Y = 90

/** Agrupa os trechos por citação. */
export function buildQuotes (data) {
  const map = new Map()
  for (const e of data.excerpts || []) {
    const id = e.quoteId || e.id
    let q = map.get(id)
    if (!q) {
      q = {
        id,
        transcriptId: e.transcriptId,
        text: e.text || '',
        thumb: e.thumb || null,
        page: e.page || null,
        start: null,
        end: null,
        pages: new Map(), // página → retângulos
        codeIds: new Set(),
        excerptIds: []
      }
      map.set(id, q)
    }
    q.codeIds.add(e.codeId)
    q.excerptIds.push(e.id)
    if (typeof e.start === 'number' && typeof e.end === 'number') {
      q.start = q.start == null ? e.start : Math.min(q.start, e.start)
      q.end = q.end == null ? e.end : Math.max(q.end, e.end)
    }
    if (e.page && Array.isArray(e.rects)) {
      const list = q.pages.get(e.page) || []
      for (const r of e.rects) if (!list.some((x) => sameRect(x, r))) list.push(r)
      q.pages.set(e.page, list)
      if (!q.page || e.page < q.page) q.page = e.page
    }
  }
  return [...map.values()]
}

function sameRect (a, b) {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h
}

function rectsOverlap (a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

/** Duas citações do mesmo documento se sobrepõem? (a própria citação conta como sobreposta) */
export function quotesOverlap (a, b) {
  if (a.id === b.id) return true
  if (a.transcriptId !== b.transcriptId) return false
  if (a.start != null && b.start != null) return a.start < b.end && b.start < a.end
  for (const [page, ra] of a.pages) {
    const rb = b.pages.get(page)
    if (!rb) continue
    for (const x of ra) for (const y of rb) if (rectsOverlap(x, y)) return true
  }
  return false
}

/** Conjunto de ids de código que "valem" para uma linha: o código e, se pedido, seus descendentes. */
export function codeScope (codes, codeId, withChildren) {
  return new Set(withChildren ? [codeId, ...descendantsOf(codes, codeId)] : [codeId])
}

function quotesWithCode (quotes, scope) {
  return quotes.filter((q) => { for (const c of q.codeIds) if (scope.has(c)) return true; return false })
}

/** Códigos por documento: nº de citações de cada código em cada documento. */
export function codesInDocuments (data, codeIds, docIds, { withChildren = true } = {}) {
  const quotes = buildQuotes(data)
  const cells = {}
  const totals = {}
  for (const cid of codeIds) {
    const scope = codeScope(data.codes, cid, withChildren)
    const mine = quotesWithCode(quotes, scope)
    cells[cid] = {}
    let total = 0
    for (const did of docIds) {
      const found = mine.filter((q) => q.transcriptId === did)
      cells[cid][did] = found.map((q) => q.id)
      total += found.length
    }
    totals[cid] = total
  }
  return { cells, totals }
}

/** União de intervalos [a, b) → total de caracteres. */
export function unionLength (intervals) {
  const sorted = intervals.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0])
  let total = 0
  let curA = null
  let curB = null
  for (const [a, b] of sorted) {
    if (curB == null || a > curB) {
      if (curB != null) total += curB - curA
      curA = a
      curB = b
    } else if (b > curB) curB = b
  }
  if (curB != null) total += curB - curA
  return total
}

/** Fração (0–1) de cada página coberta pela união dos retângulos, numa grade. */
function pageCoverage (rects) {
  const grid = new Uint8Array(GRID_X * GRID_Y)
  for (const r of rects) {
    const x0 = Math.max(0, Math.floor(r.x * GRID_X))
    const x1 = Math.min(GRID_X, Math.ceil((r.x + r.w) * GRID_X))
    const y0 = Math.max(0, Math.floor(r.y * GRID_Y))
    const y1 = Math.min(GRID_Y, Math.ceil((r.y + r.h) * GRID_Y))
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) grid[y * GRID_X + x] = 1
  }
  let n = 0
  for (let i = 0; i < grid.length; i++) n += grid[i]
  return n / grid.length
}

/**
 * Cobertura: fração do documento marcada com o código (sobreposições contam uma vez).
 * Texto → caracteres; PDF → área das páginas.
 */
export function codeCoverage (data, codeIds, docIds, { withChildren = true } = {}) {
  const quotes = buildQuotes(data)
  const docs = new Map((data.transcripts || []).map((t) => [t.id, t]))
  const out = {}
  for (const cid of codeIds) {
    const scope = codeScope(data.codes, cid, withChildren)
    const mine = quotesWithCode(quotes, scope)
    out[cid] = {}
    for (const did of docIds) {
      const t = docs.get(did)
      const here = mine.filter((q) => q.transcriptId === did)
      if (!t || !here.length) { out[cid][did] = 0; continue }
      if (t.rendererType === 'pdf' && t.pageCount) {
        const byPage = new Map()
        for (const q of here) {
          for (const [page, rects] of q.pages) byPage.set(page, [...(byPage.get(page) || []), ...rects])
        }
        let sum = 0
        for (const rects of byPage.values()) sum += pageCoverage(rects)
        out[cid][did] = sum / t.pageCount
      } else {
        const len = (t.body || '').length || 1
        const iv = here.filter((q) => q.start != null).map((q) => [q.start, q.end])
        out[cid][did] = Math.min(1, unionLength(iv) / len)
      }
    }
  }
  return out
}

/**
 * Coocorrência: célula (A, B) = nº de pares de citações (qa, qb) que se sobrepõem,
 * com qa tendo o código A e qb o código B. Uma citação com os dois códigos conta uma vez.
 * Na diagonal vai o nº de citações do código.
 */
export function cooccurrence (data, codeIds, { withChildren = true } = {}) {
  const quotes = buildQuotes(data)
  const scopes = new Map(codeIds.map((c) => [c, codeScope(data.codes, c, withChildren)]))
  const has = (q, scope) => { for (const c of q.codeIds) if (scope.has(c)) return true; return false }
  const byDoc = new Map()
  for (const q of quotes) byDoc.set(q.transcriptId, [...(byDoc.get(q.transcriptId) || []), q])

  const matrix = {}
  for (const a of codeIds) { matrix[a] = {}; for (const b of codeIds) matrix[a][b] = { n: 0, quoteIds: new Set() } }

  for (const list of byDoc.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i; j < list.length; j++) {
        const qa = list[i]
        const qb = list[j]
        if (!quotesOverlap(qa, qb)) continue
        for (const a of codeIds) {
          for (const b of codeIds) {
            if (a === b && qa !== qb) continue
            const sa = scopes.get(a)
            const sb = scopes.get(b)
            const ok = (has(qa, sa) && has(qb, sb)) || (qa !== qb && has(qb, sa) && has(qa, sb))
            if (!ok) continue
            const cell = matrix[a][b]
            cell.n++
            cell.quoteIds.add(qa.id)
            cell.quoteIds.add(qb.id)
          }
        }
      }
    }
  }
  // a diagonal mostra quantas citações o código tem
  for (const a of codeIds) {
    const own = quotes.filter((q) => has(q, scopes.get(a)))
    matrix[a][a] = { n: own.length, quoteIds: new Set(own.map((q) => q.id)) }
  }
  return matrix
}

/** Posição (0–1) de uma citação ao longo do documento, para a faixa "ordem dos códigos". */
export function quotePosition (quote, transcript) {
  if (!transcript) return null
  if (transcript.rendererType === 'pdf' && transcript.pageCount) {
    const page = quote.page || 1
    let y = 0
    const rects = quote.pages.get(page)
    if (rects?.length) y = Math.min(...rects.map((r) => r.y))
    return Math.min(1, ((page - 1) + y) / transcript.pageCount)
  }
  const len = (transcript.body || '').length || 1
  return quote.start != null ? Math.min(1, quote.start / len) : null
}

/** Para cada documento, os marcos (posição, código) em ordem. */
export function codeOrder (data, codeIds, docIds, { withChildren = true } = {}) {
  const quotes = buildQuotes(data)
  const docs = new Map((data.transcripts || []).map((t) => [t.id, t]))
  const out = {}
  for (const did of docIds) {
    const marks = []
    for (const cid of codeIds) {
      const scope = codeScope(data.codes, cid, withChildren)
      for (const q of quotes) {
        if (q.transcriptId !== did) continue
        let hit = false
        for (const c of q.codeIds) if (scope.has(c)) hit = true
        if (!hit) continue
        const pos = quotePosition(q, docs.get(did))
        if (pos != null) marks.push({ pos, codeId: cid, quoteId: q.id })
      }
    }
    out[did] = marks.sort((a, b) => a.pos - b.pos)
  }
  return out
}

/** Linhas CSV a partir de uma tabela (cabeçalho + linhas). */
export function toCsv (rows) {
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  return rows.map((r) => r.map(cell).join(',')).join('\r\n')
}

// ---------------------------------------------------------------------------
// Frequência de palavras

const STOP = new Set(('a o as os um uma uns umas de do da dos das em no na nos nas por para com sem sob sobre entre até ' +
  'e ou mas que se como mais menos muito muita muitos muitas já não nem também só então assim quando onde ' +
  'ao aos à às pelo pela pelos pelas num numa isso isto esse essa esses essas este esta estes estas aquele aquela ' +
  'eu tu ele ela nós vocês eles elas me te lhe nos lhes meu minha seu sua nosso nossa ' +
  'ser é são foi era eram será sido estar está estão estava estavam tem têm tinha ter há haver ' +
  'the of and to in a is that for it with as on by an be this are or at from').split(/\s+/))

export const normalizeWord = (w) => w.toLowerCase()

/**
 * Conta palavras nos documentos (ou só nos trechos codificados).
 * Devolve [{ word, count, docs }] em ordem decrescente de ocorrências.
 */
export function wordFrequencies (data, docIds, { onlyCoded = false, minLength = 3, limit = 60, stopwords = true } = {}) {
  const ids = new Set(docIds)
  const counts = new Map()
  const addText = (text, docId) => {
    const words = text.toLowerCase().match(/[\p{L}][\p{L}'’-]*/gu) || []
    for (const w of words) {
      if (w.length < minLength) continue
      if (stopwords && STOP.has(w)) continue
      let e = counts.get(w)
      if (!e) { e = { word: w, count: 0, docSet: new Set() }; counts.set(w, e) }
      e.count++
      e.docSet.add(docId)
    }
  }
  if (onlyCoded) {
    for (const q of buildQuotes(data)) if (ids.has(q.transcriptId) && q.text) addText(q.text, q.transcriptId)
  } else {
    for (const t of data.transcripts) if (ids.has(t.id) && t.body) addText(t.body, t.id)
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word))
    .slice(0, limit)
    .map((e) => ({ word: e.word, count: e.count, docs: e.docSet.size }))
}

/** Frequência por código: citações, documentos em que aparece e cobertura média. */
export function codeFrequencies (data, codeIds, docIds, { withChildren = true } = {}) {
  const cells = codesInDocuments(data, codeIds, docIds, { withChildren })
  const cover = codeCoverage(data, codeIds, docIds, { withChildren })
  const out = {}
  for (const c of codeIds) {
    const quoteIds = [...new Set(docIds.flatMap((d) => cells.cells[c][d]))]
    const inDocs = docIds.filter((d) => cells.cells[c][d].length > 0).length
    const avg = docIds.length ? docIds.reduce((a, d) => a + cover[c][d], 0) / docIds.length : 0
    out[c] = { quotes: cells.totals[c] || 0, docs: inDocs, coverage: avg, quoteIds }
  }
  return out
}
