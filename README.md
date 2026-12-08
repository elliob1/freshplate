# Fresh Plate: setup

## 1. GitHub
1. Create a repo, upload everything in this folder, then Settings > Pages > Deploy from branch `main` / root.
2. Edit `config.js`: `GH_OWNER`, `GH_REPO`, `GH_BRANCH`.
3. Create a fine-grained token (GitHub > Settings > Developer settings): only this repo, permission **Contents: Read and write**. You paste it into the Posting Center later. It is saved only in your browser.

## 2. Supabase
1. Create a project. SQL Editor: paste and run `supabase/schema.sql`.
2. Settings > API: copy the Project URL and the `anon` key into `config.js`.
3. Authentication > URL Configuration: set Site URL to your GitHub Pages address (e.g. `https://username.github.io/repo/`).
4. Open your site, create your account, confirm the email, then run in the SQL Editor:
   `insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';`

## 3. Payments (Stripe)
1. `supabase functions deploy payments --no-verify-jwt`
2. `supabase secrets set STRIPE_SECRET_KEY=sk_... STRIPE_WEBHOOK_SECRET=whsec_... SITE_URL=https://username.github.io/repo/ CURRENCY=cad`
3. Stripe Dashboard > Webhooks > add `https://<project-ref>.supabase.co/functions/v1/payments/webhook`, event `checkout.session.completed`. Copy its signing secret into `STRIPE_WEBHOOK_SECRET`.

## Using it
Click the footer **7** five times, tap 7 five times, then you must be signed in as the admin. Add collections/recipes, press **Publish to GitHub**. The live site updates about a minute later.

## What is public and what is protected
- `data/catalog.json` and `images/` are public (anyone can read a public repo): collection names, prices, recipe titles/descriptions/photos, and the full text of **free** recipes.
- The ingredients and steps of **paid** recipes are NOT in the repo. They are stored in Supabase `recipe_content` and only returned to buyers (and admins) by Row Level Security.
- Purchases are written only by the Stripe webhook. Favorites are private per user.
