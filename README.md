# Tasker

Tasker permite crear una lista sencilla de tareas desde una vista propia en la
barra de actividad de Visual Studio Code. Marca la casilla junto al título para
actualizar el estado de una tarea completada.

## Persistencia

Las tareas se guardan en `.tasker/tasks.json` dentro de la primera carpeta del
workspace. El directorio y el archivo se crean al guardar la primera tarea. El
archivo usa JSON con versión y una lista de tareas; si está dañado o tiene un
formato no compatible, Tasker muestra un error y no reemplaza su contenido.

En workspaces multi-root, Tasker usa únicamente la primera carpeta que aparece
en el workspace.

## Desarrollo

Abre esta carpeta en VS Code y pulsa `F5` para compilar la extensión y abrir un
Extension Development Host. Selecciona la vista **Tasker** en la barra de
actividad y usa **Crear tarea** para añadir una tarea. También puedes ejecutar
**Tasker: Crear tarea** desde la paleta de comandos.

Usa `npm run compile` para compilar o `npm run watch` para recompilar durante el
desarrollo. `npm run compile` también genera el scaffold frontend en
`webview-dist/`; para reconstruirlo automáticamente mientras editas, ejecuta
`npm run watch:webview` en otra terminal.

## Vista React

La vista **Tasker** es una WebviewView implementada con React, Vite, Tailwind
CSS v4 y Codicons. Permite listar tareas, crearlas desde el cuadro de entrada de
VS Code y marcar su estado; usa el mismo `TaskStore` y archivo `tasker.tasks.json`
de la primera carpeta del workspace (también en workspaces multi-root).

`npm run compile` comprueba TypeScript tanto para la extensión como para el
frontend y genera este último con rutas relativas en `webview-dist/`. Para
reconstruir la extensión y el frontend mientras editas, ejecuta `npm run watch`
y `npm run watch:webview` en terminales separadas.
