import { useEffect, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Gem,
  Lock,
  Mail,
  MailCheck,
  Music2,
  ShieldCheck,
  Zap,
} from 'lucide-react'
import {
  AuthFailure,
  continueWithGoogle,
  requestPasswordReset,
  resendVerificationEmail,
  sendEmailCode,
  signInWithPassword,
  signOut,
  signUpWithPassword,
  updatePassword,
  verifyEmailCode,
  verifySignUpCode,
  type AuthUser,
} from '../auth'
import { initialAuthReturn, isSupabaseConfigured } from '../supabase'
import { ZiteMark, ZiteWordmark } from './ZiteBrand'
import AppDownloadBar from './AppDownloadBar'
import '../auth.css'

type Step = 'signup' | 'signin' | 'verify' | 'resend' | 'forgot' | 'reset' | 'reset-sent' | 'code'
type FieldErrors = { name?: string; email?: string; password?: string; confirm?: string; terms?: string; code?: string }

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const RESEND_SECONDS = 60
const STRENGTH_LABELS = ['Too short', 'Weak', 'Fair', 'Good', 'Strong']

const GoogleMark = () => (
  <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.28-3.14.76-4.59l-7.97-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
)

const SolidUser = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
    <circle cx="12" cy="7.5" r="4.2" />
    <path d="M4.5 20.5c0-4 3.4-6.8 7.5-6.8s7.5 2.8 7.5 6.8a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1z" />
  </svg>
)

const SolidMail = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
    <path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h13A2.5 2.5 0 0 1 21 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-11zm2.2.3 6.8 4.8 6.8-4.8H5.2zm13.8 2.2-6.4 4.5a1 1 0 0 1-1.2 0L5 9v8.5c0 .3.2.5.5.5h13c.3 0 .5-.2.5-.5V9z" />
  </svg>
)

const SolidLock = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
    <path d="M17 10h-1V7a4 4 0 0 0-8 0v3H7a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2zm-7-3a2 2 0 1 1 4 0v3h-4V7zm3 9.7V18a1 1 0 1 1-2 0v-1.3a1.5 1.5 0 1 1 2 0z" />
  </svg>
)

const Brand = () => (
  <div className="sz-brand">
    <ZiteMark className="sz-mark" />
    <ZiteWordmark />
  </div>
)

function Field({
  id,
  label,
  icon,
  error,
  hint,
  right,
  ...inputProps
}: {
  id: string
  label: string
  icon: ReactNode
  error?: string
  hint?: ReactNode
  right?: ReactNode
} & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={`sz-field${error ? ' has-error' : ''}`}>
      <label htmlFor={id}>
        {icon}
        <span>{label}</span>
      </label>
      <div className="sz-input-wrap">
        <span className="sz-input-icon" aria-hidden="true">{icon}</span>
        <input
          id={id}
          {...inputProps}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        {right}
      </div>
      {error ? <small className="sz-error" id={`${id}-error`} role="alert">{error}</small> : hint}
    </div>
  )
}

const passwordScore = (value: string) => {
  if (value.length === 0) return -1
  if (value.length < 8) return 0
  let score = 1
  if (value.length >= 12) score += 1
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1
  if (/\d/.test(value)) score += 1
  if (/[^A-Za-z0-9]/.test(value)) score += 1
  return Math.min(4, score)
}

const PasswordMeter = ({ value }: { value: string }) => {
  const score = passwordScore(value)
  const label = score < 0 ? 'Enter a password' : STRENGTH_LABELS[score]
  return (
    <div className="sz-strength">
      <div className={`sz-bars ${score >= 0 ? `sz-bars-${score}` : ''}`} aria-hidden="true">
        {[0, 1, 2, 3].map((index) => (
          <i key={index} className={score >= 0 && index <= Math.max(0, score - 1) ? 'on' : ''} />
        ))}
      </div>
      <small>
        Password strength: <b>{label}</b>
      </small>
    </div>
  )
}

