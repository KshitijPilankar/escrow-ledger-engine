import { useEffect, useRef, useState } from 'react'
import { cn } from 'cn'
import { useMedia } from '@/lib/use-media'

const VERT = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0., 1.); }`

/** CSS pixels between two rings. The still below draws the same rings. */
const GAP = 84

/*
 * The dial of a vault door, seen from the front:
 *
 *  - rings   hairline circles around one centre, the same distance apart
 *  - ticks   a degree scale on the inside of every second ring: long every 30 degrees, middling every 10
 *  - arcs    one slow light on each ring, indigo and emerald in pairs, neighbours turning opposite ways
 *  - aim     the rings and ticks around the mouse light up, and the centre leans towards it by a few pixels
 *  - fade    everything is added to #0B0B0F and multiplied by one mask that is exactly 0 at the bottom edge
 */
const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes, uCentre, uAim;
uniform float uDpr, uTime;
out vec4 color;

const vec3 BASE = vec3(.0431, .0431, .0588);
const vec3 RULE = vec3(.62, .64, .80);
const vec3 INDIGO = vec3(.3882, .4, .9451);
const vec3 EMERALD = vec3(.0627, .7255, .5059);
const float GAP = ${GAP}., TAU = 6.2831853;

float hash(float n) { return fract(sin(n * 127.1 + 11.7) * 43758.5453); }
float grain(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

/* A hairline at distance d, in CSS pixels. Exactly one device pixel on a 1x screen. */
float hair(float d) { return clamp(.5 * max(1., uDpr * .75) + .5 - d * uDpr, 0., 1.); }

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  /* CSS pixels from the top left. */
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  vec2 d = p - uCentre;
  float r = length(d);
  float angle = atan(d.y, d.x);

  float ring = max(1., floor(r / GAP + .5));
  float R = ring * GAP;
  float dr = r - R;
  float rule = hair(abs(dr));

  /* Wider rings carry finer scales, so the ticks stay 10 to 25 px apart. */
  float count = R < 260. ? 72. : R < 700. ? 180. : 360.;
  float at = angle / TAU * count;
  float n = floor(at + .5);
  float deg = abs(n) * 360. / count;
  float major = 1. - step(.5, mod(deg + .1, 30.));
  float size = major > .5 ? 22. : mod(deg + .1, 10.) < .5 ? 13. : 7.;
  float scale = 1. - mod(ring, 2.);
  float tick = hair(abs(at - n) / count * TAU * r) * step(-size, dr) * step(dr, 0.) * (1. - rule) * scale;

  vec3 light = RULE * (rule * .1 + tick * (.1 + .07 * major));

  vec2 q = p - uAim;
  light += INDIGO * (tick * .6 + rule * .28) * exp(-dot(q, q) / 32000.);

  /* Calmer behind the copy: the left side when the hero is split, all of it when it is stacked. */
  float wide = smoothstep(.9, 1.3, uRes.x / uRes.y);
  float quiet = mix(.6, mix(.4, 1., smoothstep(.28, .6, uv.x)), wide);

  float h = hash(ring + 3.);
  float turn = mod(ring, 2.) < .5 ? 1. : -1.;
  float head = h * 19. + uTime * turn * (26. + 18. * hash(ring * 1.7)) / R;
  float behind = mod((head - angle) * turn, TAU) * R;
  float arc = smoothstep(0., 14., behind) * exp(-behind / (110. + R * .28));
  vec3 tint = mod(floor(ring / 2.), 2.) < .5 ? INDIGO : EMERALD;
  light += tint * arc * (rule * 1.05 + tick * .8 + .06 * exp(-abs(dr) * .16)) * quiet;

  float fade = smoothstep(0., .42, uv.y) * mix(.3, 1., 1. - smoothstep(.78, 1., uv.y)) * quiet;
  vec3 col = BASE + light * fade;
  col += (grain(gl_FragCoord.xy) + grain(gl_FragCoord.xy + 53.7) - 1.) * fade / 255.;
  color = vec4(col, 1.);
}`

/** Enough for one-pixel lines on phones and Retina screens; the shader has no loops, so the extra pixels are cheap. */
const MAX_DPR = 2
const FRAME_MS = 1000 / 60
/** Where the dial sits: behind the card, which is on the right from this width up and below the copy under it. */
const SPLIT = 1024
const CENTRE = { split: [0.67, 0.47], stacked: [0.5, 0.64] } as const

function build(gl: WebGL2RenderingContext) {
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.bindAttribLocation(program, 0, 'a')
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  // One oversized triangle covers the viewport without a diagonal seam.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const at = (name: string) => gl.getUniformLocation(program, name)
  return { res: at('uRes'), dpr: at('uDpr'), time: at('uTime'), centre: at('uCentre'), aim: at('uAim') }
}

const RINGS = Array.from({ length: 14 }, (_, i) => i + 1)
/** [ring, start angle, length in degrees, colour] of the lights that stand still. */
const STILL_ARCS = [
  [3, 196, 70, '#10B981'],
  [4, 300, 62, '#6366F1'],
  [6, 12, 40, '#10B981'],
  [7, 222, 34, '#6366F1'],
] as const

