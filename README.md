# 🧾 Sistema POS — v6

> Sistema de punto de venta (POS) web progresivo para restaurantes, desarrollado como proyecto personal de portafolio.

---

## 📸 Vista general

Aplicación web **100% funcional** que corre directamente en el navegador — sin instalaciones, sin servidores propios. Pensada para tablet o desktop en un ambiente de restaurante real.

---

## ✨ Funcionalidades principales

### 🛒 Gestión de pedidos
- Toma de pedidos por mesa con carrito interactivo
- Soporte para notas e instrucciones especiales por pedido
- Descuentos y propinas en el proceso de cobro
- Múltiples métodos de pago

### 👨‍🍳 Vista de cocina
- Pantalla independiente en tiempo real para el área de cocina
- Actualización automática de nuevos pedidos sin recargar
- Marcado de pedidos como listos

### 📊 Ventas y reportes
- Historial completo de ventas con búsqueda y filtros
- Estadísticas avanzadas: hora pico, mesa más activa, tendencia de ingresos
- Corte de caja exportable
- Exportación de ventas a CSV

### 📦 Inventario
- Control de stock por ingrediente con alertas de stock bajo
- Descuento automático de ingredientes al cerrar un pedido
- Historial de movimientos de inventario

### 💸 Gastos y proveedores
- Registro de gastos operativos
- Directorio de proveedores con integración de pedido por WhatsApp

### 🍽️ Administración del menú
- CRUD completo de productos con emoji, precio, descripción e imagen
- Imágenes almacenadas en Supabase Storage (persistentes)
- Categorías y filtros

### 👥 Roles y seguridad
| Rol | Acceso |
|---|---|
| **Administrador** | Todo — inventario, gastos, menú, ventas |
| **Cajero** | Pedidos y cobro |
| **Cocinero** | Vista de cocina |

---

## 🛠️ Tecnologías utilizadas

| Tecnología | Uso |
|---|---|
| **HTML5 / CSS3 / JavaScript** | Frontend completo, sin frameworks |
| **PWA** (Progressive Web App) | Instalable en dispositivo, funciona offline |
| **Service Worker** | Caché offline y experiencia nativa |
| **Supabase** | Base de datos PostgreSQL + Storage + Realtime |
| **Supabase Realtime** | Sincronización en tiempo real entre dispositivos |
| **LocalStorage / IndexedDB** | Persistencia local como respaldo offline |
| **Web Print API** | Impresión de comandas y recibos |
| **WhatsApp API** | Envío de pedidos a proveedores |

---

## 🔑 Credenciales de demo

Para explorar todas las funciones de la aplicación:

| Campo | Valor |
|---|---|
| **Rol** | Administrador |
| **Contraseña** | `1234` |

> El rol de Cajero y Cocinero no requieren contraseña.

---

## 🚀 Cómo ejecutar el proyecto

### Requisitos
- Cuenta gratuita en [Supabase](https://supabase.com)
- Cualquier servidor web estático (o simplemente abrir `index.html` en el navegador)

### Configuración

1. Crear un proyecto en Supabase y ejecutar el script `baseDatos.sql` en el editor SQL.
2. Copiar la URL y la `anon key` de tu proyecto.
3. En `app.js`, reemplazar las constantes al inicio del archivo:

```js
const SUPABASE_URL = 'https://TU_PROYECTO.supabase.co';
const SUPABASE_KEY = 'TU_ANON_KEY';
```

4. Abrir `index.html` en el navegador — o desplegar en cualquier hosting estático (Netlify, Vercel, GitHub Pages).

> Consulta la guía detallada en [`GUIA_SUPABASE.md`](./GUIA_SUPABASE.md).

---

## 📁 Estructura del proyecto

```
mi-pos-v6/
├── index.html          # Interfaz principal
├── app.js              # Lógica completa de la aplicación
├── style.css           # Estilos (diseño minimalista premium)
├── manifest.json       # Configuración PWA
├── sw.js               # Service Worker
├── baseDatos.sql       # Script de base de datos para Supabase
└── GUIA_SUPABASE.md    # Guía de instalación paso a paso
```

---

## 💡 Decisiones técnicas destacadas

- **Sin frameworks frontend** — toda la UI se construye con JS vanilla y manipulación del DOM, priorizando rendimiento y cero dependencias.
- **Arquitectura offline-first** — el sistema guarda en LocalStorage e IndexedDB y sincroniza con Supabase cuando hay conexión.
- **Realtime sin polling** — se usa el canal WebSocket de Supabase Realtime para que la vista de cocina y el POS se actualicen instantáneamente entre dispositivos.
- **Estado centralizado** — un único objeto `S` (state) controla toda la UI, con un sistema de render por cola para evitar repintados innecesarios.

---

## 📄 Licencia

Proyecto personal de portafolio — libre para uso educativo y de referencia.
