# Secret Santa, Sorted

> **Gift exchanges that feel like holiday mail — fair, private, and effortlessly fun.**

**Secret Santa, Sorted** is a full-stack, serverless Christmas Secret Santa web application designed in a warm **Nordic Postal / paper-craft** aesthetic. It replaces messy spreadsheets and accidental spoilers with smart constraint matching, wax-sealed private reveals, anonymous two-way Elf Post messaging, graceful mid-season dropout repair, and an interactive post-exchange Big Reveal ceremony.

- **Live App:** https://secret-santa-ganybc.amplify.app
- **Repository:** https://github.com/harshini277/secret-santa

---

## Features

### For Participants
- **Wax-Seal Envelope Reveals:** Recipients stay hidden server-side until you physically break your embossed cranberry wax seal — featuring spring-animated envelope opening, confetti burst, and an optional chime.
- **Private Wishlists & Gift Vibes:** Share sizes, preferences, prioritized gift ideas, safe `http://`/`https://` links, and **Gift Vibes** tags (`#coffee`, `#books`, `#cozy`, etc.) visible *only* to your assigned Secret Santa.
- **Anonymous Elf Post (Two-Way Q&A):** Ask your match sneaky questions (*"M or L?"*, *"sweet or salty?"*) or reply to your Santa with all sender IDs and names stripped server-side.
- **Parcel Tracking & Party Gift Lights:** Track your gift (`Not Started` → `Purchased` → `Ready` → `Delivered`) while everyone sees only a glowing aggregate string of holiday lights — zero spoilers.
- **Request to Leave:** Send a private withdrawal request (with an optional note) directly to the organizer, or cancel it anytime before approval.

### For Organizers
- **Fast Event Setup:** Set budgets, currencies (`USD`, `EUR`, `GBP`, `INR`, `CAD`, `AUD`), exchange dates, optional host participation, and share an 8-character join code (`ABCD-2345`).
- **Mutual & One-Way Exclusions:** Prevent couples/siblings from drawing each other (`A ↔ B`) or block a single direction (`A → B` only).
- **One Big Gift Circle (Optional):** Guarantee a single unbroken gift loop (`A → B → C → … → A`) with zero tiny `A ↔ B` mini-swaps.
- **No-Drama Dropout Repair:** Preview the safest removal plan privately; the engine performs **1-, 2-, or 3-edge partial repair** to keep unaffected gifts untouched whenever possible.
- **Host Privacy by Design:** Even organizers cannot view the full assignment list during an active exchange — only a collapsible **Fairness Certificate** (SHA-256 commitment hash, solve time, loop count, and shared-vibe score).
- **Post-Exchange Big Reveal Ceremony:** Unlock an interactive circular **SVG gift-chain graph** showing who gifted whom alongside **holiday superlatives** (*Speedy Elf*, *Golden Letter Writer*, *Mind-Reader Match*, *Unbroken Garland Loop*).

### Behind the Scenes (`/how-it-works`)
- **MRV backtracking + forward checking** matching solver
- **Hamiltonian cycle** search with Warnsdorff-style pruning
- **2-opt affinity optimization** over shared wishlist vibe tags
- **Minimal conflict diagnostics** suggesting the exact rule to relax when infeasible
- **Atomic transactions & optimistic locking** (`matchVersion` / `status` / `updatedAt` checks returning `409 Conflict` on concurrent writes)

---

## Tech Stack & AWS Architecture

```text
Users' Browsers
      │
      ▼
AWS Amplify Gen 3  (React 18 · TypeScript · Vite 6 · Tailwind v4 · Framer Motion)
   ├── Sign-up / Login / Reset ──► Amazon Cognito (User Pool + App Client)
   └── REST API (Bearer JWT)   ──► Amazon API Gateway HTTP API v2 (JWT Authorizer)
                                          │
                                          ▼
                                     AWS Lambda (Node.js 22, arm64)
                                     [aws-jwt-verify · AWS SDK v3]
                                          │
                                          ▼
                                   Amazon DynamoDB (Single-Table)
                                   [secret-santa-sorted-prod · PITR · SSE]
```

### AWS Services Used
- **AWS Amplify Gen 3:** Hosts the Vite SPA with GitHub CI/CD and `amplify.jsonc` `"spa_fallback": "/index.html"` routing.
- **Amazon Cognito:** Manages sign-up, email verification, password policies, password reset, and JWT tokens (zero passwords stored in DynamoDB).
- **Amazon API Gateway (HTTP API v2):** Routes `/api/{proxy+}` with CORS locked to the Amplify domain and a native `CognitoAuthorizer`.
- **AWS Lambda (Node.js 22, arm64):** Executes API routing, matching, privacy filtering, Elf Post anonymization, and dropout repair.
- **Amazon DynamoDB:** On-demand single-table design with encryption at rest, Point-in-Time Recovery (PITR), `GSI1` (join-code lookup), `GSI2` (user memberships), and `TransactWriteItems` / `ConditionCheck` optimistic concurrency locks.
- **AWS IAM:** Least-privilege policy scoped strictly to the DynamoDB table and its indexes (`GetItem`, `PutItem`, `UpdateItem`, `DeleteItem`, `Query`, `BatchGetItem`, `ConditionCheckItem`).
- **AWS CloudFormation & AWS X-Ray:** Provisioned via AWS SAM with active Lambda tracing (`Tracing: Active`).

