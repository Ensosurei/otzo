# 🎟️ Ticket OTZO

![Estado](https://img.shields.io/badge/Estado-En_Desarrollo-orange?style=for-the-badge)
![Next.js](https://img.shields.io/badge/Next.js-16_Turbopack-black?style=for-the-badge&logo=nextdotjs)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38B2AC?style=for-the-badge&logo=tailwind-css)

Interfaz de Ticket OTZO basada en el tablero de Figma. Incluye acceso, exploración de eventos, detalle, fila virtual, checkout de demostración, perfil y paneles de operación. Las pantallas anteriores de administración de cafetería siguen disponibles en `/dashboard`, `/usuarios`, `/productos` y `/respaldos`.

El catálogo y los boletos se guardan en MongoDB. TiDB controla las sesiones, el inventario, los apartados y las órdenes. Los conciertos demo admiten compras de prueba con aprobación o rechazo, que registran la orden y el boleto de prueba sin realizar cargos.

---

## 📌 Estado del Proyecto & Módulos

Pantallas incluidas:

- [x] **Acceso:** Registro e inicio de sesión en TiDB. La recuperación de contraseña es una vista informativa.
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
   Copia `.env.example` a `.env.local` y configura la conexión SQL, MongoDB y, si usas los módulos heredados, la Data App.

4. **Ejecutar el servidor local:**  
   `npm run dev`  

Accede a `http://localhost:3000`.

---

## 🎨 Adaptación visual

* **Paleta:** morado Ticket OTZO (`#75439A`), tinta azul grisácea (`#243142`), fondos claros y superficies blancas.
* **Tipografía:** *Plus Jakarta Sans*.
* **Iconografía:** Lucide React.

La bitácora inicial está en [`BITACORA_PRUEBAS_2026-12-01.md`](BITACORA_PRUEBAS_2026-12-01.md), con capturas en [`output/pdf/BITACORA_PRUEBAS_TICKET_OTSO_2026-12-01.pdf`](output/pdf/BITACORA_PRUEBAS_TICKET_OTSO_2026-12-01.pdf).

## Bases de datos

- [Esquema SQL de TiDB](sql/ticket_otzo_tidb.sql): asientos y reservas, órdenes, partidas y registros de intentos de pago.
- Aplica [el esquema de acceso](sql/ticket_otzo_auth.sql), [el esquema de respaldos](sql/ticket_otzo_backups.sql) y [el caché de catálogo](sql/ticket_otzo_catalog_cache.sql). Si la tabla de respaldos ya existe, aplica también [la migración para el ZIP completo](sql/ticket_otzo_backup_complete.sql).
- Aplica [la tabla de preferencias de pago](sql/ticket_otzo_payment_preferences.sql) para guardar métodos ficticios por cuenta. El servidor solo recibe y conserva el identificador del método.
- Aplica [la tabla de tiempos de selección](sql/ticket_otzo_selection_windows.sql) para conservar el plazo de compra al pasar de la selección al pago.
- En instalaciones existentes aplica [la migración de bajas de cuenta](sql/ticket_otzo_account_closures.sql) para distinguir una baja definitiva de una suspensión.
- El catálogo reducido se actualiza al consultar el catálogo con ambas bases disponibles. Los boletos pendientes se sincronizan al volver a consultar el folio o las entradas.
- El ZIP de respaldo contiene un SQL de inventario y órdenes y un archivo de catálogo en Extended JSON. Guarda una copia fuera de la app para conservarla si el servicio de archivos no está disponible.
- [Configuración de MongoDB](MONGODB_CONFIGURACION_TICKET_OTZO.md): distribución de datos del documento de justificación, cuatro colecciones e índices sugeridos.
- Copia `.env.example` a `.env.local` y reemplaza los marcadores de conexión localmente. Configura el Data App de TiDB para que use `ticket_otzo`; el endpoint de respaldos usa la conexión SQL directa. No subas las credenciales.
- El helper de MongoDB es [`src/lib/mongodb.ts`](src/lib/mongodb.ts); debe usarse desde Route Handlers del servidor con autorización antes de leer o escribir datos.
