# PromptShield Local

100% client-side AI Prompt, Log & Config PII/Secret Redactor with deterministic reversible restore. Hosted free on **Cloudflare Pages** with **Gumroad** one-time Pro license unlock (`$19`).

## Features
- **Zero Server Uploads:** Runs entirely in browser memory (works offline).
- **12 Built-in Detectors:** OpenAI/Anthropic/AWS/GitHub/Stripe keys, JWTs, Bearer tokens, PEM private keys, emails, IPv4, SSNs, Luhn-validated credit cards, and phone numbers.
- **Reversible Restore:** Paste the LLM response back to locally restore original values.
- **Gumroad Pro licensing:** A same-origin Cloudflare Pages Function (`/api/validate-license`) verifies the supplied license key against the Gumroad product with use counting disabled. Refunded or charged-back purchases are rejected at verification. The browser remembers successful activation locally without storing the Gumroad key. This does not upload text or files.

## Local Tests
```bash
npm test
```
