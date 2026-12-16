import React, { useLayoutEffect, useMemo, useState } from 'react'

const MAX_LANES = 4
const LANE_W = 9
const LABEL_H = 15

/** Posição vertical (px, relativa à raiz) de um intervalo de caracteres do texto renderizado. */
function verticalSpan (root, nodes, from, to) {
  let pos = 0
  let startNode = null
  let startOff = 0
  let endNode = null
  let endOff = 0
  for (const n of nodes) {
    const len = n.nodeValue.length
    if (!startNode && from < pos + len) { startNode = n; startOff = Math.max(0, from - pos) }
    if (to <= pos + len) { endNode = n; endOff = Math.max(0, to - pos); break }
    pos += len
  }
  if (!startNode) return null
  if (!endNode) { endNode = nodes[nodes.length - 1]; endOff = endNode.nodeValue.length }
  const range = document.createRange()
  try {
    range.setStart(startNode, startOff)
    range.setEnd(endNode, endOff)
  } catch { return null }
  const base = root.getBoundingClientRect().top
  let top = Infinity
  let bottom = -Infinity
  for (const r of range.getClientRects()) {
    if (r.height === 0) continue
    top = Math.min(top, r.top - base)
    bottom = Math.max(bottom, r.bottom - base)
  }
  return top === Infinity ? null : { top, bottom }
}

/**
 * Margem de códigos: um colchete colorido ao lado de cada citação do parágrafo, com o nome do código.
 * Citações sobrepostas ficam em faixas lado a lado, então nada fica escondido.
 */
export default function MarginBrackets ({ textRef, from, to, excerpts, codesById, hoverCode, onPick, version }) {
  const [boxes, setBoxes] = useState([])

  const quotes = useMemo(() => {
    const map = new Map()
    for (const e of excerpts) {
      if (!(e.end > from && e.start < to)) continue
      const id = e.quoteId || e.id
      let q = map.get(id)
      if (!q) { q = { id, start: e.start, end: e.end, excerpts: [], codeIds: [] }; map.set(id, q) }
      q.excerpts.push(e)
      if (!q.codeIds.includes(e.codeId)) q.codeIds.push(e.codeId)
    }
    return [...map.values()]
  }, [excerpts, from, to])

  useLayoutEffect(() => {
    const root = textRef.current
    if (!root) return undefined
    const measure = () => {
      if (!quotes.length) { setBoxes([]); return }
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      const nodes = []
      while (walker.nextNode()) nodes.push(walker.currentNode)
      const raw = []
      for (const q of quotes) {
        const span = verticalSpan(root, nodes, Math.max(q.start, from) - from, Math.min(q.end, to) - from)
        if (span) raw.push({ q, ...span })
      }
      raw.sort((a, b) => a.top - b.top || b.bottom - a.bottom)
      const lastBottom = []
      for (const b of raw) {
        let lane = lastBottom.findIndex((v) => v <= b.top + 1)
        if (lane === -1) lane = lastBottom.length < MAX_LANES ? lastBottom.length : MAX_LANES - 1
        lastBottom[lane] = Math.max(lastBottom[lane] || 0, b.bottom)
        b.lane = lane
      }
      let labelY = -Infinity
      for (const b of raw) {
        b.labelY = Math.max(b.top, labelY + LABEL_H)
        labelY = b.labelY
      }
      setBoxes(raw)
    }
    measure()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    ro?.observe(root)
    return () => ro?.disconnect()
  }, [quotes, from, to, textRef, version])

  const lanes = boxes.length ? Math.min(MAX_LANES, Math.max(...boxes.map((b) => b.lane)) + 1) : 0
  const labelLeft = lanes * LANE_W + 6
  const height = boxes.length ? Math.max(...boxes.map((b) => Math.max(b.bottom, b.labelY + LABEL_H))) : 0

  return (
    <div className="para-margin" style={{ height }} aria-label="Códigos neste parágrafo">
      {boxes.map((b) => {
        const codes = b.q.codeIds.map((id) => codesById[id]).filter(Boolean)
        const first = codes[0]
        const color = first?.color || '#9ca3af'
        const label = codes.length > 1 ? `${first?.name} +${codes.length - 1}` : first?.name || '—'
        const hot = hoverCode && b.q.codeIds.includes(hoverCode)
        return (
          <React.Fragment key={b.q.id}>
            <span
              className={'bracket' + (hot ? ' bracket--hot' : '')}
              style={{ left: b.lane * LANE_W, top: b.top, height: Math.max(8, b.bottom - b.top), borderColor: color }}
            />
            <button
              className={'bracket-label' + (hot ? ' bracket-label--hot' : '')}
              style={{ left: labelLeft, top: b.labelY, color: '#1f2937', borderLeftColor: color }}
              title={codes.map((c) => c.name).join(' · ') + '\nClique para ver ou alterar'}
              onClick={(e) => { e.stopPropagation(); onPick(b.q.excerpts[0], e) }}
            >{label}</button>
          </React.Fragment>
        )
      })}
    </div>
  )
}
