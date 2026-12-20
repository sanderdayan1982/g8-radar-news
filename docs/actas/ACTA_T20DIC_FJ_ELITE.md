# ACTA T20DIC-FJ: FinancialJuice Elite v2.0 (20-dic-2026)

**Orden del dueño (literal):** «yo quiero la elite, mis dashboards son mío solamente, los veo yo, más nadie»;
«que elimine la antigua y que agregue la nueva, la v2.0»; «yo te abro el vps y lo haces tú».

## Diagnóstico
- FinancialJuice migró a `beta.financialjuice.com`. El conector antiguo (`src/financialjuice.js`, SignalR de la web vieja)
  ya no podía funcionar.
- La fuente pública `financialjuice` era un espejo de Telegram **no oficial** (declara no afiliación) y estaba parado desde
  el 18-dic.
- Cuenta de Sander verificada como de pago (`/api/desk/me` → `paid: true`). La cinta en tiempo real llega por
  WebSocket Centrifugo, canal `ai:feed:elite`, con eventos `story`.

## Cambios
1. **Eliminado:** `src/financialjuice.js`, `test/financialjuice.test.js`, su arranque en `src/server.js` y la fuente
   `financialjuice` de `src/config.js` / `PRESERVED_SOURCE_IDS`. Radar pasa de 35 a **34 fuentes públicas**.
   Los tests del lector genérico de Telegram usan `test/fixtures/legacyFjSource.js`.
2. **Nuevo, en el VPS (usuario g8, fuera de este repo público):** `~/fj-elite/`.
   - `fj-elite-browser.service` (systemd de usuario): Chromium con el perfil de la sesión de Sander, pantalla virtual :77,
     depuración solo en 127.0.0.1. Usa `--no-sandbox` porque Ubuntu/AppArmor no deja user namespaces sin root;
     mitigación: ese perfil solo abre beta.financialjuice.com.
   - `fj-elite-v2.service`: conector `fj_elite_v2.mjs` (`fj-2.0`). Escucha en pasivo el socket que ya recibe la página
     (sin peticiones extra a FJ) y cada 60 s recupera lo reciente con `/api/ainews/feed` desde la propia página.
     Las cookies nunca salen del navegador. Envía cada titular nuevo a Radar en menos de 300 ms y un latido cada 30 s.
   - Sesión iniciada por **Sander en persona** (Cloudflare Turnstile resuelto por él). Ni Claude ni ENZO conocen la contraseña.
3. **Nuevo, en Radar:** `netlify/functions/fj_elite.mjs`.
   - `/api/fj-elite/ingest`: solo con el secreto del VPS (`FJ_PUSH_SECRET`).
   - `/api/fj-elite`: solo con la cookie del dueño (firmada con `RADAR_OWNER_KEY`, HttpOnly, Secure, SameSite=Strict, 90 días).
   - `/api/fj-elite/login`: contraseña en hash scrypt (`RADAR_OWNER_PW_HASH`) que **pone Sander**; 5 intentos cada 15 min.
   - El bloque «FinancialJuice Elite v2.0» de la Cinta (`public/elite.js`) se actualiza cada 4 s con la pestaña visible.
     Estados honestos: «Elite en tiempo real», «Solo recuperación cada 60 s», «Sesión caducada» y «Conector sin latido».
4. **Privacidad:** los titulares Elite viven solo en el almacén Blobs `fj-elite`. `test/fj_elite_t20dic.test.js` falla si
   alguna función, colector o `public/data` toca la Elite.

## Pruebas
- `npm test`: 312/312.
- VPS: `status: ok`, `elite: true`, `ws_live: true` tras reiniciar los dos servicios. La sesión sobrevive al reinicio.