### AWS Open Source Tools Used
- **AWS SAM (`template.yaml` & SAM CLI)**
- **AWS SDK for JavaScript v3** (`@aws-sdk/client-cognito-identity-provider`, `@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb`)
- **`aws-jwt-verify`** (defense-in-depth Cognito ID token verification inside Lambda)

### Frontend Libraries
- React 18, TypeScript, Vite 6, Tailwind CSS v4, React Router v7
- Framer Motion, `canvas-confetti`, Lucide React
- Fonts: `Bricolage Grotesque`, `Instrument Serif`, `Plus Jakarta Sans`, `JetBrains Mono`

---

## DynamoDB Single-Table Design

| Entity | `PK` | `SK` | Index Keys | Notes |
| --- | --- | --- | --- | --- |
| User Profile | `USER#<userId>` | `PROFILE` | — | `name`, `email`, timestamps (no passwords) |
| Wishlist | `USER#<userId>` | `WISHLIST` | — | `preferences`, `tags[]`, `items[]` |
| Event Metadata | `EVENT#<eventId>` | `META` | `GSI1PK = CODE#<joinCode>` | Settings, `status`, `restrictedPairs[]`, `lastProof`, `bigRevealAt` |
| Participant | `EVENT#<eventId>` | `PART#<userId>` | `GSI2PK = USER#<userId>` | `isParticipating`, optional `withdrawalRequestedAt` / `withdrawalReason` |
| Assignment | `EVENT#<eventId>` | `ASSIGN#<giverId>` | — | Isolated per giver (`recipientId`, `revealedAt`, `giftStatus`) |
| Elf Post Note | `EVENT#<eventId>` | `NOTE#<giverId>#<createdAt>#<noteId>` | — | Sender IDs stripped before HTTP response |

---

## Project Structure

```text
secret-santa/
├── src/
│   ├── components/       # Snowfall, Navbar, Footer, RevealCard, ElfPostPanel, BigRevealModal, Modal, Toast, Badge, ProtectedRoute
│   ├── context/          # AuthContext (Amazon Cognito or Local Dev Mode)
│   ├── pages/            # Landing, HowItWorks, Auth, Dashboard, CreateEvent, JoinEvent, EventDetail, Wishlist, Profile
│   ├── services/         # Unified API client + AWS SDK v3 Cognito service
│   ├── types/            # Shared TypeScript interfaces
│   ├── utils/            # Date, currency, clipboard, status helpers
│   ├── App.tsx           # Route layout & providers
│   ├── main.tsx          # React entrypoint
│   └── index.css         # Nordic Postal Tailwind v4 theme & paper-craft textures
├── backend/
│   ├── src/
│   │   ├── handler.mjs       # AWS Lambda HTTP API v2 entrypoint
│   │   ├── routes.mjs        # Shared REST router, authz, Elf Post, Big Reveal, withdrawal requests
│   │   ├── matching.mjs      # MRV backtracking, Hamiltonian cycle, 2-opt affinity, conflict diagnostics, dropout repair
│   │   ├── store.mjs         # DynamoDB single-table client + atomic local JSON store
│   │   ├── auth.mjs          # aws-jwt-verify + local dev scrypt/JWT auth (blocked in Lambda)
│   │   ├── http.mjs          # CORS, headers, error mapping, input validators
│   │   ├── local-server.mjs  # Zero-dependency local HTTP server
│   │   └── dev.mjs           # Starts local API + Vite together
│   ├── tests/
│   │   ├── matching.test.mjs # Matching invariants, ONE_WAY, single-cycle, affinity, diagnostics, dropout repair
│   │   └── api.test.mjs      # Privacy, permissions, concurrency 409s, Elf Post, Big Reveal, withdrawal requests
│   ├── package.json          # Lambda runtime dependencies
│   ├── template.yaml         # AWS SAM infrastructure template
│   └── samconfig.toml.example
├── public/favicon.svg
├── amplify.jsonc             # AWS Amplify Gen 3 config (spa_fallback)
├── amplify.yml               # Amplify build spec
├── .env.example              # Environment variable template (zero secrets)
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## Local Development (No AWS Credentials Required)

**Prerequisites:** Node.js `>= 20` and npm.

```powershell
# 1. Install dependencies
npm install

