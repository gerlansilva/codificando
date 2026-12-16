import React, { useState } from 'react'
import { navigate, useData } from '../App.jsx'
import Logo from './Logo.jsx'
import Icon from './Icon.jsx'
import wordmark from '../assets/codificando-wordmark.png'
import { modKey } from '../lib/platform.js'
import { DRAG_TYPE } from './Workspace.jsx'

// Navegação agrupada pelas etapas do trabalho analítico (dados → codificar → analisar),
// em vez de uma lista plana de funcionalidades.
const GROUPS = [
  {
    label: 'Codificar',
    items: [
      { key: 'codes', label: 'Códigos', path: 'codes', icon: 'codes' },
      { key: 'snippets', label: 'Trechos', path: 'snippets', icon: 'snippets' },
      { key: 'comments', label: 'Comentários', path: 'comments', icon: 'comments' }
    ]
  },
  {
    label: 'Analisar',
    items: [
      { key: 'consultas', label: 'Consultas', path: 'consultas', icon: 'query' },
      { key: 'analysis', label: 'Análises', path: 'analysis', icon: 'analysis' },
      { key: 'networks', label: 'Redes', path: 'networks', icon: 'network' },
      { key: 'reports', label: 'Relatórios', path: 'reports', icon: 'reports' }
    ]
  }
]

export default function Sidebar ({ route, collapsed, onCollapse, onDock, docks }) {
  const { data } = useData()
  const [docsOpen, setDocsOpen] = useState(() => localStorage.getItem('codificando.docsOpen') !== '0')
  const commentCount = (data.memos || []).filter((m) => m.kind === 'comment' && (m.text || '').trim()).length

  const toggleDocs = () => {
    setDocsOpen((v) => {
      localStorage.setItem('codificando.docsOpen', v ? '0' : '1')
      return !v
    })
  }

  return (
    <aside className="sidebar" aria-hidden={collapsed}>
      <div className="brand-row">
        <button className="brand-button" onClick={() => navigate('/settings')} title="Configurações gerais">
          <Logo size={34} />
          <img className="brand-wordmark" src={wordmark} alt="Codificando" />
        </button>
        <button className="collapse-btn" title={`Recolher menu (${modKey('B')})`} onClick={onCollapse}>«</button>
      </div>

      <button
        className={'sidebar-search' + (route.name === 'search' ? ' active' : '')}
        onClick={() => navigate('/search')}
      >
        <Icon name="search" size={15} />
        <span>Buscar no projeto</span>
      </button>

      <nav className="sidebar-nav" aria-label="Etapas da análise">
        <div className="nav-group-label">Dados</div>
        <button
          className={'nav-item' + (['documents', 'new'].includes(route.name) ? ' active' : '')}
          onClick={() => navigate('/documents')}
        >
          <Icon name="documents" size={18} />
          <span className="nav-label">Documentos</span>
          <span className="nav-side">{data.transcripts.length}</span>
          <span
            className={'nav-caret' + (docsOpen ? ' open' : '')}
            title={docsOpen ? 'Recolher documentos' : 'Expandir documentos'}
            onClick={(e) => { e.stopPropagation(); toggleDocs() }}
          >
            <Icon name="chevron" size={14} />
          </span>
        </button>

        {docsOpen && (
          <div className="doc-list">
            {data.transcripts.map((t) => (
              <button
                key={t.id}
                className={'doc-item' + (route.id === t.id ? ' active' : '')}
                onClick={() => navigate('/documents/' + t.id)}
                title={t.name}
              >
                <Icon name="documents" size={14} />
                <span>{t.name}</span>
              </button>
            ))}
            <button className="doc-item doc-add" onClick={() => navigate('/documents/new')}>
              <span aria-hidden="true">＋</span>
              <span>Novo documento</span>
            </button>
          </div>
        )}

        {GROUPS.map((group) => (
          <React.Fragment key={group.label}>
            <div className="nav-group-label">{group.label}</div>
            {group.items.map((item) => (
              <button
                key={item.key}
                className={'nav-item' + (route.name === item.key ? ' active' : '')}
                aria-current={route.name === item.key ? 'page' : undefined}
                onClick={(e) => { if (e.altKey && onDock) onDock(item.key, 'right'); else navigate('/' + item.path) }}
                title={'Alt+clique abre ao lado · arraste até a borda da tela para acoplar'}
                draggable
                onDragStart={(e) => { e.dataTransfer.setData(DRAG_TYPE, item.key); e.dataTransfer.effectAllowed = 'copy' }}
              >
                <Icon name={item.icon} size={18} />
                <span className="nav-label">{item.label}</span>
                {(docks?.right === item.key || docks?.bottom === item.key) && <span className="nav-badge" title="Aberto no painel lateral">▥</span>}
                {item.key === 'comments' && commentCount > 0 && (
                  <span className="nav-badge" title={`${commentCount} comentário${commentCount === 1 ? '' : 's'}`}>{commentCount}</span>
                )}
              </button>
            ))}
          </React.Fragment>
        ))}
      </nav>

      <div className="sidebar-spacer" />
    </aside>
  )
}
