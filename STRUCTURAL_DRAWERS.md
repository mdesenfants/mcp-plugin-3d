# Structural CAD Drawers (`household-mcp-3d`)

Additive Alabaster drawer module backing `/3d/view/<id>` and `/s/<token>` from the live `household-3d` D1 tables.

## Boundary Rules
- Authenticated `/3d/view/<id>`: call `loadStructuralContext(env.DB, model.id)` and `renderStructuralDrawers(ctx, { isPublicShare: false })`.
- Public share `/s/<token>`: call `renderStructuralDrawers(ctx, { isPublicShare: true })` and merge `SHARE_SECURITY_HEADERS` (`Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`, `Referrer-Policy: no-referrer`).
- Never emit `/3d` or `/maker/view/<id>` links or create/revoke controls on `/s/<token>`.
