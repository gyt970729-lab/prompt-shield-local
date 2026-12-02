# PromptShield Local

100% client-side AI Prompt, Log & Config PII/Secret Redactor with deterministic reversible restore. Hosted free on **Cloudflare Pages** with **Polar.sh** one-time Pro license unlock (`$19`).

## Features
- **Zero Server Uploads:** Runs entirely in browser memory (works offline).
- **12 Built-in Detectors:** OpenAI/Anthropic/AWS/GitHub/Stripe keys, JWTs, Bearer tokens, PEM private keys, emails, IPv4, SSNs, Luhn-validated credit cards, and phone numbers.
- **Reversible Restore:** Paste the LLM response back to locally restore original values.
- **Polar.sh Pro Licensing:** Same-origin Cloudflare Pages Function proxy (`/api/validate-license`) calls `POST https://api.polar.sh/v1/customer-portal/license-keys/validate` with `organization_id` and `benefit_id`.

## Local Tests
```bash
npm test
```
