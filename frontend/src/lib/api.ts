/*
 * Typed client for the Milestone Escrow Spring Boot API. See ../../API_CONTRACT.md.
 *
 * Owns: the session (cookie is HttpOnly, so we track the user + CSRF token in memory), CSRF refresh,
 * Idempotency-Key, in-flight de-duplication, friendly error copy, INR paise formatting, human dates,
 * cross-tab session sync (same BroadcastChannel as the JSP pages) and the id → name book.
 * No business rules live here: the server decides every transition.
 */

/* ================================================================ types */

export type Instant = string

export type UserRole = 'CLIENT' | 'FREELANCER' | 'ARBITRATOR' | 'ADMIN'
export type ContractStatus = 'DRAFT' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED'
export type MilestoneStatus =
  | 'PENDING_FUNDING'
  | 'FUNDED'
  | 'SUBMITTED'
  | 'DISPUTED'
  | 'RELEASED'
  | 'REFUNDED'
  | 'CANCELLED'
export type DisputeStatus = 'OPEN' | 'RESOLVED'
export type DisputeResolution = 'RELEASE' | 'REFUND'
/** Movements in and out of escrow. */
export type EscrowTxType = 'FUND' | 'RELEASE' | 'REFUND'
/** A PAYOUT moves money from a wallet out of the platform; it belongs to no milestone. */
export type LedgerTxType = EscrowTxType | 'PAYOUT'
export type AccountType = 'EXTERNAL' | 'WALLET' | 'ESCROW' | 'SETTLEMENT'
export type DevDeadline = 'REVIEW' | 'DUE'

export interface UserSummary {
  id: number
  email: string
  fullName: string
  role: UserRole
}

export interface SessionUser extends UserSummary {
  csrfToken: string
  /** True for a new Google account until its owner picks Client or Freelancer. */
  needsRoleSelection: boolean
}

export interface ContractSummary {
  id: number
  clientId: number
  clientName: string
  freelancerId: number
  freelancerName: string
  title: string
  status: ContractStatus
  reviewWindowHours: number
  createdAt: Instant
}

export interface MilestoneDto {
  id: number
  contractId: number
  seq: number
  title: string
  description: string | null
  status: MilestoneStatus
  amountPaise: number
  dueAt: Instant
  reviewDeadline: Instant | null
  revisionCount: number
  createdAt: Instant
}

export interface LatestDeliverableFields {
  latestDeliverableId: number | null
  latestDeliverableName: string | null
  latestDeliverableSizeBytes: number | null
  latestDeliverableContentType: string | null
  latestDeliverableSha256: string | null
  latestDeliverableUploadedAt: Instant | null
  /** The latest delivery may be a link with no file: then the name, size, type and hash are null. */
  deliverableUrl: string | null
  submissionNotes: string | null
}

export interface MilestoneResponse extends MilestoneDto, LatestDeliverableFields {
  latestDisputeStatus: DisputeStatus | null
}

export interface ContractDetail extends ContractSummary {
  milestones: MilestoneResponse[]
}

export interface DeliverableDto {
  id: number
  milestoneId: number
  uploadedBy: number
  fileName: string | null
  contentType: string | null
  sizeBytes: number | null
  sha256: string | null
  uploadedAt: Instant
  deliverableUrl: string | null
  submissionNotes: string | null
  milestoneStatus: MilestoneStatus
  reviewDeadline: Instant | null
}

export interface PaymentsConfig {
  /** False: funding is simulated and there is no Checkout. */
  enabled: boolean
  keyId: string | null
  testMode: boolean
}

export interface PaymentOrder {
  orderId: string
  amountPaise: number
  currency: string
  keyId: string
  milestoneId: number
  testMode: boolean
}

export interface PaymentOutcome {
  status: 'FUNDED' | 'PENDING_CAPTURE' | 'REFUND_PENDING' | 'REFUNDED'
  milestoneId: number
}

export interface DisputeRow {
  id: number
  milestoneId: number
  openedBy: number
  reason: string
  status: DisputeStatus
  resolution: DisputeResolution | null
  resolvedBy: number | null
  notes: string | null
  openedAt: Instant
  resolvedAt: Instant | null
}

export interface OpenDisputeView extends LatestDeliverableFields {
  id: number
  milestoneId: number
  milestoneTitle: string
  milestoneStatus: MilestoneStatus
  amountPaise: number
  contractId: number
  contractTitle: string
  clientName: string
  freelancerName: string
  openedBy: number
  openedByName: string
  reason: string
  openedAt: Instant
}

export interface MilestoneDisputeView extends LatestDeliverableFields {
  id: number
  milestoneId: number
  status: DisputeStatus
  reason: string
  resolution: DisputeResolution | null
  notes: string | null
  openedBy: number
  openedByName: string
  openedAt: Instant
  resolvedBy: number | null
  resolvedByName: string | null
  resolvedAt: Instant | null
}

export interface WalletSummary {
  accountId: number
  userId: number
  balancePaise: number
}

