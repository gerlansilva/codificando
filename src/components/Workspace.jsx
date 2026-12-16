import React, { useCallback, useEffect, useState } from 'react'
import { navigate } from '../App.jsx'
import Codebook from '../pages/Codebook.jsx'
import Snippets from '../pages/Snippets.jsx'
import Comments from '../pages/Comments.jsx'
import Consultas from '../pages/Consultas.jsx'
import Analises from '../pages/Analises.jsx'
import Networks from '../pages/Networks.jsx'
import Reports from '../pages/Reports.jsx'

export const DOCK_VIEWS = {
  codes: 'Códigos',
  snippets: 'Trechos',
  comments: 'Comentários',
  consultas: 'Consultas',
  analysis: 'Análises',
  networks: 'Redes',
  reports: 'Relatórios'
}

export const DRAG_TYPE = 'application/x-codificando-view'
const KEY = 'codificando.docks.v2'
const LIMITS = { right: [320, 900, 460], bottom: [160, 600, 300] }
const clamp = (side, n) => Math.min(LIMITS[side][1], Math.max(LIMITS[side][0], n))

const EMPTY = { right: null, bottom: null, size: { right: 460, bottom: 300 }, folded: { right: false, bottom: false } }

function load () {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (!v) return EMPTY
    return {
      right: DOCK_VIEWS[v.right] ? v.right : null,
      bottom: DOCK_VIEWS[v.bottom] ? v.bottom : null,
      size: { right: clamp('right', v.size?.right || 460), bottom: clamp('bottom', v.size?.bottom || 300) },
      folded: { right: !!v.folded?.right, bottom: !!v.folded?.bottom }
    }
  } catch { return EMPTY }
}

/** Estado dos painéis acoplados: um à direita e um embaixo, cada um com tamanho próprio. */
export function useDocks () {
  const [docks, setDocks] = useState(load)
  const update = useCallback((fn) => {
    setDocks((d) => {
      const n = fn(d)
      try { localStorage.setItem(KEY, JSON.stringify(n)) } catch { /* sem armazenamento */ }
      return n
    })
  }, [])
  const open = useCallback((view, side = 'right') => {
    if (!DOCK_VIEWS[view]) return
    update((d) => ({ ...d, [side]: view, folded: { ...d.folded, [side]: false } }))
  }, [update])
  const close = useCallback((side) => update((d) => ({ ...d, [side]: null })), [update])
  const toggleFold = useCallback((side) => update((d) => ({ ...d, folded: { ...d.folded, [side]: !d.folded[side] } })), [update])
  const resize = useCallback((side, e) => {
    e.preventDefault()
    const start = side === 'right' ? e.clientX : e.clientY
    let startSize = 0
    update((d) => { startSize = d.size[side]; return d })
    let last = null
    const onMove = (ev) => {
      const delta = (side === 'right' ? ev.clientX : ev.clientY) - start
      last = clamp(side, startSize - delta)
      setDocks((d) => ({ ...d, size: { ...d.size, [side]: last } }))
    }
    const onUp = () => {
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
      if (last != null) update((d) => d)
    }
    document.body.style.cursor = side === 'right' ? 'col-resize' : 'row-resize'
    document.body.style.userSelect = 'none'
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
  }, [update])
  return { docks, open, close, toggleFold, resize }
}

function View ({ view }) {
  switch (view) {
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

function Pane ({ side, view, size, folded, api, hideCodes }) {
  const views = Object.entries(DOCK_VIEWS).filter(([k]) => !(hideCodes && k === 'codes' && k !== view))
  const style = side === 'right' ? { width: folded ? 40 : size } : { height: folded ? 38 : size }
  return (
    <>
      {!folded && <div className={'ws-splitter ws-splitter--' + side} onMouseDown={(e) => api.resize(side, e)} title="Arraste para ajustar o tamanho" />}
      <aside className={'ws-dock ws-dock--' + side + (folded ? ' is-folded' : '')} style={style} aria-label={'Painel ' + (side === 'right' ? 'à direita' : 'embaixo') + ': ' + DOCK_VIEWS[view]}>
        <div className="ws-dock-head">
          {!folded && (
            <select value={view} aria-label="Tela do painel" onChange={(e) => api.open(e.target.value, side)}>
              {views.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          )}
          {folded && side === 'right' && <span className="ws-dock-vtitle">{DOCK_VIEWS[view]}</span>}
          {folded && side === 'bottom' && <strong className="ws-dock-title">{DOCK_VIEWS[view]}</strong>}
          <button className="icon-btn" title={folded ? 'Expandir painel' : 'Recolher painel'} aria-label={folded ? 'Expandir painel' : 'Recolher painel'} onClick={() => api.toggleFold(side)}>
            {side === 'right' ? (folded ? '‹' : '›') : (folded ? '▴' : '▾')}
          </button>
          {!folded && <button className="icon-btn" title="Abrir como tela principal" aria-label="Abrir como tela principal" onClick={() => { api.close(side); navigate('/' + view) }}>⤢</button>}
          {!folded && <button className="icon-btn" title="Fechar painel" aria-label="Fechar painel" onClick={() => api.close(side)}>×</button>}
        </div>
        {!folded && <div className="ws-dock-body"><View view={view} /></div>}
      </aside>
    </>
  )
}

/** Área de trabalho: tela principal + painel à direita + painel embaixo. Arrastar um item do menu até a borda acopla. */
export default function Workspace ({ children, api, hideCodes, off }) {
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

  const zone = (side) => (
    <div
      className={'ws-dropzone ws-dropzone--' + side + (over === side ? ' is-over' : '')}
      onDragOver={(e) => { e.preventDefault(); setOver(side) }}
      onDragLeave={() => setOver((o) => (o === side ? null : o))}
      onDrop={(e) => {
        e.preventDefault()
        const view = e.dataTransfer.getData(DRAG_TYPE)
        if (view && !(hideCodes && view === 'codes')) api.open(view, side)
        setDragging(false); setOver(null)
      }}
    >
      <span>{side === 'right' ? 'Soltar aqui: abrir à direita' : 'Soltar aqui: abrir embaixo'}</span>
    </div>
  )

  return (
    <div className="workspace">
      <div className="ws-row">
        <div className="ws-main">{children}</div>
        {docks.right && <Pane side="right" view={docks.right} size={docks.size.right} folded={docks.folded.right} api={api} hideCodes={hideCodes} />}
      </div>
      {docks.bottom && <Pane side="bottom" view={docks.bottom} size={docks.size.bottom} folded={docks.folded.bottom} api={api} hideCodes={hideCodes} />}
      {dragging && (<>{zone('right')}{zone('bottom')}</>)}
    </div>
  )
}
