# mcp-plugin-3d

1-click Cloudflare Workers plugin for [mcp-core](https://github.com/mdesenfants/mcp-core): zero-dependency pure-JS BSP Constructive Solid Geometry (CSG) 3D modeler (mm) with PLA/PETG filament estimates, interactive WebGL orbit viewer, and direct binary `.stl` / `.obj` downloads.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/mdesenfants/mcp-plugin-3d)

## MCP Tools

- `model3d_build` — Evaluate a declarative CSG tree (`box`, `sphere`, `cylinder`, `cone`, `torus`, `union`, `subtract`, `intersect`), return metrics + WebGL `/3d/view`, `/3d/stl`, and `/3d/obj` links
- `model3d_measure` — Compute bounding box, volume, surface area, and PLA/PETG filament grams
- `model3d_presets` — List built-in example specs (`l_bracket`, `spacer`, `open_box`, `hex_collar`)

## Endpoints

| Endpoint | Purpose |
| :--- | :--- |
| `POST /mcp` | MCP JSON-RPC 2.0 endpoint |
| `GET /3d/view` | Interactive WebGL viewer (defaults to `l_bracket` preset) |
| `GET /3d/stl?spec=...` | Binary `.stl` download (mm) |
| `GET /3d/obj?spec=...` | Wavefront `.obj` download (mm) |
| `GET /.well-known/mcp-plugin.json` | Auto-discovery manifest for `mcp-core` |
| `POST /register` | Explicitly register with `CORE_ROUTER_URL` |