export interface WalletEntryRow {
  transactionId: number
  transactionType: LedgerTxType
  milestoneId: number | null
  milestoneTitle: string
  /** Signed: negative = money left this wallet, positive = money arrived. */
  amountPaise: number
  actorId: number | null
  createdAt: Instant
  payoutReference: string | null
  payoutDestination: string | null
}

export type PayoutMethod = 'UPI' | 'BANK'

export interface ServerSettings {
  displayName: string | null
  phone: string | null
  company: string | null
  billingName: string | null
  pan: string | null
  gstin: string | null
  billingAddress: string | null
  state: string | null
  city: string | null
  pincode: string | null
  payoutMethod: PayoutMethod
  upiId: string | null
  bankAccountHolder: string | null
  bankName: string | null
  /** The full number never comes back. */
  bankAccountLast4: string | null
  hasBankAccount: boolean
  bankIfsc: string | null
  payoutThresholdPaise: number
  defaultReviewWindowHours: number
  notifyEmail: boolean
  notifyInApp: boolean
  notifyWhatsapp: boolean
  notifyFunded: boolean
  notifySubmitted: boolean
  notifyReleased: boolean
  notifyDispute: boolean
  /** Null until the first save. */
  updatedAt: Instant | null
}

export type SettingsUpdate = Omit<ServerSettings, 'bankAccountLast4' | 'hasBankAccount' | 'updatedAt'> & {
  /** Null keeps the number already saved. */
  bankAccountNumber: string | null
}

export interface Payout {
  id: number
  amountPaise: number
  payoutMethod: PayoutMethod
  destinationSummary: string
  status: 'PROCESSING' | 'COMPLETED' | 'FAILED'
  ledgerTransactionId: number | null
  referenceCode: string
  createdAt: Instant
  completedAt: Instant | null
}

export interface PayoutWallet {
  balancePaise: number
  thresholdPaise: number
  destination: { method: PayoutMethod; summary: string } | null
  payouts: Payout[]
}

export interface LedgerViewRow {
  transactionId: number
  type: LedgerTxType
  milestoneId: number | null
  milestoneTitle: string
  contractId: number | null
  debitAccountId: number
  debitAccountType: AccountType
  creditAccountId: number
  creditAccountType: AccountType
  amountPaise: number
  actorId: number | null
  createdAt: Instant
  payoutReference: string | null
  /** Only on your own withdrawals. */
  payoutDestination: string | null
}

export interface AuditViewRow {
  id: number
  actorId: number | null
  action: string
  entityType: string
  entityId: number
  fromStatus: string | null
  toStatus: string | null
  createdAt: Instant
}

export interface AccountRow {
  id: number
  type: AccountType
  userId: number | null
  milestoneId: number | null
  balancePaise: number
}

export interface HealthStatus {
  unbalancedTransactions: number
  mismatchedAccounts: number
  healthy: boolean
}

export interface RegisterRequest {
  email: string
  password: string
  fullName: string
  role: UserRole
  /** The code emailed for a REGISTER request. */
  otp: string
}

export interface CreateContractRequest {
  freelancerEmail: string
  title: string
  reviewWindowHours?: number
}

export interface AddMilestoneRequest {
  title: string
  description?: string
  amountPaise: number
  dueAt: Instant
}

/* ================================================================ errors */

/** Plain-language copy for the server's stable codes (same table as the JSP client). */
const FRIENDLY: Record<string, string> = {
  CSRF_INVALID: 'Your session changed in another tab. Reload this page to continue.',
  INVALID_TRANSITION:
    'This milestone changed while you were looking. We refreshed it. Check its new status and try again.',
  REVIEW_WINDOW_EXPIRED: 'The review window has closed. The payment will be released automatically.',
  MAX_REVISIONS_REACHED: 'You have used both change requests. You can approve or raise a dispute.',
  FORBIDDEN: 'Your account cannot do this.',
  SELF_CONTRACT: 'You cannot create a contract with yourself. Use the freelancer’s own email.',
  FREELANCER_NOT_FOUND:
    'We could not find a freelancer with that email. Check the address, or ask them to create an account first.',
  INVALID_FREELANCER: 'That email belongs to an account that is not a freelancer.',
  INVALID_AMOUNT: 'Enter an amount greater than ₹0.00.',
  FILE_TOO_LARGE: 'That file is over 10 MB. Choose a smaller one or compress it.',
  INVALID_FILE: 'We could not read that file. Choose a different one.',
  DISPUTE_ALREADY_OPEN: 'A dispute is already open for this milestone.',
  DISPUTE_ALREADY_RESOLVED: 'This dispute has already been decided.',
  INVALID_CREDENTIALS: 'The email or password is not right. Check both and try again.',
  EMAIL_EXISTS: 'An account with this email already exists. Sign in instead.',
  UNAUTHORIZED: 'Your session has ended. Sign in again to continue.',
  IDEMPOTENCY_IN_PROGRESS: 'That is already being processed. Give it a moment.',
  IDEMPOTENCY_CONFLICT: 'That request was already used for something else. Refresh and try again.',
  NETWORK_ERROR: 'We could not reach the server. Nothing was changed. Try again.',
}

