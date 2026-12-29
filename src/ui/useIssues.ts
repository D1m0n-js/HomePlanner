import { create } from 'zustand'
import { findIssues, type Issue } from '../model/checks'
import { useStore } from '../model/store'

/** Wyniki kontroli liczone z opóźnieniem, żeby nie spowalniać przeciągania. */
export const useIssues = create<{ list: Issue[] }>(() => ({ list: [] }))
let timer: ReturnType<typeof setTimeout> | undefined
const run = () => { const s = useStore.getState(); try { useIssues.setState({ list: s.ready && s.checks ? findIssues(s.project) : [] }) } catch (e) { console.warn('Kontrola układu nie powiodła się', e); useIssues.setState({ list: [] }) } }
export function watchIssues() {
  run()
  return useStore.subscribe((a, b) => { if (a.project !== b.project || a.checks !== b.checks || a.library !== b.library || a.ready !== b.ready) { clearTimeout(timer); timer = setTimeout(run, a.project.id === b.project.id && a.checks === b.checks ? 350 : 0) } })
}
