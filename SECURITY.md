# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in **HACKYSY**, please do not open a public GitHub issue with exploit details or exposed secrets. Report it privately to the repository maintainer so it can be patched before public disclosure.

## Implemented Safeguards

- Server secrets (`MONGODB_URI`, `JWT_SECRET`, `GOOGLE_CLIENT_SECRET`, `LOCATIONIQ_API_KEY`, `CRON_SECRET`) are stored exclusively in server-side environment variables and ignored via `.gitignore`.
- Google Sign-In uses OAuth 2.0 Authorization Code flow with PKCE (`S256`), `state` CSRF verification, `nonce` verification, and server-side ID token validation via `google-auth-library`.
- Sessions support `HttpOnly`, `SameSite=Lax` cookies (`Secure` in HTTPS/production) alongside Bearer JWT validation.
- Endpoints apply Helmet security headers, strict CORS origin checking, NoSQL injection key sanitization, rate limiting, and brute-force lockout protection.