/** Codes whose server message is written for people and is shown as-is. */
const PASS_THROUGH = new Set([
  'VALIDATION_ERROR',
  'INVALID_INPUT',
  'GRACE_PERIOD_ACTIVE',
  'INVALID_OTP',
  'WRONG_PASSWORD',
  'PASSWORD_UNCHANGED',
  'RATE_LIMITED',
])

export function friendlyMessage(status: number, code: string, serverMessage: string): string {
  if (PASS_THROUGH.has(code) && serverMessage) return serverMessage
  if (FRIENDLY[code]) return FRIENDLY[code]
  if (code === 'VALIDATION_ERROR' || code === 'INVALID_INPUT') return 'Check the highlighted details and try again.'
  if (code === 'NOT_FOUND' || code.endsWith('_NOT_FOUND'))
    return 'We could not find that. It may have been removed. Refresh the page.'
  if (status >= 500) return 'The server could not finish that. Nothing was changed. Try again in a moment.'
  return serverMessage || 'The server refused that request. Refresh the page and try again.'
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly serverMessage: string

  constructor(status: number, code: string, serverMessage: string, message?: string) {
    super(message ?? friendlyMessage(status, code, serverMessage))
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.serverMessage = serverMessage
  }

  /** True for failures where the same Idempotency-Key may safely be sent again. */
  get retryable(): boolean {
    return this.status === 0 || this.status >= 500 || this.code === 'IDEMPOTENCY_IN_PROGRESS'
  }
}

export function isApiError(value: unknown): value is ApiError {
  return value instanceof ApiError
}

/* ================================================================ ids */

export function uuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/** One key per user intent. Keep it for retries of that intent; make a new one for a new click. */
export const newIdempotencyKey = uuid

/* ================================================================ session state */

type SessionListener = (user: SessionUser | null) => void

let currentUser: SessionUser | null = null
let writeLock = ''
const sessionListeners = new Set<SessionListener>()

export function getSessionUser(): SessionUser | null {
  return currentUser
}

export function getCsrfToken(): string {
  return currentUser?.csrfToken ?? ''
}

/** Subscribe to sign-in, sign-out and session-ended changes in this tab. */
export function onSessionChange(listener: SessionListener): () => void {
  sessionListeners.add(listener)
  return () => sessionListeners.delete(listener)
}

const SIGNED_IN_KEY = 'escrow.signed-in'

/** A hint, never proof: says whether asking the server who is signed in is worth a request. */
export function wasSignedIn(): boolean {
  try {
    return localStorage.getItem(SIGNED_IN_KEY) === '1'
  } catch {
    return true
  }
}

function setSessionUser(user: SessionUser | null): void {
  try {
    if (user) localStorage.setItem(SIGNED_IN_KEY, '1')
    else localStorage.removeItem(SIGNED_IN_KEY)
  } catch {
    /* storage can be blocked */
  }
  const changed =
    currentUser?.id !== user?.id ||
    currentUser?.csrfToken !== user?.csrfToken ||
    currentUser?.role !== user?.role ||
    currentUser?.needsRoleSelection !== user?.needsRoleSelection
  currentUser = user
  if (user) nameBook.setSelf(user.id, user.fullName)
  else nameBook.clear()
  if (changed) sessionListeners.forEach((fn) => fn(user))
}

/** While locked (session changed in another tab) every write is refused with the reason. */
export function lockWrites(reason: string): void {
  writeLock = reason
}

export function unlockWrites(): void {
  writeLock = ''
}

/* ================================================================ requests */

const STATE_CHANGING = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  /** Plain object → JSON; FormData → multipart; string → sent as-is. */
  body?: unknown
  /** Sends this Idempotency-Key. Writes get a fresh one when omitted unless `idempotent: false`. */
  idempotencyKey?: string
  idempotent?: boolean
  signal?: AbortSignal
  headers?: Record<string, string>
}

const inFlight = new Map<string, Promise<unknown>>()
let pendingWrites = 0
const pendingListeners = new Set<(pending: number) => void>()

/** Number of writes in flight; drive a top progress bar from it. */
export function onPendingWrites(listener: (pending: number) => void): () => void {
  pendingListeners.add(listener)
  return () => pendingListeners.delete(listener)
}

function setPending(delta: number): void {
  pendingWrites += delta
  pendingListeners.forEach((fn) => fn(pendingWrites))
}

function bodySignature(body: unknown): string {
  if (body === undefined) return ''
  if (body instanceof FormData) {
    return Array.from(body.entries())
      .map(([k, v]) => (v instanceof File ? `${k}=${v.name}:${v.size}:${v.lastModified}` : `${k}=${String(v)}`))
      .join('&')
  }
  return typeof body === 'string' ? body : JSON.stringify(body)
}

/**
 * Sends a request to the API. A second identical write while the first is still in flight
 * (double click) joins the first instead of sending another.
 */
