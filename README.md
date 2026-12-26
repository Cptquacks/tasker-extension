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
desarrollo.
