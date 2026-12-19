# SECRET SANTA, SORTED 🎅

A complete, AWS-ready Christmas Secret Santa web application built for private, fair, and magical gift exchanges.

> **Status:** Complete MVP verified locally (frontend build + automated matching/API tests). **AWS resources have not been deployed yet** — follow the deployment order below once your AWS account is configured.

---

## Key Features

- **Festive Christmas UI:** Responsive design featuring a warm winter palette (Christmas Red `#B91C2C`, Deep Burgundy `#781D2D`, Snow White `#FFFFFF`, Soft Snow `#F8F6F3`, Champagne Gold `#D6B36A`, Evergreen `#245B45`), subtle GPU-friendly canvas snowfall, custom SVG gift illustration, and `Fraunces` + `Plus Jakarta Sans` typography.
- **Secure Authentication:** Real **Amazon Cognito** integration via AWS SDK v3 (`USER_PASSWORD_AUTH`, registration, email confirmation, forgot/reset password, token refresh, logout). Includes a clearly labeled **Local Development Mode** (`AUTH_MODE=local`) using salted `scrypt` password hashes for offline testing without AWS credentials — never pretended to be AWS Cognito, and refused inside AWS Lambda.
- **Event Management:** Create events with budget, currency, exchange date, and optional organizer participation. Generate unique 8-character join codes (`ABCD-2345`), join by code, edit settings before matching, and close finished events.
- **Smart Secret Santa Matching:** Randomized MRV backtracking with forward checking and full invariant validation guarantees every participant gives once, receives once, never draws themselves, and respects mutual restricted pairs. Reports clear errors when valid matching is impossible.
- **Sealed Private Match Reveal:** Animated gift-unwrapping reveal (`"Reveal My Secret Santa Match"`). Recipient identity and wishlist are omitted from API responses and browser state until the caller explicitly clicks reveal. **Even the organizer cannot view everyone's assignments.**
- **Private Wishlists:** Personal gift preferences and wishlist CRUD (add, edit, delete, priority, safe `https://` links). Viewable only by your assigned Secret Santa.
- **Dropout & Partial Rematching:** Organizer-confirmed participant removal with a privacy-safe preview. Preserves unaffected assignments via 1-edge, 2-edge, or 3-edge swap repairs whenever possible; otherwise requests explicit confirmation for a full rematch.
- **Anonymous Gift Tracking:** Giver-only progress steps (`Not Started` -> `Gift Purchased` -> `Gift Ready` -> `Gift Delivered`). Other participants see only aggregate totals — never who their Santa is.
- **Real Backend Dashboard:** Live stats for events created, joined, upcoming exchanges, pending actions, and personal wishlist readiness.

---

## Project Structure

```text
secret-santa-sorted/
├── src/
│   ├── components/       # Snowfall, Navbar, Footer, GiftIllustration, RevealCard, Modal, Toast, Badge, ProtectedRoute
│   ├── context/          # AuthContext (Cognito or explicit Local Dev Mode)
│   ├── pages/            # Landing, Auth, Dashboard, CreateEvent, JoinEvent, EventDetail, Wishlist, Profile
│   ├── services/         # Unified API client + AWS SDK v3 Cognito service
│   ├── types/            # Shared TypeScript interfaces
│   ├── utils/            # Date, currency, clipboard, status helpers
│   ├── App.tsx           # Route layout & providers
│   ├── main.tsx          # React entrypoint
│   └── index.css         # Tailwind v4 theme & festive animations
├── backend/
│   ├── src/
│   │   ├── handler.mjs       # AWS Lambda HTTP API v2 entrypoint
│   │   ├── routes.mjs        # Shared REST API router & strict authorization/privacy enforcement
│   │   ├── matching.mjs      # Smart MRV matching engine & partial dropout rematching
│   │   ├── auth.mjs          # Cognito JWT verifier (aws-jwt-verify) & local dev JWT/scrypt auth
│   │   ├── store.mjs         # DynamoDB single-table client (AWS SDK v3) + atomic local JSON store
│   │   ├── http.mjs          # CORS, JSON responses, error handling, input validation
│   │   ├── local-server.mjs  # Zero-dependency local HTTP server executing routes.mjs
│   │   └── dev.mjs           # Starts local API + Vite dev server together
│   ├── tests/
│   │   ├── matching.test.mjs # Unit tests for matching invariants, restrictions & dropout rematch
│   │   └── api.test.mjs      # End-to-end API privacy, permission & lifecycle tests
│   ├── package.json          # Lambda runtime dependencies for SAM packaging
│   ├── template.yaml         # Complete AWS SAM infrastructure template
│   └── samconfig.toml.example
├── public/favicon.svg
├── amplify.yml               # AWS Amplify Hosting build specification
├── .env.example              # Environment variable template (zero secrets)
├── .gitignore
├── package.json
├── package-lock.json
├── tsconfig.json
└── vite.config.ts
```

