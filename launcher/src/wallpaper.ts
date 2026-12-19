import { esc } from './ui'
import { tx } from './render'

export interface WallpaperOption {
  id: string
  label: string
  img: string
}

export const WALLPAPERS: readonly WallpaperOption[] = [
  { id: 'keyart', label: 'Key Art', img: '/assets/gta6_banner.jpg' },
  { id: 'vice', label: 'Vice City', img: '/assets/Vice_City_01.jpg' },
  { id: 'gellhorn', label: 'Port Gellhorn', img: '/assets/Port_Gellhorn_01.jpg' },
  { id: 'jasonlucia', label: 'Jason & Lucia', img: '/assets/Jason_and_Lucia_08.jpg' },
  { id: 'keys', label: 'Leonida Keys', img: '/assets/Leonida_Keys_01.jpg' },
]

const WP_KEY = 'copains_wallpaper'
const CYCLE_KEY = 'copains_wallpaper_cycle'

let wpIndex = 0
let wpFrontIsA = true
let wpTimer: number | undefined

export function savedWallpaperId(): string {
  try {
    return localStorage.getItem(WP_KEY) || 'keyart'
  } catch {
    return 'keyart'
  }
}

export function isWallpaperCycling(): boolean {
  try {
    return localStorage.getItem(CYCLE_KEY) !== '0'
  } catch {
    return true
  }
}

export function setWallpaperCycling(enabled: boolean): void {
  try {
    localStorage.setItem(CYCLE_KEY, enabled ? '1' : '0')
  } catch { /* ignore */ }
  resetWallpaperCycle()
}

export function crossfadeToWallpaper(index: number): void {
  wpIndex = ((index % WALLPAPERS.length) + WALLPAPERS.length) % WALLPAPERS.length
  const wp = WALLPAPERS[wpIndex]

  for (const btn of document.querySelectorAll<HTMLElement>('.bg-thumb')) {
    btn.classList.toggle('active', btn.dataset.wp === wp.id)
  }
  try {
    localStorage.setItem(WP_KEY, wp.id)
  } catch { /* ignore */ }

  const imgA = document.getElementById('bg-artwork-a') as HTMLImageElement | null
  const imgB = document.getElementById('bg-artwork-b') as HTMLImageElement | null
  if (!imgA || !imgB) return

  const incoming = wpFrontIsA ? imgB : imgA
  const outgoing = wpFrontIsA ? imgA : imgB

  const triggerSwap = () => {
    incoming.classList.add('active')
    outgoing.classList.remove('active')
    wpFrontIsA = !wpFrontIsA
  }

  if (incoming.getAttribute('src') === wp.img && incoming.complete) {
    triggerSwap()
    return
  }

  incoming.src = wp.img
  if (typeof incoming.decode === 'function') {
    incoming.decode().then(triggerSwap).catch(triggerSwap)
  } else {
    incoming.onload = triggerSwap
  }
}

export function resetWallpaperCycle(): void {
  if (wpTimer !== undefined) {
    window.clearInterval(wpTimer)
    wpTimer = undefined
  }
  if (!isWallpaperCycling()) return
  wpTimer = window.setInterval(() => {
    crossfadeToWallpaper(wpIndex + 1)
  }, 6000)
}

export function applyWallpaper(id: string): void {
  const idx = WALLPAPERS.findIndex(item => item.id === id)
  if (idx < 0) return
  crossfadeToWallpaper(idx)
  resetWallpaperCycle()
}

export function initWallpaper(): void {
  const saved = savedWallpaperId()
  const startIdx = Math.max(0, WALLPAPERS.findIndex(item => item.id === saved))
  wpIndex = startIdx
  wpFrontIsA = true

  const imgA = document.getElementById('bg-artwork-a') as HTMLImageElement | null
  const imgB = document.getElementById('bg-artwork-b') as HTMLImageElement | null
  if (imgA) {
    imgA.src = WALLPAPERS[startIdx].img
    imgA.classList.add('active')
  }
  if (imgB) {
    imgB.src = WALLPAPERS[(startIdx + 1) % WALLPAPERS.length].img
    imgB.classList.remove('active')
  }
  resetWallpaperCycle()
}

export function renderWallpaperPickerHtml(): string {
  const current = savedWallpaperId()
  return `
    <div class="setting-row" data-row-key="launcherWallpaper">
      <div class="setting-info">
        <span class="setting-label">${tx('Launcher background')}</span>
        <p class="setting-desc">${tx('Choose the GTA VI artwork shown on the main launcher screen.')}</p>
      </div>
      <div class="setting-control-cell">
        <div class="bg-picker" id="bg-picker">
          ${WALLPAPERS.map(w => `
            <button type="button" class="bg-thumb${w.id === current ? ' active' : ''}" data-wp="${esc(w.id)}">
              <img src="${esc(w.img)}" alt="${esc(w.label)}">
              <span>${esc(w.label)}</span>
            </button>
          `).join('')}
        </div>
      </div>
    </div>`
}
