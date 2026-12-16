import React, { useState } from 'react'
import { navigate } from '../App.jsx'
import Icon from './Icon.jsx'
import { PANES, LAYOUTS, DRAG_TYPE } from './Workspace.jsx'

const sameLayout = (docks, l) => ['left', 'right', 'bottom'].every((side) => (docks.views[side] || []).join() === l[side].join())
const TABS = ['Início', 'Analisar', 'Exibir', 'Ajuda']

function Btn ({ icon, label, onClick, active, title, drag }) {
  return (
    <button
      className={'rb' + (active ? ' is-on' : '')}
      onClick={onClick}
      title={title || label}
      draggable={!!drag}
      onDragStart={drag ? (e) => { e.dataTransfer.setData(DRAG_TYPE, drag); e.dataTransfer.effectAllowed = 'copy' } : undefined}
    >
      <Icon name={icon} size={20} />
      <span>{label}</span>
    </button>
  )
}

/** Faixa de ferramentas no alto: Início, Analisar, Exibir e Ajuda. */
export default function Ribbon ({ route, api, commentCount, onOpenProjectMenu }) {
  const [tab, setTab] = useState(() => { try { return localStorage.getItem('codificando.ribbonTab') || 'Início' } catch { return 'Início' } })
  const [folded, setFolded] = useState(() => { try { return localStorage.getItem('codificando.ribbonFold') === '1' } catch { return false } })
  const pick = (t) => {
    setTab(t)
    try { localStorage.setItem('codificando.ribbonTab', t) } catch { /* sem armazenamento */ }
    if (folded) setFolded(false)
  }
  const fold = () => setFolded((f) => { try { localStorage.setItem('codificando.ribbonFold', f ? '0' : '1') } catch { /* sem armazenamento */ } return !f })
  const go = (p) => navigate('/' + p)
  const isRoute = (n) => route.name === n
  const paneBtn = (key, icon) => (
    <Btn key={key} icon={icon} label={PANES[key].label} active={!!api.where(key) && !(key === 'codes' && route.name === 'transcript')} onClick={() => api.toggle(key)} title={key === 'codes' && route.name === 'transcript' ? 'Com um documento aberto, os códigos já aparecem ao lado do texto' : (api.where(key) ? 'Ocultar ' : 'Mostrar ') + PANES[key].label} drag={key} />
  )

  return (
    <div className={'ribbon' + (folded ? ' is-folded' : '')} role="toolbar" aria-label="Faixa de ferramentas">
      <div className="ribbon-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={'ribbon-tab' + (tab === t ? ' is-active' : '')} onClick={() => pick(t)} onDoubleClick={fold}>{t}</button>
        ))}
        <button className="ribbon-fold" title={folded ? 'Mostrar a faixa de ferramentas' : 'Recolher a faixa de ferramentas'} aria-label={folded ? 'Mostrar faixa de ferramentas' : 'Recolher faixa de ferramentas'} onClick={fold}>{folded ? '▾' : '▴'}</button>
      </div>
      {!folded && (
        <div className="ribbon-body">
          {tab === 'Início' && (
            <>
              <Btn icon="pen" label="Projeto" onClick={onOpenProjectMenu} title="Menu do projeto: renomear, abrir, salvar, senha" />
              <Btn icon="import" label="Importar documento" onClick={() => go('documents/new')} />
              <Btn icon="search" label="Buscar" active={isRoute('search')} onClick={() => go('search')} />
              <Btn icon="home" label="Visão geral" active={isRoute('home')} onClick={() => go('home')} />
              <Btn icon="settings" label="Configurações" active={isRoute('settings')} onClick={() => go('settings')} />
            </>
          )}
          {tab === 'Analisar' && (
            <>
              <Btn icon="query" label="Consultas" active={isRoute('consultas')} onClick={() => go('consultas')} />
              <Btn icon="analysis" label="Análises" active={isRoute('analysis')} onClick={() => go('analysis')} />
              <Btn icon="network" label="Redes" active={isRoute('networks')} onClick={() => go('networks')} />
              <Btn icon="reports" label="Relatórios" active={isRoute('reports')} onClick={() => go('reports')} />
            </>
          )}
          {tab === 'Exibir' && (
            <>
              <span className="rb-label">Painéis</span>
              {paneBtn('documents', 'documents')}
              {paneBtn('codes', 'codes')}
              {paneBtn('snippets', 'snippets')}
              {paneBtn('comments', 'comments')}
              {paneBtn('consultas', 'query')}
              <span className="rb-sep" />
              <span className="rb-label">Layout</span>
              {Object.entries(LAYOUTS).map(([k, l]) => (
                <button key={k} className={'rb rb--text' + (sameLayout(api.docks, l) ? ' is-on' : '')} aria-pressed={sameLayout(api.docks, l)} onClick={() => api.applyLayout(k)} title={'Layout: ' + l.label}>{l.label}</button>
              ))}
              <button className="rb rb--text" onClick={api.reset} title="Voltar ao layout padrão e tamanhos originais">Restaurar</button>
            </>
          )}
          {tab === 'Ajuda' && (
            <>
              <Btn icon="help" label="Guia rápido (abre no navegador)" onClick={() => window.open('https://github.com/gerlansilva/codificando/blob/main/docs/GUIA-RAPIDO.md', '_blank')} />
              <Btn icon="info" label="Sobre" onClick={() => go('settings')} title="Versão, autoria e backups (em Configurações)" />
            </>
          )}
        </div>
      )}
    </div>
  )
}