---

## DynamoDB Single-Table Design

`SecretSantaTable` uses on-demand billing (`PAY_PER_REQUEST`), encryption at rest, and point-in-time recovery. **Passwords are never stored in DynamoDB.**

| Entity | `PK` | `SK` | Index Keys | Notes |
| --- | --- | --- | --- | --- |
| Users | `USER#<userId>` | `PROFILE` | — | `name`, `email`, timestamps |
| Wishlists | `USER#<userId>` | `WISHLIST` | — | `preferences`, `items[]` |
| Events | `EVENT#<eventId>` | `META` | `GSI1PK = CODE#<joinCode>` | Settings, `status`, `restrictedPairs[]` |
| Event Participants | `EVENT#<eventId>` | `PART#<userId>` | `GSI2PK = USER#<userId>` | Membership & `isParticipating` flag |
| Matching Assignments & Gift Status | `EVENT#<eventId>` | `ASSIGN#<giverId>` | — | Single-key isolation per giver (`recipientId`, `revealedAt`, `giftStatus`) |

---

## Local Development (No AWS Credentials Required)

**Prerequisites:** Node.js `>= 20` and npm.

1. Install dependencies:
   ```bash
   npm install
   ```
2. Optional: copy `.env.example` to `.env` (defaults already run in Local Dev Mode).
3. Start both the local API server (`http://127.0.0.1:4000/api`) and the React frontend (`http://localhost:5173`):
   ```bash
   npm run dev
   ```
4. Register 3–5 accounts (use different browser profiles or incognito windows) to test event creation, join codes, restricted pairs, matching, sealed reveals, wishlists, gift tracking, and dropout rematching!

> Local dev data is saved to `.data/local-db.json` (gitignored). Delete that file anytime to reset local test data.

---

## Scripts & Verification

```bash
npm run dev           # Run local API server + Vite dev server
npm run dev:web       # Run Vite frontend only
npm run dev:api       # Run local API server only
npm run build         # TypeScript check + production Vite build into dist/
npm run typecheck     # TypeScript strict check
npm test              # Run matching + end-to-end API privacy/permission tests
```

---

## Environment Variables

See `.env.example` for the full list. **Never put AWS access keys or secret keys in any `VITE_*` variable.**

| Variable | Where | Purpose |
| --- | --- | --- |
| `VITE_AUTH_MODE` | Frontend / Amplify | `local` (dev only) or `cognito` (production AWS) |
| `VITE_API_BASE_URL` | Frontend / Amplify | `/api` locally, or SAM `ApiUrl` output in production |
| `VITE_COGNITO_REGION` | Frontend / Amplify | AWS region (e.g. `us-east-1`) |
| `VITE_COGNITO_USER_POOL_ID` | Frontend / Amplify | Public Cognito User Pool ID |
| `VITE_COGNITO_CLIENT_ID` | Frontend / Amplify | Public Cognito App Client ID (no client secret) |
| `LOCAL_API_PORT` | Local API only | Local HTTP port (default `4000`) |
| `LOCAL_DB_PATH` | Local API only | Local JSON database path (default `.data/local-db.json`) |

