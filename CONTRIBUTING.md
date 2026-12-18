# Contributing to HACKYSY

1. Fork the repository and create a feature branch from `main`.
2. Copy `server/.env.example` to `server/.env` with your local test credentials — never commit `.env` files or secrets.
3. Run verification checks before opening a pull request:
   - `npm run build`
   - `node tests/verify-google-oauth.mjs`
   - `npm run test:browser`
4. Open a pull request describing the problem, root cause, changes made, and verification evidence.
