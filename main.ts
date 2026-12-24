import * as T from 'three'
import {
  grid,
  profiles,
  gap,
  difficultyNames,
  difficultyIds,
  makers,
  defaults,
  tick,
  order,
  limit,
  dt,
  clamp,
} from './race'
import {
  L,
  pos,
  yaw,
  elevation,
  circuits,
  homeTrack,
  active as track,
} from './track'
import { circuit, studio } from './environment'
import { controls } from './controls'
import { engine } from './sound'
import { bike, display, fetchModel } from './bike'
const $ = (s: string) => document.getElementById(s)!
const header = document.querySelector('header')!
let prefs = { ...defaults, quality: 0, sound: false }
try {
  Object.assign(prefs, JSON.parse(localStorage.neonV3 || '{}'))
} catch {}
if (!Number.isInteger(prefs.venue) || !circuits[prefs.venue])
  prefs.venue = homeTrack
function save() {
  try {
    localStorage.neonV3 = JSON.stringify(prefs)
  } catch {}
}
let cfg = { ...prefs },
  field = grid(cfg, Math.floor(Math.random() * 4294967296))
let me = field[cfg.slot] ?? field[0]
const camera = new T.PerspectiveCamera(42, 1, 0.045, 850)
const show = studio()
let world: ReturnType<typeof circuit>,
  models: ReturnType<typeof bike>[] = []
let state = 'home',
  angle = -1.05,
  zoom = 1,
  spin = true,
  preview: T.Group,
  clock = 0,
  carry = 0,
  grade = 2,
  finishTime = 0
let motor: ReturnType<typeof engine> | undefined
function sound() {
  if (prefs.sound && !motor) motor = engine()
  $('sound').textContent = prefs.sound ? 'SONIDO ON' : 'SONIDO OFF'
}
const control = controls(pause, () => {
  prefs.sound = !prefs.sound
  sound()
  save()
})
function screen(next: string) {
  state = next
  control.reset()
  const active = ['race', 'pause', 'results'].includes(state)
  header.hidden = active || state !== 'home'
  $('driver').hidden = active || state === 'settings'
  $('panel').hidden = !['config', 'settings'].includes(state)
  $('home').hidden = state !== 'home'
  $('hud').hidden = state !== 'race'
  $('overlay').hidden = !['pause', 'results'].includes(state)
  ;(document.activeElement as HTMLElement)?.blur()
  if (state !== 'race') motor?.(false, me, field, false)
}
const roster = $('name') as HTMLSelectElement
for (const p of profiles)
  roster.add(new Option('#' + p.number + '  ' + p.name, String(p.id)))
