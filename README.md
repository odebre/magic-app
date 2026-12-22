# magic-app

`bloqueo/` es una app web instalable que imita la pantalla de bloqueo con PIN de un Android. HTML, CSS y JavaScript puro, sin compilar.

- `motor.js`: reglas del efecto (cuándo abre y con qué). Sin pantalla, se prueba solo.
- `app.js`: gestos, pantallas y ajustes.
- `sw.js`: la deja funcionando sin internet.

La lista de gestos secretos está dentro de la app, al final de Ajustes.

## Probar

```bash
npm test
```

```bash
npm start
```

Luego abre http://localhost:8000/bloqueo/.

## Publicar

Son archivos estáticos con rutas relativas: basta copiar `bloqueo/` a cualquier hosting con HTTPS. Sin HTTPS no se instala ni funciona sin internet.

## Datos

Los códigos que se teclean viven solo en memoria: no se guardan ni se envían. Los ajustes y las dos imágenes quedan en el navegador del teléfono.
