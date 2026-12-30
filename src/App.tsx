import { useEffect, useRef, useState } from 'react'
import { itemName, resolve } from './catalog/items'
import { demoProject } from './model/demo'
import { openingType } from './model/openings'
import { decodeProject } from './model/share'
import { deserialize, download, fileName, listProjects, saveProject, serialize } from './model/storage'
import { useStore, type Tool } from './model/store'
import type { RoomType } from './model/types'
import { Scene } from './scene/Scene'
import { clearDraft, screenshot, stage } from './scene/stage'
import { Icon, Seg } from './ui/bits'
import { Catalog } from './ui/Catalog'
import { CustomDialog, ProjectsDialog, RoomDialog, TextureDialog } from './ui/dialogs'
import { CalibBox, loadUnderlay } from './ui/Extras'
import { Inspector } from './ui/Inspector'
import { HallDialog } from './ui/HallDialog'
import { KitchenDialog } from './ui/KitchenDialog'
import { CompareDialog, CostDialog, DocsDialog, RenderDialog, ShareDialog } from './ui/Reports'
import { Compass } from './ui/Surroundings'
import { watchIssues } from './ui/useIssues'

type Dlg = { k: 'room'; type?: RoomType; wallId?: string } | { k: 'texture'; use: (id: string) => void } | { k: 'kitchen' | 'hall'; group?: string; wallId?: string } | { k: 'custom' | 'projects' | 'cost' | 'docs' | 'share' | 'compare' | 'render' } | null

