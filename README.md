# Zite

A responsive music-listening UI built with React, TypeScript, and Vite.

## Features

- Browse a curated home page, discover tracks, and explore simple radio stations.
- Search track titles, artists, albums, and moods.
- Play and pause audio previews, seek, adjust volume, shuffle, repeat, and skip.
- Like tracks, manage the play queue, and create playlists.
- Keep likes, playlists, and playlist contents in local browser storage.
- Create an account with an email and a password, verify the email, sign in, and reset the password.
- Use the responsive layout on desktop and mobile.

## Run locally

```sh
npm install
npm run dev
```

Run `npm run build` for a production build and `npm run lint` for lint checks.

## Accounts and email

Zite uses Supabase Auth. The app opens on the **Create Account** screen.
The same page holds sign-up, sign-in, email verification, password reset, and a 6-digit
code sign-in for listeners who prefer no password.

What the app does:

- Checks the name, email, password (8 characters or more), password match, and the
  Terms and Conditions checkbox before it calls Supabase.
- Creates the account with `supabase.auth.signUp`. The listener's name is saved in the
  user metadata as `full_name` and `display_name`.
- Shows a "Check your email" screen after sign-up, with a resend button that waits 60 seconds.
- Signs the listener in only after Supabase confirms the email link.
- Sends a reset link from "Forgot password?" and shows the **Set a new password** screen
  when the link comes back (`PASSWORD_RECOVERY`).
- Turns an expired or reused link into a clear message with a "Send a new link" button.
- Keeps the account signed in across reloads, and accepts a link opened on another device.

There is **no `profiles` table** in this project. The name and email live in Supabase Auth
itself (`auth.users` and the session metadata), which is the existing profile system here.
No table, trigger, or database change was needed.

## Supabase dashboard settings

The app side is done. These settings make the emails correct and reliable:

1. **Send from the Zite name.** Go to Authentication → Emails → SMTP Settings and add your own
   SMTP server (Resend, Postmark, SendGrid, Mailgun and Brevo all work). Set the sender name to
   `Zite` and the sender email to an address on your own domain, for example `hello@zite.app`.
   The built-in Supabase mailer sends as "Supabase" and allows only a few emails per hour, so it
   cannot handle real sign-ups.
2. **Keep the confirmation link.** Go to Authentication → Emails → Templates → *Confirm signup*.
   Keep `{{ .ConfirmationURL }}` in the body and use a Zite subject, for example
   `Verify your Zite email`. The app sends listeners back to the address in *Site URL*.
3. **Keep the reset link.** In Templates → *Reset password*, keep `{{ .ConfirmationURL }}`.
   It opens Zite and asks for a new password.
4. **Keep the sign-in code.** In Templates → *Magic Link*, keep `{{ .Token }}` in the body.
   The app uses that code on its "Sign in with a code" screen.
5. **Allow your site addresses.** Go to Authentication → URL Configuration. Set *Site URL* to the live
   site, and add every address the app runs on to *Redirect URLs*, for example
   `https://zite-music.vercel.app`, `http://localhost:5173`, and `http://127.0.0.1:5199`.
   The app sends `window.location.origin` as the redirect. A missing entry here is why an emailed
   link fails.
6. **Ask for 8-character passwords.** The app rejects passwords under 8 characters. The Supabase
   project currently accepts 6. Set the minimum length to 8 in Authentication → Providers → Email
   so the server applies the same rule.
7. **Turn on Google sign-in.** Go to Authentication → Providers → Google and paste a Google OAuth
   Client ID and Client Secret from the Google Cloud console. In Google Cloud, set the authorized
   redirect URI to `https://<your-project-ref>.supabase.co/auth/v1/callback`. Add the live Zite
   address to the authorized JavaScript origins. Until this is done, the Google button shows a
   message and email sign-up still works.

A custom domain on Vercel plus an email domain with SPF and DKIM records keeps the account emails
out of spam.

## Demo catalog

This starter uses a small in-app demo catalog. Audio and cover images load from external URLs, so playback and artwork require an internet connection. The audio files are generic SoundHelix demo tracks and are not the commercial recordings named in the sample catalog. A production release should connect a properly licensed music catalog and provide its own artwork and playback URLs.