roster.onchange = () => select(roster.selectedIndex - prefs.person)
let showRider = true
const riderToggle = document.createElement('button')
riderToggle.id = 'toggleRider'
riderToggle.textContent = 'Ver solo moto'
riderToggle.onclick = () => {
  showRider = !showRider
  updateDisplay()
}
$('driver').append(riderToggle)
function updateDisplay() {
  riderToggle.textContent = showRider ? 'Ver solo moto' : 'Ver con piloto'
  for (const obj of preview.children)
    if (!['Frame', 'Front', 'Rear', 'Fork'].includes(obj.name))
      obj.visible = showRider
}
function select(n = 0) {
  prefs.person = (prefs.person + n + 22) % 22
  const p = profiles[prefs.person],
    spec = makers[p.brand]
  $('brand').textContent = p.team
  roster.selectedIndex = prefs.person
  roster.disabled = false
  $('stats').textContent =
    spec.name +
    ' ' +
    spec.model +
    '  ·  POTENCIA ' +
    Math.round(spec.power * 95) +
    '   ·   AGARRE ' +
    Math.round(spec.grip * 95)
  if (preview) show.remove(preview)
  preview = display(p)
  updateDisplay()
  show.add(preview)
  save()
}
function panel(settings: boolean) {
  screen(settings ? 'settings' : 'config')
  $('subtitle').textContent = settings ? 'AJUSTES' : 'CARRERA RÁPIDA / 2026'
  $('circuitCard').hidden = settings
  $('options').replaceChildren()
  function choice(
    label: string,
    items: string[],
    index: number,
    set: (i: number) => void,
  ) {
    const row = document.createElement('label'),
      list = document.createElement('select')
    row.textContent = label
    for (const value of items) list.add(new Option(value))
    list.selectedIndex = index
    list.onchange = () => {
      set(list.selectedIndex)
      save()
    }
    row.append(list)
    $('options').append(row)
  }
  if (settings) {
    choice(
      'Gráficos',
      ['Automático', 'Bajo', 'Alto', 'Ultra'],
      prefs.quality,
      (v) => (prefs.quality = v),
    )
    choice('Sonido', ['Desactivado', 'Activado'], Number(prefs.sound), (v) => {
      prefs.sound = !!v
      sound()
    })
  } else {
    choice(
      'Vueltas',
      ['1', '3', '5'],
      [1, 3, 5].indexOf(prefs.laps),
      (v) => (prefs.laps = [1, 3, 5][v]),
    )
    choice(
      'Salida',
      ['Primera', 'Intermedia', 'Última', 'Aleatoria'],
      [0, 11, 21, -1].indexOf(prefs.slot),
      (v) => (prefs.slot = [0, 11, 21, -1][v]),
    )
    choice(
      'Rivales',
      difficultyNames,
      difficultyIds.indexOf(prefs.difficulty),
      (v) => {
        prefs.difficulty = difficultyIds[v]
        explain()
      },
    )
    const note = document.createElement('small')
    note.id = 'difficultyNote'
    function explain() {
      note.textContent = [
        'Ritmo tranquilo. Frenadas tempranas y más errores.',
        'Ritmo medio. Adelantamientos con margen.',
        'Más rebufo y duelos en las frenadas.',
        'Reacciones rápidas y trazadas precisas.',
        'Máxima aceleración y frenadas al límite.',
        'Ajusta el nivel entre carreras según tu posición final.',
      ][difficultyIds.indexOf(prefs.difficulty)]
    }
    explain()
    $('options').append(note)
    choice(
      'Ambiente',
      ['Mañana', 'Mediodía', 'Atardecer', 'Lluvia'],
      prefs.weather,
      (v) => (prefs.weather = v),
    )
  }
  choice(
    'Dirección',
    ['Manual', 'Asistida'],
    Number(prefs.assist),
    (v) => (prefs.assist = !!v),
  )
  choice(
    'Cambio',
    ['Automático', 'Manual'],
    Number(prefs.manual),
    (v) => (prefs.manual = !!v),
  )
  $('accept').textContent = settings ? 'Guardar' : 'Salir a pista'
  if (settings) $('accept').focus()
  else venue.focus({ preventScroll: true })
  $('panel').scrollTop = 0
}
function begin() {
  const change = cfg.venue !== prefs.venue
  cfg = { ...prefs }
  if (cfg.slot < 0) cfg.slot = Math.floor(Math.random() * 22)
  field = grid(cfg, Math.floor(Math.random() * 4294967296))
  clearIncidents()
  me = field[cfg.slot]
  for (const m of models) world.scene.remove(m.group)
  if (!world || change) {
    world?.dispose()
    world = circuit()
    layout = raceMap()
  }
  models = field.map((r) => bike(r))
  for (const m of models) world.scene.add(m.group)
  world.weather(cfg.weather)
  world.sun.castShadow = grade === 2 && cfg.weather !== 3
  clock = -3.2 - Math.random() * 1.5
  carry = 0
  finishTime = 0
  $('shifts').hidden = !cfg.manual
  sound()
  screen('race')
}
function pause() {
  if (state === 'race') {
    screen('pause')
    $('status').textContent = track.title.toUpperCase()
    $('title').textContent = 'PAUSA'
    $('results').innerHTML =
      '← → Dirección · ↑ Gas · ↓ Freno<br>Q / E Marchas · P Pausa'
    $('resume').textContent = 'Continuar'
    $('resume').focus()
  } else if (state === 'pause') screen('race')
  else if (state !== 'home') screen('home')
}
const fmt = (n: number) =>
  Math.floor(n / 60) + ':' + (n % 60).toFixed(2).padStart(5, '0')
