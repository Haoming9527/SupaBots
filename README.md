# SupaBots

[Open the coding room](https://supabots.vercel.app)

Join with a name, customise your lightning bot, invite another owner with a QR code and solve a small membership bug together. Each volunteer can bring a bot to the three-seat team. The host starts or cancels a run. Any participant can add a test case, chat with a bot, copy the patch or download the changed JavaScript function.

Use **Sign in** to create an email account and keep an account bot across devices. A guest bot stays on the browser where it was created.

## Running the demo

1. Join first to host the shared room. If a host already exists, create a fresh room from the sidebar or Bots tab.
2. Share the invite, or open projector view to keep the QR visible. Join the team from a second device.
3. Ask a bot why refreshing a full room fails. Try adding an audience case with tabs A, A, A, candidate B and capacity 3.
4. Run the team. Inspect the execution mode, before and after verdicts and generated patch.
5. Select **Create 3D**, describe an object, then rotate the generated preview or download a GLB for Blender and other 3D tools.

## Architecture

- Next.js runs the mobile and desktop interfaces and same-origin API routes. A random HttpOnly cookie proves ownership for guests. Supabase Auth verifies account sessions and maps each account to its room identity in a private table. Account and guest profiles are independent.
- A shared Three.js renderer draws the 3D bots in their saved colors and shows their current mood. Larger bots animate and react to the pointer where motion is enabled. The SVG avatars cover browsers without WebGL2.
- Supabase Postgres stores a hash of the guest token and keeps profiles, messages and room state in a private schema. The sb_play RPC checks membership, host authority, input limits and a run lease. Supabase Realtime broadcasts opaque revision notifications. The client re-reads its authorised state with polling as a fallback.
- The original agent harness in lib/engine.mjs works through diagnosis, patch selection, tests and review. A Daytona workspace is provisioned per active team run when configured. Model calls use a server-side relay. No provider keys enter the workspace. Generated code uses a bounded set of validated operations. There is no shell input or arbitrary repository execution.
- The 3D harness gives the room bot a structured tool for composing a model from named meshes. The server validates dimensions, positions and materials. With `DAYTONA_API_KEY` enabled, an ephemeral sandbox compiles the GLB. The browser previews the same model and can export it when Daytona is unavailable. Generation uses the existing Supabase room membership and model budget.
- With a direct OpenAI key the room supports text, /search and a private short WebRTC voice session. On Vercel, text can also use the deployment OIDC identity and AI Gateway. Without provider access the demo labels rule-based replies and evaluates the original and patched logic locally on the server. Scores are computed from the actual cases.
- The included DB budget limits aggregate daily model requests. It is a demo guard, not a substitute for provider spending limits or production abuse protection. Room messages are shared. The project is intended for a trusted live demo. Do not paste secrets. A room host can write their own run record through the RPC. The published results are not an independent security attestation.

## Development

Use Node 22 or 24. Install dependencies with `npm ci`. Apply the SQL files in `supabase/migrations` in order to a fresh Supabase project. Copy `.env.example` to `.env` and fill in the two public Supabase settings. Add `OPENAI_API_KEY` locally for agent replies and configure the same variable as a sensitive production setting in Vercel. Keep local env files out of Git.

Enable the Supabase email provider and allow the application origin in Auth URL Configuration. Supabase requires custom SMTP to send signup confirmations to addresses outside the Supabase team.

| Variable | Purpose |
| --- | --- |
| NEXT_PUBLIC_SUPABASE_URL | Project API URL |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Public client key |
| DAYTONA_API_KEY | Enables isolated workspace execution |
| OPENAI_API_KEY | Enables direct Responses API and WebRTC speech |
| OPENAI_MODEL | Optional text model override |
| OPENAI_REALTIME_MODEL | Optional GPT Live or Realtime model override |
| SUPABOTS_GATEWAY | Set to off to disable automatic Vercel gateway use |

Run npm run dev for development, npm test for the engine tests and npm run build to validate a production build. Use HTTPS for microphone access and clipboard sharing.
