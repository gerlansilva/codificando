/**
 * Desenha uma tabela colorida (mapa de calor) em PNG, para figuras de artigos e relatórios.
 * model: { title, subtitle, corner, cols: string[], rows: [{ label, indent, cells: [{ text, fill, ink }] }] }
 * Devolve { dataUrl, base64 }.
 */
export function tableToPng (model, { scale = 2 } = {}) {
  const FONT = '13px "Helvetica Neue", Helvetica, Arial, sans-serif'
  const BOLD = '600 13px "Helvetica Neue", Helvetica, Arial, sans-serif'
  const TITLE = '700 18px "Helvetica Neue", Helvetica, Arial, sans-serif'
  const measure = document.createElement('canvas').getContext('2d')
  measure.font = BOLD
  const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
  const labelW = Math.min(320, Math.max(120, ...model.rows.map((r) => measure.measureText(clip(r.label, 40)).width + (r.indent || 0) * 14 + 24)))
  const cellW = Math.max(64, Math.min(120, 900 / Math.max(1, model.cols.length)))
  const headH = 64
  const rowH = 28
  const pad = 20
  const top = pad + (model.title ? 30 : 0) + (model.subtitle ? 20 : 0)
  const W = Math.ceil(pad * 2 + labelW + cellW * model.cols.length)
  const H = Math.ceil(top + headH + rowH * model.rows.length + pad)

  const canvas = document.createElement('canvas')
  canvas.width = W * scale
  canvas.height = H * scale
  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  ctx.textBaseline = 'middle'

  let y = pad
  if (model.title) {
    ctx.fillStyle = '#111827'; ctx.font = TITLE; ctx.fillText(model.title, pad, y + 12); y += 30
  }
  if (model.subtitle) {
    ctx.fillStyle = '#6b7280'; ctx.font = FONT; ctx.fillText(model.subtitle, pad, y + 6); y += 20
  }

  ctx.fillStyle = '#374151'
  ctx.font = BOLD
  model.cols.forEach((c, i) => {
    ctx.save()
    ctx.translate(pad + labelW + i * cellW + cellW / 2, y + headH - 6)
    ctx.rotate(-Math.PI / 6)
    ctx.textAlign = 'left'
    ctx.fillText(clip(c, 22), 0, 0)
    ctx.restore()
  })
  y += headH

  model.rows.forEach((r, ri) => {
    const yy = y + ri * rowH
    ctx.font = BOLD
    ctx.fillStyle = '#111827'
    ctx.textAlign = 'left'
    ctx.fillText(clip(r.label, 40), pad + (r.indent || 0) * 14, yy + rowH / 2)
    r.cells.forEach((cell, ci) => {
      const x = pad + labelW + ci * cellW
      ctx.fillStyle = cell.fill || '#ffffff'
      ctx.fillRect(x + 1, yy + 1, cellW - 2, rowH - 2)
      ctx.strokeStyle = '#e5e7eb'
      ctx.strokeRect(x + 0.5, yy + 0.5, cellW - 1, rowH - 1)
      if (cell.text !== '' && cell.text != null) {
        ctx.font = FONT
        ctx.fillStyle = cell.ink || '#111827'
        ctx.textAlign = 'center'
        ctx.fillText(String(cell.text), x + cellW / 2, yy + rowH / 2)
      }
    })
  })

  const dataUrl = canvas.toDataURL('image/png')
  return { dataUrl, base64: dataUrl.split(',')[1] }
}
