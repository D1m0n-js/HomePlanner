import { useEffect, useState } from 'react'
import { itemName, resolve } from '../catalog/items'
import { applyOption, draftOf, framesOf, isChosen, saveDraft, variantsOf, withFrames, type Choice, type Draft, type Frames } from '../catalog/variants'
import { cellFits, CELLS, dropRow, fitCell, fitCol, parseLayout, resizeRow, scaleRows, splitRow, type Col } from '../model/layout'
import type { Item } from '../model/types'
import { cm } from '../scene/stage'
import { Dialog, Icon, Num, Section, Seg, soft } from './bits'
import { Face, fill } from './face'
import { swap } from './KitchenDialog'
import { renderPreview } from './thumbs'

/** Sekcja „Warianty” w panelu mebla IKEA. */
export function VariantSection({ it }: { it: Item }) {
  const v = variantsOf(it.ref), [open, setOpen] = useState(false)
  if (!v) return null
  const save = (d: Draft, key: string) => soft(it.id + 'wariant' + key, (p) => saveDraft(p, p.items.find((i) => i.id === it.id)!, d))
  return (
    <Section title="Warianty">
      {v.frames && <button className="btn primary wide" onClick={() => setOpen(true)}><Icon n="hall" />{v.frames.grid ? 'Wybierz wkłady' : 'Konfigurator'}</button>}
      <Choices d={draftOf(it)} list={v.choices} onPick={save} />
      {open && v.frames && <VariantDialog it={it} f={v.frames} choices={v.choices} onSave={(d) => save(d, String(Date.now()))} onClose={() => setOpen(false)} />}
    </Section>
  )
}

function Choices({ d, list, onPick }: { d: Draft; list: Choice[]; onPick: (d: Draft, key: string) => void }) {
  return (
    <div className="choices">
      {list.filter((c) => !c.when || c.when(d)).map((c) => {
        const opts = c.options.filter((o) => !o.when || o.when(d)), at = opts.findIndex((o) => isChosen(d, o)), pick = (i: number) => onPick(applyOption(d, opts[i]), c.label + i)
        if (opts.length <= 3 && opts.reduce((s, o) => s + o.label.length, 0) < 30) return <div key={c.label} className="hinge"><span>{c.label}</span><Seg label={c.label} value={String(at)} onChange={(i) => pick(+i)} options={opts.map((o, i) => [String(i), o.label])} /></div>
        return <label key={c.label} className="num"><span>{c.label}</span><select value={at} onChange={(e) => pick(+e.target.value)}>{at < 0 && <option value={-1}>Własne ustawienie</option>}{opts.map((o, i) => <option key={o.label} value={i}>{o.label}</option>)}</select></label>
      })}
    </div>
  )
}

const rowsOf = (s: string) => parseLayout(s)[0]

