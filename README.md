# 🐟 Playa Manta

![Portada de Playa Manta con la playa en pixel art](public/og.png)

**[Jugar](https://playa-manta.vercel.app)** · **[Votar en Builder Day](https://supabase.com/builderday/city/manta/p/playa-manta)**

**Una playa multijugador en vivo en Manta, Ecuador, la capital mundial del atún.** Entras con un toque desde el celular, caminas por la arena, conversas y pescas. Entre todos llenan la lancha para desatar la fiesta del puerto.

**Juega ahora: https://playa-manta.vercel.app** · Modo proyector con QR: https://playa-manta.vercel.app/?tv

## Cómo jugar

1. Escribe tu nombre, elige tu camisa y entra. No hay registro.
2. Toca una casilla de la arena para caminar. Cada casilla admite a una sola persona.
3. Cuando salte un atún en la orilla, tócalo y corre: **el primero que llega se lo lleva**.
4. Con 12 atunes entre todos, la lancha se llena y empieza la fiesta.
5. Gasta tus atunes en la **Tienda Supabase**: camisetas, hoodie y gorras para tu personaje.
6. Toca «¡Ola!» y toda la playa levanta los brazos, uno tras otro.
7. Reacciona con un toque: tu personaje ríe, se enamora, se sorprende, llora o baila.
8. Toca a otra persona y rétala a **piedra, papel o tijera**. Toda la playa ve quién gana.
9. Corre hacia la pelota y patéala: vuela igual en todas las pantallas.

**Capi** es un personaje con IA. Da la bienvenida, conoce el marcador y responde si lo nombras en el chat o le hablas de cerca. También puede empezar una ola: pídesela. Si la IA no está disponible, usa frases preparadas.

## Supabase es el motor del juego

No hay servidor propio: el navegador habla directo con Supabase.

| Función | Para qué se usa |
|---|---|
| **Auth anónimo** | Entrar con un toque y conservar el personaje al volver |
| **Realtime Presence** | Quién está en la playa y cuántas personas hay |
| **Realtime Broadcast** | Movimiento, chat, saludos y cambios de ropa |
| **Postgres Changes** | Todos ven al instante los atunes y la lancha |
| **Postgres + RLS** | Perfiles, posiciones, atunes y lancha |
| **Funciones de base de datos (RPC)** | Pesca atómica: si dos tocan el mismo atún, gana uno |
| **Edge Functions** | Capi, guía con IA: responde con la clave de OpenAI guardada en el servidor y contesta a toda la playa por Broadcast |
| **Cron** | La base hace aparecer los atunes cada pocos segundos |

### Pesca sin trampas

- El navegador no puede escribir atunes, lancha ni puntajes. Además de RLS hay **permisos por columna**.
- `buy_item()` descuenta y entrega la prenda en una sola operación: con un atún no se pueden hacer dos compras a la vez.
- `capi_allow()` limita las preguntas por persona, por minuto y por día.
- `duel_start()` y `duel_answer()` guardan la jugada en una tabla que nadie puede leer. Cuando ambos eligieron, la base compara y anuncia el resultado con **Broadcast desde Postgres** (`realtime.send`).
- `catch_tuna()` comprueba en la base que el atún siga libre y que el jugador esté cerca.
- `supabase/tests/security.sql` prueba los permisos y termina en `ROLLBACK`.
- `scripts/smoke.mjs` conecta a dos jugadores reales y comprueba el recorrido completo.

## El truco visual

Parece pixel art dibujado a mano, pero **es una escena 3D**. Todo está modelado en código con Three.js, se renderiza a baja resolución con una cámara isométrica y se marcan los bordes. Así las sombras, las olas y la luz se calculan solas. No usa imágenes ni modelos externos.

## Correrlo localmente

```bash
pnpm install
cp .env.example .env.local   # URL y clave pública de tu proyecto de Supabase
pnpm dev
```

En Supabase, ejecuta `supabase/migrations/` en orden en el editor SQL y activa *Anonymous sign-ins* en Auth. Para Capi, despliega `supabase/functions/capi` y guarda `OPENAI_API_KEY` como secreto del proyecto. Si mucha gente va a compartir la misma red, sube el límite de ingresos anónimos por IP.

## Hecho con

Vite, TypeScript, Three.js y Supabase, desplegado en Vercel. Código escrito durante el evento con ayuda de Claude Code y Cursor.
