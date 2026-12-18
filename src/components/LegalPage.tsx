import { ArrowLeft } from 'lucide-react'
import { ZiteMark, ZiteWordmark } from './ZiteBrand'
import './legal-page.css'

type LegalKind = 'privacy' | 'terms'

const UPDATED = 'December 17, 2026'
const SITE = 'zite-music.vercel.app'

function PrivacyContent() {
  return (
    <>
      <p className="lp-lead">
        This Privacy Policy explains what information Zite collects, why we collect it, and how we
        handle it. Zite is a music streaming and discovery app at https://{SITE}.
      </p>

      <h2>Information we collect</h2>
      <ul>
        <li>
          <strong>Account information.</strong> Your name, email address, and profile picture. If
          you continue with Google, Google sends us your name, email address, and profile picture.
          If you create an account with email, we also keep your password, which is stored in a
          protected (hashed) form and is never shown to us.
        </li>
        <li>
          <strong>Your music activity.</strong> Songs you like, playlists you create, recently
          played songs, downloads, your mood (Vibe) choices and feedback, lyrics you edit, and your
          profile and app settings. Some of this is stored in your browser, and some is linked to
          your account so it stays with you when you sign in.
        </li>
        <li>
          <strong>Sign-in details.</strong> Secure session tokens that keep you signed in. They are
          kept in your browser storage.
        </li>
      </ul>

      <h2>How we use your information</h2>
      <ul>
        <li>To create your account, sign you in, and keep your account secure.</li>
        <li>To save and show your library, playlists, likes, history, and settings.</li>
        <li>To power features such as moods, recommendations, and lyrics.</li>
        <li>To run, maintain, and improve Zite, and to stop abuse.</li>
      </ul>
      <p>
        We do not sell your personal data. We do not use your data for advertising. Zite&apos;s use
        of information received from Google APIs follows the Google API Services User Data Policy,
        including the Limited Use requirements.
      </p>

      <h2>Who we share information with</h2>
      <p>We share information only as needed to run Zite:</p>
      <ul>
        <li>
          <strong>Supabase</strong> for sign-in and the database that stores your account and music
          activity.
        </li>
        <li>
          <strong>Vercel</strong> for hosting the website.
        </li>
        <li>
          <strong>Google</strong> when you choose to sign in with Google.
        </li>
        <li>
          <strong>Music and lyrics services</strong> that provide song details, artwork, and lyrics.
        </li>
      </ul>
      <p>We may also share information if the law requires it or to protect Zite and its users.</p>

      <h2>How long we keep information</h2>
      <p>
        We keep your account data while your account is active. You can ask us to delete your
        account and data at any time. Data kept only in your browser is removed when you clear it
        or sign out of that browser.
      </p>

      <h2>Your choices and rights</h2>
      <ul>
        <li>You can view and change your profile and settings in Zite.</li>
        <li>You can ask for a copy of your data or for your account and data to be deleted.</li>
        <li>You can stop sharing Google data with Zite from your Google Account permissions.</li>
      </ul>

      <h2>Children</h2>
      <p>Zite is not meant for children under 13. We do not knowingly collect their data.</p>

      <h2>Changes to this policy</h2>
      <p>
        We may update this policy. When we do, we change the date at the top of this page. If the
        changes are important, we will tell you in the app.
      </p>

      <h2>Contact us</h2>
      <p>
        To ask a privacy question or to request deletion of your data, contact Zite support using the
        support email shown on the Zite Google sign-in screen.
      </p>
    </>
  )
}

function TermsContent() {
  return (
    <>
      <p className="lp-lead">
        These Terms of Service are the rules for using Zite, a music streaming and discovery app at
        https://{SITE}. By creating an account or using Zite, you agree to these terms.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>Give correct information when you create your account.</li>
        <li>Keep your password safe. Do not share it with anyone.</li>
        <li>You are responsible for what happens under your account.</li>
        <li>Tell us if you think someone else is using your account.</li>
      </ul>

      <h2>Acceptable use</h2>
      <p>You agree that you will not:</p>
      <ul>
        <li>Break the law or help anyone else do so.</li>
        <li>Access another person&apos;s account without permission.</li>
        <li>Try to harm, overload, or break Zite or its services.</li>
        <li>Copy or resell Zite&apos;s service or content without permission.</li>
      </ul>

      <h2>Music and content</h2>
      <p>
        Zite helps you discover and stream music from licensed and public sources. Some content is
        owned by other people. You must not download, copy, or share content unless the law or the
        owner allows it. Lyrics and song details come from third-party services and may have errors
        or be incomplete.
      </p>

      <h2>Third-party services</h2>
      <p>
        Zite uses services such as Supabase, Vercel, Google sign-in, and music and lyrics providers.
        Your use of those services may also be subject to their own rules.
      </p>

      <h2>Availability and changes</h2>
      <p>
        We may change, pause, or remove parts of Zite at any time. We try to keep Zite available,
        but we do not promise it will always be online or free of errors.
      </p>

      <h2>Ending your use</h2>
      <p>
        You can stop using Zite at any time and ask us to delete your account. We may suspend or
        close an account that breaks these terms.
      </p>

      <h2>Disclaimer</h2>
      <p>
        Zite is provided &quot;as is&quot; and &quot;as available&quot;, without warranties of any
        kind. To the extent the law allows, Zite is not responsible for indirect or unexpected loss
        that comes from using the service.
      </p>

      <h2>Changes to these terms</h2>
      <p>
        We may update these terms. When we do, we change the date at the top of this page. If you
        keep using Zite after a change, you agree to the new terms.
      </p>

      <h2>Contact us</h2>
      <p>
        For questions about these terms, contact Zite support using the support email shown on the
        Zite Google sign-in screen.
      </p>
    </>
  )
}

export default function LegalPage({ kind }: { kind: LegalKind }) {
  const isPrivacy = kind === 'privacy'
  const title = isPrivacy ? 'Privacy Policy' : 'Terms of Service'
  const otherPath = isPrivacy ? '/terms' : '/privacy'
  const otherLabel = isPrivacy ? 'Terms of Service' : 'Privacy Policy'

  return (
    <div className="lp-page">
      <header className="lp-top">
        <a className="lp-brand" href="/" aria-label="Zite home">
          <ZiteMark className="lp-mark" />
          <ZiteWordmark className="lp-word" />
        </a>
        <a className="lp-back" href="/login">
          <ArrowLeft size={15} /> Back to Zite
        </a>
      </header>

      <main className="lp-doc">
        <p className="lp-eyebrow">Zite Legal</p>
        <h1>{title}</h1>
        <p className="lp-updated">Last updated: {UPDATED}</p>
        {isPrivacy ? <PrivacyContent /> : <TermsContent />}
        <div className="lp-switch">
          <a href={otherPath}>{otherLabel}</a>
          <a href="/login">Sign in or create an account</a>
        </div>
      </main>

      <footer className="lp-foot">
        <span>© 2026 Zite</span>
        <a href="/privacy">Privacy Policy</a>
        <a href="/terms">Terms of Service</a>
      </footer>
    </div>
  )
}