/** The same dial as plain SVG circles, with four arcs standing still. For reduced motion and no WebGL 2. */
function StillDial() {
  return (
    <div className="absolute inset-0 [mask-image:linear-gradient(to_top,transparent,#000_42%,#000_78%,rgba(0,0,0,0.3))]" data-still>
      <svg width={1} height={1} fill="none" className="absolute top-[64%] left-1/2 overflow-visible lg:top-[47%] lg:left-[67%]">
        {RINGS.map((ring) => {
          const r = ring * GAP
          const step = r < 260 ? 5 : r < 700 ? 2 : 1
          // One pixel of this ring in degrees: the dash that makes a tick.
          const px = 360 / (2 * Math.PI * r)
          return (
            <g key={ring} stroke="#9EA3CC" strokeOpacity={0.1}>
              <circle r={r} />
              {ring % 2 === 0 && <circle r={r - 4} pathLength={360} strokeWidth={7} strokeDasharray={`${px} ${step - px}`} />}
            </g>
          )
        })}
        {STILL_ARCS.map(([ring, from, length, color]) => (
          <circle key={ring} r={ring * GAP} pathLength={360} stroke={color} strokeOpacity={0.45} strokeDasharray={`${length} ${360 - length}`} transform={`rotate(${from})`} />
        ))}
      </svg>
    </div>
  )
}

/**
 * The vault dial behind the Security hero, drawn by one raw WebGL fragment shader (no library).
 *
 * It draws only while it is on screen and in a visible tab. Otherwise the loop is stopped, not idling, and the last
 * frame stays up. With reduced motion no context is created at all. Expects to span the full width of the window and
 * to start at the top of the page.
 */
export function VaultPerimeterCanvas({ className }: { className?: string }) {
  const host = useRef<HTMLDivElement>(null)
  const still = useMedia('(prefers-reduced-motion: reduce)')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const el = host.current
    if (!el || still) return
    // Created here, not in JSX: a released context can never be handed back to a remounted <canvas>.
    const canvas = document.createElement('canvas')
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity 600ms ease-out'
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
      // Software rendering would burn the CPU on a full-width shader: the still is the better picture there.
      failIfMajorPerformanceCaveat: true,
    })
    let uniforms = gl && build(gl)
    setFailed(!uniforms)
    if (!gl || !uniforms) return
    el.append(canvas)

    let dpr = 1
    let raf = 0
    let last = 0
    let due = 0
    let clock = 0
    let onScreen = true
    const centre = { x: 0, y: 0 }
    /** The mouse, or null until there is one: the aim then drifts by itself. */
    let mouse: { x: number; y: number } | null = null
    let aim: { x: number; y: number } | null = null

    /** A slow walk around the dial, outside the card. */
    const drift = () => ({ x: centre.x + Math.cos(clock * 0.11 - 2.2) * 430, y: centre.y + Math.sin(clock * 0.11 - 2.2) * 290 })

    const draw = () => {
      if (!uniforms || gl.isContextLost()) return
      const at = aim ?? drift()
      gl.uniform2f(uniforms.res, canvas.width, canvas.height)
      gl.uniform1f(uniforms.dpr, dpr)
      gl.uniform1f(uniforms.time, clock)
      gl.uniform2f(uniforms.centre, centre.x + (at.x - centre.x) * 0.014, centre.y + (at.y - centre.y) * 0.014)
      gl.uniform2f(uniforms.aim, at.x, at.y)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      // At most 60 draws a second on any screen. Keeping the schedule, not the gap, averages 60 on 144 Hz too.
      if (now < due - 2) return
      due = Math.max(due, now - FRAME_MS) + FRAME_MS
      // Counts drawn time only, so the arcs pick up where they paused.
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0
      last = now
      clock += dt
      const target = mouse ?? drift()
      const from = aim ?? target
      const ease = 1 - Math.exp(-dt * 2.5)
      aim = { x: from.x + (target.x - from.x) * ease, y: from.y + (target.y - from.y) * ease }
      draw()
    }

    const sync = () => {
      const run = onScreen && !document.hidden && uniforms !== null
      if (run && !raf) {
        last = 0
        due = 0
        raf = requestAnimationFrame(frame)
      } else if (!run && raf) {
        cancelAnimationFrame(raf)
        raf = 0
      }
    }

    // Repaints in the same frame, because resizing clears the canvas.
    const resize = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      const [x, y] = window.innerWidth >= SPLIT ? CENTRE.split : CENTRE.stacked
      centre.x = width * x
      centre.y = height * y
      dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR)
      const w = Math.max(1, Math.round(width * dpr))
      const h = Math.max(1, Math.round(height * dpr))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
        gl.viewport(0, 0, w, h)
      }
      draw()
      canvas.style.opacity = '1'
    })
    const view = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting
      sync()
    })
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') mouse = { x: e.pageX, y: e.pageY }
    }
    const onLeave = () => {
      mouse = null
    }
    const onLost = (e: Event) => {
      e.preventDefault()
      uniforms = null
      canvas.style.visibility = 'hidden'
      setFailed(true)
      sync()
    }
    const onRestored = () => {
      uniforms = build(gl)
      if (!uniforms) return
      gl.viewport(0, 0, canvas.width, canvas.height)
      draw()
      canvas.style.visibility = ''
      setFailed(false)
      sync()
    }

    resize.observe(el)
    view.observe(el)
    window.addEventListener('pointermove', onMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)
    document.addEventListener('visibilitychange', sync)
    canvas.addEventListener('webglcontextlost', onLost)
    canvas.addEventListener('webglcontextrestored', onRestored)

    return () => {
      cancelAnimationFrame(raf)
      resize.disconnect()
      view.disconnect()
      window.removeEventListener('pointermove', onMove)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      document.removeEventListener('visibilitychange', sync)
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      canvas.remove()
      // Browsers cap live contexts; give this one back now instead of waiting for garbage collection.
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }, [still])

  return (
    <div ref={host} aria-hidden className={cn('pointer-events-none absolute inset-0 overflow-hidden bg-[#0B0B0F]', className)}>
      {(still || failed) && <StillDial />}
    </div>
  )
}
