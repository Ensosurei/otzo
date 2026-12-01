# 🎟️ Ticket OTZO

![Estado](https://img.shields.io/badge/Estado-En_Desarrollo-orange?style=for-the-badge)
![Next.js](https://img.shields.io/badge/Next.js-16_Turbopack-black?style=for-the-badge&logo=nextdotjs)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38B2AC?style=for-the-badge&logo=tailwind-css)

Interfaz de Ticket OTZO basada en el tablero de Figma. Incluye acceso, exploración de eventos, detalle, fila virtual, checkout de demostración, perfil y paneles de operación. Las pantallas anteriores de administración de cafetería siguen disponibles en `/dashboard`, `/usuarios`, `/productos` y `/respaldos`.

La conexión existente con TiDB Cloud y su proxy `/api/tidb` se conservan. El backend actual no incluye rutas de eventos, órdenes de boletos ni pagos; por eso esas vistas presentan datos de demostración y no procesan pagos. Se preparó el conector de servidor para MongoDB, pero requiere configurar la URI y todavía no está activo en las vistas.

---

## 📌 Estado del Proyecto & Módulos

Pantallas incluidas:

- [x] **Acceso:** Inicio de sesión, registro y recuperación visual.
- [x] **Eventos:** Búsqueda, categorías, ciudades y fechas.
- [x] **Compra:** Detalle del evento, zonas, fila virtual y resumen de compra.
- [x] **Cuenta:** Perfil y entradas.
- [x] **Operación:** Monitoreo, gestión de eventos, órdenes y respaldos.

---

## 🛠️ Desarrollo Local

Si deseas clonar y probar el avance del proyecto localmente:

1. **Clonar el repositorio:**  
   `git clone https://github.com/Ensosurei/otzo.git`  
   `cd otzo`

2. **Instalar dependencias:**  
   `npm install`

3. **Variables de entorno:**  
   Crea un archivo `.env.local` en la raíz con las credenciales de tu API / TiDB Cloud:  
   `TIDB_DATA_APP_URL=tu_endpoint_aqui`  
   `TIDB_PUBLIC_KEY=tu_public_key_aqui`  
   `TIDB_PRIVATE_KEY=tu_private_key_aqui`

4. **Ejecutar el servidor local:**  
   `npm run dev`  

Accede a `http://localhost:3000`.

---

## 🎨 Adaptación visual

* **Paleta:** morado Ticket OTZO (`#75439A`), tinta azul grisácea (`#243142`), fondos claros y superficies blancas.
* **Tipografía:** *Plus Jakarta Sans*.
* **Iconografía:** Lucide React.

Las conexiones previas de TiDB se conservaron. Los datos de eventos, la reserva, el registro y la recuperación son de demostración hasta conectar sus servicios; el checkout no procesa pagos. El detalle de pruebas, cambios y pendientes está en [`BITACORA_PRUEBAS_2026-12-01.md`](BITACORA_PRUEBAS_2026-12-01.md), con capturas en [`output/pdf/BITACORA_PRUEBAS_TICKET_OTSO_2026-12-01.pdf`](output/pdf/BITACORA_PRUEBAS_TICKET_OTSO_2026-12-01.pdf).

## Bases de datos

- [Esquema SQL de TiDB](sql/ticket_otzo_tidb.sql): asientos y reservas, órdenes, partidas y registros de intentos de pago.
- [Configuración de MongoDB](MONGODB_CONFIGURACION_TICKET_OTZO.md): distribución de datos del documento de justificación, cuatro colecciones e índices sugeridos.
- Copia `.env.example` a `.env.local` y reemplaza los marcadores de conexión localmente. Configura el Data App de TiDB para que use `ticket_otzo`; el endpoint de respaldos usa la conexión SQL directa. No subas las credenciales.
- El helper de MongoDB es [`src/lib/mongodb.ts`](src/lib/mongodb.ts); debe usarse desde Route Handlers del servidor con autorización antes de leer o escribir datos.
