# Next.js Hosting Options — Crygle Academy

> **Status:** Pending PM decision. No host is chosen or configured yet. Once you pick an option, host-specific config and final production deploy steps will be prepared.

Crygle Academy is a Next.js (App Router) + TypeScript app backed by Supabase (Singapore `ap-southeast-1`). Key workload traits:
- **Users:** small academy team (Founder, Admin, Mentors) + public `/daftar` registration form.
- **File uploads:** payment proof uploads up to **5 MB** (`image/*` or `application/pdf`).
- **On-demand exports:** `pdf-lib` (invoices, schedule PDF, monthly PDF) and `exceljs` (`.xlsx` import/export) running on Node.js.
- **Cron jobs:** none required in version 1.

---

## Comparison

| Criterion | Option A: Vercel (Hobby / Pro) | Option B: Railway (Hobby / Pro) | Option C: Singapore VPS + Coolify (Docker) |
| --- | --- | --- | --- |
| **Monthly cost (est.)** | **\$0** (Hobby, non-commercial only) / **\$20/mo** (Pro, required for commercial use) | **\$5/mo** base (Hobby, includes \$5 usage credit) — typically **\$5–\$10/mo** | **\$5–\$6/mo** (e.g., DigitalOcean / Vultr / Hetzner Singapore 1–2 GB RAM) |
| **Region near Indonesia** | Singapore (`sin1`) edge + serverless functions (`sin1` configurable) | Singapore (`asia-southeast1`) | Singapore (`sgp1` / `sin`) |
| **How deploys work** | Connect client's GitHub repo; auto-deploy on push to `main` | Connect client's GitHub repo; auto-deploy on push to `main` (Railpack/Nixpacks or Dockerfile) | Coolify on VPS watches GitHub repo; auto-builds Docker image on push to `main` |
| **Handoff to client's account** | **Very easy:** client creates Vercel + GitHub account, imports repo, pastes env vars | **Very easy:** client creates Railway + GitHub account, links repo, pastes env vars | **Moderate:** client owns VPS + domain, but needs basic Linux/SSH/Coolify familiarity for OS updates |
| **Upload / payload limit** | **4.5 MB** hard request body limit on Vercel Serverless Functions (tight for **5 MB** payment proofs unless uploaded directly to Supabase Storage via signed URL or kept under 4 MB) | **100 MB+** (no 4.5 MB serverless cap; standard Node.js `next start` server) | **Configurable** (Nginx/Caddy default 10–100 MB; no 4.5 MB cap) |
| **Build & runtime limits** | 45 min build; 10s–60s function timeout (Hobby/Pro) | Long-running Node.js server; no 10s cold-start/timeout trap for `exceljs`/`pdf-lib` | Full control; watch RAM during `next build` (recommend 2 GB RAM or swap) |
| **Cron jobs (if needed later)** | Built-in Vercel Cron (1x/day on Hobby, flexible on Pro) | Built-in Cron service or external trigger | Linux `crontab` or Coolify scheduled tasks |

---

## Recommendation

**Recommended: Option B — Railway (Singapore `asia-southeast1`)**

Why Railway fits Crygle Academy best:
1. **No 4.5 MB upload cap:** Payment proofs allow up to **5 MB** (`05-quality.md`). On Vercel, a 4.6–5.0 MB file sent through a Next.js Server Action hits Vercel's 4.5 MB serverless payload limit (`413 Content Too Large`). Railway runs standard `next start`, so 5 MB uploads work without extra signed-URL refactoring.
2. **Low, predictable commercial cost:** ~\$5–\$10/month vs Vercel Pro's \$20/month (Vercel Hobby terms prohibit commercial business use).
3. **Simple handoff:** Client only needs a Railway account + GitHub repo + 5 environment variables—no Linux server maintenance.

**Alternative:** If the client prefers **Option A (Vercel Pro, \$20/mo)** for zero-ops Next.js native hosting, either keep payment proof uploads under 4 MB or switch proof upload to a direct Supabase Storage signed URL. Choose **Option C (VPS)** only if the client already has someone comfortable maintaining a Linux server.

---

## Risks to note

- **Vercel Hobby TOS:** Using Vercel's free Hobby tier for a commercial academy violates Vercel's terms; commercial use requires Pro (\$20/mo).
- **Vercel 4.5 MB body limit:** Any proof image/PDF between 4.5 MB and 5 MB will fail with HTTP 413 if routed through a Next.js Server Action on Vercel.
- **VPS maintenance:** Option C is cheapest (\$5–\$6/mo) but leaves OS security patches, disk space, and SSL renewal on the client.
- **Supabase Free Tier pause:** Regardless of Next.js host, Supabase Free projects pause after 7 days of inactivity. Use Supabase Pro (\$25/mo) in production for automatic daily backups and zero pausing.