export function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET'
  if (!STATE_CHANGING.has(method)) return send<T>(path, method, options)

  if (writeLock && !path.startsWith('/api/auth/')) {
    return Promise.reject(new ApiError(0, 'WRITES_LOCKED', '', writeLock))
  }

  const signature = `${method} ${path} ${bodySignature(options.body)}`
  const existing = inFlight.get(signature)
  if (existing) return existing as Promise<T>

  // Fix the key now so a CSRF retry below reuses it.
  const opts: RequestOptions = {
    ...options,
    idempotencyKey: options.idempotent === false ? undefined : (options.idempotencyKey ?? uuid()),
  }

  setPending(1)
  const promise = send<T>(path, method, opts).finally(() => {
    inFlight.delete(signature)
    setPending(-1)
  })
  inFlight.set(signature, promise)
  return promise
}

async function send<T>(path: string, method: string, opts: RequestOptions, csrfRetried = false): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json', ...opts.headers }
  const isForm = opts.body instanceof FormData

  let body: BodyInit | undefined
  if (opts.body !== undefined) {
    if (isForm) body = opts.body as FormData
    else if (typeof opts.body === 'string') body = opts.body
    else body = JSON.stringify(opts.body)
    if (!isForm && !headers['Content-Type']) headers['Content-Type'] = 'application/json'
  }

  if (STATE_CHANGING.has(method)) {
    const csrf = getCsrfToken()
    if (csrf) headers['X-CSRF-Token'] = csrf
    if (opts.idempotencyKey) headers['Idempotency-Key'] = opts.idempotencyKey
  }

  let res: Response
  let text: string
  try {
    res = await fetch(path, { method, headers, body, credentials: 'same-origin', signal: opts.signal })
    text = await res.text()
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new ApiError(0, 'NETWORK_ERROR', '')
  }

  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }

  if (res.ok) return data as T

  const payload = (data && typeof data === 'object' ? data : {}) as { code?: string; message?: string }
  const code = payload.code ?? `HTTP_${res.status}`
  const serverMessage = payload.message ?? ''

  // Another tab signed in (new session, new token). Re-read the token, and retry once only if
  // the cookie still belongs to the same person: never replay a write as somebody else.
  if (code === 'CSRF_INVALID' && !csrfRetried) {
    const before = currentUser?.id
    const fresh = await refreshSession()
    if (fresh && before !== undefined && fresh.id === before) {
      return send<T>(path, method, opts, true)
    }
    announceSessionChange(fresh)
  }

  if (res.status === 401 && currentUser && !path.startsWith('/api/auth/')) {
    setSessionUser(null)
  }

  throw new ApiError(res.status, code, serverMessage)
}

/**
 * GET /api/auth/me. Updates the in-memory user and CSRF token.
 * Returns null when signed out; network errors propagate.
 */
export async function refreshSession(): Promise<SessionUser | null> {
  try {
    const me = await send<SessionUser>('/api/auth/me', 'GET', {})
    setSessionUser(me)
    return me
  } catch (err) {
    if (isApiError(err) && err.status === 401) {
      setSessionUser(null)
      return null
    }
    throw err
  }
}

/* ================================================================ endpoints */

const JSON_EMPTY = {}