export function App() {
  const s = useStore(), [dlg, setDlg] = useState<Dlg>(null), file = useRef<HTMLInputElement>(null)
  const { set, say } = s

  useEffect(() => { document.title = `${s.project.name} – Rzut` }, [s.project.name])
  useEffect(() => { clearDraft() }, [s.tool, s.view])
  useEffect(() => { if (!s.toast) return; const t = setTimeout(() => useStore.setState({ toast: null }), s.toast.bad ? 6000 : 4000); return () => clearTimeout(t) }, [s.toast])

  useEffect(() => watchIssues(), [])

  const openCopy = async ({ project, library }: ReturnType<typeof deserialize>) => {
    const cur = useStore.getState().project, known = (await listProjects().catch(() => [])).some((m) => m.id === cur.id)
    if (known) await saveProject(cur).catch(() => {})
    s.mergeLibrary(library)
    s.open(project)
    await saveProject(project).catch(() => {})
    say(`Wczytano „${project.name}”.${known ? ' Poprzedni projekt jest na liście projektów.' : ''}`)
  }
  const importFile = async (f?: File) => {
    if (!f) return
    if (f.type.startsWith('image/')) return loadUnderlay(f)
    try { await openCopy(deserialize(await f.text())) } catch (e) { say((e as Error).message, true) }
  }
  // projekt z linku: po wczytaniu znika z adresu, żeby odświeżenie nie tworzyło kolejnych kopii
  useEffect(() => {
    if (!s.ready) return
    const read = async () => {
      const code = location.hash.match(/^#p=([\w-]+)$/)?.[1]
      if (!code) return
      history.replaceState(null, '', location.pathname + location.search)
      try { await openCopy(await decodeProject(code)) } catch (e) { say((e as Error).message, true) }
    }
    void read()
    addEventListener('hashchange', read)
    return () => removeEventListener('hashchange', read)
  }, [s.ready])
  const tool = (t: Tool) => { clearDraft(); set({ tool: s.tool === t ? 'select' : t, placing: null, calib: null, ...(t === 'area' ? (s.view === 'walk' ? { view: '3d' as const } : {}) : t !== 'select' && t !== 'measure' ? { view: '2d' as const } : {}) }) }

  if (!s.ready) return null
  const hint = s.view === 'walk' ? 'Chodzenie: W A S D lub strzałki. Przeciągnij, aby się rozejrzeć. Esc kończy spacer.'
    : s.placing?.kind === 'item' ? `Wstawiasz: ${itemName(s.placing.item)}. Kliknij miejsce, R obraca, Shift wstawia seryjnie, Esc anuluje.`
    : s.placing ? `${openingType(s.placing.type).name}: kliknij ścianę. Shift wstawia seryjnie, Esc anuluje.`
    : s.tool === 'measure' ? 'Miarka: kliknij dwa punkty. Łapie narożniki, otwory i meble. Shift trzyma linię prosto.'
    : s.tool === 'rect' ? 'Przeciągnij po przekątnej, aby narysować pomieszczenie.'
    : s.tool === 'poly' ? 'Klikaj kolejne narożniki. Zamknij, klikając pierwszy punkt lub Enter.'
    : s.tool === 'attach' ? 'Kliknij ścianę, do której ma przylegać zaznaczone pomieszczenie.'
    : s.tool === 'area' ? 'Przeciągnij prostokąt wokół mebli, które chcesz zaznaczyć.'
    : s.calib ? 'Wpisz, ile centymetrów ma wskazany odcinek.'
    : s.tool === 'scale' ? 'Kliknij na planie dwa końce odcinka, którego długość znasz, na przykład jednej ściany.'
    : s.tool === 'plan' ? 'Przeciągnij podkład w odpowiednie miejsce. Esc kończy.' : ''

  return (
    <div className="app" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f && !dlg) void importFile(f) }}>
      <header className="top">
        <img src="./icon.svg" alt="" width="28" height="28" />
        <input className="title" aria-label="Nazwa projektu" value={s.project.name} onChange={(e) => s.live((d) => { d.name = e.target.value })} />
        <button className="btn ghost" onClick={() => setDlg({ k: 'projects' })}><Icon n="folder" />Projekty</button>
        <span className="gap" />
        <Seg label="Widok" value={s.view} onChange={(view) => set({ view, placing: null, tool: 'select' })} options={[['2d', 'Rzut 2D'], ['3d', 'Widok 3D'], ['walk', 'Spacer']]} />
        <span className="gap" />
        <button className="btn ghost" onClick={() => setDlg({ k: 'cost' })}><Icon n="list" />Kosztorys</button>
        <button className="btn ghost" title="Dokumentacja do PDF" onClick={() => setDlg({ k: 'docs' })}><Icon n="print" />PDF</button>
        <button className="btn ghost" title="Udostępnij linkiem" onClick={() => setDlg({ k: 'share' })}><Icon n="link" />Link</button>
        <button className="btn ghost" onClick={() => file.current!.click()}>Importuj</button>
        <button className="btn primary" onClick={() => { download(fileName(s.project.name) + '.rzut.json', serialize(s.project, s.library)); say('Projekt zapisany do pliku razem z własnymi meblami i teksturami.') }}>Eksportuj</button>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = '' }} />
      </header>

      <Catalog onNewRoom={(type) => setDlg({ k: 'room', type })} onCustom={() => setDlg({ k: 'custom' })} onKitchen={() => setDlg({ k: 'kitchen' })} onHall={() => setDlg({ k: 'hall' })} />

      <main className={'stage' + (s.tool !== 'select' || s.placing ? ' cross' : '')}>
        <Scene />
        <div className="tools" role="toolbar" aria-label="Narzędzia">
          <button className="ic" aria-pressed={s.tool === 'select'} title="Zaznaczanie (Esc)" aria-label="Zaznaczanie" onClick={() => tool('select')}><Icon n="cursor" /></button>
          <button className="ic" aria-pressed={s.tool === 'area'} title="Zaznacz kilka mebli (albo Shift i klikanie)" aria-label="Zaznacz obszar" onClick={() => tool('area')}><Icon n="area" /></button>
          <button className="ic tape" aria-pressed={s.tool === 'measure'} title="Miarka (M)" aria-label="Miarka" onClick={() => tool('measure')}><Icon n="tape" /></button>
          <button className="ic" aria-pressed={s.tool === 'rect'} title="Narysuj pomieszczenie" aria-label="Narysuj prostokątne pomieszczenie" onClick={() => tool('rect')}><Icon n="rect" /></button>
          <button className="ic" aria-pressed={s.tool === 'poly'} title="Narysuj dowolny kształt" aria-label="Narysuj pomieszczenie o dowolnym kształcie" onClick={() => tool('poly')}><Icon n="poly" /></button>
          <hr />
          <button className="ic" disabled={!s.past.length} title="Cofnij (Ctrl/⌘+Z)" aria-label="Cofnij" onClick={s.undo}><Icon n="undo" /></button>
          <button className="ic" disabled={!s.future.length} title="Ponów (Ctrl/⌘+Shift+Z)" aria-label="Ponów" onClick={s.redo}><Icon n="redo" /></button>
          <hr />
          <button className="ic" title="Pokaż całość" aria-label="Pokaż całość" onClick={() => stage.fit?.()}><Icon n="fit" /></button>
          <button className="ic" title="Zapisz obraz PNG" aria-label="Zapisz obraz" onClick={async () => { const b = await screenshot(); b ? download(fileName(s.project.name) + '.png', b) : say('Nie udało się zapisać obrazu.', true) }}><Icon n="camera" /></button>
          <button className="ic" title="Dokładny obraz z miękkimi cieniami" aria-label="Dokładny obraz" disabled={!s.project.rooms.length} onClick={() => setDlg({ k: 'render' })}><Icon n="render" /></button>
        </div>
        <CalibBox />
        {s.view === '2d' && s.project.rooms.length > 0 && <div className="northmark" title="Strony świata ustawisz w panelu projektu: Otoczenie i strony świata"><Compass north={s.project.north ?? 0} size={64} /></div>}
        {hint && <p className="status" role="status">{hint}</p>}
        {!s.project.rooms.length && s.tool === 'select' && !s.calib && !s.project.underlay && s.view !== 'walk' && <div className="empty"><h2>Zacznij od pierwszego pomieszczenia</h2><p>Podaj wymiary albo narysuj je na planie. Kolejne dobudujesz do jego ścian.</p><div className="row2"><button className="btn primary" onClick={() => setDlg({ k: 'room', type: 'living' })}>Podaj wymiary</button><button className="btn" onClick={() => tool('rect')}>Narysuj</button></div><label className="btn wide filebtn"><Icon n="image" />Wczytaj plan mieszkania jako podkład<input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void loadUnderlay(f) }} /></label></div>}
        <div className="viewbar">
          {s.view === '3d' && <label>Ściany<select value={s.wallMode} onChange={(e) => set({ wallMode: e.target.value as 'auto' })}><option value="auto">Odsłaniaj wnętrze</option><option value="full">Wszystkie</option><option value="low">Przycięte do 1 m</option></select></label>}
          {s.view !== '2d' && <label>Pora dnia<input type="range" min={5} max={22} step={0.25} value={s.hour} onChange={(e) => set({ hour: +e.target.value })} /><output>{Math.floor(s.hour)}:{String(Math.round((s.hour % 1) * 60)).padStart(2, '0')}</output></label>}
          {s.view !== 'walk' && <label className="check"><input type="checkbox" checked={s.dims} onChange={(e) => set({ dims: e.target.checked })} />Wymiary</label>}
          {s.view !== 'walk' && <label className="check"><input type="checkbox" checked={s.snap} onChange={(e) => set({ snap: e.target.checked })} />Przyciąganie</label>}
          {s.project.items.some((i) => resolve(i.ref).gen === 'inst') && <label className="check"><input type="checkbox" checked={s.inst} onChange={(e) => set({ inst: e.target.checked })} />Instalacje</label>}
          {s.view !== 'walk' && <label className="check"><input type="checkbox" checked={s.checks} onChange={(e) => set({ checks: e.target.checked })} />Kolizje</label>}
        </div>
        {s.toast && <p key={s.toast.n} className={'toast' + (s.toast.bad ? ' bad' : '')} role="alert">{s.toast.text}</p>}
      </main>

      <Inspector onNewRoom={(type, wallId) => setDlg({ k: 'room', type, wallId })} onTexture={(use) => setDlg({ k: 'texture', use })} onKitchen={(group, wallId) => setDlg({ k: group && useStore.getState().project.halls?.[group] ? 'hall' : 'kitchen', group, wallId })} onHall={(wallId) => setDlg({ k: 'hall', wallId })} onCompare={() => setDlg({ k: 'compare' })} />

      {dlg?.k === 'room' && <RoomDialog type={dlg.type} wallId={dlg.wallId} onClose={() => setDlg(null)} onAdded={() => requestAnimationFrame(() => stage.fit?.())} />}
      {dlg?.k === 'custom' && <CustomDialog onClose={() => setDlg(null)} />}
      {dlg?.k === 'texture' && <TextureDialog onAdded={dlg.use} onClose={() => setDlg(null)} />}
      {dlg?.k === 'projects' && <ProjectsDialog demo={demoProject} onClose={() => setDlg(null)} />}
      {dlg?.k === 'hall' && <HallDialog group={dlg.group} wallId={dlg.wallId} onClose={() => setDlg(null)} />}
      {dlg?.k === 'kitchen' && <KitchenDialog group={dlg.group} wallId={dlg.wallId} onClose={() => setDlg(null)} />}
      {dlg?.k === 'cost' && <CostDialog onClose={() => setDlg(null)} />}
      {dlg?.k === 'docs' && <DocsDialog onClose={() => setDlg(null)} />}
      {dlg?.k === 'share' && <ShareDialog onClose={() => setDlg(null)} />}
      {dlg?.k === 'compare' && <CompareDialog onClose={() => setDlg(null)} />}
      {dlg?.k === 'render' && <RenderDialog onClose={() => setDlg(null)} />}
    </div>
  )
}
