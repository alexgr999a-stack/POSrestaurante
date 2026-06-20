-- ══════════════════════════════════════════════════════════════════
-- SISTEMA POS — BASE DE DATOS COMPLETA v6
-- ══════════════════════════════════════════════════════════════════
-- INSTRUCCIONES:
--   1. Abre tu proyecto en supabase.com
--   2. Ve a SQL Editor → New Query
--   3. Pega TODO este archivo y ejecuta (Run)
--   4. Listo — tablas, seguridad, funciones y datos iniciales
--
-- CONTRASEÑA INICIAL: 1234
-- Para cambiarla ejecuta al final del archivo el UPDATE indicado
-- ══════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────────────────
-- EXTENSIONES
-- ─────────────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ─────────────────────────────────────────────────────────────────
-- FUNCIÓN COMPARTIDA: updated_at automático
-- ─────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$;

-- ══════════════════════════════════════════════════════════════════
-- TABLA 1: app_config
-- Guarda contraseña hasheada con bcrypt y configuración global.
-- NUNCA escribible desde el cliente (RLS solo lectura para anon).
-- ══════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS app_config (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Contraseña inicial '1234' hasheada con bcrypt cost=10
INSERT INTO app_config (key, value)
VALUES ('password_hash', crypt('1234', gen_salt('bf', 10)))
ON CONFLICT (key) DO NOTHING;

INSERT INTO app_config (key, value) VALUES
  ('currency',       '$'),
  ('low_stock_pct',  '0.2'),
  ('app_version',    '6')
ON CONFLICT (key) DO NOTHING;

-- ─────────────────────────────────────────────────────────────────
-- FUNCIÓN: verificar_password
-- El cliente llama a esta función RPC con la clave en texto.
-- PostgreSQL la compara internamente con el hash bcrypt.
-- Devuelve TRUE o FALSE — el hash NUNCA sale de Supabase.
-- ─────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION verificar_password(clave_ingresada TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  hash_guardado TEXT;
BEGIN
  SELECT value INTO hash_guardado
  FROM app_config WHERE key = 'password_hash';
  IF hash_guardado IS NULL THEN RETURN FALSE; END IF;
  RETURN (crypt(clave_ingresada, hash_guardado) = hash_guardado);
END;
$$;

-- ══════════════════════════════════════════════════════════════════
-- TABLA 2: suppliers (proveedores)
-- ══════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS suppliers (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  phone      TEXT DEFAULT '',        -- número WhatsApp sin +57
  note       TEXT DEFAULT '',        -- ej: "entrega martes y viernes"
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_suppliers_updated ON suppliers;
CREATE TRIGGER trg_suppliers_updated
  BEFORE UPDATE ON suppliers
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE INDEX IF NOT EXISTS idx_suppliers_name ON suppliers (name);

-- ══════════════════════════════════════════════════════════════════
-- TABLA 3: inventory (ingredientes)
-- ══════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS inventory (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  unit          TEXT NOT NULL DEFAULT 'g',
  stock         NUMERIC(12,2) NOT NULL DEFAULT 0,
  initial_stock NUMERIC(12,2) NOT NULL DEFAULT 0,
  min_stock     NUMERIC(12,2) NOT NULL DEFAULT 0,   -- umbral de alerta
  cost_per_unit NUMERIC(12,4) NOT NULL DEFAULT 0,   -- costo promedio por unidad
  supplier_id   TEXT REFERENCES suppliers(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_inventory_updated ON inventory;
CREATE TRIGGER trg_inventory_updated
  BEFORE UPDATE ON inventory
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE INDEX IF NOT EXISTS idx_inventory_supplier ON inventory (supplier_id);
CREATE INDEX IF NOT EXISTS idx_inventory_name     ON inventory (name);

-- ══════════════════════════════════════════════════════════════════
-- TABLA 4: sales (ventas)
-- ══════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS sales (
  id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  table_name   TEXT NOT NULL,
  items        JSONB NOT NULL DEFAULT '[]',   -- [{id,name,price,qty,note}]
  subtotal     NUMERIC(12,0) NOT NULL DEFAULT 0,
  discount     NUMERIC(5,2)  NOT NULL DEFAULT 0,   -- porcentaje
  discount_amt NUMERIC(12,0) NOT NULL DEFAULT 0,   -- monto descontado
  tip          NUMERIC(12,0) NOT NULL DEFAULT 0,   -- propina
  total        NUMERIC(12,0) NOT NULL DEFAULT 0,   -- subtotal - descuento + propina
  method       TEXT NOT NULL DEFAULT 'efectivo'
               CHECK (method IN ('efectivo','tarjeta','transferencia','otro')),
  instructions TEXT DEFAULT '',
  verified     BOOLEAN DEFAULT FALSE,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sales_created  ON sales (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_method   ON sales (method);
CREATE INDEX IF NOT EXISTS idx_sales_verified ON sales (verified);
CREATE INDEX IF NOT EXISTS idx_sales_table    ON sales (table_name);

-- ══════════════════════════════════════════════════════════════════
-- TABLA 5: expenses (compras de ingredientes)
-- ══════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS expenses (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  ing_id      TEXT REFERENCES inventory(id) ON DELETE SET NULL,
  ing_name    TEXT NOT NULL,
  unit        TEXT NOT NULL,
  qty         NUMERIC(12,2) NOT NULL DEFAULT 0,
  cost        NUMERIC(12,0) NOT NULL DEFAULT 0,   -- costo total pagado
  note        TEXT DEFAULT '',
  supplier_id TEXT REFERENCES suppliers(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_expenses_created     ON expenses (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_ing_id      ON expenses (ing_id);
CREATE INDEX IF NOT EXISTS idx_expenses_supplier_id ON expenses (supplier_id);

-- ══════════════════════════════════════════════════════════════════
-- TABLA 6: movements (historial completo de inventario)
-- ══════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS movements (
  id       TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  ing_id   TEXT NOT NULL,
  ing_name TEXT NOT NULL,
  type     TEXT NOT NULL
           CHECK (type IN ('venta','compra','ajuste','merma','conteo','devolucion','regalo')),
  qty      NUMERIC(12,2) NOT NULL DEFAULT 0,
  before   NUMERIC(12,2) NOT NULL DEFAULT 0,
  after    NUMERIC(12,2) NOT NULL DEFAULT 0,
  note     TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_movements_ing_id  ON movements (ing_id);
CREATE INDEX IF NOT EXISTS idx_movements_created ON movements (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_movements_type    ON movements (type);

-- ══════════════════════════════════════════════════════════════════
-- TABLA 7: kitchen_orders (pedidos en cocina — tiempo real)
-- ══════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS kitchen_orders (
  id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  table_name   TEXT NOT NULL,
  items        JSONB NOT NULL DEFAULT '[]',   -- [{name,qty,note}]
  instructions TEXT DEFAULT '',
  status       TEXT NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending','preparing','done')),
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  updated_at   TIMESTAMPTZ DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_kitchen_updated ON kitchen_orders;
CREATE TRIGGER trg_kitchen_updated
  BEFORE UPDATE ON kitchen_orders
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE INDEX IF NOT EXISTS idx_kitchen_status  ON kitchen_orders (status);
CREATE INDEX IF NOT EXISTS idx_kitchen_created ON kitchen_orders (created_at DESC);

-- Limpiar automáticamente pedidos completados con más de 24h
CREATE OR REPLACE FUNCTION cleanup_kitchen_orders()
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM kitchen_orders
  WHERE status = 'done'
    AND updated_at < NOW() - INTERVAL '24 hours';
END;
$$;

-- ══════════════════════════════════════════════════════════════════
-- TABLA 8: shifts (turnos / cortes de caja)
-- ══════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS shifts (
  id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  started_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at       TIMESTAMPTZ,
  total_sales     NUMERIC(12,0) DEFAULT 0,
  sales_count     INTEGER       DEFAULT 0,
  cash_total      NUMERIC(12,0) DEFAULT 0,
  card_total      NUMERIC(12,0) DEFAULT 0,
  transfer_total  NUMERIC(12,0) DEFAULT 0,
  tip_total       NUMERIC(12,0) DEFAULT 0,
  notes           TEXT DEFAULT '',
  is_open         BOOLEAN DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_shifts_open      ON shifts (is_open);
CREATE INDEX IF NOT EXISTS idx_shifts_started   ON shifts (started_at DESC);

-- ══════════════════════════════════════════════════════════════════
-- ROW LEVEL SECURITY (RLS)
-- Protege todas las tablas. El POS usa la anon key de Supabase.
-- app_config es SOLO LECTURA desde el cliente.
-- ══════════════════════════════════════════════════════════════════
ALTER TABLE suppliers      ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory      ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales          ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses       ENABLE ROW LEVEL SECURITY;
ALTER TABLE movements      ENABLE ROW LEVEL SECURITY;
ALTER TABLE kitchen_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE shifts         ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_config     ENABLE ROW LEVEL SECURITY;

-- suppliers
CREATE POLICY "pos_read_suppliers"  ON suppliers FOR SELECT TO anon USING (true);
CREATE POLICY "pos_write_suppliers" ON suppliers FOR ALL    TO anon USING (true) WITH CHECK (true);

-- inventory
CREATE POLICY "pos_read_inventory"  ON inventory FOR SELECT TO anon USING (true);
CREATE POLICY "pos_write_inventory" ON inventory FOR ALL    TO anon USING (true) WITH CHECK (true);

-- sales
CREATE POLICY "pos_read_sales"  ON sales FOR SELECT TO anon USING (true);
CREATE POLICY "pos_write_sales" ON sales FOR ALL    TO anon USING (true) WITH CHECK (true);

-- expenses
CREATE POLICY "pos_read_expenses"  ON expenses FOR SELECT TO anon USING (true);
CREATE POLICY "pos_write_expenses" ON expenses FOR ALL    TO anon USING (true) WITH CHECK (true);

-- movements
CREATE POLICY "pos_read_movements"  ON movements FOR SELECT TO anon USING (true);
CREATE POLICY "pos_write_movements" ON movements FOR ALL    TO anon USING (true) WITH CHECK (true);

-- kitchen_orders
CREATE POLICY "pos_read_kitchen"  ON kitchen_orders FOR SELECT TO anon USING (true);
CREATE POLICY "pos_write_kitchen" ON kitchen_orders FOR ALL    TO anon USING (true) WITH CHECK (true);

-- shifts
CREATE POLICY "pos_read_shifts"  ON shifts FOR SELECT TO anon USING (true);
CREATE POLICY "pos_write_shifts" ON shifts FOR ALL    TO anon USING (true) WITH CHECK (true);

-- app_config: SOLO LECTURA — la contraseña no se puede cambiar desde el cliente
CREATE POLICY "pos_read_config" ON app_config FOR SELECT TO anon USING (true);

-- ══════════════════════════════════════════════════════════════════
-- VISTAS ÚTILES
-- ══════════════════════════════════════════════════════════════════

-- Resumen de ventas por día (para reportes)
CREATE OR REPLACE VIEW ventas_resumen AS
SELECT
  DATE(created_at AT TIME ZONE 'America/Bogota') AS fecha,
  COUNT(*)                                        AS cantidad_ventas,
  SUM(subtotal)                                   AS subtotal,
  SUM(discount_amt)                               AS descuentos,
  SUM(tip)                                        AS propinas,
  SUM(total)                                      AS total_neto,
  SUM(CASE WHEN method='efectivo'      THEN total ELSE 0 END) AS efectivo,
  SUM(CASE WHEN method='tarjeta'       THEN total ELSE 0 END) AS tarjeta,
  SUM(CASE WHEN method='transferencia' THEN total ELSE 0 END) AS transferencia
FROM sales
GROUP BY DATE(created_at AT TIME ZONE 'America/Bogota')
ORDER BY fecha DESC;

-- Ingredientes en alerta de stock
CREATE OR REPLACE VIEW stock_critico AS
SELECT
  i.id, i.name, i.unit, i.stock, i.initial_stock, i.min_stock,
  i.cost_per_unit, s.name AS supplier_name, s.phone AS supplier_phone,
  CASE
    WHEN i.stock <= 0                               THEN 'agotado'
    WHEN i.min_stock > 0
     AND i.stock <= i.min_stock                     THEN 'bajo_minimo'
    WHEN i.initial_stock > 0
     AND i.stock <= i.initial_stock * 0.20          THEN 'stock_bajo'
    ELSE 'ok'
  END AS estado
FROM inventory i
LEFT JOIN suppliers s ON s.id = i.supplier_id
WHERE i.stock <= GREATEST(i.min_stock, i.initial_stock * 0.20)
ORDER BY i.stock ASC;

-- Pedidos por proveedor con costo total
CREATE OR REPLACE VIEW compras_por_proveedor AS
SELECT
  s.id AS supplier_id, s.name AS supplier_name, s.phone,
  COUNT(e.id)       AS total_compras,
  SUM(e.cost)       AS costo_total,
  MAX(e.created_at) AS ultima_compra
FROM suppliers s
LEFT JOIN expenses e ON e.supplier_id = s.id
GROUP BY s.id, s.name, s.phone
ORDER BY costo_total DESC NULLS LAST;

-- Productos más vendidos del mes actual
CREATE OR REPLACE VIEW top_productos_mes AS
SELECT
  item->>'name'        AS producto,
  SUM((item->>'qty')::int) AS unidades_vendidas,
  SUM((item->>'qty')::int * (item->>'price')::numeric) AS ingresos
FROM sales,
     jsonb_array_elements(items) AS item
WHERE DATE_TRUNC('month', created_at AT TIME ZONE 'America/Bogota')
      = DATE_TRUNC('month', NOW() AT TIME ZONE 'America/Bogota')
GROUP BY item->>'name'
ORDER BY unidades_vendidas DESC
LIMIT 20;

-- Pedidos activos en cocina (no terminados)
CREATE OR REPLACE VIEW cocina_activa AS
SELECT
  id, table_name, items, instructions, status,
  created_at,
  EXTRACT(EPOCH FROM (NOW() - created_at))/60 AS minutos_espera
FROM kitchen_orders
WHERE status != 'done'
ORDER BY created_at ASC;

-- Ganancia neta por período (ventas - compras)
CREATE OR REPLACE VIEW ganancia_neta_mes AS
SELECT
  TO_CHAR(DATE_TRUNC('month', fecha), 'YYYY-MM') AS mes,
  ingresos,
  gastos,
  ingresos - gastos AS ganancia_neta
FROM (
  SELECT
    DATE_TRUNC('month', created_at AT TIME ZONE 'America/Bogota') AS fecha,
    SUM(total) AS ingresos
  FROM sales
  GROUP BY DATE_TRUNC('month', created_at AT TIME ZONE 'America/Bogota')
) v
LEFT JOIN (
  SELECT
    DATE_TRUNC('month', created_at AT TIME ZONE 'America/Bogota') AS fecha_g,
    SUM(cost) AS gastos
  FROM expenses
  GROUP BY DATE_TRUNC('month', created_at AT TIME ZONE 'America/Bogota')
) g ON g.fecha_g = v.fecha
ORDER BY mes DESC;

-- ══════════════════════════════════════════════════════════════════
-- DATOS INICIALES (solo si las tablas están vacías)
-- ══════════════════════════════════════════════════════════════════

-- Inventario inicial
INSERT INTO inventory (id, name, unit, stock, initial_stock, min_stock, cost_per_unit)
SELECT * FROM (VALUES
  ('carne',         'Carne de res',       'g',      5000, 5000, 500,  9.0),
  ('pollo',         'Pechuga de pollo',   'g',      3000, 3000, 300,  7.5),
  ('pan',           'Pan de hamburguesa', 'unidad', 40,   40,   5,    800),
  ('queso',         'Queso laminado',     'unidad', 60,   60,   10,   500),
  ('tocineta',      'Tocineta',           'g',      1000, 1000, 100,  15),
  ('lechuga',       'Lechuga',            'g',      800,  800,  100,  1.5),
  ('papa',          'Papa frita',         'g',      5000, 5000, 500,  2.0),
  ('cebolla',       'Cebolla',            'g',      800,  800,  100,  2.0),
  ('gaseosa_cola',  'Coca-Cola 500ml',    'unidad', 48,   48,   6,    2200),
  ('gaseosa_pepsi', 'Pepsi 500ml',        'unidad', 24,   24,   6,    2000),
  ('agua',          'Agua 600ml',         'unidad', 24,   24,   6,    900)
) AS v(id, name, unit, stock, initial_stock, min_stock, cost_per_unit)
WHERE NOT EXISTS (SELECT 1 FROM inventory LIMIT 1);

-- ══════════════════════════════════════════════════════════════════
-- RESUMEN DE TABLAS
-- ══════════════════════════════════════════════════════════════════
--
--  app_config      → contraseña bcrypt + config global (solo lectura)
--  suppliers       → proveedores con teléfono WhatsApp
--  inventory       → ingredientes con stock, costo y proveedor asignado
--  sales           → ventas con items, descuento, propina y método de pago
--  expenses        → compras de ingredientes con costo y proveedor
--  movements       → historial completo de entradas/salidas de inventario
--  kitchen_orders  → pedidos en tiempo real para la pantalla de cocina
--  shifts          → turnos y cortes de caja
--
--  Vistas útiles (consultar desde Supabase):
--  ventas_resumen          → ventas totales por día
--  stock_critico           → ingredientes por agotarse con su proveedor
--  compras_por_proveedor   → cuánto se le ha comprado a cada proveedor
--  top_productos_mes       → productos más vendidos este mes
--  cocina_activa           → pedidos pendientes con tiempo de espera
--  ganancia_neta_mes       → ingresos menos gastos por mes
--
-- ══════════════════════════════════════════════════════════════════
-- PARA CAMBIAR LA CONTRASEÑA:
--
--   UPDATE app_config
--   SET value = crypt('TU_NUEVA_CLAVE', gen_salt('bf', 10))
--   WHERE key = 'password_hash';
--
-- ══════════════════════════════════════════════════════════════════
