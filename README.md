# Academic Mark – website + Supabase backend

Express server + Supabase (database, login, photo storage) + the website and admin dashboard.

## 1. Set up Supabase (free)
1. Create a project at https://supabase.com.
2. SQL Editor → paste all of `supabase/schema.sql` → Run.
3. Project Settings → API: copy the Project URL, the public (anon/publishable) key and the secret (service_role) key.
   The secret key is a master key: keep it only in `.env`. Never share it, commit it or put it in website files.

## 2. Run it
```
npm install
cp .env.example .env        (Windows: copy .env.example .env)
```
Fill in `.env`: SESSION_SECRET, MFA_ENCRYPTION_KEY, the three Supabase values, ADMIN_EMAIL, ADMIN_PASSWORD. For both secrets use 32+ random characters:
`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
On your own computer set `NODE_ENV=development`; online (HTTPS) use `production`.
```
npm run seed     # once: loads country pages + FAQs, creates the first admin
npm start        # http://localhost:3000   admin: /admin
```

## Upgrading an existing install to this version
1. Unzip this version, copy your old `.env` into the new folder, run `npm install`.
2. Supabase → SQL Editor → run `supabase/002_two_step_login.sql`.
3. Add `MFA_ENCRYPTION_KEY=` (32+ random characters) to `.env`. Never change it afterwards.
4. `npm start`.

## Security features
- Strict Content-Security-Policy: no inline scripts, no inline <style> blocks (only style attributes), no third-party scripts except Cloudflare Turnstile when you turn it on.
- Two-step login (authenticator app, e.g. Google/Microsoft Authenticator): Admin → My Account → Set up two-step login. You get 8 one-time recovery codes. An admin can reset someone's two-step login in Admin Users → Reset 2-step. Locked out yourself: `npm run reset-password` (it asks whether to turn two-step login off).
- Captcha (Cloudflare Turnstile, free): create a widget at https://dash.cloudflare.com → Turnstile, add the site key and secret to `.env`. Off until both are set. If on and Cloudflare can't be reached, enquiries are refused (fails closed).
- Email on new enquiry: set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM, NOTIFY_TO. (Gmail: use an App Password, host smtp.gmail.com, port 587.) Off until set.
- Also: login rate limits, role re-checked on every admin request, validated uploads, consent required to publish a story, row-level security, hashed passwords (by Supabase), signed HTTP-only cookies.

## Forgot your admin password?
Another admin: Admin Users → Reset password. Locked out: `npm run reset-password`. Logged in: My Account.

## Legal pages
`#privacy` and `#terms` are draft templates, not legal advice. Have a lawyer review them before launch.

## Still not built
WhatsApp message sending/auto-replies (webhook receiver only), image resizing, forcing everyone to use two-step login, password-reset-by-email. Have a developer security-test the live site before launch. Verify all figures on the country pages. Australia is empty.

## Deploying on Vercel
1. Push this repository to GitHub and import it in Vercel (done once).
2. Vercel → Project → Settings → Environment Variables: add SESSION_SECRET, MFA_ENCRYPTION_KEY, SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (and the optional SMTP_* / TURNSTILE_* / NOTIFY_TO). Apply to Production, then Redeploy (new variables only apply to new deployments).
3. If something is missing the site shows "Server is not configured. Missing environment variables: …" instead of crashing.
4. `vercel.json` sets the security headers for the static pages and maps /admin to the admin page. If your Supabase project URL differs from the one in `vercel.json` (img-src), edit it there.
5. IMPORTANT: Vercel runs the server as short-lived functions, so the built-in login/enquiry rate limits (kept in memory) are NOT reliable there. Keep two-step login on and turn on the captcha, or host on a normal Node host (Render, Railway, Fly, a VPS) where the rate limits work.

## Deploying on Netlify
1. Connect the GitHub repository in Netlify. `netlify.toml` already sets: publish folder = `public`, functions folder = `netlify/functions`. Leave the build command empty.
2. Site configuration -> Environment variables: add SESSION_SECRET, MFA_ENCRYPTION_KEY, SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (plus optional SMTP_*, NOTIFY_TO, TURNSTILE_*). Tick "Contains secret values" for the secret ones and include the **Functions** and **Runtime** scopes. Then Deploys -> Trigger deploy.
3. If the project shows "Private", click **Make public** so visitors can open it.
4. Like Vercel, Netlify runs the server as short-lived functions, so the in-app login/enquiry attempt limits are not reliable. Keep two-step login on and use the captcha, or host on Render/Railway.
5. If your Supabase project URL differs from the one in `netlify.toml` (img-src), edit it there.

## Site map v2 (study abroad consultancy pages)
Pages: Home, About Us, Services, Student Visa Support, Study Abroad (hub + one page per country: UK, USA, Canada, Australia, Malaysia, UAE), Scholarships, Success Stories, Testimonials, Free Consultation, FAQ, Privacy, Terms.
- Country pages, FAQs, success stories (and their testimonials), scholarship listings and contact details are edited in the admin. Other wording is in `public/index.html`.
- Testimonials come from the "Testimonial" box of each success story, so one record feeds both pages.
- Moving an existing install to this version:
  1. Copy these files over your project and push to GitHub (your host redeploys).
  2. Supabase -> SQL Editor: run `supabase/003_office_hours.sql`.
  3. On your computer: `npm install` then `npm run refresh-content`. This rewrites the six country pages, hides the old Germany/Turkey pages, replaces the five sample FAQs with the new ten, adds the eight named students as DRAFT stories (consent not ticked, not public), and adds an "Office hours" setting.
  4. In Admin: open each student story, confirm you have their written permission, upload a photo, tick the consent box and publish. Then fill in Website Settings (office address, hours, email).
