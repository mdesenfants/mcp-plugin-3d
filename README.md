# mcp-plugin-3d

1-click Cloudflare Workers plugin for [mcp-core](https://github.com/mdesenfants/mcp-core): zero-dependency pure-JS BSP Constructive Solid Geometry (CSG) 3D modeler (mm) with PLA/PETG filament estimates, interactive WebGL orbit viewer, and direct binary `.stl` / `.obj` downloads.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/mdesenfants/mcp-plugin-3d)

## Why It Exists (LLM Guardrail)

LLMs struggle with 3D coordinate transforms, boolean volume math, and printable mesh exports. This plugin evaluates CSG trees deterministically and returns WebGL previews plus downloadable `.stl`/`.obj` files.

## MCP Tools & Examples

- `model3d_build` — `{"label":"Spacer","spec":{"op":"subtract","children":[{"op":"cylinder","radius":10,"height":10},{"op":"cylinder","radius":4,"height":14}]}}`
- `model3d_measure` — `{"spec":{"op":"box","size":[40,20,4]},"infill_pct":20}`
- `model3d_presets` — `{}` (lists `l_bracket`, `spacer`, `open_box`, `hex_collar`)

## Endpoints

| Endpoint | Purpose |
| :--- | :--- |
| `POST /mcp` | MCP JSON-RPC 2.0 endpoint |
| `GET /3d/view` | Interactive WebGL viewer (defaults to `l_bracket` preset) |
| `GET /3d/stl?spec=...` | Binary `.stl` download (mm) |
| `GET /3d/obj?spec=...` | Wavefront `.obj` download (mm) |
| `GET /.well-known/mcp-plugin.json` | Auto-discovery manifest for `mcp-core` |
| `POST /register` | Explicitly register with `CORE_ROUTER_URL` |