function result() {
  screen('results')
  const sorted = order(field),
    rank = sorted.indexOf(me) + 1
  const key =
    'neonPace3-' +
    track.title +
    '-' +
    [
      cfg.laps,
      cfg.weather,
      cfg.slot,
      cfg.assist,
      cfg.manual,
      cfg.difficulty,
      me.p.brand,
    ].join('-')
  let best = me.done
  try {
    best = Math.min(Number(localStorage.getItem(key)) || best, best)
    localStorage.setItem(key, String(best))
  } catch {}
  if (cfg.difficulty === 3) {
    prefs.adaptive = clamp(prefs.adaptive + (11.5 - rank) / 31, -1, 3)
    save()
  }
  $('status').textContent =
    'RÉCORD ' + fmt(best) + ' · ' + track.title.toUpperCase()
  $('title').textContent = 'P' + rank + ' / 22    ' + fmt(me.done)
  $('resume').textContent = 'Repetir'
  const stats = document.createElement('small')
  stats.className = 'summary'
  stats.textContent =
    me.passes +
    ' adelantamientos · ' +
    me.collisions +
    ' contactos · ' +
    me.excursions +
    ' salidas'
  $('results').replaceChildren(stats)
  sorted.forEach((r, i) => {
    const row = document.createElement('div')
    row.innerHTML =
      '<div>' +
      (i + 1) +
      '. ' +
      r.p.name +
      '</div><div>' +
      (r.done ? fmt(r.done) : 'En pista') +
      '</div>'
    if (r === me) row.className = 'mine'
    $('results').append(row)
  })
  $('resume').focus()
}
$('back').onclick = $('exit').onclick = () => screen('home')
$('pause').onclick = pause
$('resume').onclick = () => (state === 'results' ? begin() : pause())
$('accept').onclick = () => (state === 'settings' ? screen('home') : begin())
const map = ($('map') as HTMLCanvasElement).getContext('2d')!
// Fit each layout independently without stretching its proportions.
function diagram(
  points: number[][],
  width: number,
  height: number,
  inset: number,
) {
  const xs = points.map((p) => p[0]),
    zs = points.map((p) => p[1])
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...zs),
    bottom = Math.max(...zs)
  const scale = Math.min(
    (width - 2 * inset) / (right - left),
    (height - 2 * inset) / (bottom - top),
  )
  function project(x: number, z: number): [number, number] {
    return [
      width / 2 + (x - (left + right) / 2) * scale,
      height / 2 + (z - (top + bottom) / 2) * scale,
    ]
  }
  const road = new Path2D()
  for (const [x, z] of points) road.lineTo(...project(x, z))
  road.closePath()
  return { project, road }
}
const venue = $('venue') as HTMLSelectElement
circuits.forEach((c, i) =>
  venue.add(
    new Option(
      String(i + 1).padStart(2, '0') + ' · ' + c.gp + ' / ' + c.title,
      String(i),
    ),
  ),
)
function updateVenue() {
  const c = circuits[prefs.venue]
  venue.selectedIndex = prefs.venue
  const stats =
    (c.length / 1000).toFixed(3).replace('.', ',') +
    ' KM  /  ' +
    c.turns +
    ' CURVAS'
  $('venueName').textContent = '2026  /  ' + c.name.toUpperCase()
  $('venueTitle').textContent = c.title.toUpperCase()
  $('venueTitle').style.fontSize = Math.min(1, 8 / c.title.length) + 'em'
  $('venueStats').textContent = stats + '  /  22 PILOTOS'
  $('trackInfo').textContent = stats
  $('trackName').textContent = c.name
  const canvas = $('trackPreview') as HTMLCanvasElement
  const ctx = canvas.getContext('2d')!
  const { road, project } = diagram(c.points, canvas.width, canvas.height, 10)
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = '#72fff1'
  ctx.lineWidth = 4
  ctx.lineJoin = 'round'
  ctx.stroke(road)
  ctx.fillStyle = '#ff3861'
  ctx.beginPath()
  ctx.arc(...project(c.points[0][0], c.points[0][1]), 7, 0, 2 * Math.PI)
  ctx.fill()
}
venue.onchange = () => {
  prefs.venue = venue.selectedIndex
  updateVenue()
  save()
}
updateVenue()
function raceMap() {
  const points = []
  for (let i = 0; i < L; i += 5) {
    const p = pos(i)
    points.push([p.x, p.z])
  }
  return diagram(points, 370, 180, 14)
}
let layout = raceMap()
function xy(d: number) {
  const p = pos(d)
  return layout.project(p.x, p.z)
}
const alertLine = document.createElement('div')
alertLine.id = 'incident'
$('hud').append(alertLine)
let alertUntil = 0,
  priority = 0
