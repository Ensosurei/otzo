# Bitácora de pruebas y adaptación — Ticket OTZO

**Fecha:** 1 de diciembre de 2026
**Proyecto:** `/home/robles/otzo`
**Versión local:** Next.js 16.3.6
**URL de revisión:** `http://127.0.0.1:3000`
**Modalidad:** recorrido manual como tester, verificación de tipos y compilación de producción.

## Resumen de cambios y adaptación

Se agregaron las pantallas faltantes del flujo Ticket OTZO tomando como referencia el diseño de Figma: acceso, selección de tipo de usuario, eventos, detalle del evento, fila virtual, checkout, boletos, perfil, registro, recuperación y vistas administrativas. Se añadieron componentes compartidos, datos de eventos de demostración y filtros de categoría/búsqueda.

Se conservó la integración existente con TiDB y las rutas/API que ya usaba el proyecto. El login sigue dependiendo de la configuración TiDB; la lista de eventos y los flujos de registro, recuperación y reserva presentan estados de demostración cuando no hay servicios conectados. Se aplicó el control de acceso existente para limitar las rutas administrativas. El checkout informa que no cuenta con pasarela: no se procesó pago ni se enviaron datos bancarios.

## Recorrido de prueba

| Caso | Comprobación | Resultado |
|---|---|---|
| Login `/` | Abrir formulario y enviar credenciales sintéticas `qa@example.test` / `Demo123!` | La pantalla carga. El backend muestra que faltan `TIDB_DATA_APP_URL`, `TIDB_PUBLIC_KEY` y `TIDB_PRIVATE_KEY`; no es posible validar autenticación conectada. |
| Selector `/acceso` | Revisar las opciones de usuario y administrador | Correcto; el acceso administrativo conduce a login. |
| Eventos `/inicio` | Cargar la lista y filtrar Música | Correcto; aparecen 3 eventos iniciales y el filtro Música deja 2. |
| Detalle `/eventos/black-parade` | Revisar políticas, mapa y precios; elegir General B | Correcto; General B queda seleccionada por $1,500 y se conserva en la URL de la fila. |
| Fila `/fila` | Esperar avance automático | Correcto; pasa de 1 a 0 usuarios y habilita continuar a checkout con evento, zona y precio. |
| Checkout `/checkout` | Comprobar precio, cuenta regresiva y cambiar cantidad de 2 a 1 | Correcto; total cambia de $3,000 a $1,500. Se verificó la pantalla sin enviar formulario, crear una reserva nueva ni usar datos de tarjeta. |
| Boletos `/boletos` | Abrir la lista de entradas | Correcto; se mostró una reserva de demostración ya existente en el navegador local. |
| Perfil `/perfil` | Abrir el perfil con sesión local de demostración | Correcto; mostró el perfil y el vínculo a la reserva. |
| Registro `/registro` | Abrir formulario y verificar campos | Correcto visualmente; no se creó una cuenta nueva durante este recorrido. |
| Recuperación `/recuperar` | Abrir formulario y verificar campos | Correcto visualmente; no se envió correo durante este recorrido. |
| Administración `/admin/monitoreo` | Intentar acceso sin sesión administrativa | Correcto; redirige a login. No se pudo comprobar un caso de acceso autorizado por falta de cuenta administrativa. |

## Verificaciones técnicas

- `npx tsc --noEmit`: **correcto**, sin errores de tipos.
- `git diff --check`: **correcto**, sin errores de formato en los cambios.
- `npm run build`: **bloqueado por conectividad**. Next.js no pudo descargar Plus Jakarta Sans desde Google Fonts (`fonts.googleapis.com`). El servidor local de desarrollo sí inició y sirvió las páginas.
- Durante `npm ci`, la auditoría de dependencias informó **2 vulnerabilidades** (1 alta y 1 crítica). No se ejecutó una actualización automática de dependencias.

## Pendientes de integración

- Configurar `TIDB_DATA_APP_URL`, `TIDB_PUBLIC_KEY` y `TIDB_PRIVATE_KEY` en `.env.local` para validar el login y los datos reales conectados a TiDB.
- Conectar servicios reales de eventos, registro, recuperación y órdenes. Los datos y reservas vistos son de demostración.
- Integrar una pasarela antes de habilitar pagos reales.
- Probar acceso administrativo positivo con una cuenta autorizada.
- Repetir `npm run build` con acceso a Google Fonts o con la fuente disponible localmente.

## Datos y privacidad de la prueba

Las credenciales introducidas fueron ficticias y solo se enviaron al servidor local. No se usaron credenciales reales, datos bancarios ni una pasarela de pago. Una reserva de demostración creada en una corrida anterior permanece en el almacenamiento local del navegador; se identificó como tal en el resultado.
