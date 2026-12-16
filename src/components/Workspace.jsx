import React, { useCallback, useEffect, useState } from 'react'
import { navigate, useData } from '../App.jsx'
import Icon from './Icon.jsx'
import Codebook from '../pages/Codebook.jsx'
import Snippets from '../pages/Snippets.jsx'
import Comments from '../pages/Comments.jsx'
import Consultas from '../pages/Consultas.jsx'
import Analises from '../pages/Analises.jsx'
import Networks from '../pages/Networks.jsx'
import Reports from '../pages/Reports.jsx'

/** Telas que podem ficar acopladas em painéis, com o lado padrão de cada uma. */
export const PANES = {
  documents: { label: 'Documentos', side: 'left' },
  codes: { label: 'Códigos', side: 'left' },
  snippets: { label: 'Trechos', side: 'right' },
  comments: { label: 'Comentários', side: 'right' },
  consultas: { label: 'Consultas', side: 'bottom' },
  analysis: { label: 'Análises', side: 'right' },
  networks: { label: 'Redes', side: 'right' },
  reports: { label: 'Relatórios', side: 'right' }
}
export const DOCK_VIEWS = Object.fromEntries(Object.entries(PANES).map(([k, v]) => [k, v.label]))

export const DRAG_TYPE = 'application/x-codificando-view'
const KEY = 'codificando.ws.v3'
const SIDES = ['left', 'right', 'bottom']
const LIMITS = { left: [200, 520], right: [280, 900], bottom: [140, 600] }
const clamp = (side, n) => Math.min(LIMITS[side][1], Math.max(LIMITS[side][0], n))
const MAX_STACK = 2

export const LAYOUTS = {
  padrao: { label: 'Padrão', left: ['documents', 'codes'], right: [], bottom: [] },
  codificar: { label: 'Codificar', left: ['documents', 'codes'], right: [], bottom: [] },
  analisar: { label: 'Analisar', left: ['documents'], right: ['snippets', 'comments'], bottom: ['consultas'] },
  foco: { label: 'Só o visualizador', left: [], right: [], bottom: [] }
}

const fresh = () => ({
  views: { left: [...LAYOUTS.padrao.left], right: [...LAYOUTS.padrao.right], bottom: [] },
  size: { left: 250, right: 380, bottom: 280 },
  folded: { left: false, right: false, bottom: false }
})

function load () {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (!v) return fresh()
    const d = fresh()
    for (const s of SIDES) {
      d.views[s] = (v.views?.[s] || []).filter((x) => PANES[x]).slice(0, MAX_STACK)
      d.size[s] = clamp(s, v.size?.[s] || d.size[s])
      d.folded[s] = !!v.folded?.[s]
    }
    return d
  } catch { return fresh() }
}

/** Estado dos painéis: até duas telas empilhadas em cada lado (esquerda, direita, embaixo). */
export function useDocks () {
  const [docks, setDocks] = useState(load)
  const update = useCallback((fn) => {
    setDocks((d) => {
      const n = fn(d)
      try { localStorage.setItem(KEY, JSON.stringify(n)) } catch { /* sem armazenamento */ }
      return n
    })
  }, [])
  const strip = (views, view) => Object.fromEntries(SIDES.map((s) => [s, views[s].filter((x) => x !== view)]))
  const open = useCallback((view, side) => {
    if (!PANES[view]) return
    const to = side || PANES[view].side
    update((d) => {
      const views = strip(d.views, view)
      views[to] = [...views[to], view].slice(-MAX_STACK)
      return { ...d, views, folded: { ...d.folded, [to]: false } }
    })
  }, [update])
  const close = useCallback((view) => update((d) => ({ ...d, views: strip(d.views, view) })), [update])
  const where = useCallback((view) => SIDES.find((s) => docks.views[s].includes(view)) || null, [docks])
  const toggle = useCallback((view) => {
    const s = SIDES.find((x) => docks.views[x].includes(view))
    if (s) close(view); else open(view)
  }, [docks, open, close])
  const toggleFold = useCallback((side) => update((d) => ({ ...d, folded: { ...d.folded, [side]: !d.folded[side] } })), [update])
  const applyLayout = useCallback((name) => {
    const l = LAYOUTS[name]
    if (!l) return
    update((d) => ({ ...d, views: { left: [...l.left], right: [...l.right], bottom: [...l.bottom] }, folded: { left: false, right: false, bottom: false } }))
  }, [update])
  const reset = useCallback(() => update(() => fresh()), [update])
  const resize = useCallback((side, e) => {
    e.preventDefault()
    const horizontal = side !== 'bottom'
    const start = horizontal ? e.clientX : e.clientY
    let startSize = 0
    update((d) => { startSize = d.size[side]; return d })
    let moved = false
    const onMove = (ev) => {
      const delta = (horizontal ? ev.clientX : ev.clientY) - start
      const next = clamp(side, side === 'left' ? startSize + delta : startSize - delta)
      moved = true
      setDocks((d) => ({ ...d, size: { ...d.size, [side]: next } }))
    }
    const onUp = () => {
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
      if (moved) update((d) => d)
    }
    document.body.style.cursor = horizontal ? 'col-resize' : 'row-resize'
    document.body.style.userSelect = 'none'
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
  }, [update])
  return { docks, open, close, toggle, where, toggleFold, applyLayout, reset, resize }
}

