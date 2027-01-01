# 🧊 Nevera Lista

App móvil (PWA) para generar tu lista de la compra comparando fotos de tu nevera con **Gemini Vision** y enviándola directamente a **Recordatorios de iPhone** mediante un Atajo de iOS.

Preparada para desplegarse **100% gratis en Vercel** (con HTTPS automático para la cámara del iPhone, funciones serverless en `/api` y persistencia privada de tus fotos y básicos en el IndexedDB de tu iPhone).

## Desplegar en Vercel (2 minutos)

1. Entra en [vercel.com/new](https://vercel.com/new) e importa el repositorio **`juliopuli/compra`**.
2. En **Environment Variables**, añade:
   - `GEMINI_API_KEY` = tu clave gratuita de [Google AI Studio](https://aistudio.google.com/apikey)
3. Pulsa **Deploy**.
4. Abre la URL `https://tu-app.vercel.app` en **Safari en tu iPhone** y pulsa **Compartir → Añadir a pantalla de inicio**.

## Configurar el Atajo en iPhone (1 sola vez)

1. Abre **Atajos (Shortcuts)** en tu iPhone, pulsa **+** y llámalo exactamente `Añadir a Lista Compra`.
2. Añade estas 3 acciones:
   - **Dividir texto**: `Entrada del atajo` por `Nuevas líneas`
   - **Repetir con cada elemento** de `Texto dividido`
     - **Añadir nuevo recordatorio**: `Elemento repetido` en la lista `Compra`
   - **Fin de repetición**
3. ¡Listo! Puedes probarlo desde la pestaña **Ajustes → Probar Atajo en iPhone**.

## Desarrollo local

```bash
npm install
npm run dev
```