export const api = {
  auth: {
    async login(email: string, password: string): Promise<SessionUser> {
      const user = await request<SessionUser>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
        idempotent: false,
      })
      unlockWrites()
      setSessionUser(user)
      session.publish(user)
      return user
    },
    /** Answers the same whether or not the account exists. */
    requestCode: (email: string, purpose: 'LOGIN' | 'PASSWORD_RESET' | 'REGISTER') =>
      request<{ message: string }>('/api/auth/otp/request', { method: 'POST', body: { email, purpose }, idempotent: false }),
    async loginWithCode(email: string, otp: string): Promise<SessionUser> {
      const user = await request<SessionUser>('/api/auth/otp/login', { method: 'POST', body: { email, otp }, idempotent: false })
      unlockWrites()
      setSessionUser(user)
      session.publish(user)
      return user
    },
    resetPassword: (email: string, otp: string, newPassword: string) =>
      request<{ status: string }>('/api/auth/password/reset', { method: 'POST', body: { email, otp, newPassword }, idempotent: false }),
    changePassword: (currentPassword: string, newPassword: string) =>
      request<{ status: string }>('/api/auth/password/change', { method: 'POST', body: { currentPassword, newPassword }, idempotent: false }),
    /** Signs in to a demo account by role. The server holds the credentials. */
    async demo(role: 'CLIENT' | 'FREELANCER'): Promise<SessionUser> {
      const user = await request<SessionUser>('/api/auth/demo', {
        method: 'POST',
        body: { role },
        idempotent: false,
      })
      unlockWrites()
      setSessionUser(user)
      session.publish(user)
      return user
    },
    register: (req: RegisterRequest) =>
      request<UserSummary>('/api/auth/register', { method: 'POST', body: req, idempotent: false }),
    async logout(): Promise<void> {
      await request<{ status: string }>('/api/auth/logout', { method: 'POST', idempotent: false })
      setSessionUser(null)
      session.publish(null)
    },
    me: refreshSession,
    /** One time only, for a new Google account. */
    async chooseRole(role: 'CLIENT' | 'FREELANCER'): Promise<SessionUser> {
      const user = await request<SessionUser>('/api/auth/onboarding/role', { method: 'POST', body: { role }, idempotent: false })
      setSessionUser(user)
      return user
    },
  },

  contracts: {
    list: () => request<ContractSummary[]>('/api/contracts'),
    get: (id: number) => request<ContractDetail>(`/api/contracts/${id}`),
    create: (req: CreateContractRequest) =>
      request<ContractSummary>('/api/contracts', { method: 'POST', body: req, idempotent: false }),
    accept: (id: number) =>
      request<ContractSummary>(`/api/contracts/${id}/accept`, { method: 'POST', idempotent: false }),
    addMilestone: (contractId: number, req: AddMilestoneRequest) =>
      request<MilestoneDto>(`/api/contracts/${contractId}/milestones`, {
        method: 'POST',
        body: req,
        idempotent: false,
      }),
  },

  /** Money moves. Pass the same `key` when retrying the same intent. */
  milestones: {
    fund: (id: number, key?: string) => milestoneAction(id, 'fund', key),
    cancel: (id: number, key?: string) => milestoneAction(id, 'cancel', key),
    approve: (id: number, key?: string) => milestoneAction(id, 'approve', key),
    requestChanges: (id: number, key?: string) => milestoneAction(id, 'request-changes', key),
    reclaim: (id: number, key?: string) => milestoneAction(id, 'reclaim', key),
    uploadDeliverable(id: number, work: { file: File | null; url: string; notes: string }, key?: string): Promise<DeliverableDto> {
      const form = new FormData()
      if (work.file) form.append('file', work.file)
      if (work.url) form.append('deliverableUrl', work.url)
      if (work.notes) form.append('submissionNotes', work.notes)
      return request<DeliverableDto>(`/api/milestones/${id}/deliverables`, {
        method: 'POST',
        body: form,
        idempotencyKey: key,
      })
    },
    disputes: (id: number) => request<MilestoneDisputeView[]>(`/api/milestones/${id}/disputes`),
    openDispute: (id: number, reason: string, key?: string) =>
      request<DisputeRow>(`/api/milestones/${id}/disputes`, {
        method: 'POST',
        body: { reason },
        idempotencyKey: key,
      }),
  },

  disputes: {
    queue: () => request<OpenDisputeView[]>('/api/disputes'),
    resolve: (id: number, resolution: DisputeResolution, notes?: string, key?: string) =>
      request<DisputeRow>(`/api/disputes/${id}/resolve`, {
        method: 'POST',
        body: notes ? { resolution, notes } : { resolution },
        idempotencyKey: key,
      }),
  },

  deliverables: {
    /** Plain link target; the session cookie goes with it. */
    downloadUrl: (id: number) => `/api/deliverables/${id}/download`,
  },

  payments: {
    config: () => request<PaymentsConfig>('/api/payments/razorpay/config'),
    order: (milestoneId: number, key?: string) =>
      request<PaymentOrder>('/api/payments/razorpay/order', {
        method: 'POST',
        body: { milestoneId },
        idempotencyKey: key,
      }),
    verify: (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) =>
      request<PaymentOutcome>('/api/payments/razorpay/verify', { method: 'POST', body: response, idempotent: false }),
  },

  settings: {
    get: () => request<ServerSettings>('/api/settings'),
    update: (body: SettingsUpdate) => request<ServerSettings>('/api/settings', { method: 'PUT', body, idempotent: false }),
    reset: () => request<ServerSettings>('/api/settings', { method: 'DELETE', idempotent: false }),
  },

  payouts: {
    wallet: () => request<PayoutWallet>('/api/payouts'),
    withdraw: (amountPaise: number, key: string) =>
      request<Payout>('/api/payouts/withdraw', { method: 'POST', body: { amountPaise }, idempotencyKey: key }),
  },

  wallet: {
    get: () => request<WalletSummary>('/api/wallet'),
    entries: () => request<WalletEntryRow[]>('/api/wallet/entries'),
  },

  inspector: {
    ledger: () => request<LedgerViewRow[]>('/api/inspector/ledger'),
    audit: () => request<AuditViewRow[]>('/api/inspector/audit'),
    accounts: () => request<AccountRow[]>('/api/inspector/accounts'),
    health: () => request<HealthStatus>('/api/inspector/health'),
  },

  /** Dev profile only (404 otherwise), ADMIN only. */
  dev: {
    expire: (milestoneId: number, deadline: DevDeadline) =>
      request<MilestoneDto>(`/api/dev/milestones/${milestoneId}/expire`, {
        method: 'POST',
        body: { deadline },
        idempotent: false,
      }),
  },
} as const

type MilestoneAction = 'fund' | 'cancel' | 'approve' | 'request-changes' | 'reclaim'

function milestoneAction(id: number, action: MilestoneAction, key?: string): Promise<MilestoneDto> {
  // The raw body is part of the server's idempotency hash, so it is always exactly "{}".
  return request<MilestoneDto>(`/api/milestones/${id}/${action}`, {
    method: 'POST',
    body: JSON_EMPTY,
    idempotencyKey: key,
  })
}