function VariantDialog({ it, f, choices, onSave, onClose }: { it: Item; f: Frames; choices: Choice[]; onSave: (d: Draft) => void; onClose: () => void }) {
  const [d, setD] = useState(() => draftOf(it)), [at, setAt] = useState<[number, number]>([0, 0]), [pic, setPic] = useState<string>()
  const cols = framesOf(d, f), i = Math.min(at[0], cols.length - 1), j = Math.min(at[1], cols[i].rows.length - 1), col = cols[i], cell = col.rows[j], H = d.h * 100, r = resolve(it.ref), unit = f.unit ?? 'korpus'
  const put = (next: Col[], sel: [number, number] = [i, j]) => { setD(withFrames(d, f, next)); setAt(sel) }
  const edit = (c: Col) => put(cols.map((x, q) => (q === i ? c : x)))
  const allowed = [...f.cells].filter((k) => k === cell.k || f.grid || cellFits(k, col.w)), room = f.max - cols.length
  useEffect(() => { const t = setTimeout(() => { try { setPic(renderPreview({ ref: d.ref, w: d.w, d: d.d, h: d.h, p: d.p, colors: d.colors })) } catch { setPic(undefined) } }, 120); return () => clearTimeout(t) }, [d])
  return (
    <Dialog title={`Konfigurator ${r.name}`} onClose={onClose} wide>
      <div className="kitchen">
        <div className="cols">
          <div className="preview">{pic && <img src={pic} alt={`Podgląd: ${itemName({ ...it, p: d.p, name: undefined })}`} />}<p className="hint small">{cm(d.w)} × {cm(d.d)} × {cm(d.h)}</p></div>
          <Choices d={d} list={choices} onPick={(x) => setD(x)} />
        </div>
        <div className="bar"><b>{f.grid ? 'Wkłady w przegródkach' : 'Układ'}</b><span className="sum">{f.grid ? 'Kliknij przegródkę, żeby zmienić wkład' : 'Kliknij pole, żeby je zmienić'}</span></div>
        <Front cols={cols} H={d.h} at={[i, j]} edge={(f.grid?.edge ?? 0) / 100} body={fill(d.colors.body ?? '#f4f4f1')} front={fill(d.colors.front ?? '#f4f4f1')} onPick={(a, b) => setAt([a, b])} />
        <div className="modrow">
          <label className="num"><span>{f.grid ? 'Wybrana przegródka' : 'Wybrane pole'}</span><select value={cell.k} onChange={(e) => edit({ ...col, rows: col.rows.map((x, q) => (q === j ? { ...x, k: e.target.value } : x)) })}>{allowed.map((k) => <option key={k} value={k}>{CELLS[k]}</option>)}</select></label>
          {f.grid ? (
            <>
              <button className="btn" onClick={() => put(cols.map((c) => ({ ...c, rows: c.rows.map((x) => ({ ...x, k: cell.k })) })))}>Wszędzie tak samo</button>
              <button className="btn" onClick={() => put(cols.map((c) => ({ ...c, rows: c.rows.map((x, q) => (q === j ? { ...x, k: cell.k } : x)) })))}>Cały rząd</button>
              <button className="btn" onClick={() => put(cols.map((c) => ({ ...c, rows: c.rows.map((x) => ({ ...x, k: 'o' })) })))}>Wyczyść</button>
            </>
          ) : (
            <>
              {col.rows.length > 1 && <Num label="Wysokość pola" value={cell.v} k={1} min={10} max={Math.round(H)} onChange={(v) => edit(resizeRow(col, j, v, 10))} />}
              <button className="btn" disabled={col.rows.length >= f.rows || cell.v < 20} onClick={() => edit(splitRow(col, j))}>Podziel w pionie</button>
              <button className="ic danger" title="Usuń pole" aria-label="Usuń pole" disabled={col.rows.length < 2} onClick={() => put(cols.map((x, q) => (q === i ? dropRow(col, j) : x)), [i, Math.max(0, j - 1)])}><Icon n="trash" /></button>
            </>
          )}
        </div>
        {!f.grid && (
          <div className="modrow">
            {f.presets && <label className="num"><span>Gotowy układ</span><select value="" onChange={(e) => put(cols.map((x, q) => (q === i ? scaleRows(fitCol(rowsOf(e.target.value), col.w), H) : x)), [i, 0])}><option value="" disabled>Wybierz…</option>{f.presets.map(([l, s]) => <option key={l} value={s}>{l}</option>)}</select></label>}
            {f.widths.length > 1 && <label className="num"><span>Szerokość</span><select value={col.w} onChange={(e) => edit(fitCol(col, +e.target.value))}>{f.widths.map((w) => <option key={w} value={w}>{w} cm</option>)}</select></label>}
            {f.max > 1 && (
              <>
                <button className="ic" title="Przesuń w lewo" aria-label="Przesuń w lewo" disabled={!i} onClick={() => put(swap(cols, i, i - 1), [i - 1, j])}><Icon n="left" /></button>
                <button className="ic" title="Przesuń w prawo" aria-label="Przesuń w prawo" disabled={i > cols.length - 2} onClick={() => put(swap(cols, i, i + 1), [i + 1, j])}><Icon n="right" /></button>
                <button className="btn" disabled={room < 1} onClick={() => put([...cols.slice(0, i + 1), { ...col, rows: col.rows.map((x) => ({ ...x, k: x.k === 'l' ? 'r' : x.k === 'r' ? 'l' : fitCell(x.k, col.w) })) }, ...cols.slice(i + 1)], [i + 1, j])}><Icon n="plus" />Dodaj {unit}</button>
                <button className="btn" disabled={cols.length < 2} onClick={() => put(cols.filter((_, q) => q !== i), [Math.max(0, i - 1), 0])}>Usuń {unit}</button>
              </>
            )}
          </div>
        )}
        <p className="hint small">Bryła jest uproszczona. Dostępność wymiarów i kolorów sprawdź na ikea.pl.</p>
        <footer><button className="btn" onClick={onClose}>Anuluj</button><button className="btn primary" onClick={() => { onSave(d); onClose() }}>Zastosuj</button></footer>
      </div>
    </Dialog>
  )
}

/** Widok mebla z przodu z klikanymi polami. */
function Front({ cols, H, at, edge, body, front, onPick }: { cols: Col[]; H: number; at: [number, number]; edge: number; body: string; front: string; onPick: (i: number, j: number) => void }) {
  const W = cols.reduce((s, c) => s + c.w, 0) / 100 + 2 * edge
  let x = edge
  return (
    <svg className="elev" viewBox={`-0.06 -0.06 ${W + 0.12} ${H + 0.2}`} role="group" aria-label="Widok z przodu">
      <rect width={W} height={H} fill={body} stroke="#17212b" strokeWidth="0.01" />
      {cols.map((c, i) => {
        const x0 = x, w = c.w / 100, k = (H - 2 * edge) / c.rows.reduce((s, r) => s + r.v, 0)
        let y = edge
        x += w
        return (
          <g key={i}>
            {c.rows.map((r, j) => {
              const h = r.v * k, y0 = y, on = at[0] === i && at[1] === j
              y += h
              return (
                <g key={j} role="button" tabIndex={0} aria-pressed={on} aria-label={`${i + 1}. kolumna, pole ${j + 1}: ${CELLS[r.k] ?? r.k}`} onClick={() => onPick(i, j)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(i, j) } }}>
                  <Face k={r.k} x={x0} y={y0} w={w} h={h} front={front} />
                  {on && <rect x={x0 + 0.012} y={y0 + 0.012} width={w - 0.024} height={Math.max(0, h - 0.024)} fill="none" stroke="#2f6bff" strokeWidth="0.025" />}
                </g>
              )
            })}
            <text x={x0 + w / 2} y={H + 0.075} fontSize="0.075" textAnchor="middle">{Math.round(c.w)}</text>
          </g>
        )
      })}
    </svg>
  )
}