function currentDocId () {
  const m = (window.location.hash || '').match(/^#\/documents\/([^/?]+)/)
  return m && m[1] !== 'new' ? m[1] : null
}

function DocList () {
  const { data } = useData()
  const [active, setActive] = useState(currentDocId)
  useEffect(() => {
    const f = () => setActive(currentDocId())
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  return (
    <div className="doc-pane">
      {data.transcripts.map((t) => (
        <button key={t.id} className={'doc-pane-item' + (active === t.id ? ' is-active' : '')} onClick={() => navigate('/documents/' + t.id)} title={t.name}>
          <Icon name="documents" size={14} />
          <span>{t.name}</span>
        </button>
      ))}
      <button className="doc-pane-item doc-pane-add" onClick={() => navigate('/documents/new')}>
        <span aria-hidden="true">＋</span><span>Importar documento</span>
      </button>
    </div>
  )
}

function View ({ view }) {
  switch (view) {
    case 'documents': return <DocList />
    case 'codes': return <Codebook />
    case 'snippets': return <Snippets />
    case 'comments': return <Comments />
    case 'consultas': return <Consultas />
    case 'analysis': return <Analises />
    case 'networks': return <Networks />
    case 'reports': return <Reports />
    default: return null
  }
}

function Stack ({ side, views, size, folded, api }) {
  const horizontal = side !== 'bottom'
  const style = horizontal ? { width: folded ? 36 : size } : { height: folded ? 36 : size }
  const splitter = !folded && (
    <div className={'ws-splitter ws-splitter--' + side} onMouseDown={(e) => api.resize(side, e)} title="Arraste para ajustar o tamanho" />
  )
  const body = (
    <aside className={'ws-stack ws-stack--' + side + (folded ? ' is-folded' : '') + (side === 'bottom' ? ' ws-stack--row' : '')} style={style} aria-label={'Painéis ' + side}>
      {folded
        ? (
          <button className="ws-unfold" title="Expandir painéis" aria-label="Expandir painéis" onClick={() => api.toggleFold(side)}>
            {side === 'left' ? '›' : side === 'right' ? '‹' : '▴'}
          </button>
          )
        : views.map((v, i) => (
          <section className="ws-pane" key={v} aria-label={PANES[v].label}>
            <header className="ws-pane-head">
              <strong>{PANES[v].label}</strong>
              <span className="ws-pane-actions">
                {i === 0 && <button className="icon-btn" title="Recolher" aria-label="Recolher" onClick={() => api.toggleFold(side)}>{side === 'left' ? '‹' : side === 'right' ? '›' : '▾'}</button>}
                {v !== 'documents' && <button className="icon-btn" title="Abrir no visualizador" aria-label="Abrir no visualizador" onClick={() => { api.close(v); navigate('/' + v) }}>⤢</button>}
                <button className="icon-btn" title="Fechar painel" aria-label="Fechar painel" onClick={() => api.close(v)}>×</button>
              </span>
            </header>
            <div className="ws-pane-body"><View view={v} /></div>
          </section>
        ))}
    </aside>
  )
  return side === 'left' ? <>{body}{splitter}</> : <>{splitter}{body}</>
}

/** Mesa de trabalho: painéis à esquerda, visualizador no centro, painéis à direita e embaixo. */
export default function Workspace ({ children, api, hideCodes, off, routeName }) {
  const { docks } = api
  const [dragging, setDragging] = useState(false)
  const [over, setOver] = useState(null)

  useEffect(() => {
    const start = (e) => { if (e.dataTransfer?.types?.includes(DRAG_TYPE)) setDragging(true) }
    const end = () => { setDragging(false); setOver(null) }
    window.addEventListener('dragstart', start)
    window.addEventListener('dragend', end)
    window.addEventListener('drop', end)
    return () => {
      window.removeEventListener('dragstart', start)
      window.removeEventListener('dragend', end)
      window.removeEventListener('drop', end)
    }
  }, [])

  if (off) return <div className="workspace"><div className="ws-row"><div className="ws-main">{children}</div></div></div>

  // não repete no painel a tela que já está no visualizador, nem os códigos quando o editor já os mostra
  const visible = (side) => docks.views[side].filter((v) => !(hideCodes && v === 'codes') && v !== routeName)
  const L = visible('left')
  const R = visible('right')
  const B = visible('bottom')

  const zone = (side) => (
    <div
      className={'ws-dropzone ws-dropzone--' + side + (over === side ? ' is-over' : '')}
      onDragOver={(e) => { e.preventDefault(); setOver(side) }}
      onDragLeave={() => setOver((o) => (o === side ? null : o))}
      onDrop={(e) => {
        e.preventDefault()
        const view = e.dataTransfer.getData(DRAG_TYPE)
        if (view) api.open(view, side)
        setDragging(false); setOver(null)
      }}
    ><span>{{ left: 'Soltar: abrir à esquerda', right: 'Soltar: abrir à direita', bottom: 'Soltar: abrir embaixo' }[side]}</span></div>
  )

  return (
    <div className="workspace">
      <div className="ws-row">
        {L.length > 0 && <Stack side="left" views={L} size={docks.size.left} folded={docks.folded.left} api={api} />}
        <div className="ws-center">
          <div className="ws-main">{children}</div>
          {B.length > 0 && <Stack side="bottom" views={B} size={docks.size.bottom} folded={docks.folded.bottom} api={api} />}
        </div>
        {R.length > 0 && <Stack side="right" views={R} size={docks.size.right} folded={docks.folded.right} api={api} />}
      </div>
      {dragging && (<>{zone('left')}{zone('right')}{zone('bottom')}</>)}
    </div>
  )
}
