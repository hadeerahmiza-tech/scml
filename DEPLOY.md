# Publishing Si Comel to Vercel

Three accounts, all free to start: **GitHub** (code) · **Neon** (database) · **Vercel** (hosting + photo storage).

Budget about 30 minutes.

---

## Before you start — a warning about the Downloads folder

There is an empty, accidental git repository at `~/Downloads`. If you ever run
`git add -A` from there you would publish everything in Downloads to GitHub —
the MINDEF documents, the KPDN PDFs, your personal folders.

`sicomel/` is now its own separate repository, so **always run git commands from
inside `sicomel/`**, never from `Downloads`. If you want to remove the accidental
one entirely: `rm -rf ~/Downloads/.git` (it has no commits, so nothing is lost).

---

## Step 1 — Database (Neon)

1. Sign up at [neon.tech](https://neon.tech) with GitHub.
2. **Create project** → name it `sicomel`, region **Singapore (ap-southeast-1)**.
3. On the dashboard, open **Connection string** and copy **two** versions:
   - **Pooled** — the host contains `-pooler` → this is `DATABASE_URL`
   - **Direct** — same host without `-pooler` → this is `DIRECT_URL`

You need both. Your app runs as serverless functions that each open their own
connection, so day-to-day traffic goes through the pooler; Prisma needs the
direct one to change the schema.

Now create the tables:

```bash
cd sicomel
DATABASE_URL="<pooled>" DIRECT_URL="<direct>" npx prisma migrate deploy
```

Then create your own admin account — **not** the demo seed:

```bash
DATABASE_URL="<pooled>" DIRECT_URL="<direct>" node prisma/create-admin.js "Your Name" you@yourcentre.my
```

It prints a random password once. You will be forced to change it at first sign-in.

> Do **not** run `prisma/seed.js` against production. It creates demo children and
> accounts whose passwords are public knowledge.

## Step 2 — Code to GitHub

```bash
cd sicomel
git add -A
git commit -m "Si Comel taska management system"
```

Create an empty repo on GitHub (**private**), then:

```bash
git remote add origin https://github.com/<you>/sicomel.git
git branch -M main
git push -u origin main
```

`.gitignore` already excludes `.env`, uploaded photos and `node_modules`, so no
secrets or children's photos go to GitHub.

## Step 3 — Vercel

1. [vercel.com](https://vercel.com) → sign in with GitHub → **Add New → Project**
2. Import the `sicomel` repo. Framework is detected as Nuxt; leave the build
   settings alone — `vercel.json` already sets them.
3. Before clicking Deploy, open **Environment Variables** and add:

| Name | Value |
|---|---|
| `DATABASE_URL` | Neon **pooled** string |
| `DIRECT_URL` | Neon **direct** string |
| `JWT_SECRET` | run `openssl rand -base64 32` and paste the result |
| `NUXT_PUBLIC_APP_NAME` | `Taska Si Comel` |
| `NUXT_PUBLIC_DEMO_LOGIN` | `false` |
| `NUXT_PUBLIC_DEVICE_SIMULATOR` | `false` |
| `TZ` | `Asia/Kuala_Lumpur` |

4. **Deploy.**

## Step 4 — Photo storage (Vercel Blob)

In the project: **Storage → Create Database → Blob → Connect**.

Vercel adds `BLOB_READ_WRITE_TOKEN` for you. **Redeploy once** so the running app
picks it up (Deployments → ⋯ → Redeploy).

Until you do this, photo uploads will fail. Everything else works.

## Step 5 — First sign-in

1. Open your `https://<project>.vercel.app`
2. Sign in with the admin email and the printed password
3. Set your own password when prompted
4. Pick your language
5. Add your classrooms, then your staff, then children — by hand or by Excel import

## Step 6 — The card reader, when you get to it

Point the ESP32 at `https://<project>.vercel.app/api/device/scan`.

Device keys can currently only be seeded, so tell me when the hardware arrives and
I will build the `/admin/devices` screen that issues them.

---

## Multiple users — what to expect

Neon's pooler handles the concurrent connections, so a whole centre signing in at
once is fine. Two things worth knowing:

- **Cold starts.** On the free tier Neon scales to zero after inactivity; the first
  request after a quiet spell takes an extra second or so. Fine for a taska, and it
  disappears on any paid tier.
- **Sessions are independent.** Each person gets their own 12-hour cookie, so staff
  can be signed in on the kiosk tablet and their own phone at the same time.

## Updating the app later

```bash
git add -A && git commit -m "what changed" && git push
```

Vercel rebuilds automatically. `vercel-build` runs `prisma migrate deploy`, which
only applies reviewed migration files and **never drops data**. If you change the
schema, generate a migration locally first (`npx prisma migrate dev --name whatever`)
and commit it.

## Preview deployments

Every branch gets its own URL. Create a **Neon branch** for it and point the
Preview environment's `DATABASE_URL` at that branch — otherwise previews write to
the live database and a test click touches real families' records.