/* ================================================================ money (INR, integer paise) */

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const inrWhole = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
})
const inrCompact = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  notation: 'compact',
  maximumFractionDigits: 1,
})

/** 1234567 → "₹12,345.67" (Indian digit grouping). */
export function formatInr(paise: number | null | undefined): string {
  return inr.format(Number(paise ?? 0) / 100)
}

/** Drops ".00" for whole rupees: 150000 → "₹1,500", 150050 → "₹1,500.50". */
export function formatInrShort(paise: number | null | undefined): string {
  const p = Number(paise ?? 0)
  return p % 100 === 0 ? inrWhole.format(p / 100) : inr.format(p / 100)
}

/** Chart axes and KPI tiles: 12500000 → "₹1.3L". */
export function formatInrCompact(paise: number | null | undefined): string {
  return inrCompact.format(Number(paise ?? 0) / 100)
}

/**
 * Chart axes, Indian units with at most three significant figures so large test figures never
 * crowd the axis: 1230000000 → "₹1.23 Cr", 125000000 → "₹12.5 L", 4500000 → "₹45k", 50000 → "₹500".
 */
export function formatInrAxis(paise: number | null | undefined): string {
  const rupees = Number(paise ?? 0) / 100
  const abs = Math.abs(rupees)
  const sign = rupees < 0 ? '−' : ''
  const trim = (n: number) => String(Number(n.toPrecision(3)))
  if (abs >= 1e7) return `${sign}₹${trim(abs / 1e7)} Cr`
  if (abs >= 1e5) return `${sign}₹${trim(abs / 1e5)} L`
  if (abs >= 1e3) return `${sign}₹${trim(abs / 1e3)}k`
  return `${sign}₹${trim(abs)}`
}

/** With an explicit sign, for wallet entries: -50000 → "−₹500.00", 50000 → "+₹500.00". */
export function formatInrSigned(paise: number): string {
  if (paise === 0) return formatInr(0)
  return `${paise < 0 ? '−' : '+'}${formatInr(Math.abs(paise))}`
}

/**
 * Parses what a person typed ("1,500", "₹ 1500.5", "1500.50") to integer paise without floating
 * point. Returns null for anything that is not a non-negative amount with at most 2 decimals.
 */
export function parseInrToPaise(input: string): number | null {
  const cleaned = input.replace(/[₹,\s]/g, '').replace(/^Rs\.?/i, '')
  const match = /^(\d{1,13})(?:\.(\d{0,2}))?$/.exec(cleaned)
  if (!match) return null
  const rupees = Number(match[1])
  const paise = Number((match[2] ?? '').padEnd(2, '0'))
  const total = rupees * 100 + paise
  return Number.isSafeInteger(total) ? total : null
}

/* ================================================================ time (viewer's zone, never raw UTC) */

const clockFmt = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })
const dayFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })
const dayYearFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
const fullFmt = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
})
const relFmt = new Intl.RelativeTimeFormat('en-IN', { numeric: 'auto' })

/** ICU puts a narrow no-break space before AM/PM; make it "2:02 pm". */
function tidyClock(text: string): string {
  return text.replace(/[  ]/g, ' ').replace(/\s([AP])M$/i, (_, l: string) => ` ${l.toLowerCase()}m`)
}

export function toDate(value: Instant | Date | null | undefined): Date | null {
  if (!value) return null
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

/** "Today, 2:02 pm" / "Yesterday, 4:10 pm" / "Tomorrow, 9:00 am" / "14 Dec, 3:20 pm" (+ year if not this year). */
export function formatWhen(value: Instant | Date | null | undefined, now: Date = new Date()): string {
  const d = toDate(value)
  if (!d) return '—'
  const days = Math.round((startOfDay(d) - startOfDay(now)) / 86_400_000)
  const clock = tidyClock(clockFmt.format(d))
  if (days === 0) return `Today, ${clock}`
  if (days === -1) return `Yesterday, ${clock}`
  if (days === 1) return `Tomorrow, ${clock}`
  const day = d.getFullYear() === now.getFullYear() ? dayFmt.format(d) : dayYearFmt.format(d)
  return `${day}, ${clock}`
}

/** Full local date-time for a title/tooltip. */
export function formatWhenFull(value: Instant | Date | null | undefined): string {
  const d = toDate(value)
  return d ? tidyClock(fullFmt.format(d)) : ''
}

/** "just now", "5 minutes ago", "in 3 hours", "yesterday", "in 2 days", "3 weeks ago". */
export function formatRelative(value: Instant | Date | null | undefined, now: Date = new Date()): string {
  const d = toDate(value)
  if (!d) return '—'
  const seconds = Math.round((d.getTime() - now.getTime()) / 1000)
  const abs = Math.abs(seconds)
  if (abs < 45) return 'just now'
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ['minute', 60],
    ['hour', 3600],
    ['day', 86_400],
    ['week', 604_800],
    ['month', 2_629_800],
    ['year', 31_557_600],
  ]
  let unit: Intl.RelativeTimeFormatUnit = 'minute'
  let size = 60
  for (const [u, s] of steps) {
    if (abs >= s * 0.9) {
      unit = u
      size = s
    }
  }
  return relFmt.format(Math.round(seconds / size), unit)
}

