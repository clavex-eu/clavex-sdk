# Explicit cross-organisation delegation clients

Local integration candidate, not a published SDK release. Use the matching A2d.2i server/schema. This is a private Clavex RFC8693 profile, not a generic cloud broker API.

## Direction and administrative lifecycle

`orgID` in a trust management URL is **source A**. Set `target_org_slug` explicitly. Historical `trusted_org_slug` descriptions contradicted each other; SDK requests reject that field instead of guessing a direction. Response DTOs use `source_org_id` and `target_org_id`. Go retains deprecated read aliases with the same direction, never an inversion.

`CrossOrgTrust.Get/Update` (Go), `crossOrgTrust.get/update` (Node) expose the retained record and its revision. Update is a complete policy replacement: `allowed_client_ids`, `allowed_scopes`, `max_token_ttl` (explicit null to remove the extra cap), `require_mfa`, `is_active`. Use the exact last-read revision; the SDK sends quoted `If-Match`. Missing conditional header:428; stale revision:412. Do not fetch a newer revision and blindly retry an obsolete approval/policy.

An effective root policy/state update increments revision, retains history and revokes **all** dependent P bindings atomically. A no-op keeps revision/P unchanged. Reactivating the root does not reactivate P/G/H. Set a new P version, obtain both tenant approvals, and obtain fresh user consent; no old consent migrates automatically. The legacy DELETE remains an unconditional withdrawal, not an Update or recreate strategy.

`Delegation.Propose/Get/List/Change/Status` (Go) and `delegation.propose/get/list/change/status` (Node) manage P only. Actions are `update`, `reactivate`, `approve`, `revoke`. Updates/reactivation create a new version and clear approvals. Approval applies to the administrator's exact tenant; use separate A and B clients/credentials. Status reports the external gate's configured validity/epoch, **not** end-to-end service health. Runtime mutations do not automatically retry an unknown commit outcome.

## Runtime is separate from management authentication

Go: `NewDelegationRuntime(canonicalHTTPSIssuer, httpClient)`.

Node/browser:

```ts
import {
  DelegationRuntime, createDelegationKey, delegationDPoP,
} from '@clavex/sdk/delegation-runtime';

const keys = await createDelegationKey(); // P-256, non-exportable private key
const { jkt, proof } = await delegationDPoP(keys);
const source = new DelegationRuntime('https://id.example.test/source');
// jkt must be committed in dpop_jkt during ordinary code + S256 authorization.
// After normal token redemption:
const intent = await source.intent(clientA, bindingP, parent.access_token,
  'read', 600, proof);
// Explicit user SSO/CSRF consent at intent.consent_uri, not implied by login.
const status = await source.intentStatus(clientA, intent.intent_id,
  parent.access_token, proof);
if (!status.grant_id) throw new Error('Consent not approved');
const assertion = await source.issue(clientA, bindingP, status.grant_id,
  parent.access_token, 'read', proof);
```

The snippet starts after application-specific PKCE/state/redirect handling; the complete reference consumer demonstrates those operations. It does not authorize a client merely by naming it. Go callers supply a `DelegationProofFactory`; Node18 callers without native global WebCrypto can explicitly pass `node:crypto.webcrypto` to the key/proof helpers.

The runtime never receives the management client's admin JWT. Public source calls carry `client_id`, current `parent_token` and full DPoP proof. ATH is over that exact parent; proof signs canonical HTU/HTM, fresh JTI/IAT and server nonce. Only HTTP400 `use_dpop_nonce` with `DPoP-Nonce` is retried once, using a **new** proof/JTI. Transport failures, 5xx, redirects and ambiguous commits are not retried. Confidential source/actor authentication is a callback producing fresh private_key_jwt parameters, or a properly configured mTLS transport; client_secret is not this delegation profile.

`intentStatus` returns only intent/grant IDs, not the bootstrap's consent URL/expiry. `grantStatus` verifies the current parent/key and returns server-side H metadata; H ID is never an authentication capability. `issue`, `revoke`, `redeem` and ordinary code/refresh `token` methods use actual server endpoints. Runtime responses should never be logged.

Send D to the authenticated, CSRF-protected **application backend C_B**. C_B uses its own confidential authentication to redeem the dedicated subject token type and calls resource B. No C_B key, secret or T_B belongs in the public app. The reference backend independently verifies the signed D's subject/binding/JKT against its test session before redeeming it.

Normal same-key source refresh can renew access using the same G/H while their absolute expiry permits. It does not extend G/H, permit a new DPoP key, or enable offline authority. A lost key requires explicit user revocation and a new authorization/consent; non-exportability does not protect signing operations from XSS in the same origin.

Only `fresh_parent` + `user_consent` is implemented. Offline, admin preauthorization, public requester B, M2M/Agent/workload delegation and chaining remain rejected. No refresh token or delegation token should be placed in Terraform state.

Reference: [RFC9449](https://www.rfc-editor.org/rfc/rfc9449), [RFC8693](https://www.rfc-editor.org/rfc/rfc8693). Passing local SDK tests is not protocol certification.