---

## Uploading to GitHub

`.gitignore` excludes `node_modules/`, `dist/`, `.aws-sam/`, `.env`, `samconfig.toml`, and `.data/`. Keep `package-lock.json` committed.

```bash
git init
git add .
git commit -m "Initial commit: Secret Santa, Sorted"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

---

## AWS Deployment Order

### Prerequisites
- AWS Account with permissions for CloudFormation, Lambda, API Gateway, DynamoDB, Cognito, IAM, and S3.
- [AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) configured (`aws configure`).
- [AWS SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html).

### Step 1 — Deploy Backend with AWS SAM
```bash
cd backend
npm install --omit=dev
sam build
sam deploy --guided
```
Recommended answers:
- Stack name: `secret-santa-sorted-prod`
- Region: e.g. `us-east-1`
- Parameter `StageName`: `prod`
- Parameter `AllowedOrigin`: `*` (temporarily — tighten to your Amplify URL in Step 4)
- Confirm changeset & allow SAM CLI IAM role creation: `Y`

Copy the stack outputs:
- `ApiUrl`
- `UserPoolId`
- `UserPoolClientId`
- `CognitoRegion`

### Step 2 — Connect GitHub Repo to AWS Amplify Hosting
1. Open **AWS Amplify** in the AWS Console -> **Create new app** -> **Host web app** -> **GitHub**.
2. Select your repository and branch (`main`).
3. Amplify automatically detects `amplify.yml` (`npm ci` -> `npm run build` -> output `dist/`).
4. Under **Environment variables**, add:
   - `VITE_AUTH_MODE` = `cognito`
   - `VITE_API_BASE_URL` = `<ApiUrl output>`
   - `VITE_COGNITO_REGION` = `<CognitoRegion output>`
   - `VITE_COGNITO_USER_POOL_ID` = `<UserPoolId output>`
   - `VITE_COGNITO_CLIENT_ID` = `<UserPoolClientId output>`
5. Also add a single-page-app rewrite rule in Amplify (**Rewrites and redirects**):
   - Source: `</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json)$)([^.]+$)/>`
   - Target: `/index.html`
   - Type: `200 (Rewrite)`
6. Trigger **Deploy** and copy your Amplify domain (`https://main.<app-id>.amplifyapp.com`).

### Step 3 — Tighten CORS on the Backend
Re-run SAM deploy with your exact Amplify URL:
```bash
cd backend
sam deploy --parameter-overrides StageName=prod AllowedOrigin=https://main.<app-id>.amplifyapp.com
```

### Step 4 — Smoke Test Production
1. Verify `GET <ApiUrl>/health` returns `{ "ok": true, "authMode": "cognito", "dataStore": "dynamodb" }`.
2. Register a user on the Amplify URL, confirm the Cognito verification email, sign in, create an event, and verify matching & private reveal!

---

## Security Highlights

- **Zero Passwords in DynamoDB:** Amazon Cognito handles password hashing, verification, and recovery.
- **Defense-in-Depth Auth:** API Gateway HTTP API verifies Cognito JWTs at the edge, and Lambda re-verifies signature, issuer, audience, `tokenUse`, and expiration via `aws-jwt-verify`.
- **No Full-Assignment Leaks:** `GET /api/events/:id` never returns assignments, recipient IDs, or per-user gift statuses — only aggregate event progress.
- **Least-Privilege IAM:** Lambda has CRUD/query permissions scoped strictly to `SecretSantaTable` and its GSIs.
- **Safe URLs & Input Validation:** Wishlist links allow only `http://` and `https://` protocols; all strings, numbers, dates, and enums are validated server-side.
- **Production Safety Guard:** `AUTH_MODE=local` and `DATA_STORE=local` throw an error if `AWS_LAMBDA_FUNCTION_NAME` is present.
