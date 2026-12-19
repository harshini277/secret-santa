# Secret Santa Sorted

A smart Secret Santa gift exchange platform built with React, TypeScript, Vite, Tailwind CSS, Python, AWS Lambda, API Gateway HTTP API, Amazon DynamoDB, and Amazon Cognito.

---

## Repository Structure

```text
secret-santa/
├── contracts/                      # Shared governance contracts & Python MatchingFunction protocol
├── docs/                           # Consolidated DynamoDB schema & API contract docs
├── local-tests/                    # Isolated test configs (pytest.ini, vitest.config.ts)
├── backend/
│   ├── template.yaml               # Central AWS SAM infrastructure template (NOT deployed yet)
│   └── functions/
│       ├── auth/                   # Cognito user profile (/profile)
│       ├── events/                 # Event management & invites
│       ├── matching/               # Constraint-based matching & gift reveal
│       ├── wishlist/               # Private wishlists
│       └── dropout/                # Participant dropout & reassignment
└── frontend/
    ├── package.json                # Shared React + Vite + Tailwind + Vitest config
    ├── index.html
    ├── vite.config.ts
    └── src/
        ├── App.tsx                 # Central router & Christmas-themed app shell
        ├── lib/                    # Shared runtime config, Cognito JWT helpers, API clients
        ├── types/                  # Shared frontend status & identity types
        └── features/
            ├── events/             # Events UI
            ├── matching/           # Matching Dashboard & Animated Gift Reveal UI
            └── wishlist/           # Wishlist & Withdrawal UI
```

---

## Local Setup & Testing

### Frontend (`frontend/`)

1. Configure environment variables:
   ```powershell
   Copy-Item frontend\.env.example frontend\.env
   ```
2. Install dependencies, typecheck, test, and run dev server:
   ```powershell
   npm --prefix frontend install
   npm --prefix frontend run typecheck
   npm --prefix frontend test
   npm --prefix frontend run dev
   ```

### Backend (`backend/`)

- **Matching tests (Python stdlib `unittest`):**
  ```powershell
  python -m unittest discover -s backend/functions/matching/tests -v
  ```
- **All backend `pytest` suites (`auth`, `events`, `matching`, `wishlist`, `dropout`):**
  ```powershell
  python -m pip install -r local-tests/requirements-dev.txt
  python -m pytest -c local-tests/pytest.ini
  $env:PYTHONPATH = "backend/functions;."
  python -m pytest backend/functions/auth/tests backend/functions/events/tests backend/functions/matching/tests
  ```

### AWS SAM Validation (Do Not Deploy Until Schema Decisions Are Resolved)

```powershell
cd backend
sam validate --lint
sam build
```

See [`docs/dynamodb-schema.md`](./docs/dynamodb-schema.md) and [`docs/api-contracts.md`](./docs/api-contracts.md) for schema details and open team alignment items.
