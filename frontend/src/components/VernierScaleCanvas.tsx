import { useEffect, useId, useRef, useState } from 'react'
import { cn } from 'cn'
import { useMedia } from '@/lib/use-media'

const VERT = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0., 1.); }`

/*
 * A stack of vernier scales. Every ratio line carries two sets of ticks, as on a caliper:
 *
 *  - above   the main scale, fixed, one tick every 16 px
 *  - below   the sliding scale, ten ticks in the space of nine. Its ticks meet the main ones at one point, and moving
 *            that point 10 px takes a slide of only 1 px. The point follows the mouse, so the field answers very quietly
 *  - pulses  one slow light on each line, indigo and emerald in turn, which also lights the ticks it passes
 *  - fade    everything is added to #0B0B0F and multiplied by one mask that is exactly 0 at the bottom edge
 */
const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uDpr, uTime, uAim;
out vec4 color;

const vec3 BASE = vec3(.0431, .0431, .0588);
const vec3 RULE = vec3(.62, .64, .80);
const vec3 INDIGO = vec3(.3882, .4, .9451);
const vec3 EMERALD = vec3(.0627, .7255, .5059);
const float GAP = 96., MAIN = 16., SLIDE = 14.4;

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
  /* CSS pixels from the top left, with pixel centres on whole numbers so the lines stay sharp. */
  vec2 p = vec2(gl_FragCoord.x - .5, uRes.y - gl_FragCoord.y - .5) / uDpr;
  float origin = floor(.5 * uRes.x / uDpr);

  float line = floor(p.y / GAP);
  float dy = p.y - (line + .5) * GAP;
  float rule = hair(abs(dy));

  float fixedAt = (p.x - origin) / MAIN;
  float slideAt = (p.x - uAim) / SLIDE + (uAim - origin) / MAIN;
  float at = dy < 0. ? fixedAt : slideAt;
  float n = floor(at + .5);
  float tenth = mod(abs(n), 10.);
  float major = 1. - step(.5, tenth);
  float size = major > .5 ? 26. : abs(tenth - 5.) < .5 ? 17. : 9.;
  float tick = hair(abs(at - n) * (dy < 0. ? MAIN : SLIDE)) * step(abs(dy), size) * (1. - rule);

  vec3 light = RULE * (rule * .11 + tick * (.085 + .06 * major));

  /* Where the two scales meet, close to the aim. */
  float meet = 1. - smoothstep(.02, .16, abs(fract(fixedAt - slideAt + .5) - .5));
  float near = (p.x - uAim) / 110.;
  light += INDIGO * tick * meet * exp(-near * near) * .6;

  /* Calmer behind the copy: the left side when the hero is split, all of it when it is stacked. */
  float wide = smoothstep(.9, 1.3, uRes.x / uRes.y);
  float quiet = mix(.6, mix(.45, 1., smoothstep(.3, .62, uv.x)), wide);

  float r = hash(line + 5.);
  float turn = mod(line, 2.);
  float along = turn < .5 ? p.x : uRes.x / uDpr - p.x;
  float s = mod(uTime * (34. + 26. * r) - along + r * 3000., 1150. + 650. * hash(line * 1.7 + 2.));
  float glow = smoothstep(0., 60., s) * exp(-s / 170.);
  light += (turn < .5 ? INDIGO : EMERALD) * glow * (rule * 1.15 + tick * .75 + .07 * exp(-abs(dy) * .16)) * quiet;

  float fade = smoothstep(0., .42, uv.y) * mix(.3, 1., 1. - smoothstep(.78, 1., uv.y)) * quiet;
  vec3 col = BASE + light * fade;
  col += (grain(gl_FragCoord.xy) + grain(gl_FragCoord.xy + 53.7) - 1.) * fade / 255.;
  color = vec4(col, 1.);
}`

/** Enough for one-pixel lines on phones and Retina screens; the shader has no loops, so the extra pixels are cheap. */
const MAX_DPR = 2
const FRAME_MS = 1000 / 60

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
  return { res: at('uRes'), dpr: at('uDpr'), time: at('uTime'), aim: at('uAim') }
}

/** Ten ticks of one scale: up from the line for the main scale, down from it for the sliding one. */
const ticks = (pitch: number, side: 1 | -1) =>
  Array.from({ length: 10 }, (_, i) => `M${(i * pitch + 0.5).toFixed(1)} 48v${side * (i === 0 ? 26 : i === 5 ? 17 : 9)}`).join('')

/** The same scales as two small SVG tiles, with two lights standing still. For reduced motion and no WebGL 2. */
function StillScale() {
  const id = useId()
  return (
    <svg className="absolute inset-0 size-full [mask-image:linear-gradient(to_top,transparent,#000_42%,#000_78%,rgba(0,0,0,0.3))]" fill="none" data-still>
      <defs>
        <pattern id={`${id}-main`} width={160} height={96} patternUnits="userSpaceOnUse">
          <path d={`M0 48.5h160${ticks(16, -1)}`} stroke="#9EA3CC" strokeOpacity={0.1} />
        </pattern>
        <pattern id={`${id}-slide`} width={144} height={96} patternUnits="userSpaceOnUse">
          <path d={ticks(14.4, 1)} stroke="#9EA3CC" strokeOpacity={0.1} />
        </pattern>
        {(['#6366F1', '#10B981'] as const).map((color, i) => (
          <linearGradient key={color} id={`${id}-light-${i}`}>
            <stop offset="0" stopColor={color} stopOpacity={0} />
            <stop offset="0.85" stopColor={color} stopOpacity={0.75} />
            <stop offset="1" stopColor={color} stopOpacity={0} />
          </linearGradient>
        ))}
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id}-main)`} />
      <rect width="100%" height="100%" fill={`url(#${id}-slide)`} />
      <rect x="52%" y={144} width="26%" height={1} fill={`url(#${id}-light-0)`} />
      <rect x="70%" y={240} width="22%" height={1} fill={`url(#${id}-light-1)`} />
    </svg>
  )
}

/**
 * The calibrated scale behind the calculator hero, drawn by one raw WebGL fragment shader (no library).
 *
 * It draws only while it is on screen and in a visible tab. Otherwise the loop is stopped, not idling, and the last
 * frame stays up. With reduced motion no context is created at all. Expects to span the full width of the window.
 */
export function VernierScaleCanvas({ className }: { className?: string }) {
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
    let width = window.innerWidth
    /** The mouse, or null until there is one: the aim then drifts by itself. */
    let mouse: number | null = null
    let aim = width * 0.68

    const draw = () => {
      if (!uniforms || gl.isContextLost()) return
      gl.uniform2f(uniforms.res, canvas.width, canvas.height)
      gl.uniform1f(uniforms.dpr, dpr)
      gl.uniform1f(uniforms.time, clock)
      gl.uniform1f(uniforms.aim, aim)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      // At most 60 draws a second on any screen. Keeping the schedule, not the gap, averages 60 on 144 Hz too.
      if (now < due - 2) return
      due = Math.max(due, now - FRAME_MS) + FRAME_MS
      // Counts drawn time only, so the pulses pick up where they paused.
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0
      last = now
      clock += dt
      const target = mouse ?? width * (0.68 + 0.14 * Math.sin(clock * 0.16))
      aim += (target - aim) * (1 - Math.exp(-dt * 2.5))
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
      dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR)
      width = entry.contentRect.width
      const w = Math.max(1, Math.round(width * dpr))
      const h = Math.max(1, Math.round(entry.contentRect.height * dpr))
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
      if (e.pointerType === 'mouse') mouse = e.clientX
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
      {(still || failed) && <StillScale />}
    </div>
  )
}
