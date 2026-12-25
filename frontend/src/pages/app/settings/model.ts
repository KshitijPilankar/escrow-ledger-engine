import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { api, type ServerSettings, type SettingsUpdate } from '@/lib/api'

/*
 * Settings data, stored by the server (/api/settings) and cached here so the sidebar name, the New
 * contract dialog, receipts and the Settings page all read the same copy.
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
  /** Read only: the last four digits of the saved account, or '' when none is saved. */
  accountLast4: string
  /** Read only: false until the first save. */
  persisted: boolean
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
    accountLast4: '',
    persisted: false,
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

export const PHONE = /^[6-9]\d{9}$/

const REVIEW_DAYS: Settings['reviewDays'][] = ['3', '5', '7', '14']

function fromServer(s: ServerSettings, fullName: string): Settings {
  if (!s.updatedAt) return defaults(fullName)
  const days = String(s.defaultReviewWindowHours / 24) as Settings['reviewDays']
  return {
    fullName: s.displayName ?? fullName,
    phone: s.phone ?? '',
    company: s.company ?? '',
    billingName: s.billingName ?? '',
    pan: s.pan ?? '',
    gstin: s.gstin ?? '',
    street: s.billingAddress ?? '',
    city: s.city ?? '',
    state: s.state ?? '',
    pin: s.pincode ?? '',
    method: s.payoutMethod,
    upi: s.upiId ?? '',
    holder: s.bankAccountHolder ?? '',
    bank: s.bankName ?? '',
    account: '',
    accountConfirm: '',
    ifsc: s.bankIfsc ?? '',
    accountLast4: s.bankAccountLast4 ?? '',
    persisted: true,
    minPayout: String(Math.round(s.payoutThresholdPaise / 100)),
    reviewDays: REVIEW_DAYS.includes(days) ? days : '3',
    notifyFunded: s.notifyFunded,
    notifySubmitted: s.notifySubmitted,
    notifyReleased: s.notifyReleased,
    notifyDispute: s.notifyDispute,
    channelInApp: s.notifyInApp,
    channelEmail: s.notifyEmail,
    channelWhatsapp: s.notifyWhatsapp,
  }
}

function toServer(s: Settings): SettingsUpdate {
  return {
    displayName: s.fullName,
    phone: s.phone,
    company: s.company,
    billingName: s.billingName,
    pan: s.pan,
    gstin: s.gstin,
    billingAddress: s.street,
    state: s.state,
    city: s.city,
    pincode: s.pin,
    payoutMethod: s.method,
    upiId: s.upi,
    bankAccountHolder: s.holder,
    bankName: s.bank,
    bankAccountNumber: s.account || null,
    bankIfsc: s.ifsc,
    payoutThresholdPaise: Number(s.minPayout) * 100,
    defaultReviewWindowHours: Number(s.reviewDays) * 24,
    notifyInApp: s.channelInApp,
    notifyEmail: s.channelEmail,
    notifyWhatsapp: s.channelWhatsapp,
    notifyFunded: s.notifyFunded,
    notifySubmitted: s.notifySubmitted,
    notifyReleased: s.notifyReleased,
    notifyDispute: s.notifyDispute,
  }
}

const cache = new Map<number, Settings>()
const loading = new Map<number, Promise<Settings>>()
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function put(userId: number, value: Settings): Settings {
  cache.set(userId, value)
  listeners.forEach((l) => l())
  return value
}

/** Reads the server's copy, replacing the cached one. Concurrent callers share one request. */
export function fetchSettings(userId: number, fullName: string): Promise<Settings> {
  let pending = loading.get(userId)
  if (!pending) {
    pending = api.settings
      .get()
      .then((s) => {
        // Earlier versions kept settings, account number included, in this browser. Remove that copy.
        try {
          localStorage.removeItem(`escrow.settings.${userId}`)
        } catch {
          /* storage is blocked: there is no copy to remove */
        }
        return put(userId, fromServer(s, fullName))
      })
      .finally(() => loading.delete(userId))
    loading.set(userId, pending)
  }
  return pending
}

export const saveSettings = async (userId: number, fullName: string, value: Settings) => put(userId, fromServer(await api.settings.update(toServer(value)), fullName))

export const resetSettings = async (userId: number, fullName: string) => put(userId, fromServer(await api.settings.reset(), fullName))

/** The cached copy, if the server has answered. */
export const cachedSettings = (userId: number) => cache.get(userId)

export function useSettings(userId: number | undefined, fullName = '') {
  const settings = useSyncExternalStore(subscribe, () => (userId === undefined ? undefined : cache.get(userId)))
  const [error, setError] = useState('')
  const reload = useCallback(() => {
    if (userId === undefined) return
    setError('')
    fetchSettings(userId, fullName).catch((err) => setError(err instanceof Error ? err.message : 'Could not load your settings.'))
  }, [userId, fullName])
  useEffect(reload, [reload])
  return { settings, error, reload }
}

/** The name saved in Settings, or the account's name when none was. */
export function useProfileName(userId: number, fullName: string): string {
  return useSettings(userId, fullName).settings?.fullName.trim() || fullName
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