# 2. Optional: copy environment template (defaults already run in Local Dev Mode)
Copy-Item .env.example .env

# 3. Run both local API (http://127.0.0.1:4000/api) and frontend (http://localhost:5173)
npm run dev
```

### Try the Built-in Demo Party (Local Dev Mode Only)
1. Open `http://localhost:5173`, register a quick local account, and click **Try Demo Party**.
2. Seeds an 8-person **Fjord & Pine Gift Swap 2026** with wishlists, vibe tags, 1 mutual + 1 one-way exclusion, glowing gift lights, a waiting Elf Post question, and unopened wax-sealed envelopes.
3. Open an Incognito window to test the two-sided experience with any of these local demo accounts *(default password `SnowyDay2026!`, configurable via `LOCAL_DEMO_PASSWORD`)*:
   - `astrid@nordic-demo.local` *(unopened wax seal!)*
   - `bjorn@nordic-demo.local`
   - `freya@nordic-demo.local`
   - `soren@nordic-demo.local`

> Local dev data is stored in `.data/local-db.json` (gitignored). Delete that file anytime to reset. Demo endpoints and local auth are strictly disabled in AWS Lambda / Cognito mode.

---

## Scripts & Verification

```powershell
npm run dev           # Run local API server + Vite dev server
npm run dev:web       # Run Vite frontend only
npm run dev:api       # Run local API server only
npm run typecheck     # TypeScript strict check
npm run build         # TypeScript check + production Vite build into dist/
npm test              # Run all 17 matching & API tests
npm run test:matching # Run matching engine unit tests only
npm run test:api      # Run end-to-end API privacy & workflow tests only
```

---

## AWS Deployment Guide

### 1. Deploy Backend with AWS SAM
```powershell
aws login   # or aws configure
cd backend
npm install --omit=dev
sam validate --lint
sam build
sam deploy --guided
```
Copy the stack outputs: `ApiUrl`, `CognitoRegion`, `UserPoolId`, `UserPoolClientId`.

### 2. Configure AWS Amplify Gen 3
1. Connect your GitHub repository (`main` branch).
2. Ensure `amplify.jsonc` includes `"spa_fallback": "/index.html"` for client-side routes:
   ```jsonc
   {
     "name": "secret-santa",
     "deploy": {
       "install": "npm ci",
       "build": "npm run build",
       "output_directory": "dist"
     },
     "spa_fallback": "/index.html"
   }
   ```
3. Add these environment variables in Amplify (no leading/trailing spaces):
   - `VITE_AUTH_MODE` = `cognito`
   - `VITE_API_BASE_URL` = `<ApiUrl>`
   - `VITE_COGNITO_REGION` = `<CognitoRegion>`
   - `VITE_COGNITO_USER_POOL_ID` = `<UserPoolId>`
   - `VITE_COGNITO_CLIENT_ID` = `<UserPoolClientId>`
4. Redeploy in Amplify.

### 3. Tighten CORS & Smoke Test
```powershell
cd backend
sam deploy --parameter-overrides StageName=prod AllowedOrigin=https://<your-amplify-domain>.amplify.app
```
Verify `GET <ApiUrl>/health` returns:
```json
{ "ok": true, "service": "secret-santa-sorted", "authMode": "cognito", "dataStore": "dynamodb" }
```

### Safe Update & Rollback Order
- **Updating both backend & frontend:** run `cd backend && sam build && sam deploy` **first**, then push frontend changes to GitHub (Amplify auto-deploys).
- **Rolling back:** revert the commit in GitHub Desktop (rolls back Amplify) **and** re-run `cd backend && sam build && sam deploy` (rolls back Lambda). DynamoDB data and Cognito users remain untouched.

---

## Security Highlights
- **Zero Passwords in DynamoDB:** All authentication, hashing, and recovery are handled by Amazon Cognito.
- **Defense-in-Depth Auth:** API Gateway validates JWTs at the edge, and Lambda re-verifies tokens cryptographically with `aws-jwt-verify`.
- **Server-Side Privacy:** Event payloads never return pairings or per-user gift statuses; recipients are withheld until explicit reveal; Elf Post strips sender identities; withdrawal requests are visible only to the requester and host.
- **Safe URLs & Inputs:** Wishlist links permit only `http://` and `https://` with `rel="noopener noreferrer"`; all fields are validated server-side.
- **Production Safety Guards:** `AUTH_MODE=local`, `DATA_STORE=local`, and `/api/demo/*` are blocked inside AWS Lambda / Cognito mode.

---

## Team Contributions

| Team Member | Role |
| --- | --- |
| **prathysha-x** | Authentication, Profiles & Full-Stack Integration |
| **swathika2008** | Wishlists, Dropout Handling & Anonymous Elf Post Messaging |
| **harshini277** | Matching Algorithm, Assignment Reveals & UI Revamping |
| **keerthivarsha15607-commits** | Event Management |
