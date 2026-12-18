# Local Test Configurations

These configs are intentionally isolated inside `local-tests/` so they never collide with or modify shared root project files (`package.json`, `vite.config.ts`, `tsconfig.json`, `pyproject.toml`, or `template.yaml`).

## Backend (`pytest`)

```bash
pip install -r local-tests/requirements-dev.txt
pytest -c local-tests/pytest.ini
```

## Frontend (`Vitest`)

Once the shared `frontend/` project (or a local dev environment) has `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, and `react` installed:

```bash
npx vitest run --config local-tests/vitest.config.ts
```

## Type Check

```bash
npx tsc -p local-tests/tsconfig.json --noEmit
```
