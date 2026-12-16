import React, { useMemo, useRef, useState } from 'react'
import { useData, navigate } from '../App.jsx'
import { flattenTree } from '../lib/codes.js'
import {
  buildQuotes, codesInDocuments, codeCoverage, cooccurrence, codeOrder, codeFrequencies, wordFrequencies, toCsv
} from '../lib/analysis.js'
import { tableToPng } from '../lib/tableImage.js'
import { bridge } from '../lib/bridge.js'
import MultiPicker from '../components/MultiPicker.jsx'

const TABS = [
  { key: 'docs', label: 'Códigos por documento', hint: 'Quantas citações cada código tem em cada documento.' },
  { key: 'freq', label: 'Frequência de códigos', hint: 'Citações, documentos e cobertura média de cada código.' },
  { key: 'matrix', label: 'Matriz de síntese', hint: 'Os trechos de cada código em cada documento, lado a lado, para você resumir e comparar.' },
  { key: 'cover', label: 'Cobertura', hint: 'Quanto de cada documento está marcado com o código (sobreposições contam uma vez).' },
  { key: 'co', label: 'Coocorrência', hint: 'Quantas vezes dois códigos aparecem juntos: na mesma citação ou em trechos que se sobrepõem.' },
  { key: 'order', label: 'Ordem dos códigos', hint: 'Onde cada código aparece ao longo de cada documento, do início ao fim.' },
  { key: 'words', label: 'Frequência de palavras', hint: 'As palavras mais usadas nos documentos (palavras comuns como “de”, “que” ficam de fora).' }
]

const AUTO_LIMIT = 20
const BLUE = [74, 144, 226]

const heat = (v, max) => {
  if (!v || !max) return { fill: '#ffffff', ink: '#9ca3af' }
  const a = 0.1 + 0.8 * Math.min(1, v / max)
  return { fill: `rgba(${BLUE[0]},${BLUE[1]},${BLUE[2]},${a.toFixed(3)})`, ink: a > 0.55 ? '#ffffff' : '#111827' }
}

