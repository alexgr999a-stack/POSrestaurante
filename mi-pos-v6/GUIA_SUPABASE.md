# 🍔 Mi POS v5 — Guía de instalación en Supabase

## Paso 1 — Crear proyecto en Supabase
1. Ve a https://supabase.com y crea una cuenta gratis
2. Crea un **New Project** (nombre: "burger-kafs", región: South America)
3. Guarda la contraseña del proyecto (no la de la app, la de la BD)

---

## Paso 2 — Ejecutar la base de datos
1. En tu proyecto ve a **SQL Editor → New Query**
2. Abre el archivo `baseDatos.sql` de esta carpeta
3. Pega TODO el contenido y haz clic en **Run**
4. Verás "Success" — eso crea todas las tablas, índices, seguridad y contraseña

---

## Paso 3 — Obtener las claves
1. Ve a **Project Settings → API**
2. Copia la **Project URL** (empieza con `https://`)
3. Copia la **anon / public key** (empieza con `eyJ...`)

---

## Paso 4 — Conectar la app
Abre `app.js` y reemplaza estas dos líneas al inicio:

```js
const SUPABASE_URL = 'https://TU_URL_AQUI.supabase.co';
const SUPABASE_KEY = 'TU_ANON_KEY_AQUI';
```

---

## Paso 5 — Cambiar la contraseña
La contraseña inicial es **1234**.

Para cambiarla ve a **SQL Editor** en Supabase y ejecuta:

```sql
UPDATE app_config
SET value = crypt('TU_NUEVA_CLAVE', gen_salt('bf', 10))
WHERE key = 'password_hash';
```

⚠️ **Nunca escribas la contraseña en el código.** El hash bcrypt
solo existe dentro de Supabase y nunca viaja al navegador.

---

## Tablas creadas

| Tabla        | Qué guarda                                      |
|--------------|-------------------------------------------------|
| `app_config` | Contraseña hasheada con bcrypt y configuración  |
| `inventory`  | Ingredientes, stock, stock mínimo, costo/unidad |
| `sales`      | Ventas con items, total, método de pago         |
| `expenses`   | Compras de ingredientes con costo               |
| `movements`  | Historial completo de movimientos de inventario |
| `shifts`     | Turnos / cortes de caja                         |

## Vistas útiles (para consultar desde Supabase)

```sql
-- Ventas por día
SELECT * FROM ventas_resumen;

-- Ingredientes en alerta
SELECT * FROM stock_critico;
```

---

## Seguridad aplicada

- ✅ Contraseña hasheada con **bcrypt cost=10** (mismo estándar que bancos)
- ✅ La contraseña **nunca viaja** de Supabase al cliente
- ✅ Row Level Security (RLS) activo en todas las tablas
- ✅ `app_config` es de **solo lectura** desde la app
- ✅ La función `verificar_password` corre con `SECURITY DEFINER` (nunca expone el hash)
- ✅ Rate limiting en la app: 3 intentos → bloqueo 60 segundos
- ✅ Sesión expira por inactividad (30 minutos)
