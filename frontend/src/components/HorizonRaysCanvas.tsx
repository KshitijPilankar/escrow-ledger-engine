import { useEffect, useRef } from 'react'
import { cn } from 'cn'

const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'

/*
 * One full-bleed quad. Lengths are in hero widths, so the planet keeps its curve at every size;
 * `dp` is the distance above the rim in CSS pixels, so the rim line is equally thin on every screen.
 *
 *  - sky     #0B0B0F, planet #07070A
 *  - rim     1-2 px champagne line, a short gold halo, a wide indigo atmosphere; brightest at the crown
 *  - rays    noise over the polar angle around the light. The angle swings like a pendulum, anti-clockwise
 *            first from t = 0, ~17 degrees each way in a 57 s cycle; a finer layer trails it for depth
 *  - grain   triangular noise around one 8-bit step: it dithers the dark gradients instead of banding
 */
const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uDpr, uTime, uRise, uApex;

const vec3 SKY = vec3(.0431, .0431, .0588);
const vec3 PLANET = vec3(.0275, .0275, .0392);
const vec3 GOLD = vec3(.9098, .7882, .6078);
const vec3 INDIGO = vec3(.3882, .4, .9451);
const vec3 DEEP = vec3(.3098, .2745, .8980);

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  return noise(p) * .55 + noise(p * vec2(2.3, 1.4) + 17.) * .3 + noise(p * vec2(5.1, 1.9) + 41.) * .15;
}

