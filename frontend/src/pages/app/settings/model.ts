import { useSyncExternalStore } from 'react'

/*
 * Settings data. The server only knows the account's name, email and role, so everything else is kept
 * in this browser (localStorage, one record per user) until the backend grows fields for it.
 */

export interface Settings {
  fullName: string
  phone: string
  company: string
  billingName: string
  pan: string
  gstin: string
  street: string
  city: string
  state: string
  pin: string
  method: 'UPI' | 'BANK'
  upi: string
  holder: string
  bank: string
  account: string
  accountConfirm: string
  ifsc: string
  minPayout: string
  reviewDays: '3' | '5' | '7' | '14'
  notifyFunded: boolean
  notifySubmitted: boolean
  notifyReleased: boolean
  notifyDispute: boolean
  channelInApp: boolean
  channelEmail: boolean
  channelWhatsapp: boolean
}

export type Field = keyof Settings
export type Errors = Partial<Record<Field, string>>

export function defaults(fullName: string): Settings {
  return {
    fullName,
    phone: '',
    company: '',
    billingName: fullName,
    pan: '',
    gstin: '',
    street: '',
    city: '',
    state: '',
    pin: '',
    method: 'UPI',
    upi: '',
    holder: '',
    bank: '',
    account: '',
    accountConfirm: '',
    ifsc: '',
    minPayout: '500',
    reviewDays: '3',
    notifyFunded: true,
    notifySubmitted: true,
    notifyReleased: true,
    notifyDispute: true,
    channelInApp: true,
    channelEmail: true,
    channelWhatsapp: false,
  }
}

const key = (userId: number) => `escrow.settings.${userId}`

export const PHONE = /^[6-9]\d{9}$/

/* The sidebar shows the saved name, so writes are announced: here for this tab, `storage` for the others. */
const listeners = new Set<() => void>()
const announce = () => listeners.forEach((l) => l())

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

/** The name saved in Settings, or the account's name when none was. */
export function useProfileName(userId: number, fullName: string): string {
  return useSyncExternalStore(subscribe, () => load(userId, fullName).fullName.trim() || fullName)
}

/** Stored values over the defaults; anything of the wrong type (hand-edited or from an older shape) is dropped. */
export function load(userId: number, fullName: string): Settings {
  const out = defaults(fullName)
  try {
    const raw = JSON.parse(localStorage.getItem(key(userId)) ?? 'null') as Record<string, unknown> | null
    if (raw) {
      for (const k of Object.keys(out) as Field[]) {
        if (typeof raw[k] === typeof out[k]) Object.assign(out, { [k]: raw[k] })
      }
    }
  } catch {
    /* blocked or corrupt storage: start from the defaults */
  }
  return out
}

/** False when the browser refuses storage, so the page can say the changes were not kept. */
export function store(userId: number, value: Settings): boolean {
  try {
    localStorage.setItem(key(userId), JSON.stringify(value))
    announce()
    return true
  } catch {
    return false
  }
}

export function forget(userId: number) {
  try {
    localStorage.removeItem(key(userId))
    announce()
  } catch {
    /* nothing was stored */
  }
}

export function validate(s: Settings): Errors {
  const e: Errors = {}
  if (!s.fullName.trim()) e.fullName = 'Enter your name.'
  if (s.phone && !PHONE.test(s.phone)) e.phone = 'Enter a 10-digit Indian mobile number starting with 6, 7, 8 or 9.'
  if (!s.billingName.trim()) e.billingName = 'Enter your legal billing name.'
  if (s.pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(s.pan)) e.pan = 'PAN is 5 letters, 4 digits, 1 letter, like ABCDE1234F.'
  if (s.gstin) {
    if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(s.gstin)) e.gstin = 'GSTIN is 15 characters, like 27ABCDE1234F1Z5.'
    else if (s.pan && !e.pan && s.gstin.slice(2, 12) !== s.pan) e.gstin = 'Characters 3 to 12 of a GSTIN are its PAN. These don’t match the PAN above.'
  }
  if (s.pin && !/^[1-9]\d{5}$/.test(s.pin)) e.pin = 'PIN code is 6 digits and can’t start with 0.'
  if (s.upi && !/^[\w.-]{2,}@[a-zA-Z][a-zA-Z0-9]+$/.test(s.upi)) e.upi = 'UPI ID looks like name@bank, for example aarav@okaxis.'
  if (s.account && !/^\d{9,18}$/.test(s.account)) e.account = 'Account numbers are 9 to 18 digits.'
  if (s.account !== s.accountConfirm) e.accountConfirm = 'The two account numbers don’t match.'
  if (s.ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(s.ifsc)) e.ifsc = 'IFSC is 11 characters: 4 letters, a zero, then 6, like HDFC0001234.'
  if (!/^\d{1,7}$/.test(s.minPayout)) e.minPayout = 'Enter a whole rupee amount.'
  return e
}

export const TABS = [
  { key: 'profile', label: 'Profile & Tax' },
  { key: 'payouts', label: 'Payouts & Billing' },
  { key: 'rules', label: 'Escrow Rules' },
  { key: 'notifications', label: 'Notifications' },
  { key: 'workspace', label: 'Workspace & Session' },
] as const

export type TabKey = (typeof TABS)[number]['key']

/** Which tab shows each validated field, in page order. */
export const FIELD_TAB: [Field, TabKey][] = [
  ['fullName', 'profile'],
  ['phone', 'profile'],
  ['billingName', 'profile'],
  ['pan', 'profile'],
  ['gstin', 'profile'],
  ['pin', 'profile'],
  ['upi', 'payouts'],
  ['account', 'payouts'],
  ['accountConfirm', 'payouts'],
  ['ifsc', 'payouts'],
  ['minPayout', 'payouts'],
]

export const STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir',
  'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
  'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
]