/** Countdown for deadlines: "2 d 4 h left", "45 min left", "Overdue by 3 h". */
export function formatCountdown(deadline: Instant | Date | null | undefined, now: Date = new Date()): string {
  const d = toDate(deadline)
  if (!d) return '—'
  const ms = d.getTime() - now.getTime()
  const mins = Math.floor(Math.abs(ms) / 60_000)
  const days = Math.floor(mins / 1440)
  const hours = Math.floor((mins % 1440) / 60)
  const rest = mins % 60
  const span =
    days > 0
      ? `${days} d${hours ? ` ${hours} h` : ''}`
      : hours > 0
        ? `${hours} h${rest ? ` ${rest} min` : ''}`
        : `${Math.max(rest, 1)} min`
  return ms >= 0 ? `${span} left` : `Overdue by ${span}`
}

/* ================================================================ labels */

const ROLE_LABELS: Record<UserRole, string> = {
  CLIENT: 'Client',
  FREELANCER: 'Freelancer',
  ARBITRATOR: 'Arbitrator',
  ADMIN: 'Admin',
}

export function roleLabel(role: UserRole | string | null | undefined): string {
  return ROLE_LABELS[role as UserRole] ?? 'Member'
}

const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draft',
  ACTIVE: 'Active',
  COMPLETED: 'Completed',
  PENDING_FUNDING: 'Pending',
  FUNDED: 'Funded',
  SUBMITTED: 'Submitted',
  RELEASED: 'Released',
  REFUNDED: 'Refunded',
  DISPUTED: 'Disputed',
  CANCELLED: 'Cancelled',
  OPEN: 'Open',
  RESOLVED: 'Resolved',
}

/** Never shows a raw constant: unknown codes become sentence case. */
export function statusLabel(status: string | null | undefined): string {
  if (!status) return ''
  return STATUS_LABELS[status] ?? status.toLowerCase().replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
}

export function firstName(fullName: string | null | undefined): string {
  return String(fullName ?? '').trim().split(/\s+/)[0] || 'them'
}

/* ================================================================ name book (ids in, names out) */

interface ContractRecord {
  id: number
  title: string
  clientId: number
  freelancerId: number
}

interface MilestoneRecord {
  title: string
  contractId: number | null
}

/** Any API row that carries names next to ids. */
interface NameCarrier {
  openedBy?: number | null
  openedByName?: string | null
  resolvedBy?: number | null
  resolvedByName?: string | null
  milestoneId?: number | null
  milestoneTitle?: string | null
  contractId?: number | null
}

async function mapLimit<T>(items: T[], limit: number, task: (item: T) => Promise<void>): Promise<void> {
  let index = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const item = items[index]
      index += 1
      await task(item)
    }
  })
  await Promise.all(workers)
}

function createNameBook() {
  const users = new Map<number, string>()
  const contracts = new Map<number, ContractRecord>()
  const milestones = new Map<number, MilestoneRecord>()
  const detailed = new Set<number>()
  let selfId: number | null = null
  let loading: Promise<void> | null = null
  let lastLoad = 0

  function addContract(c: ContractSummary): void {
    contracts.set(c.id, { id: c.id, title: c.title, clientId: c.clientId, freelancerId: c.freelancerId })
    users.set(c.clientId, c.clientName)
    users.set(c.freelancerId, c.freelancerName)
  }

  return {
    /** Reads GET /api/contracts; with `details`, also each contract's milestones (6 at a time, cached). */
    async load(options: { details?: boolean; force?: boolean } = {}): Promise<void> {
      if (loading) {
        await loading
        if (!options.details) return
      }
      loading = (async () => {
        try {
          const summaries = await api.contracts.list()
          summaries.forEach(addContract)
          if (options.details) {
            const todo = summaries.filter((c) => options.force || !detailed.has(c.id))
            await mapLimit(todo, 6, async (c) => {
              const detail = await api.contracts.get(c.id)
              detail.milestones.forEach((m) => milestones.set(m.id, { title: m.title, contractId: c.id }))
              detailed.add(c.id)
            })
          }
          lastLoad = Date.now()
        } finally {
          loading = null
        }
      })()
      return loading
    },
    lastLoad: () => lastLoad,

    setSelf(id: number, name: string): void {
      selfId = id
      users.set(id, name)
    },
    clear(): void {
      users.clear()
      contracts.clear()
      milestones.clear()
      detailed.clear()
      selfId = null
      lastLoad = 0
    },

    /** "You", a real name, or a role word. Never a number. `null` actor = the platform scheduler. */
    user(id: number | null | undefined, fallback?: string): string {
      if (id === null || id === undefined) return fallback ?? 'Platform'
      if (selfId !== null && Number(id) === selfId) return 'You'
      return users.get(Number(id)) ?? fallback ?? 'Another member'
    },
    /** Like user() but never "You": for sentences that name a person. */
    person(id: number | null | undefined, fallback?: string): string {
      if (id === null || id === undefined) return fallback ?? 'Platform'
      return users.get(Number(id)) ?? fallback ?? 'Another member'
    },
    hasUser: (id: number) => users.has(Number(id)),
    contract: (id: number) => contracts.get(Number(id))?.title ?? '',
    contractRecord: (id: number) => contracts.get(Number(id)) ?? null,
    milestone: (id: number) => milestones.get(Number(id))?.title ?? '',
    milestoneRecord: (id: number) => milestones.get(Number(id)) ?? null,

    addUser(id: number | null | undefined, name: string | null | undefined): void {
      if (id !== null && id !== undefined && name) users.set(Number(id), name)
    },
    addContract,
    addMilestone(id: number, title: string, contractId?: number | null): void {
      if (title) milestones.set(Number(id), { title, contractId: contractId ?? null })
    },
    /** Harvest every name a payload already carries (disputes, wallet, ledger rows), so fewer lookups are needed. */
    absorb(rows: ReadonlyArray<NameCarrier>): void {
      for (const r of rows) {
        if (r.openedBy != null && r.openedByName) users.set(r.openedBy, r.openedByName)
        if (r.resolvedBy != null && r.resolvedByName) users.set(r.resolvedBy, r.resolvedByName)
        if (r.milestoneId != null && r.milestoneTitle)
          milestones.set(r.milestoneId, { title: r.milestoneTitle, contractId: r.contractId ?? null })
      }
    },
  }
}

