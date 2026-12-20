import { useEffect, useMemo, useRef, useState } from 'react'
import { cn } from 'cn'

const VERT = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0., 1.); }`

/*
 * A ruled ledger sheet lying flat, seen in two-point perspective: each pixel is cast onto the ground plane, so the
 * lines converge like an architect's drawing. The horizon stays above the frame.
 *
 *  - rules    one hairline per column and row, every 4th one brighter. Lines keep their width in pixels at any depth
 *  - pulses   short lights on some of the rules: indigo along the columns, emerald along the rows
 *  - fade     everything is added to #0B0B0F and multiplied by one mask that is exactly 0 at the bottom edge
 */
const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uDpr, uTime;
out vec4 color;

const vec3 BASE = vec3(.0431, .0431, .0588);
const vec3 RULE = vec3(.62, .64, .80);
const vec3 INDIGO = vec3(.3882, .4, .9451);
const vec3 EMERALD = vec3(.0627, .7255, .5059);
const float TILT = .60, YAW = .52, FOCAL = 1.25;

float hash(float n) { return fract(sin(n * 127.1 + 11.7) * 43758.5453); }
float grain(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

/* Distance from a rule, in CSS pixels. */
float toRule(float x, float px) { return abs(fract(x - .5) - .5) / px; }

/* A light running along one rule: crisp head, short tail, long gap. */
float pulse(float across, float along, float px, float seed) {
  float id = floor(across + .5);
  float r = hash(id + seed);
  if (r < .5) return 0.;
  float gap = 11. + 9. * hash(id * 1.7 + seed);
  float s = mod(uTime * (.42 + .3 * r) - along + r * 60., gap);
  float body = smoothstep(0., .07, s) * exp(-s * 1.5);
  float d = toRule(across, px);
  return body * (exp(-d * d * .9) + .16 * exp(-d * .22));
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = (gl_FragCoord.xy - .5 * uRes) / uRes.y;

  float c = cos(TILT), s = sin(TILT);
  float down = FOCAL * s - p.y * c;
  float depth = FOCAL * c + p.y * s;
  vec2 ground = vec2(p.x, depth) * (3.4 / max(down, .02));
  ground = mat2(cos(YAW), -sin(YAW), sin(YAW), cos(YAW)) * ground;

  vec2 px = max(fwidth(ground) * uDpr, 1e-4);
  vec2 d = vec2(toRule(ground.x, px.x), toRule(ground.y, px.y));
  vec2 major = vec2(toRule(ground.x * .25, px.x * .25), toRule(ground.y * .25, px.y * .25));
  /* Rules closer than a few pixels would shimmer: they dissolve instead. */
  vec2 open = 1. - smoothstep(vec2(.05), vec2(.16), px);

  vec2 minor = (1. - smoothstep(.35, 1.15, d)) * open;
  vec2 strong = (1. - smoothstep(.35, 1.15, major)) * open;
  float rules = max(minor.x, minor.y) * .085 + max(strong.x, strong.y) * .085;

  vec3 light = RULE * rules;

  /* Calmer behind the copy: the left side when the hero is split, all of it when it is stacked. */
  float wide = smoothstep(.9, 1.3, uRes.x / uRes.y);
  float quiet = mix(.6, mix(.45, 1., smoothstep(.3, .62, uv.x)), wide);
  light += INDIGO * pulse(ground.x, ground.y, px.x, 3.) * open.x * .95 * quiet;
  light += EMERALD * pulse(ground.y, ground.x, px.y, 29.) * open.y * .7 * quiet;

  float fade = smoothstep(0., .42, uv.y) * mix(.25, 1., 1. - smoothstep(.72, 1., uv.y)) * quiet;

  vec3 col = BASE + light * fade;
  col += (grain(gl_FragCoord.xy) + grain(gl_FragCoord.xy + 53.7) - 1.) * fade / 255.;
  color = vec4(col, 1.);
}`

const MAX_DPR = 1.5
/** Draws every other frame on a 120 Hz screen: 60 fps is smooth at this speed and costs half the GPU. */
const MIN_FRAME_MS = 13
/** Where the pulses stand in the reduced-motion still. */
const STILL_AT = 14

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
  return { res: at('uRes'), dpr: at('uDpr'), time: at('uTime') }
}

/**
 * The rules of the same sheet as SVG paths, through the same camera as the shader (in units of 1000 = the height).
 * A straight line stays straight in perspective, so two projected end points are enough for each.
 */
