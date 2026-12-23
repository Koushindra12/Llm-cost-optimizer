# Automated Test Suite & Verification Report

The project includes **80 automated tests across 11 test files** covering pricing catalog integrity, deterministic cost and optimization engines (including committed capacity), Gemini AI output validation, Supabase CRUD/authorization, shareable report permissions, Resend email handling, and security controls.

---

## 1. How to Run Tests

Tests use **Node.js 24's built-in TypeScript test runner** (`node --test`).

```bash
# Run the complete suite (all 10 files, 73 tests)
npm test

# Or run individual suites
npm run test:pricing     # Pricing catalog integrity & unverified isolation
npm run test:cost        # Base monthly cost engine & numeric validation
npm run test:downgrade   # Model downgrade recommendation engine
npm run test:caching     # Prompt caching engine
npm run test:batch       # Batch processing engine
npm run test:routing     # Smart model routing engine
npm run test:committed   # Committed capacity & provisioned throughput engine
npm run test:analyzer    # Gemini natural-language extractor & security limits
npm run test:supabase    # Supabase workload CRUD, authz, & trusted report computation
npm run test:sharing     # Share permissions, Resend email, & lead consent
npm run test:security    # $5/day AI cap, CRLF sanitization, static secret/CI audit
```

---

## 2. Suite Inventory & Verified Results

The table below reflects actual execution results from running `npm test` on **2026-12-23**:

| Test File | Passed | Failed | Skipped | Key Verified Scenarios |
| --- | ---: | ---: | ---: | --- |
| [pricing-catalog.test.ts](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/tests/pricing-catalog.test.ts) | 7 | 0 | 0 | 6 providers verified, >=3 models/provider, Zod uniqueness, strict separation of unverified models (`null` pricing) |
| [cost-engine.test.ts](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/tests/cost-engine.test.ts) | 11 | 0 | 0 | Exact worked example (`40k * 2000in / 500out` -> `$160/$160/$320`), multi-workload sums, `0` requests, negative/`NaN`/`Infinity` rejection, unverified rejection, currency isolation |
| [downgrade-engine.test.ts](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/tests/downgrade-engine.test.ts) | 9 | 0 | 0 | Top 3 cheaper alternatives, `critical`/`high`/`standard` tier enforcement, tampered/unverified exclusion, deterministic tie-breaking, demo workloads |
| [caching-engine.test.ts](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/tests/caching-engine.test.ts) | 9 | 0 | 0 | 0% / 60% / 100% repeated prefix partitioning, write overhead TTL break-even check, min cacheable token threshold, unsupported model (`mistral-small-latest`) exclusion, zero double counting |
| [batch-engine.test.ts](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/tests/batch-engine.test.ts) | 8 | 0 | 0 | 0% / 40% / 100% batch splits, asymmetric verified input/output rates (no hardcoded 50%), DeepSeek/unverified exclusions, token conservation |
| [routing-engine.test.ts](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/tests/routing-engine.test.ts) | 8 | 0 | 0 | Rule-based classification (`direct-route` vs `tiered-split`), quality floors, context-window exclusion, missing model fallback |
| [committed-capacity-engine.test.ts](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/tests/committed-capacity-engine.test.ts) | 7 | 0 | 0 | Provider support boundaries, hypothetical 20% scenario vs verified contracts, DeepSeek/Preview/Unverified exclusions, min spend & unused-capacity break-even risk, batch/residual double-counting prevention |
| [gemini-analyzer.test.ts](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/tests/gemini-analyzer.test.ts) | 7 | 0 | 0 | Valid JSON extraction & provenance, null missing numerics + clarification questions, malformed JSON, invalid numeric Zod rejection, 401/429/timeout handling, 16KB/4000-char payload & rate limits, prompt-injection delimiter neutralization |
| [supabase-backend.test.ts](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/tests/supabase-backend.test.ts) | 5 | 0 | 0 | Owner-scoped CRUD, duplicate name conflict (`409`), HMAC/forged token/cross-workspace rejection (`401`/`403`), server-side recalculation overriding forged client totals, DB failure safety |
| [sharing-email.test.ts](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/tests/sharing-email.test.ts) | 4 | 0 | 0 | Public read, private block (`403`/`404`), disable/revoke/expiry enforcement, Resend recipient validation, failed/429 sends never marked `"sent"`, idempotency deduplication (`409`), HTML XSS escaping, lead consent enforcement |
| [security-audit.test.ts](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/tests/security-audit.test.ts) | 5 | 0 | 0 | Configurable `$5/day` AI cap (`AI_DAILY_BUDGET_USD`) + UTC rollover + `usageMetadata` reconciliation, HTTP `429 DAILY_BUDGET_EXCEEDED` pre-flight block, malformed slug rejection, pre-DB lead consent check, CRLF email subject sanitization, static secret/`dangerouslySetInnerHTML`/CI audit |
| **Total** | **80** | **0** | **0** | **All 11 test suites passing** |

---

## 3. Additional Verification Checks

Alongside `npm test`, the following build and static checks are executed locally and in [.github/workflows/ci.yml](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/.github/workflows/ci.yml):

- **TypeScript (`npx tsc --noEmit`)**: 0 errors
- **ESLint (`npm run lint`)**: 0 errors
- **Next.js Production Build (`npm run build`)**: Compiles cleanly across all 15 App Router pages and API routes
- **Note on Mocked Integration Boundaries**: Tests in `gemini-analyzer.test.ts`, `supabase-backend.test.ts`, `sharing-email.test.ts`, and `security-audit.test.ts` use deterministic mock HTTP `fetchFn`, mock in-memory Supabase query builders, and mock `ResendLikeClient` objects so the suite executes reliably offline without requiring live paid API keys.
