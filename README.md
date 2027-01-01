# 🧊 Nevera Lista

App móvil (PWA) para generar tu lista de la compra comparando fotos de tu nevera con Gemini Vision y enviándola directamente a **Recordatorios de iPhone** mediante un Atajo de iOS.

## Cómo funciona

1. **Mi Nevera (Base de referencia):** Sube 1 o varias fotos de tu nevera llena (interior, puerta, cajones). Gemini analiza las fotos y crea tu lista editable de productos básicos.
2. **Escanear (Estado actual):** Cuando toque hacer la compra, haz una foto de cómo está la nevera hoy. La IA compara la foto actual contra tus fotos de referencia y tu lista base, y detecta qué **falta** y de qué **queda poco**.
3. **Recordatorios de iPhone:** Revisa o marca/desmarca productos, añade extras si quieres, y pulsa **"Añadir a Recordatorios de iPhone"** para enviarlos automáticamente a tu lista `Compra` en la app Recordatorios.

## Puesta en marcha

1. Instala dependencias (ya instaladas):
   ```bash
   npm install
   ```
2. Añade tu `GEMINI_API_KEY` gratuita (de [Google AI Studio](https://aistudio.google.com/apikey)) en el archivo `.env` o directamente desde la pestaña **Ajustes** de la app.
3. Arranca en modo desarrollo:
   ```bash
   npm run dev
   ```
   O compila y arranca en producción (un solo servidor en el puerto `3001`):
   ```bash
   npm run build
   npm start
   ```
4. Abre la URL de tu red local en Safari en tu iPhone (aparecerá en la consola y en **Ajustes**) y pulsa **Compartir → Añadir a pantalla de inicio** para usarla como app nativa.

## Configurar el Atajo en iPhone (1 sola vez)

1. Abre **Atajos (Shortcuts)** en tu iPhone, pulsa **+** y llámalo exactamente `Añadir a Lista Compra`.
2. Añade estas 3 acciones:
   - **Dividir texto**: `Entrada del atajo` por `Nuevas líneas`
   - **Repetir con cada elemento** de `Texto dividido`
     - **Añadir nuevo recordatorio**: `Elemento repetido` en la lista `Compra`
   - **Fin de repetición**
3. ¡Listo! Puedes probarlo desde la pestaña **Ajustes → Probar Atajo en iPhone**.
