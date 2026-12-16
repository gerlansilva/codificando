import { describe, it, expect } from 'vitest'
import { buildQuotes, codesInDocuments, codeCoverage, cooccurrence, codeOrder, unionLength, toCsv } from '../analysis.js'

const codes = [
  { id: 'A', name: 'A', parentId: null },
  { id: 'A1', name: 'A1', parentId: 'A' },
  { id: 'B', name: 'B', parentId: null },
  { id: 'C', name: 'C', parentId: null }
]
const transcripts = [
  { id: 't1', body: 'x'.repeat(100), rendererType: 'text' },
  { id: 'p1', body: 'pdf', rendererType: 'pdf', pageCount: 2 }
]
// q1: A e B no mesmo trecho; q2: A1 sobreposto a q1; q3: C longe
const excerpts = [
  { id: 'e1', quoteId: 'q1', transcriptId: 't1', codeId: 'A', start: 0, end: 20, text: 'q1' },
  { id: 'e2', quoteId: 'q1', transcriptId: 't1', codeId: 'B', start: 0, end: 20, text: 'q1' },
  { id: 'e3', quoteId: 'q2', transcriptId: 't1', codeId: 'A1', start: 10, end: 30, text: 'q2' },
  { id: 'e4', quoteId: 'q3', transcriptId: 't1', codeId: 'C', start: 60, end: 80, text: 'q3' },
  { id: 'e5', quoteId: 'q4', transcriptId: 'p1', codeId: 'A', page: 1, rects: [{ x: 0, y: 0, w: 1, h: 0.5 }], text: 'q4' },
  { id: 'e6', quoteId: 'q5', transcriptId: 'p1', codeId: 'B', page: 1, rects: [{ x: 0.2, y: 0.1, w: 0.3, h: 0.1 }], text: 'q5' },
  { id: 'e7', quoteId: 'q6', transcriptId: 'p1', codeId: 'C', page: 2, rects: [{ x: 0, y: 0, w: 1, h: 0.5 }], area: true, text: 'q6' }
]
const data = { codes, transcripts, excerpts }

describe('análises', () => {
  it('agrupa trechos por citação', () => {
    const q = buildQuotes(data)
    expect(q).toHaveLength(6)
    expect([...q.find((x) => x.id === 'q1').codeIds].sort()).toEqual(['A', 'B'])
  })

  it('une intervalos sem contar duas vezes', () => {
    expect(unionLength([[0, 20], [10, 30], [60, 80]])).toBe(50)
    expect(unionLength([])).toBe(0)
  })

  it('conta citações por código e documento, com subcódigos', () => {
    const r = codesInDocuments(data, ['A', 'B'], ['t1', 'p1'])
    expect(r.cells.A.t1.sort()).toEqual(['q1', 'q2']) // A + A1
    expect(r.cells.A.p1).toEqual(['q4'])
    expect(r.totals.A).toBe(3)
    const sem = codesInDocuments(data, ['A'], ['t1'], { withChildren: false })
    expect(sem.cells.A.t1).toEqual(['q1'])
  })

  it('calcula cobertura de texto (união) e de PDF (área / páginas)', () => {
    const c = codeCoverage(data, ['A', 'C'], ['t1', 'p1'])
    expect(c.A.t1).toBeCloseTo(0.3, 5) // [0,20) ∪ [10,30) = 30 de 100
    expect(c.C.t1).toBeCloseTo(0.2, 5)
    expect(c.A.p1).toBeCloseTo(0.25, 2) // metade da página 1 de 2 páginas
    expect(c.C.p1).toBeCloseTo(0.25, 2) // área na página 2
  })

  it('coocorrência: mesma citação e sobreposição contam; trechos distantes não', () => {
    const m = cooccurrence(data, ['A', 'B', 'C'])
    expect(m.A.B.n).toBeGreaterThanOrEqual(1)
    expect(m.A.B.n).toBe(m.B.A.n) // simétrica
    expect(m.A.C.n).toBe(0)
    expect(m.B.C.n).toBe(0)
    // PDF: q4 (A) sobrepõe q5 (B) na página 1
    expect(m.A.B.quoteIds.has('q4') && m.A.B.quoteIds.has('q5')).toBe(true)
    expect(m.A.A.n).toBe(3) // diagonal = nº de citações de A (com A1)
  })

  it('ordem dos códigos: posições em ordem crescente', () => {
    const o = codeOrder(data, ['A', 'C'], ['t1'])
    expect(o.t1.map((x) => x.pos)).toEqual([...o.t1.map((x) => x.pos)].sort((a, b) => a - b))
    expect(o.t1.find((x) => x.codeId === 'C').pos).toBeCloseTo(0.6, 5)
  })

  it('CSV escapa aspas', () => {
    expect(toCsv([['a"b', 1]])).toBe('"a""b","1"')
  })
})

import { wordFrequencies, codeFrequencies } from '../analysis.js'

describe('frequências', () => {
  const data = {
    codes: [{ id: 'c1', name: 'A', parentId: null }],
    transcripts: [
      { id: 't1', name: 'D1', body: 'A escola usa gráficos. Os gráficos ajudam a escola.', rendererType: 'text' },
      { id: 't2', name: 'D2', body: 'Gráficos de barras', rendererType: 'text' }
    ],
    excerpts: [{ id: 'e1', quoteId: 'q1', transcriptId: 't1', codeId: 'c1', start: 0, end: 20, text: 'A escola usa gráfic' }]
  }
  it('conta palavras, ignora palavras comuns e conta documentos', () => {
    const r = wordFrequencies(data, ['t1', 't2'])
    expect(r[0]).toEqual({ word: 'gráficos', count: 3, docs: 2 })
    expect(r.find((x) => x.word === 'escola').count).toBe(2)
    expect(r.find((x) => x.word === 'os')).toBeUndefined()
  })
  it('só trechos codificados', () => {
    const r = wordFrequencies(data, ['t1', 't2'], { onlyCoded: true })
    expect(r.map((x) => x.word)).toContain('escola')
    expect(r.find((x) => x.word === 'ajudam')).toBeUndefined()
  })
  it('frequência por código', () => {
    const f = codeFrequencies(data, ['c1'], ['t1', 't2'])
    expect(f.c1.quotes).toBe(1)
    expect(f.c1.docs).toBe(1)
    expect(f.c1.quoteIds).toEqual(['q1'])
  })
})
