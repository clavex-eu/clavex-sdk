# Management authentication

Use apiKey from a trusted Node process for permitted tenant management operations. Supply one credential at a time. Never include a management key in a browser bundle. The token option requires an independently authorized management JWT. Do not extract browser cookies or use a password login as a token issuer.

    import { ClavexClient } from "@clavex/sdk"
    const apiKey = process.env.CLAVEX_API_KEY
    if (!apiKey) throw new Error("Missing tenant management key")
    const client = new ClavexClient("https://auth.example.com", { apiKey })
    const user = await client.users.get("org-id", "user-id")
    console.log(user.id)

For groups.addMember use a tenant key explicitly authorized for group writes. Reconcile uncertain outcomes before submitting another change. The historical users.list and groups.list array types are incompatible with paginated envelopes. Do not infer a complete inventory from one page.
