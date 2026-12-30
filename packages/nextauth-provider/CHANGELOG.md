# Changelog

## 1.1.0 (proposed)

- Add the named ClavexProviderV4 export for NextAuth v4. Existing Auth.js v5 consumers continue to use ClavexProvider.
- Preserve the three ordered checks as a mutable tuple compatible with the original readonly return value and the NextAuth configuration input.
- Provide separate TypeScript quickstarts. Moving to the v4 adapter is explicit. No changes to the existing callback exports or peer dependency range.

Local integration coverage is limited to NextAuth 4.24.15 and 5.0.0-beta.31 using a synthetic issuer. This does not certify every peer version, a complete Next.js deployment or federated logout.
