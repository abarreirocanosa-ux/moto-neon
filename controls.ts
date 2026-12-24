import { clamp } from './race'
const $ = (s: string) => document.getElementById(s)!
export function controls(pause: () => void, sound: () => void) {
  const keys = new Set<string>()
  let steer = 0,
    gas = 0,
    brake = 0,
    shift = 0,
    filtered = 0
  let gamepad: Gamepad | undefined,
    old: boolean[] = []
  const stick = $('stick'),
    thumb = stick.firstElementChild as HTMLElement
  // One owner per control keeps the steering independent of the pedals.
  const held = new Map<HTMLElement, number>()
  function release(element: HTMLElement) {
    const id = held.get(element)
    if (id === undefined) return
    held.delete(element)
    element.classList.remove('held')
    if (element.hasPointerCapture(id)) element.releasePointerCapture(id)
    if (element === stick) {
      steer = 0
      thumb.style.transform = ''
    }
    if (element.id === 'gas') gas = 0
    if (element.id === 'brake') brake = 0
  }
  function reset() {
    keys.clear()
    for (const element of held.keys()) release(element)
    steer = gas = brake = shift = filtered = 0
  }
  function touch(value: boolean) {
    $('pad').hidden = !value
    $('hud').classList.toggle('touch', value)
  }
  touch(
    navigator.maxTouchPoints > 0 || matchMedia('(any-pointer: coarse)').matches,
  )
  addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') touch(true)
  })
  function drag(e: PointerEvent) {
    if (held.get(stick) !== e.pointerId) return
    const box = stick.getBoundingClientRect()
    const travel = (stick.clientWidth - thumb.offsetWidth) / 2
    const x = clamp(
      (e.clientX - box.left - box.width / 2) / Math.max(1, travel),
      -1,
      1,
    )
    const pressure = Math.max(0, Math.abs(x) - 0.07) / 0.93
    steer = Math.sign(x) * pressure * (0.65 + 0.35 * pressure)
    thumb.style.transform = 'translateX(' + x * travel + 'px)'
  }
  stick.onpointermove = drag
  for (const id of ['stick', 'gas', 'brake', 'up', 'down']) {
    const element = $(id)
    element.oncontextmenu = (e) => e.preventDefault()
    element.onpointerdown = (e) => {
      if (held.has(element) || e.button !== 0) return
      e.preventDefault()
      element.setPointerCapture(e.pointerId)
      held.set(element, e.pointerId)
      element.classList.add('held')
      if (id === 'stick') drag(e)
      else if (id === 'gas') gas = 1
      else if (id === 'brake') brake = 1
      else shift = id === 'up' ? 1 : -1
    }
    const end = (e: PointerEvent) => {
      if (held.get(element) === e.pointerId) release(element)
    }
    element.onpointerup = end
    element.onpointercancel = end
    element.onlostpointercapture = end
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !$('hud').hidden) pause()
  })
  function nav(code: string) {
    const list = Array.from(
      document.querySelectorAll<HTMLElement>('button:enabled,select'),
    ).filter((b) => b.offsetWidth && b.offsetHeight)
    const k = list.indexOf(document.activeElement as HTMLElement)
    const active = list[k]
    if (!list.length) return
    if (code === 'Enter') {
      ;(active ?? $('start')).click()
      return
    }
    const dir = ['ArrowUp', 'ArrowLeft'].includes(code) ? -1 : 1
    if (['ArrowLeft', 'ArrowRight'].includes(code)) {
      if (active instanceof HTMLSelectElement) {
        active.selectedIndex =
          (active.selectedIndex + dir + active.length) % active.length
        active.dispatchEvent(new Event('change'))
      } else if (!$('driver').hidden) $(dir > 0 ? 'next' : 'prev').click()
    } else list[(k + dir + list.length) % list.length]?.focus()
  }
  window.onkeydown = (e) => {
    if (e.repeat) return
    if (e.code === 'Escape' || e.code === 'KeyP') {
      pause()
      return
    }
    if ($('hud').hidden) {
      if (e.target instanceof HTMLSelectElement) return
      if (e.code === 'Enter' || e.code.startsWith('Arrow')) {
        e.preventDefault()
        nav(e.code)
      }
      return
    }
    e.preventDefault()
    keys.add(e.code)
    if (e.code === 'KeyQ') shift = -1
    if (e.code === 'KeyE') shift = 1
  }
  window.onkeyup = (e) => keys.delete(e.code)
  window.onblur = () => {
    reset()
    if (!$('hud').hidden) pause()
  }
  window.addEventListener('gamepaddisconnected', () => {
    reset()
    if (!$('hud').hidden) pause()
  })
  function poll() {
    if (!navigator.getGamepads) return
    gamepad = Array.from(navigator.getGamepads()).find((p) => !!p) ?? undefined
    const buttons = gamepad?.buttons.map((b) => b.pressed) ?? []
    const pressed = (i: number) => buttons[i] && !old[i]
    if (pressed(9) || pressed(1)) pause()
    else if ($('hud').hidden) {
      if (pressed(0)) nav('Enter')
      ;['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].forEach((k, i) => {
        if (pressed(i + 12)) nav(k)
      })
    } else if (pressed(4) || pressed(5)) shift = pressed(4) ? -1 : 1
    if (!held.size && buttons.some(Boolean)) touch(false)
    old = buttons
  }
  function read() {
    const axis = gamepad?.axes[0] ?? 0
    const key =
      Number(keys.has('ArrowRight') || keys.has('KeyD')) -
      Number(keys.has('ArrowLeft') || keys.has('KeyA'))
    filtered += (key - filtered) * 0.065
    const input = {
      gas: Math.max(
        gas,
        Number(keys.has('ArrowUp') || keys.has('KeyW')),
        gamepad?.buttons[7]?.value ?? 0,
      ),
      brake: Math.max(
        brake,
        Number(keys.has('ArrowDown') || keys.has('KeyS') || keys.has('Space')),
        gamepad?.buttons[6]?.value ?? 0,
      ),
      steer: held.has(stick) ? steer : Math.abs(axis) > 0.11 ? axis : filtered,
      shift,
    }
    shift = 0
    return input
  }
  let buzz = 0
  function vibrate(force: number) {
    if (force < 0.55 && performance.now() - buzz < 270) return
    buzz = performance.now()
    gamepad?.vibrationActuator
      ?.playEffect?.('dual-rumble', {
        duration: Math.round(90 + force * 215),
        strongMagnitude: force,
        weakMagnitude: Math.min(1, force + 0.23),
      })
      .catch(() => {})
  }
  $('sound').onclick = sound
  return { poll, read, reset, vibrate }
}
