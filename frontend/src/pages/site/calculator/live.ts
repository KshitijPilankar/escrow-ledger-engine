import { createContext } from 'react'

/** Whether a slider is being dragged right now. While it is, every figure and bar follows the pointer without easing. */
export const LiveDrag = createContext<{ live: boolean; setLive: (live: boolean) => void }>({ live: false, setLive: () => {} })