export const nameBook = createNameBook()
export type NameBook = typeof nameBook

/* ================================================================ cross-tab session sync */

/**
 * Same channel and message shape as the JSP pages (static/js/ui.js), so React tabs and legacy tabs
 * warn each other. `userId: null` means signed out.
 */
export interface SessionMessage {
  from: string
  userId: number | null
  name: string
  role: UserRole | ''
  at: number
}

export type SessionChange =
  | { kind: 'signed-out' }
  | { kind: 'switched'; name: string; role: UserRole | '' }
  | { kind: 'unknown' }

const CHANNEL = 'escrow-session'
const tabId = uuid()
const changeListeners = new Set<(change: SessionChange) => void>()
let channel: BroadcastChannel | null = null
let syncStarted = false

function announceSessionChange(fresh: SessionUser | null): void {
  const change: SessionChange = fresh ? { kind: 'switched', name: fresh.fullName, role: fresh.role } : { kind: 'signed-out' }
  lockWrites('Your session changed in another tab. Reload to continue.')
  changeListeners.forEach((fn) => fn(change))
}

function handleMessage(payload: SessionMessage | null): void {
  if (!payload || payload.from === tabId || !currentUser) return
  let change: SessionChange | null = null
  if (payload.userId === null || payload.userId === undefined) change = { kind: 'signed-out' }
  else if (Number(payload.userId) !== currentUser.id) change = { kind: 'switched', name: payload.name, role: payload.role }
  if (!change) return
  lockWrites('Your session changed in another tab. Reload to continue.')
  changeListeners.forEach((fn) => fn(change))
}

export const session = {
  /** Start listening (idempotent). Call once at app boot. */
  start(): void {
    if (syncStarted || typeof window === 'undefined') return
    syncStarted = true
    try {
      channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL) : null
    } catch {
      channel = null
    }
    channel?.addEventListener('message', (event: MessageEvent<SessionMessage>) => handleMessage(event.data))
    window.addEventListener('storage', (event) => {
      if (event.key !== CHANNEL || !event.newValue) return
      try {
        handleMessage(JSON.parse(event.newValue) as SessionMessage)
      } catch {
        /* ignore a malformed value */
      }
    })
    // A hidden tab may have missed the message: re-check the server when it becomes visible.
    let lastCheck = 0
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || !currentUser || writeLock) return
      if (Date.now() - lastCheck < 2000) return
      lastCheck = Date.now()
      const before = currentUser.id
      refreshSession()
        .then((fresh) => {
          if (!fresh || fresh.id !== before) announceSessionChange(fresh)
        })
        .catch(() => {
          /* offline: the next request will say so */
        })
    })
  },

  /** Tell other tabs who is signed in now (null = signed out). */
  publish(user: Pick<SessionUser, 'id' | 'fullName' | 'role'> | null): void {
    const payload: SessionMessage = {
      from: tabId,
      userId: user ? user.id : null,
      name: user ? user.fullName : '',
      role: user ? user.role : '',
      at: Date.now(),
    }
    try {
      channel?.postMessage(payload)
    } catch {
      /* a closed channel is not the user's problem */
    }
    try {
      // Fallback for browsers without BroadcastChannel; `at` makes every write a change.
      window.localStorage.setItem(CHANNEL, JSON.stringify(payload))
    } catch {
      /* storage can be blocked */
    }
  },

  /** Fires when another tab signs in as someone else or signs out. Writes are already locked. */
  onChange(listener: (change: SessionChange) => void): () => void {
    changeListeners.add(listener)
    return () => changeListeners.delete(listener)
  },
}