export default function AuthScreen({
  onAuthenticated,
  initialMode = 'signup',
  hasRecoverySession = true,
  onRecoveryDone,
}: {
  onAuthenticated: (user: AuthUser) => void
  initialMode?: 'signup' | 'signin' | 'reset'
  hasRecoverySession?: boolean
  onRecoveryDone?: () => void
}) {
  const [step, setStep] = useState<Step>(initialMode === 'reset' ? 'reset' : initialMode)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [terms, setTerms] = useState(false)
  const [code, setCode] = useState('')
  const [remember, setRemember] = useState(true)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('reset') === 'done') {
      return 'Your password is updated. Sign in with your new password.'
    }
    return ''
  })
  const [busy, setBusy] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [legal, setLegal] = useState<'terms' | 'privacy' | null>(null)
  const [linkError, setLinkError] = useState(() => {
    if (!initialAuthReturn.linkError) return ''
    return 'That email link has expired or was already used. Enter your email and we will send a new one.'
  })

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setTimeout(() => setCooldown((seconds) => seconds - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  useEffect(() => {
    // Drop a dead link's error from the address bar so a reload starts clean.
    if (initialAuthReturn.linkError && window.location.hash) {
      window.history.replaceState({}, '', window.location.pathname + window.location.search)
    }
  }, [])

  useEffect(() => {
    if (!legal) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLegal(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [legal])

  const cleanEmail = email.trim().toLowerCase()
  const isSignUp = step === 'signup'

  const clearError = (field: keyof FieldErrors) =>
    setErrors((previous) => (previous[field] ? { ...previous, [field]: undefined } : previous))

  const resetMessages = () => {
    setErrors({})
    setFormError('')
    setNotice('')
  }

  const goTo = (next: Step) => {
    resetMessages()
    setCode('')
    setStep(next)
    if (next !== 'signup') setPassword('')
    setConfirm('')
  }

  const startSignIn = (message = '') => {
    resetMessages()
    setStep('signin')
    setPassword('')
    setConfirm('')
    if (message) setNotice(message)
  }

  const validateEmail = () => {
    if (!emailPattern.test(cleanEmail)) {
      setErrors({ email: 'Enter a valid email address.' })
      return false
    }
    return true
  }

  const validateSignUp = () => {
    const next: FieldErrors = {}
    if (name.trim().replace(/\s+/g, ' ').length < 2) next.name = 'Enter your full name.'
    if (!emailPattern.test(cleanEmail)) next.email = 'Enter a valid email address.'
    if (password.length < 8) next.password = 'Use at least 8 characters.'
    if (confirm.length === 0) next.confirm = 'Repeat your password.'
    else if (confirm !== password) next.confirm = 'The passwords do not match.'
    if (!terms) next.terms = 'Please accept the Terms and Conditions to continue.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const submitSignUp = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError('')
    setNotice('')
    if (!validateSignUp()) return
    setBusy(true)
    try {
      const result = await signUpWithPassword({ name, email: cleanEmail, password })
      if (result.status === 'signed_in' && result.user) {
        onAuthenticated(result.user)
        return
      }
      if (result.status === 'exists') {
        startSignIn(`An account with ${cleanEmail} already exists. Sign in with your password.`)
        return
      }
      setStep('verify')
      setCooldown(RESEND_SECONDS)
      setNotice(`We sent a 6-digit code to ${cleanEmail}. Enter it to activate your account.`)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'We could not create your account. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const submitSignIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError('')
    setNotice('')
    if (!validateEmail()) return
    if (password.length === 0) {
      setErrors({ password: 'Enter your password.' })
      return
    }
    setBusy(true)
    try {
      const user = await signInWithPassword({ email: cleanEmail, password, remember })
      onAuthenticated(user)
    } catch (error) {
      const needsVerification = error instanceof AuthFailure && error.code === 'email_not_confirmed'
      setFormError(error instanceof Error ? error.message : 'We could not sign you in. Please try again.')
      if (needsVerification) {
        setStep('verify')
        setCooldown(0)
        setNotice('')
      }
    } finally {
      setBusy(false)
    }
  }

  const submitVerify = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError('')
    if (!validateEmail()) return
    setBusy(true)
    try {
      await resendVerificationEmail(cleanEmail)
      setStep('verify')
      setCooldown(RESEND_SECONDS)
      setLinkError('')
      setNotice(`A new verification code is on its way to ${cleanEmail}.`)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'We could not send the email. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const submitSignupCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const digits = code.replace(/\D/g, '')
    if (digits.length !== 6) {
      setErrors({ code: 'Enter the 6 digits from your email.' })
      return
    }
    setErrors({})
    setFormError('')
    setBusy(true)
    try {
      const user = await verifySignUpCode({ email: cleanEmail, token: digits, remember })
      onAuthenticated(user)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'We could not verify your email. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const submitForgot = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError('')
    setNotice('')
    if (!validateEmail()) return
    setBusy(true)
    try {
      await requestPasswordReset(cleanEmail)
      setStep('reset-sent')
      setCooldown(RESEND_SECONDS)
      setNotice(`If an account exists for ${cleanEmail}, a reset link is on its way.`)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'We could not send the reset email. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const submitReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError('')
    const next: FieldErrors = {}
    if (password.length < 8) next.password = 'Use at least 8 characters.'
    if (confirm !== password) next.confirm = 'The passwords do not match.'
    setErrors(next)
    if (Object.keys(next).length > 0) return
    setBusy(true)
    try {
      await updatePassword(password)
      await signOut()
      if (typeof window !== 'undefined' && (window.location.hash || window.location.search)) {
        window.history.replaceState({}, '', window.location.pathname)
      }
      onRecoveryDone?.()
      setPassword('')
      setConfirm('')
      setStep('signin')
      setNotice('Your password is updated. Sign in with the new password.')
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'We could not save the new password. Ask for a new link.')
    } finally {
      setBusy(false)
    }
  }

  const submitCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const digits = code.replace(/\D/g, '')
    if (digits.length !== 6) {
      setErrors({ code: 'Enter the 6 digits from your email.' })
      return
    }
    setErrors({})
    setFormError('')
    setBusy(true)
    try {
      const user = await verifyEmailCode({ email: cleanEmail, token: digits, remember })
      onAuthenticated(user)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const resend = async () => {
    if (cooldown > 0 || busy) return
    setFormError('')
    setBusy(true)
    try {
      if (step === 'reset-sent') await requestPasswordReset(cleanEmail)
      else if (step === 'code') await sendEmailCode({ email: cleanEmail })
      else await resendVerificationEmail(cleanEmail)
      setCooldown(RESEND_SECONDS)
      setNotice(
        step === 'reset-sent'
          ? `A new reset link is on its way to ${cleanEmail}.`
          : `A new verification code is on its way to ${cleanEmail}.`,
      )
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'We could not send the email. Please try again.')
      setCooldown(0)
    } finally {
      setBusy(false)
    }
  }

  const startGoogle = async () => {
    setFormError('')
    setNotice('')
    setGoogleBusy(true)
    try {
      await continueWithGoogle()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Google sign-up did not start. Please try again.')
      setGoogleBusy(false)
    }
  }

  const heroTitle = isSignUp ? (
    <>Join Zite<span>Today</span></>
  ) : (
    <>Feel every<span>beat.</span></>
  )

  const submitLabel = (() => {
    if (busy) return 'Please wait…'
    switch (step) {
      case 'signup': return 'Create Account'
      case 'signin': return 'Sign In'
      case 'verify': return 'Verify email'
      case 'resend': return 'Send new code'
      case 'forgot': return 'Send reset link'
      case 'reset': return 'Save new password'
      case 'reset-sent': return 'Resend reset link'
      case 'code': return 'Verify code'
    }
  })()

  const submitForm = (event: FormEvent<HTMLFormElement>) => {
    if (step === 'signup') void submitSignUp(event)
    else if (step === 'signin') void submitSignIn(event)
    else if (step === 'resend') void submitVerify(event)
    else if (step === 'verify') void submitSignupCode(event)
    else if (step === 'forgot' || step === 'reset-sent') void submitForgot(event)
    else if (step === 'reset') void submitReset(event)
    else void submitCode(event)
  }

  const isSubmitDisabled =
    busy ||
    !isSupabaseConfigured ||
    ((step === 'code' || step === 'verify') && code.length !== 6)

  const emailField = (
    <Field
      id="sz-email"
      label="Email address"
      icon={<SolidMail />}
      type="email"
      value={email}
      onChange={(event) => { setEmail(event.target.value); clearError('email') }}
      autoComplete="email"
      inputMode="email"
      placeholder="you@example.com"
      error={errors.email}
    />
  )

  const toggleButton = (shown: boolean, onToggle: () => void, label: string) => (
    <button
      type="button"
      className="sz-eye"
      onClick={onToggle}
      aria-label={shown ? `Hide ${label}` : `Show ${label}`}
      tabIndex={0}
    >
      {shown ? <Eye size={17} /> : <EyeOff size={17} />}
    </button>
  )

  return (
    <div className="sz-page">
      <div className="sz-bg" aria-hidden="true" />
      <div className="sz-ambient sz-ambient-top" aria-hidden="true" />
      <div className="sz-ambient sz-ambient-bottom" aria-hidden="true" />
      <header className="sz-top">
        <Brand />
        <div className="sz-top-action">
          <span className="sz-top-hint">
            {isSignUp ? 'Already have an account?' : step === 'signin' ? 'New to Zite?' : 'Need your account?'}
          </span>
          <button
            type="button"
            className="sz-ghost"
            onClick={() => (step === 'signin' ? goTo('signup') : startSignIn())}
          >
            {step === 'signin' ? 'Create Account' : 'Sign In'}
            <ArrowRight size={16} />
          </button>
        </div>
      </header>

      <div className="sz-body">
        <section className="sz-hero" aria-hidden={!isSignUp && step !== 'signin'}>
          <div className="sz-hero-copy">
            <h1>{heroTitle}</h1>
            <p>
              {isSignUp
                ? 'Stream millions of songs, create playlists and enjoy a premium music experience.'
                : 'Sign in to your library, playlists and listening history. Your music is right where you left it.'}
            </p>
            <ul className="sz-perks">
              <li>
                <span className="sz-perk-icon"><Music2 size={19} /></span>
                <span>Unlimited Music<br />on All Devices</span>
              </li>
              <li>
                <span className="sz-perk-icon"><Zap size={19} /></span>
                <span>Personalized<br />Recommendations</span>
              </li>
              <li>
                <span className="sz-perk-icon"><Gem size={19} /></span>
                <span>High-Quality<br />Audio</span>
              </li>
            </ul>
          </div>
          <div className="sz-hero-photo">
            <img src="/signup-woman.png" alt="Woman enjoying music with headphones" />
          </div>
        </section>

        <section className="sz-panel">
          <div className="sz-card">
            {step === 'signup' && (
              <>
                <div className="sz-head">
                  <h2 className="sz-title">Create <span>Account</span></h2>
                  <p className="sz-sub sz-sub-desktop">Fill in the details below to get started</p>
                  <p className="sz-sub sz-sub-mobile">Join Zite and enjoy unlimited music</p>
                </div>

                {linkError && (
                  <div className="sz-alert">
                    <AlertCircle size={16} />
                    <span>
                      {linkError}{' '}
                      <button type="button" className="sz-inline" onClick={() => goTo('resend')}>Send a new code</button>
                    </span>
                  </div>
                )}

                <form onSubmit={submitForm} noValidate>
                  <Field
                    id="sz-name"
                    label="Full name"
                    icon={<SolidUser />}
                    value={name}
                    onChange={(event) => { setName(event.target.value); clearError('name') }}
                    autoComplete="name"
                    placeholder="Enter your full name"
                    error={errors.name}
                    maxLength={60}
                  />
                  {emailField}
                  <Field
                    id="sz-password"
                    label="Password"
                    icon={<SolidLock />}
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => { setPassword(event.target.value); clearError('password') }}
                    autoComplete="new-password"
                    placeholder="Create a password"
                    error={errors.password}
                    right={toggleButton(showPassword, () => setShowPassword((value) => !value), 'password')}
                    hint={<PasswordMeter value={password} />}
                  />
                  <Field
                    id="sz-confirm"
                    label="Confirm password"
                    icon={<SolidLock />}
                    type={showConfirm ? 'text' : 'password'}
                    value={confirm}
                    onChange={(event) => { setConfirm(event.target.value); clearError('confirm') }}
                    autoComplete="new-password"
                    placeholder="Confirm your password"
                    error={errors.confirm}
                    right={toggleButton(showConfirm, () => setShowConfirm((value) => !value), 'confirm password')}
                  />

                  <div className="sz-terms">
                    <input
                      id="sz-terms"
                      type="checkbox"
                      className="sz-check-input"
                      checked={terms}
                      onChange={(event) => { setTerms(event.target.checked); clearError('terms') }}
                    />
                    <label htmlFor="sz-terms" className="sz-check-box" aria-hidden="true">
                      <Check size={13} strokeWidth={3.4} />
                    </label>
                    <p>
                      I agree to the{' '}
                      <button type="button" onClick={() => setLegal('terms')}>Terms and Conditions</button>{' '}
                      and{' '}
                      <button type="button" onClick={() => setLegal('privacy')}>Privacy Policy</button>
                    </p>
                  </div>
                  {errors.terms && <small className="sz-error sz-error-block" role="alert">{errors.terms}</small>}

                  {formError && (
                    <div className="sz-alert" role="alert">
                      <AlertCircle size={16} />
                      <span>{formError}</span>
                    </div>
                  )}

                  {!isSupabaseConfigured && (
                    <div className="sz-alert">
                      <AlertCircle size={16} />
                      <span>Accounts are not connected yet. Add your Supabase keys, then try again.</span>
                    </div>
                  )}

                  <button type="submit" className="sz-submit" disabled={isSubmitDisabled}>
                    <span>{submitLabel}</span>
                    <span className="sz-submit-arrow"><ArrowRight size={18} /></span>
                  </button>
                </form>

                <div className="sz-divider"><span>or continue with</span></div>

                <button type="button" className="sz-google" onClick={startGoogle} disabled={googleBusy || busy || !isSupabaseConfigured}>
                  <GoogleMark />
                  {googleBusy ? 'Opening Google…' : 'Continue with Google'}
                </button>

                <p className="sz-foot">
                  Already have an account?{' '}
                  <button type="button" onClick={() => startSignIn()}>Sign in</button>
                </p>
              </>
            )}

            {step === 'signin' && (
              <>
                <div className="sz-head">
                  <h2 className="sz-title">Welcome <span>back</span></h2>
                  <p className="sz-sub">Sign in to pick up where you left off</p>
                </div>

                {notice && <div className="sz-alert ok" role="status"><MailCheck size={16} /><span>{notice}</span></div>}
                {formError && <div className="sz-alert" role="alert"><AlertCircle size={16} /><span>{formError}</span></div>}

                <form onSubmit={submitForm} noValidate>
                  {emailField}
                  <Field
                    id="sz-password"
                    label="Password"
                    icon={<SolidLock />}
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => { setPassword(event.target.value); clearError('password') }}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    error={errors.password}
                    right={toggleButton(showPassword, () => setShowPassword((value) => !value), 'password')}
                  />

                  <div className="sz-row">
                    <label className="sz-remember">
                      <input
                        type="checkbox"
                        checked={remember}
                        onChange={(event) => setRemember(event.target.checked)}
                      />
                      <span>Keep me signed in</span>
                    </label>
                    <button type="button" className="sz-inline" onClick={() => goTo('forgot')}>Forgot password?</button>
                  </div>

                  <button type="submit" className="sz-submit" disabled={isSubmitDisabled}>
                    <span>{submitLabel}</span>
                    <span className="sz-submit-arrow"><ArrowRight size={18} /></span>
                  </button>
                </form>

                <div className="sz-divider"><span>or continue with</span></div>

                <button type="button" className="sz-google" onClick={startGoogle} disabled={googleBusy || busy || !isSupabaseConfigured}>
                  <GoogleMark />
                  {googleBusy ? 'Opening Google…' : 'Continue with Google'}
                </button>

                <p className="sz-foot">
                  New to Zite?{' '}
                  <button type="button" onClick={() => goTo('signup')}>Create an account</button>
                </p>
              </>
            )}

            {step === 'verify' && (
              <>
                <div className="sz-head sz-head-center">
                  <span className="sz-icon-badge"><MailCheck size={26} /></span>
                  <h2 className="sz-title">Check your <span>email</span></h2>
                  <p className="sz-sub">
                    {notice || `We sent a 6-digit code to ${cleanEmail}. Enter it to activate your Zite account.`}
                  </p>
                </div>
                <div className="sz-email-chip">{cleanEmail}</div>
                {formError && <div className="sz-alert" role="alert"><AlertCircle size={16} /><span>{formError}</span></div>}
                <form onSubmit={submitForm} noValidate>
                  <div className={`sz-field${errors.code ? ' has-error' : ''}`}>
                    <label htmlFor="sz-signup-code"><Lock size={16} /><span>Your code</span></label>
                    <div className="sz-input-wrap">
                      <span className="sz-input-icon" aria-hidden="true"><Lock size={16} /></span>
                      <input
                        id="sz-signup-code"
                        className="sz-code"
                        value={code}
                        onChange={(event) => { setCode(event.target.value.replace(/\D/g, '').slice(0, 6)); clearError('code') }}
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        autoFocus
                        placeholder="000000"
                        aria-invalid={Boolean(errors.code)}
                      />
                    </div>
                    {errors.code && <small className="sz-error" role="alert">{errors.code}</small>}
                  </div>
                  <button type="submit" className="sz-submit" disabled={isSubmitDisabled}>
                    <span>{submitLabel}</span>
                    <span className="sz-submit-arrow"><ArrowRight size={18} /></span>
                  </button>
                </form>
                <p className="sz-help">
                  The code expires in one hour. Check your spam folder if you do not see it.
                </p>
                <button
                  type="button"
                  className="sz-back"
                  onClick={() => void resend()}
                  disabled={busy || cooldown > 0 || !isSupabaseConfigured}
                >
                  {busy ? 'Sending…' : cooldown > 0 ? `Send a new code in ${cooldown}s` : 'Send a new code'}
                </button>
                <button type="button" className="sz-back" onClick={() => startSignIn()}>
                  <ArrowLeft size={15} /> Back to sign in
                </button>
              </>
            )}

            {step === 'resend' && (
              <>
                <div className="sz-head">
                  <h2 className="sz-title">Resend <span>code</span></h2>
                  <p className="sz-sub">Enter your email and we will send a new verification code.</p>
                </div>
                {formError && <div className="sz-alert" role="alert"><AlertCircle size={16} /><span>{formError}</span></div>}
                {notice && <div className="sz-alert ok" role="status"><MailCheck size={16} /><span>{notice}</span></div>}
                <form onSubmit={submitForm} noValidate>
                  {emailField}
                  <button type="submit" className="sz-submit" disabled={isSubmitDisabled}>
                    <span>{submitLabel}</span>
                    <span className="sz-submit-arrow"><ArrowRight size={18} /></span>
                  </button>
                </form>
                <button type="button" className="sz-back" onClick={() => startSignIn()}>
                  <ArrowLeft size={15} /> Back to sign in
                </button>
              </>
            )}

            {step === 'forgot' && (
              <>
                <div className="sz-head">
                  <h2 className="sz-title">Forgot your <span>password</span>?</h2>
                  <p className="sz-sub">Enter your email and we will send a reset link.</p>
                </div>
                {formError && <div className="sz-alert" role="alert"><AlertCircle size={16} /><span>{formError}</span></div>}
                <form onSubmit={submitForm} noValidate>
                  {emailField}
                  <button type="submit" className="sz-submit" disabled={isSubmitDisabled}>
                    <span>{submitLabel}</span>
                    <span className="sz-submit-arrow"><ArrowRight size={18} /></span>
                  </button>
                </form>
                <button type="button" className="sz-back" onClick={() => startSignIn()}>
                  <ArrowLeft size={15} /> Back to sign in
                </button>
              </>
            )}

            {step === 'reset-sent' && (
              <>
                <div className="sz-head sz-head-center">
                  <span className="sz-icon-badge"><Mail size={26} /></span>
                  <h2 className="sz-title">Check your <span>inbox</span></h2>
                  <p className="sz-sub">{notice}</p>
                </div>
                <div className="sz-email-chip">{cleanEmail}</div>
                {formError && <div className="sz-alert" role="alert"><AlertCircle size={16} /><span>{formError}</span></div>}
                <button
                  type="button"
                  className="sz-submit"
                  onClick={() => void resend()}
                  disabled={busy || cooldown > 0 || !isSupabaseConfigured}
                >
                  <span>{busy ? 'Sending…' : cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend reset link'}</span>
                  <span className="sz-submit-arrow"><ArrowRight size={18} /></span>
                </button>
                <button type="button" className="sz-back" onClick={() => startSignIn()}>
                  <ArrowLeft size={15} /> Back to sign in
                </button>
              </>
            )}

            {step === 'reset' && (
              <>
                <div className="sz-head">
                  <span className="sz-icon-badge sz-icon-badge-left"><ShieldCheck size={22} /></span>
                  <h2 className="sz-title">Set a new <span>password</span></h2>
                  <p className="sz-sub">Choose a password you have not used before.</p>
                </div>
                {!hasRecoverySession && (
                  <div className="sz-alert" role="alert">
                    <AlertCircle size={16} />
                    <span>
                      {initialAuthReturn.linkErrorDescription
                        ? initialAuthReturn.linkErrorDescription.replace(/\+/g, ' ')
                        : 'This reset link is missing a valid session or has expired.'}{' '}
                      <button type="button" className="sz-inline" onClick={() => goTo('forgot')}>
                        Request a new link
                      </button>
                    </span>
                  </div>
                )}
                {formError && <div className="sz-alert" role="alert"><AlertCircle size={16} /><span>{formError}</span></div>}
                <form onSubmit={submitForm} noValidate>
                  <Field
                    id="sz-new-password"
                    label="New password"
                    icon={<SolidLock />}
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => { setPassword(event.target.value); clearError('password') }}
                    autoComplete="new-password"
                    placeholder="Create a password"
                    error={errors.password}
                    right={toggleButton(showPassword, () => setShowPassword((value) => !value), 'password')}
                    hint={<PasswordMeter value={password} />}
                  />
                  <Field
                    id="sz-new-confirm"
                    label="Confirm password"
                    icon={<SolidLock />}
                    type={showConfirm ? 'text' : 'password'}
                    value={confirm}
                    onChange={(event) => { setConfirm(event.target.value); clearError('confirm') }}
                    autoComplete="new-password"
                    placeholder="Confirm your password"
                    error={errors.confirm}
                    right={toggleButton(showConfirm, () => setShowConfirm((value) => !value), 'confirm password')}
                  />
                  <button type="submit" className="sz-submit" disabled={isSubmitDisabled}>
                    <span>{submitLabel}</span>
                    <span className="sz-submit-arrow"><ArrowRight size={18} /></span>
                  </button>
                </form>
                <button type="button" className="sz-back" onClick={() => { onRecoveryDone?.(); startSignIn() }}>
                  <ArrowLeft size={15} /> Back to sign in
                </button>
              </>
            )}

            {step === 'code' && (
              <>
                <div className="sz-head">
                  <button type="button" className="sz-back sz-back-top" onClick={() => startSignIn()}>
                    <ArrowLeft size={15} /> Back
                  </button>
                  <h2 className="sz-title">Enter your <span>code</span></h2>
                  <p className="sz-sub">{notice || `We sent a 6-digit code to ${cleanEmail}.`}</p>
                </div>
                {formError && <div className="sz-alert" role="alert"><AlertCircle size={16} /><span>{formError}</span></div>}
                <form onSubmit={submitForm} noValidate>
                  <div className={`sz-field${errors.code ? ' has-error' : ''}`}>
                    <label htmlFor="sz-code"><Lock size={16} /><span>Your code</span></label>
                    <div className="sz-input-wrap">
                      <span className="sz-input-icon" aria-hidden="true"><Lock size={16} /></span>
                      <input
                        id="sz-code"
                        className="sz-code"
                        value={code}
                        onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        autoFocus
                        placeholder="000000"
                        aria-invalid={Boolean(errors.code)}
                      />
                    </div>
                    {errors.code && <small className="sz-error" role="alert">{errors.code}</small>}
                  </div>
                  <button type="submit" className="sz-submit" disabled={isSubmitDisabled}>
                    <span>{submitLabel}</span>
                    <span className="sz-submit-arrow"><ArrowRight size={18} /></span>
                  </button>
                </form>
                <button
                  type="button"
                  className="sz-back"
                  onClick={() => void resend()}
                  disabled={busy || cooldown > 0}
                >
                  {cooldown > 0 ? `Send a new code in ${cooldown}s` : 'Send a new code'}
                </button>
              </>
            )}

          </div>

          <footer className="sz-footer-wrap">
            <AppDownloadBar />
            <div className="sz-legal-links">
              <a href="/privacy">Privacy Policy</a>
              <span aria-hidden="true">·</span>
              <a href="/terms">Terms of Service</a>
            </div>
          </footer>
        </section>
      </div>

      {legal && (
        <div className="sz-modal" role="dialog" aria-modal="true" aria-labelledby="sz-legal-title" onClick={() => setLegal(null)}>
          <div className="sz-modal-card" onClick={(event) => event.stopPropagation()}>
            <h3 id="sz-legal-title">{legal === 'terms' ? 'Terms and Conditions' : 'Privacy Policy'}</h3>
            <p>
              {legal === 'terms'
                ? 'Use Zite lawfully and keep your account details accurate. Do not share your password or try to access another listener’s account. Music in Zite is streamed from licensed and public sources.'
                : 'Zite stores your name, email and music activity to run your account. We do not sell your data. You can ask for your account and its data to be deleted at any time.'}
            </p>
            <p className="sz-modal-note">
              This is a summary. Read the full <a className="sz-inline" href={legal === 'terms' ? '/terms' : '/privacy'}>{legal === 'terms' ? 'Terms of Service' : 'Privacy Policy'}</a>.
            </p>
            <button type="button" className="sz-submit" onClick={() => setLegal(null)}>
              <span>Got it</span>
              <span className="sz-submit-arrow"><Check size={18} /></span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