function projectRules(major: boolean): string {
  const [c, s, cy, sy] = [Math.cos(0.6), Math.sin(0.6), Math.cos(0.52), Math.sin(0.52)]
  const [focal, height, near, far, reach] = [1.25, 3.4, 0.8, 17, 24]
  let path = ''
  for (let i = -reach; i <= reach; i++) {
    if ((i % 4 === 0) !== major) continue
    for (const column of [true, false]) {
      // Camera-space ends of the rule: x to the side, z ahead.
      const ends = [-reach * 2, reach * 2].map((j) => (column ? [i, j] : [j, i])).map(([x, y]) => [cy * x - sy * y, sy * x + cy * y])
      const [[x0, z0], [x1, z1]] = ends
      const at = (z: number) => Math.min(1, Math.max(0, (z - z0) / (z1 - z0)))
      const [from, to] = [at(near), at(far)]
      if (from === to) continue
      const points = [from, to].map((t) => {
        const z = z0 + (z1 - z0) * t
        const k = (1000 * focal) / (height * s + z * c)
        return `${(k * (x0 + (x1 - x0) * t)).toFixed(1)} ${(k * (height * c - z * s)).toFixed(1)}`
      })
      path += `M${points[0]}L${points[1]}`
    }
  }
  return path
}

/** The still for browsers without WebGL 2, and for software rendering. */
function StillSheet() {
  const [minor, major] = useMemo(() => [projectRules(false), projectRules(true)], [])
  return (
    <svg
      viewBox="-800 -500 1600 1000"
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 size-full [mask-image:linear-gradient(to_top,transparent,#000_42%,#000_72%,rgba(0,0,0,0.25))]"
      fill="none"
      stroke="#9EA3CC"
    >
      <path d={minor} strokeOpacity={0.08} vectorEffect="non-scaling-stroke" />
      <path d={major} strokeOpacity={0.16} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/**
 * The perspective ledger behind the How it works hero, drawn by one raw WebGL fragment shader (no library).
 *
 * It draws only while it is on screen, in a visible tab and with motion allowed. Otherwise the loop is stopped, not
 * idling, and the last frame stays up. With reduced motion it draws one still frame.
 */
export function LedgerFlowCanvas({ className }: { className?: string }) {
  const host = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const el = host.current
    if (!el) return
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

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    // Kept here and changed only by the event: reading `motion.matches` on every frame can make Chrome skip the event.
    let reduced = motion.matches
    let dpr = 1
    let raf = 0
    let last = 0
    let clock = 0
    let onScreen = true

    const draw = () => {
      if (!uniforms || gl.isContextLost()) return
      gl.uniform2f(uniforms.res, canvas.width, canvas.height)
      gl.uniform1f(uniforms.dpr, dpr)
      gl.uniform1f(uniforms.time, STILL_AT + clock / 1000)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      if (last && now - last < MIN_FRAME_MS) return
      // Counts drawn time only, so the pulses pick up where they paused.
      clock += last ? now - last : 16
      last = now
      draw()
    }

    const sync = () => {
      const run = onScreen && !document.hidden && !reduced && uniforms !== null
      if (run && !raf) {
        last = 0
        raf = requestAnimationFrame(frame)
      } else if (!run && raf) {
        cancelAnimationFrame(raf)
        raf = 0
      }
    }

    // Repaints in the same frame, because resizing clears the canvas.
    const resize = new ResizeObserver(([entry]) => {
      dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR)
      const w = Math.max(1, Math.round(entry.contentRect.width * dpr))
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
    const onMotion = (e: MediaQueryListEvent) => {
      reduced = e.matches
      sync()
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
    document.addEventListener('visibilitychange', sync)
    motion.addEventListener('change', onMotion)
    canvas.addEventListener('webglcontextlost', onLost)
    canvas.addEventListener('webglcontextrestored', onRestored)

    return () => {
      cancelAnimationFrame(raf)
      resize.disconnect()
      view.disconnect()
      document.removeEventListener('visibilitychange', sync)
      motion.removeEventListener('change', onMotion)
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      canvas.remove()
      // Browsers cap live contexts; give this one back now instead of waiting for garbage collection.
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }, [])

  return (
    <div ref={host} aria-hidden className={cn('pointer-events-none absolute inset-0 overflow-hidden bg-[#0B0B0F]', className)}>
      {failed && <StillSheet />}
    </div>
  )
}