void main() {
  float w = uRes.x, sky = uRes.y / w;
  float css = w / uDpr;
  vec2 p = vec2(gl_FragCoord.x / w - .5, gl_FragCoord.y / w);
  float apex = (uApex - 70. * (1. - uRise)) / css;

  const float R = 1.1, PIVOT = .3;
  vec2 q = p - vec2(0., apex - R);
  float d = length(q) - R;
  float dp = d * css;
  float up = max(dp, 0.);
  float outside = smoothstep(-.8, .8, dp);
  float side = q.x / (d + R);
  float crown = exp(-side * side * 15.);

  float t = uTime * .36 + 24.; // noise drift, breath and grain run at ~1/3 speed, from the same first frame
  float sweep = .30 * sin(uTime * .11);
  float trail = .20 * sin(uTime * .11 - .5);
  float lit = side + sweep * .35;
  float glow = exp(-lit * lit * 15.);

  vec2 v = p - vec2(0., apex - PIVOT);
  float theta = atan(v.y, v.x);
  float a = theta - sweep, b = theta - trail;
  float n = fbm(vec2(a * 9., t * .05 + length(v) * .35));
  float m = fbm(vec2(a * 4. + 60., t * .035));
  float f = fbm(vec2(b * 17. + 120., t * .06));
  float rays = smoothstep(.36, .76, n) * smoothstep(.24, .66, m);
  rays = rays * (.72 + .5 * smoothstep(.34, .7, f)) + smoothstep(.46, .8, f) * .16;
  float reach = d / min(sky, 1.1);
  float breath = .9 + .1 * sin(t * .32);
  rays *= exp(-max(reach, 0.) * 3.4) * (.3 + .7 * glow) * breath;

  vec3 col = SKY;
  col += DEEP * exp(-up / 210.) * (.1 + .2 * crown) * breath;
  col += INDIGO * exp(-up / 64.) * (.07 + .2 * crown);
  col = mix(col, mix(GOLD * .8, INDIGO, smoothstep(.02, .34, reach)), rays * .46);
  col = mix(col, GOLD * .86, exp(-up / 24.) * .46 * glow);
  col = mix(col, GOLD * 1.06, exp(-up / 1.7) * (.2 + .78 * glow));

  vec3 ground = PLANET + INDIGO * exp(min(dp, 0.) / 46.) * .035 * crown;
  col = mix(ground, col, outside);
  col = mix(SKY, col, uRise);

  vec2 g = gl_FragCoord.xy + fract(t * vec2(.71, .37)) * 91.;
  col += (hash(g) + hash(g + 53.7) - 1.) * 2.2 / 255.;
  gl_FragColor = vec4(col, 1.);
}`

/** The clean still that shows when WebGL is missing or the GPU drops the context. Same planet, same apex. */
const still = (apex: number) =>
  `radial-gradient(circle at 50% calc(100% - ${apex}px + 110vw), #07070A calc(110vw - 1px), #E8C99B 110vw, rgba(232,201,155,0.26) calc(110vw + 3px), rgba(99,102,241,0.24) calc(110vw + 34px), rgba(79,70,229,0.1) calc(110vw + 150px), transparent calc(110vw + 380px)), #0B0B0F`

const MAX_DPR = 1.5
/** The light moves so slowly that ~30 fps looks the same as 60 and costs half the GPU. */
const FRAME_MS = 30
const RISE_MS = 1800

function build(gl: WebGLRenderingContext) {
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
  return { res: at('uRes'), dpr: at('uDpr'), time: at('uTime'), rise: at('uRise'), apex: at('uApex') }
}

/**
 * Planetary horizon with slow volumetric light, drawn by one raw WebGL fragment shader (no library).
 * `apex` is the height of the horizon's crown above the bottom edge, in CSS pixels.
 *
 * It draws only while it is on screen, in a visible tab and with motion allowed. Otherwise the loop is
 * stopped, not idling, and the last frame stays up.
 */
export function HorizonRaysCanvas({ apex = 250, className }: { apex?: number; className?: string }) {
  const host = useRef<HTMLDivElement>(null)
  const apexRef = useRef(apex)
  const redraw = useRef<(() => void) | null>(null)

  useEffect(() => {
    const el = host.current
    if (!el) return
    // Created here, not in JSX: a released context can never be handed back to a remounted <canvas>.
    const canvas = document.createElement('canvas')
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
      // Software rendering would burn the CPU on a full-screen shader: the still is the better picture there.
      failIfMajorPerformanceCaveat: true,
    })
    let uniforms = gl && build(gl)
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
      const rise = reduced ? 1 : 1 - (1 - Math.min(clock / RISE_MS, 1)) ** 4
      gl.uniform2f(uniforms.res, canvas.width, canvas.height)
      gl.uniform1f(uniforms.dpr, dpr)
      gl.uniform1f(uniforms.apex, apexRef.current)
      gl.uniform1f(uniforms.time, reduced ? 0 : clock / 1000)
      gl.uniform1f(uniforms.rise, rise)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      // The clock counts drawn time only, so the light picks up where it paused. The rise runs at full rate.
      const step = last ? now - last : 16
      if (last && clock > RISE_MS && step < FRAME_MS) return
      last = now
      clock += step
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

    // Reads the size the observer already measured, and repaints in the same frame because resizing clears the canvas.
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
    })
    const view = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting
      sync()
    })
    const onMotion = (e: MediaQueryListEvent) => {
      reduced = e.matches
      draw()
      sync()
    }
    const onLost = (e: Event) => {
      e.preventDefault()
      uniforms = null
      canvas.style.visibility = 'hidden'
      sync()
    }
    const onRestored = () => {
      uniforms = build(gl)
      if (!uniforms) return
      gl.viewport(0, 0, canvas.width, canvas.height)
      draw()
      canvas.style.visibility = ''
      sync()
    }

    redraw.current = draw
    resize.observe(el)
    view.observe(el)
    document.addEventListener('visibilitychange', sync)
    motion.addEventListener('change', onMotion)
    canvas.addEventListener('webglcontextlost', onLost)
    canvas.addEventListener('webglcontextrestored', onRestored)

    return () => {
      cancelAnimationFrame(raf)
      redraw.current = null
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

  useEffect(() => {
    apexRef.current = apex
    redraw.current?.()
  }, [apex])

  return <div ref={host} aria-hidden className={cn('pointer-events-none absolute inset-0 z-0 overflow-hidden', className)} style={{ background: still(apex) }} />
}