const pct = (v) => (v === 0 ? '' : v < 0.005 ? '<1%' : Math.round(v * 100) + '%')
const slug = (t) => String(t || 'projeto').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export default function Analises () {
  const { data } = useData()
  const [tab, setTab] = useState('docs')
  const [picked, setPicked] = useState(() => new Set())
  const [pickedDocs, setPickedDocs] = useState(() => new Set())
  const [withChildren, setWithChildren] = useState(true)
  const [onlyCoded, setOnlyCoded] = useState(false)
  const [picker, setPicker] = useState(null) // 'codes' | 'docs'
  const [anchor, setAnchor] = useState(null)
  const [cell, setCell] = useState(null) // { quoteIds, title }
  const [notice, setNotice] = useState('')
  const codesBtn = useRef(null)
  const docsBtn = useRef(null)

  const flat = useMemo(() => flattenTree(data.codes), [data.codes])
  const quotes = useMemo(() => buildQuotes(data), [data.excerpts])
  const quoteById = useMemo(() => new Map(quotes.map((q) => [q.id, q])), [quotes])
  const docById = useMemo(() => new Map(data.transcripts.map((t) => [t.id, t])), [data.transcripts])
  const codeById = useMemo(() => new Map(data.codes.map((c) => [c.id, c])), [data.codes])

  // Sem escolha, usa os códigos que têm citações (os primeiros, em ordem de árvore).
  const usedIds = useMemo(() => {
    const direct = new Set(data.excerpts.map((e) => e.codeId))
    return new Set(data.codes.filter((c) => direct.has(c.id)).map((c) => c.id))
  }, [data.excerpts, data.codes])

  const rowsFlat = useMemo(() => {
    const base = picked.size ? flat.filter((r) => picked.has(r.code.id)) : flat.filter((r) => usedIds.has(r.code.id)).slice(0, AUTO_LIMIT)
    // recuo relativo: só recua quando o pai também está na lista
    const ids = new Set(base.map((r) => r.code.id))
    return base.map((r) => {
      let depth = 0
      let p = r.code.parentId
      while (p) { if (ids.has(p)) depth++; p = codeById.get(p)?.parentId }
      return { ...r, depth }
    })
  }, [flat, picked, usedIds, codeById])
  const codeIds = rowsFlat.map((r) => r.code.id)
  const docs = pickedDocs.size ? data.transcripts.filter((t) => pickedDocs.has(t.id)) : data.transcripts
  const docIds = docs.map((t) => t.id)
  const autoCut = !picked.size && flat.filter((r) => usedIds.has(r.code.id)).length > AUTO_LIMIT

  const result = useMemo(() => {
    const opt = { withChildren }
    if (tab === 'docs') return codesInDocuments(data, codeIds, docIds, opt)
    if (tab === 'cover') return codeCoverage(data, codeIds, docIds, opt)
    if (tab === 'co') return cooccurrence(data, codeIds, opt)
    if (tab === 'freq') return codeFrequencies(data, codeIds, docIds, opt)
    if (tab === 'matrix') return codesInDocuments(data, codeIds, docIds, opt)
    if (tab === 'words') return wordFrequencies(data, docIds, { onlyCoded })
    return codeOrder(data, codeIds, docIds, opt)
  }, [tab, data, codeIds.join(','), docIds.join(','), withChildren, onlyCoded])

  const toggle = (setter) => (id) => setter((prev) => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })
  const flash = (m) => { setNotice(m); setTimeout(() => setNotice(''), 3200) }
  const openPicker = (which, ref) => { setAnchor(ref.current); setPicker(which) }

  const empty = data.excerpts.length === 0
  const tabInfo = TABS.find((t) => t.key === tab)

  // ---- modelo de tabela (usado na tela, no CSV e no PNG) ----
  const model = useMemo(() => {
    if (empty) return null
    if (tab === 'words') {
      if (!result.length) return null
      const max = Math.max(1, ...result.map((w) => w.count))
      return {
        cols: ['Ocorrências', 'Documentos'],
        rows: result.map((w) => ({
          label: w.word, indent: 0,
          cells: [{ text: w.count, value: w.count, ...heat(w.count, max) }, { text: w.docs, value: w.docs, fill: '#f3f4f6', ink: '#111827' }]
        }))
      }
    }
    if (!codeIds.length) return null
    if (tab === 'freq') {
      const maxQ = Math.max(1, ...codeIds.map((c) => result[c].quotes))
      return {
        cols: ['Citações', 'Documentos', 'Cobertura média'],
        rows: rowsFlat.map((r) => {
          const f = result[r.code.id]
          return {
            label: r.code.name, indent: r.depth, code: r.code,
            cells: [
              { text: f.quotes || '', value: f.quotes, quoteIds: f.quoteIds, ...heat(f.quotes, maxQ), title: r.code.name },
              { text: f.docs || '', value: f.docs, fill: '#f3f4f6', ink: '#111827' },
              { text: pct(f.coverage), value: f.coverage, fmt: 'pct', fill: '#f3f4f6', ink: '#111827' }
            ]
          }
        })
      }
    }
    if (tab === 'matrix') {
      const snip = (id) => { const q = quoteById.get(id); return q ? (q.text || '').replace(/\s+/g, ' ').slice(0, 90) : '' }
      return {
        cols: docs.map((t) => t.name),
        wide: true,
        rows: rowsFlat.map((r) => ({
          label: r.code.name, indent: r.depth, code: r.code,
          cells: docs.map((t) => {
            const ids = result.cells[r.code.id][t.id]
            const first = ids.length ? snip(ids[0]) : ''
            return {
              text: first ? first + (first.length >= 90 ? '…' : '') + (ids.length > 1 ? `  (+${ids.length - 1})` : '') : '',
              full: ids.map((id) => quoteById.get(id)?.text || '').join(' | '),
              value: ids.length, quoteIds: ids, fill: ids.length ? '#f8fafc' : '#ffffff', ink: '#1f2937', title: `${r.code.name} · ${t.name}`
            }
          })
        }))
      }
    }
    if (tab === 'docs') {
      const max = Math.max(1, ...codeIds.flatMap((c) => docIds.map((d) => result.cells[c][d].length)))
      return {
        cols: [...docs.map((t) => t.name), 'Total'],
        rows: rowsFlat.map((r) => ({
          label: r.code.name, indent: r.depth, code: r.code,
          cells: [
            ...docs.map((t) => {
              const ids = result.cells[r.code.id][t.id]
              return { text: ids.length || '', value: ids.length, quoteIds: ids, ...heat(ids.length, max), title: `${r.code.name} · ${t.name}` }
            }),
            { text: result.totals[r.code.id] || '', value: result.totals[r.code.id], total: true, fill: '#f3f4f6', ink: '#111827' }
          ]
        }))
      }
    }
    if (tab === 'cover') {
      const max = Math.max(0.0001, ...codeIds.flatMap((c) => docIds.map((d) => result[c][d])))
      const counted = codesInDocuments(data, codeIds, docIds, { withChildren })
      return {
        cols: [...docs.map((t) => t.name), 'Média'],
        rows: rowsFlat.map((r) => {
          const vals = docIds.map((d) => result[r.code.id][d])
          const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0
          return {
            label: r.code.name, indent: r.depth, code: r.code,
            cells: [
              ...docs.map((t, i) => ({
                text: pct(vals[i]), value: vals[i], fmt: 'pct', ...heat(vals[i], max),
                quoteIds: counted.cells[r.code.id][t.id],
                title: `${r.code.name} · ${t.name}`
              })),
              { text: pct(avg), value: avg, fmt: 'pct', total: true, fill: '#f3f4f6', ink: '#111827' }
            ]
          }
        })
      }
    }
    if (tab === 'co') {
      let max = 0
      for (const a of codeIds) for (const b of codeIds) if (a !== b) max = Math.max(max, result[a][b].n)
      return {
        cols: rowsFlat.map((r) => r.code.name),
        rows: rowsFlat.map((r) => ({
          label: r.code.name, indent: r.depth, code: r.code,
          cells: rowsFlat.map((c) => {
            const x = result[r.code.id][c.code.id]
            const self = r.code.id === c.code.id
            return {
              text: x.n || '', value: x.n, quoteIds: [...x.quoteIds],
              ...(self ? { fill: '#f3f4f6', ink: '#6b7280' } : heat(x.n, max)),
              title: self ? `${r.code.name} (todas as citações)` : `${r.code.name} + ${c.code.name}`
            }
          })
        }))
      }
    }
    return null
  }, [tab, result, rowsFlat, docs, empty, onlyCoded])

  const tableRows = () => model
    ? [['', ...model.cols], ...model.rows.map((r) => [r.label, ...r.cells.map((c) => (c.full != null ? c.full : c.fmt === 'pct' ? (c.value * 100).toFixed(1) + '%' : c.value || 0))])]
    : []

  const exportCsv = () => {
    const rows = tab === 'order'
      ? [['Documento', 'Posição (%)', 'Código', 'Trecho'], ...docs.flatMap((t) => result[t.id].map((m) => [t.name, (m.pos * 100).toFixed(1), codeById.get(m.codeId)?.name, quoteById.get(m.quoteId)?.text || '']))]
      : tableRows()
    if (rows.length < 2) return flash('Não há nada para exportar.')
    bridge.saveFile(`codificando-${slug(data.project?.name)}-${tab}.csv`, '﻿' + toCsv(rows), 'text/csv;charset=utf-8')
  }

  const exportPng = async () => {
    if (!model) return flash('Não há tabela para exportar.')
    const png = tableToPng({
      title: data.project?.name || 'Projeto',
      subtitle: `${tabInfo.label} · ${new Date().toLocaleDateString('pt-BR')}`,
      cols: model.cols,
      rows: model.rows
    })
    const name = `codificando-${slug(data.project?.name)}-${tab}.png`
    if (bridge?.saveBytes) await bridge.saveBytes(name, png.base64, 'image/png')
    else {
      const a = document.createElement('a'); a.href = png.dataUrl; a.download = name; a.click()
    }
  }

  const openQuote = (q) => navigate('/documents/' + q.transcriptId + (q.page ? '?page=' + q.page : '?excerpt=' + q.excerptIds[0]))

  const listed = (cell?.quoteIds || []).map((id) => quoteById.get(id)).filter(Boolean)

  return (
    <>
      <div className="topbar">
        <h1>Análises</h1>
        <div className="topbar-actions">
          {!empty && <button className="btn" onClick={exportCsv}>Exportar tabela (.csv)</button>}
          {model && <button className="btn" onClick={exportPng}>Exportar imagem (.png)</button>}
        </div>
      </div>

      <div className="page">
        <div className="pane-page" style={{ maxWidth: 1240 }}>
          {empty
            ? (
              <div className="empty-state">
                <h2>Ainda não há o que analisar</h2>
                <p>As análises cruzam os seus códigos com os documentos. Codifique alguns trechos e volte aqui.</p>
                <button className="btn btn--blue" onClick={() => navigate('/documents')}>Começar a codificar</button>
              </div>
              )
            : (
              <>
                <div className="an-tabs" role="tablist" aria-label="Tipo de análise">
                  {TABS.map((t) => (
                    <button
                      key={t.key}
                      role="tab"
                      aria-selected={tab === t.key}
                      className={'an-tab' + (tab === t.key ? ' is-active' : '')}
                      onClick={() => { setTab(t.key); setCell(null) }}
                    >{t.label}</button>
                  ))}
                </div>
                <p className="an-hint">{tabInfo.hint} Clique numa célula para ver os trechos.</p>

                <div className="an-controls">
                  {tab !== 'words' && (
                    <button ref={codesBtn} className="btn" onClick={() => openPicker('codes', codesBtn)}>
                      Códigos: {picked.size ? picked.size + ' escolhidos' : 'automático'}
                    </button>
                  )}
                  {tab !== 'co' && (
                    <button ref={docsBtn} className="btn" onClick={() => openPicker('docs', docsBtn)}>
                      Documentos: {pickedDocs.size ? pickedDocs.size + ' escolhidos' : 'todos'}
                    </button>
                  )}
                  {tab === 'words' && (
                    <label className="an-check">
                      <input type="checkbox" checked={onlyCoded} onChange={(e) => setOnlyCoded(e.target.checked)} />
                      Só os trechos codificados
                    </label>
                  )}
                  {tab !== 'words' && (<label className="an-check">
                    <input type="checkbox" checked={withChildren} onChange={(e) => { setWithChildren(e.target.checked); setCell(null) }} />
                    Somar subcódigos no código-pai
                  </label>)}
                  {(picked.size > 0 || pickedDocs.size > 0) && (
                    <button className="btn--link" onClick={() => { setPicked(new Set()); setPickedDocs(new Set()) }}>limpar escolhas</button>
                  )}
                </div>
                {autoCut && <p className="an-hint">Mostrando os {AUTO_LIMIT} primeiros códigos com citações. Use “Códigos” para escolher quais entram.</p>}
                {notice && <div className="toast" role="status">{notice}</div>}

                {tab !== 'words' && !codeIds.length && <p className="an-hint">Nenhum código com citações para mostrar.</p>}

                {model && (
                  <div className="an-scroll">
                    <table className={'an-table' + (tab === 'co' ? ' an-table--co' : '') + (model.wide ? ' an-table--wide' : '') + ((model.wide || tab === 'freq' || tab === 'words') ? ' an-table--flat' : '')}>
                      <thead>
                        <tr>
                          <th className="an-corner" />
                          {model.cols.map((c, i) => (
                            <th key={i} className="an-colhead" title={c}><span>{c}</span></th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {model.rows.map((r) => (
                          <tr key={r.code?.id || r.label}>
                            <th className="an-rowhead" style={{ paddingLeft: 8 + r.indent * 16 }} title={r.label}>
                              {r.code && <span className="code-dot" style={{ background: r.code.color }} />} {r.label}
                            </th>
                            {r.cells.map((c, i) => (
                              <td
                                key={i}
                                className={'an-cell' + (c.quoteIds?.length ? ' is-click' : '') + (cell?.key === (r.code?.id || r.label) + ':' + i ? ' is-on' : '')}
                                style={{ background: c.fill, color: c.ink }}
                                title={c.title}
                                onClick={() => c.quoteIds?.length && setCell({ key: (r.code?.id || r.label) + ':' + i, quoteIds: c.quoteIds, title: c.title })}
                              >{c.text}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {tab === 'order' && codeIds.length > 0 && (
                  <OrderView
                    docs={docs}
                    rowsFlat={rowsFlat}
                    marks={result}
                    onPick={(m) => { const q = quoteById.get(m.quoteId); if (q) setCell({ key: 'o:' + m.quoteId, quoteIds: [m.quoteId], title: docById.get(q.transcriptId)?.name }) }}
                  />
                )}

                {cell && (
                  <section className="an-quotes" aria-label="Trechos da célula">
                    <header>
                      <strong>{cell.title}</strong>
                      <span>{listed.length} trecho{listed.length === 1 ? '' : 's'}</span>
                      <button className="btn--link" onClick={() => setCell(null)}>fechar</button>
                    </header>
                    <ul>
                      {listed.slice(0, 80).map((q) => (
                        <li key={q.id}>
                          <div className="an-q-meta">
                            {docById.get(q.transcriptId)?.name}{q.page ? ` · p. ${q.page}` : ''}
                            {[...q.codeIds].map((id) => codeById.get(id)).filter(Boolean).map((c) => (
                              <span key={c.id} className="an-chip"><span className="code-dot" style={{ background: c.color }} />{c.name}</span>
                            ))}
                          </div>
                          {q.thumb && <img className="an-q-thumb" src={q.thumb} alt="Recorte da figura codificada" />}
                          <p>{q.text}</p>
                          <button className="btn--link" onClick={() => openQuote(q)}>Abrir no documento</button>
                        </li>
                      ))}
                    </ul>
                    {listed.length > 80 && <p className="an-hint">Mostrando 80 de {listed.length}. Exporte o CSV para ver todos.</p>}
                  </section>
                )}
              </>
              )}
        </div>
      </div>

      {picker === 'codes' && (
        <MultiPicker
          title="Códigos"
          anchor={anchor}
          items={flat.map((r) => ({ id: r.code.id, name: '— '.repeat(r.depth) + r.code.name, color: r.code.color }))}
          selected={picked}
          onToggle={toggle(setPicked)}
          onClose={() => setPicker(null)}
        />
      )}
      {picker === 'docs' && (
        <MultiPicker
          title="Documentos"
          anchor={anchor}
          items={data.transcripts.map((t) => ({ id: t.id, name: t.name }))}
          selected={pickedDocs}
          onToggle={toggle(setPickedDocs)}
          onClose={() => setPicker(null)}
        />
      )}
    </>
  )
}

/** Faixas: uma linha por documento, blocos coloridos na posição em que o código aparece. */
function OrderView ({ docs, rowsFlat, marks, onPick }) {
  return (
    <div className="an-order">
      <div className="an-legend">
        {rowsFlat.map((r) => (
          <span key={r.code.id} className="an-chip"><span className="code-dot" style={{ background: r.code.color }} />{r.code.name}</span>
        ))}
      </div>
      {docs.map((t) => (
        <div key={t.id} className="an-strip-row">
          <span className="an-strip-name" title={t.name}>{t.name}</span>
          <div className="an-strip" aria-label={`Códigos ao longo de ${t.name}`}>
            {(marks[t.id] || []).map((m, i) => {
              const c = rowsFlat.find((r) => r.code.id === m.codeId)?.code
              return (
                <button
                  key={i}
                  className="an-mark"
                  style={{ left: (m.pos * 100) + '%', background: c?.color || '#999' }}
                  title={`${c?.name} · ${Math.round(m.pos * 100)}% do documento`}
                  onClick={() => onPick(m)}
                />
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