const hitCounts = new Uint16Array(22),
  offCounts = new Uint16Array(22)
function clearIncidents() {
  hitCounts.fill(0)
  offCounts.fill(0)
  alertUntil = priority = 0
  alertLine.textContent = ''
}
function incidents() {
  for (const r of field) {
    const id = r.p.id,
      hit = r.collisions > hitCounts[id],
      outside = r.excursions > offCounts[id]
    if (!hit && !outside) continue
    hitCounts[id] = r.collisions
    offCounts[id] = r.excursions
    if (r === me) {
      if (hit) control.vibrate(r.lastSeverity)
      continue
    }
    const distance = gap(r.d - me.d)
    if (distance < -12 || distance > 145) continue
    const importance = outside ? 3 : 2
    if (clock < alertUntil && importance <= priority) continue
    alertLine.textContent =
      '#' +
      r.p.number +
      ' ' +
      r.p.name +
      ' · ' +
      (outside ? 'Salida de pista' : 'Contacto')
    alertUntil = clock + 2.35
    priority = importance
  }
  if (clock >= alertUntil) alertLine.textContent = ''
}
function hud() {
  incidents()
  const wet = cfg.weather === 3
  $('lights').textContent = clock < 0 ? '● ● ● ● ●' : clock < 0.8 ? '¡YA!' : ''
  $('speed').textContent = Math.round(me.v * 3.6).toString()
  $('time').textContent = fmt(Math.max(0, clock))
  $('lap').textContent =
    'VUELTA ' +
    Math.min(cfg.laps, Math.max(1, 1 + Math.floor(me.d / L))) +
    ' / ' +
    cfg.laps
  const sorted = order(field),
    rank = sorted.indexOf(me)
  $('place').textContent = rank + 1 + ' / 22'
  const first = clamp(rank - 1, 0, 19)
  const panel = $('positions')
  const list = sorted.slice(first, first + 3)
  const signature =
    list.map((r) => r.p.id).join('-') + '/' + first + '/' + me.p.id
  if (panel.dataset.key !== signature) {
    panel.dataset.key = signature
    panel.replaceChildren(
      ...list.map(({ p }, i) => {
        const row = document.createElement('div')
        const place = document.createElement('b')
        place.textContent = String(first + i + 1)
        row.append(
          place,
          p.name[0] + '. ' + p.name.split(' ').slice(1).join(' '),
        )
        row.style.borderLeftColor = '#' + p.paint.toString(16).padStart(6, '0')
        if (p === me.p) row.className = 'local'
        return row
      }),
    )
  }
  $('gear').textContent = String(me.gear)
  $('rpm').style.width = me.rpm * 100 + '%'
  $('hint').textContent =
    clock < 0
      ? 'MANTÉN EL ACELERADOR'
      : me.blocked
        ? me.x > 0
          ? '← GIRA A LA IZQUIERDA'
          : 'GIRA A LA DERECHA →'
        : me.contact > 0
          ? me.lastSeverity > 0.58
            ? 'IMPACTO FUERTE'
            : 'CONTACTO'
          : Math.abs(me.x) > 7.95
            ? 'VUELVE A PISTA'
            : me.v > limit(me.d + me.v * 0.45, wet) + 1
              ? 'FRENA'
              : me.v < 1
                ? 'ACELERA'
                : me.draft > 0.34
                  ? 'REBUFO'
                  : ''
  map.clearRect(0, 0, 370, 180)
  map.strokeStyle = '#090920'
  map.lineWidth = 11
  map.stroke(layout.road)
  map.strokeStyle = '#c9e8ff'
  map.lineWidth = 5
  map.stroke(layout.road)
  const [fx, fz] = xy(0)
  map.fillStyle = '#ffdc66'
  map.fillRect(fx - 5, fz - 5, 10, 10)
  for (const r of [...field, me]) {
    map.fillStyle = r === me ? '#ff2056' : '#57ffff'
    map.beginPath()
    map.arc(...xy(r.d), r === me ? 11 : 4, 0, 7)
    map.fill()
    if (r === me) {
      map.lineWidth = 3
      map.strokeStyle = 'white'
      map.stroke()
    }
  }
  if (!me.contact && Math.abs(me.x) > 7 && me.v > 6) control.vibrate(0.18)
}
function drive(delta: number) {
  carry += delta
  while (carry >= dt) {
    carry -= dt
    clock += dt
    if (clock >= 0) tick(field, clock, cfg, control.read())
    if (me.done) {
      finishTime = me.done
      break
    }
  }
  const scene = world.scene
  field.forEach((r, i) => {
    const m = models[i]
    const dist = Math.abs(r.d - me.d),
      near = Math.abs(dist - L * Math.round(dist / L))
    m.group.visible = near < 310 && (!r.done || r === me)
    if (!m.group.visible) return
    m.group.position.copy(pos(r.d, r.x))
    m.group.rotation.order = 'YXZ'
    m.group.rotation.y = yaw(r.d) - Math.atan2(r.dx, r.v + 9) - r.kick * 0.083
    m.group.rotation.x = Math.atan(
      (elevation(r.d + 1) - elevation(r.d - 1)) * 0.5,
    )
    m.move(r === me ? 0 : Math.max(0.01, near), grade, cfg.weather === 3)
  })
  const d = me.d,
    x = me.x,
    jitter =
      (Math.abs(x) > 7
        ? Math.sin(clock * 115) * 0.04 * Math.min(1, me.v / 9)
        : 0) +
      me.impact * 0.081 * Math.sin(clock * 54)
  camera.fov = 52 + me.v * 0.214 + (camera.aspect < 1 ? 10 : 0)
  camera.position.copy(
    pos(
      d - 3.63 + me.load * 0.15,
      x - me.kick * 0.24,
      1.83 + me.load * 0.15 + jitter,
    ),
  )
  camera.lookAt(pos(d + 7, x * 0.92, 0.76))
  camera.rotateZ(-me.lean * 0.095 + me.kick * 0.051)
  world.update(camera.position, clock, field)
  hud()
  motor?.(cfg.sound, me, field, cfg.weather === 3)
  if (finishTime) result()
  return scene
}
function garage(delta: number) {
  const pad = navigator.getGamepads?.()[0]
  if (pad && Math.abs(pad.axes[0]) > 0.15) {
    spin = false
    angle += pad.axes[0] * delta * 2
  }
  if (pad && Math.abs(pad.axes[3]) > 0.15)
    zoom = clamp(zoom + pad.axes[3] * delta, 0.64, 1.3)
  if (spin) angle += delta * 0.085
  const narrow = camera.aspect <= 1
  const r =
    zoom *
    (narrow
      ? Math.max(5.85, 3.22 / camera.aspect)
      : Math.max(3.75, 4.66 / camera.aspect))
  camera.fov = 39
  camera.position.set(r * Math.sin(angle), 1.04, -r * Math.cos(angle))
  camera.lookAt(0, showRider ? 0.735 : 0.565, 0)
  camera.setViewOffset(
    innerWidth,
    innerHeight,
    narrow ? 0 : -innerWidth * 0.18,
    narrow ? innerHeight * 0.234 : 0,
    innerWidth,
    innerHeight,
  )
  return show
}
async function setup() {
  if ('gpu' in navigator) {
    try {
      const { WebGPURenderer } = await import('three/webgpu')
      const gpu = new WebGPURenderer({ antialias: true })
      await gpu.init()
      if ('isWebGPUBackend' in gpu.backend) {
        gpu.render(show, camera)
        return gpu
      }
      gpu.dispose()
    } catch (e) {
      console.warn('WebGPU', e)
    }
  }
  return new T.WebGLRenderer({ antialias: true })
}
async function boot() {
  $('sound').textContent = prefs.sound ? 'SONIDO ON' : 'SONIDO OFF'
  await fetchModel(0)
  select()
  let renderer = await setup()
  function attachRenderer() {
    const canvas = renderer.domElement as HTMLCanvasElement
    document.body.prepend(canvas)
    renderer.shadowMap.enabled = true
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.04
    document.body.dataset.renderer =
      renderer instanceof T.WebGLRenderer ? 'WebGL' : 'WebGPU'
    let prevX = 0,
      pinch = 0
    const fingers = new Map<number, number>()
    const width = () =>
      Math.abs(
        Array.from(fingers.values())[0] - Array.from(fingers.values())[1],
      )
    canvas.onlostpointercapture = (e) => fingers.delete(e.pointerId)
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId)
      spin = false
      prevX = e.clientX
      fingers.set(e.pointerId, e.clientX)
      pinch = width()
    }
    canvas.onpointermove = (e) => {
      if (canvas.hasPointerCapture(e.pointerId)) {
        fingers.set(e.pointerId, e.clientX)
        if (fingers.size === 2) {
          zoom = clamp(zoom + (pinch - width()) * 0.003, 0.64, 1.3)
          pinch = width()
        } else angle -= (e.clientX - prevX) * 0.013
        prevX = e.clientX
      }
    }
    canvas.onwheel = (e) => (zoom = clamp(zoom + e.deltaY * 0.001, 0.64, 1.3))
  }
  attachRenderer()
  // Some adapters slow down as soon as the field starts moving.
  // Switch at most once, only in automatic quality and with the tab visible.
  let attempted = false
  function switchToWebGL() {
    attempted = true
    const gpu = renderer
    let gl: T.WebGLRenderer
    try {
      gl = new T.WebGLRenderer({ antialias: true })
    } catch {
      return
    }
    // Three.js keeps material disposal callbacks on the previous backend.
    // Release that scene before disposing its pipelines. Preserve the running
    // race, rider rigs and camera while rebuilding only track-owned objects.
    for (const model of models) world.scene.remove(model.group)
    world.dispose()
    renderer = gl
    world = circuit()
    for (const model of models) world.scene.add(model.group)
    world.weather(cfg.weather)
    attachRenderer()
    resize()
    ;(gpu.domElement as HTMLCanvasElement).remove()
    gpu.dispose()
  }
  $('prev').onclick = () => select(-1)
  $('next').onclick = () => select(1)
  $('settings').onclick = () => panel(true)
  $('start').onclick = () => panel(false)
  let auto = innerWidth < 950 ? 1 : 2,
    frames = 0,
    elapsed = 0
  function resize() {
    grade = prefs.quality ? prefs.quality - 1 : auto
    if (world) world.sun.castShadow = grade === 2 && cfg.weather !== 3
    renderer.setPixelRatio(
      Math.min([0.85, 1.25, 1.75][grade], devicePixelRatio),
    )
    renderer.setSize(innerWidth, innerHeight)
    camera.aspect = innerWidth / innerHeight
  }
  window.onresize = resize
  resize()
  let last = performance.now(),
    previous = ''
  function frame(now: number) {
    const frameSeconds = (now - last) / 1000
    const delta = Math.min(0.12, frameSeconds)
    last = now
    control.poll()
    if (state === 'pause' || state === 'results') {
      requestAnimationFrame(frame)
      return
    }
    if (previous !== state) {
      frames = elapsed = 0
      resize()
      previous = state
    }
    camera.clearViewOffset()
    const scene = state === 'race' ? drive(delta) : garage(delta)
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
    if (state === 'race' && !prefs.quality) {
      elapsed += Math.min(frameSeconds, 0.25)
      frames++
      if (
        !attempted &&
        !(renderer instanceof T.WebGLRenderer) &&
        elapsed > 1.8 &&
        frames / elapsed < 23 &&
        !document.hidden
      ) {
        auto = Math.min(1, auto)
        switchToWebGL()
        frames = elapsed = 0
      }
      if (elapsed > 4) {
        if (frames / elapsed < 41 && auto > 0) {
          auto--
          resize()
        }
        frames = elapsed = 0
      }
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
  await Promise.all([fetchModel(1), fetchModel(2)])
  $('start').removeAttribute('disabled')
  $('start').textContent = 'Carrera rápida'
}
boot().catch((e) => {
  console.error(e)
  $('start').textContent = 'Error de carga · revisa WebGL 2'
})
