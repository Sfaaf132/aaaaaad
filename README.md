# MAUS: El sobreviviente — Fanzine 3D

Fanzine interactivo de 8 caras sobre la novela gráfica *Maus* de Art Spiegelman.
Autor: **Agustín Sáez** · 1° Medio · Lenguaje y Comunicación · Colegio Antuquenu Andino · Prof. Jhoerson Yagmour · 2026.

## Cómo ejecutarlo

```bash
npm install && npm run dev
```

Abre http://127.0.0.1:5193. Para producción: `npm run build` y `npm run preview`.
Las tipografías (Anton, Newsreader, IBM Plex Mono, Caveat) se cargan desde Google Fonts; sin conexión se usan tipografías de respaldo.

## Controles

- **Arrastrar una hoja**: la pasa (suelta con impulso para completar el giro).
- **Clic en el borde** de una hoja: pasa una página. **Flechas ← →**: anterior / siguiente.
- **Arrastrar el fondo**: rota en 3D. **Rueda / pellizco**: zoom. Clic derecho: desplazar.
- **Doble clic** en una cara: zoom a esa cara (**Esc** o clic para volver).
- Vistas: **1** Mesa 3D · **2** Lectura · **3** Inspección 360°.
- **L** alterna Lámpara cálida / Luz día. **R** abre Modo Lectura / Imprimir. Botón de sonido: crujido de papel.

## Imprimir

Botón **Modo Lectura / Imprimir** → **Imprimir / Guardar PDF**. Cada cara sale en una página A5 a resolución completa (1536 × 2172 px).
El texto completo de las 8 caras está en `fanzine-texto-completo.md`.
