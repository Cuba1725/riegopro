# RiegoPro

Aplicación móvil **offline-first** para profesionales y empresas dedicadas a la instalación, mantenimiento, reparación y diagnóstico de sistemas de riego.

## Identidad visual

- **Naranja principal:** `#FF8C00`
- **Gris claro:** `#F4F4F4`
- **Gris oscuro:** `#262626`
- **Tipografía (empaquetada 100% offline):** **Oswald** (títulos, marca, KPIs) + **Roboto** (formularios, checklist y lectura técnica con números tabulares).

## Tecnologías

- React + TypeScript + Vite + Tailwind CSS
- Capacitor (Android nativo: `@capacitor/camera`, `@capacitor/filesystem`, `@capacitor/share`, `@capacitor/app`, `@capacitor/status-bar`, `@capacitor/splash-screen`)
- IndexedDB vía Dexie (`clients`, `properties`, `services`, `photos`, `settings`)
- jsPDF + jsPDF-AutoTable (generación de informes A4 vertical 100% offline)
- Vitest + fake-indexeddb

## Scripts de desarrollo

```bash
npm install        # Instala dependencias
npm run dev        # Servidor local de desarrollo
npm test           # Pruebas unitarias (checklist, IndexedDB y PDF)
npm run build      # Chequeo TypeScript + build web en dist/
npm run cap:sync   # Build web + sincronización hacia android/
```

## Cómo obtener el APK instalable (GitHub Actions)

1. Crea un repositorio en GitHub y sube este proyecto a la rama `main`:
   ```bash
   git add .
   git commit -m "RiegoPro v1.0 offline-first"
   git remote add origin <URL_DE_TU_REPO>
   git push -u origin main
   ```
2. En GitHub, abre la pestaña **Actions** y entra a la ejecución **Compilar APK Android (RiegoPro)**.
3. Cuando finalice, descarga el artefacto **RiegoPro-release-apk** (`app-release.apk`) si configuraste la firma, o **RiegoPro-debug-apk** (`app-debug.apk`) en caso contrario.
4. Copia el archivo al teléfono Android e instálalo (permitiendo instalación desde orígenes desconocidos si el sistema lo solicita).

### APK release firmado (GitHub Secrets)

El workflow compila automáticamente un **APK release firmado** cuando existen los siguientes secretos en **Settings → Secrets and variables → Actions**:

| Secreto | Descripción |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Archivo `.keystore` o `.jks` codificado en base64 (`base64 -w0 riegopro-release.keystore`). |
| `ANDROID_KEYSTORE_PASSWORD` | Contraseña del keystore. |
| `ANDROID_KEY_ALIAS` | Alias de la clave dentro del keystore. |
| `ANDROID_KEY_PASSWORD` | Contraseña de la clave. |

- La versión (`versionName`) y el `versionCode` se toman de `package.json` al compilar (`major * 10000 + minor * 100 + patch`).
- Si no hay secretos de firma configurados, el workflow genera el APK debug para que la aplicación siga siendo instalable.
- El keystore se guarda solo como secreto de GitHub y nunca se sube al repositorio (`.gitignore` excluye `*.keystore` y `*.jks`).
- **Actualizar sin perder datos:** instalá el nuevo APK sobre la versión anterior (misma firma y `applicationId`). Los datos viven en IndexedDB del dispositivo y se conservan; antes de cambiar de teléfono o reinstalar, exportá un respaldo desde **Perfil técnico → Datos y respaldo**.
- Para compilar el release localmente, definí `RIEGOPRO_KEYSTORE_PATH`, `RIEGOPRO_KEYSTORE_PASSWORD`, `RIEGOPRO_KEY_ALIAS` y `RIEGOPRO_KEY_PASSWORD` y ejecutá `cd android && ./gradlew assembleRelease`.

## Compilación local en Android Studio

Si dispones de Android Studio y JDK 21:

```bash
npm run cap:sync
npx cap open android
```

Desde Android Studio puedes generar **Build → Build APK(s)** o configurar un keystore propio para **Generate Signed Bundle / APK**.

## Alcance v1.0

- Gestión de clientes y múltiples propiedades/ubicaciones.
- Registro de servicios técnicos con código único (`RP-YYYY-XXXX`) y nombre del técnico tomado del perfil configurado.
- Checklist técnico completo (categorías A–H, con categoría **E. Sectores** dinámica). Ninguna tarea arranca marcada como "Correcto".
- Diagnóstico, problemas detectados, reparaciones, trabajos pendientes y recomendaciones.
- Materiales utilizados dinámicos.
- Fotografías desde cámara o galería clasificadas en *Antes*, *Durante* y *Después* (almacenadas localmente comprimidas en IndexedDB).
- Presupuestos con conceptos, mano de obra, descuentos, impuestos/recargos, seña/saldo, estado comercial (`borrador`, `enviado`, `aprobado`, `rechazado`, `vencido`) con historial y conversión a servicio de mantenimiento.
- Firma táctil de conformidad del cliente en presupuestos y actas, incluida en el PDF.
- Próximo mantenimiento sugerido, filtro **Próximas** en el historial y avisos en el inicio.
- Generación de informe técnico y presupuesto en PDF A4 profesional totalmente offline, listo para guardar, imprimir o compartir por WhatsApp/correo.
- Respaldo completo en un archivo JSON (con fotos incrustadas) y restauración desde **Perfil técnico → Datos y respaldo**.
- Autoguardado local, recuperación de borradores y servicios finalizados en modo lectura (con re-generación de PDF, duplicado y reapertura confirmada).
- Funcionamiento completo en modo avión (sin Firebase ni APIs externas).
