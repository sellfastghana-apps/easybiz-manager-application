-- Function to process a sale transaction atomically
-- Handles stock deduction and sale recording

-- Drop first to allow return type change if it exists
DROP FUNCTION IF EXISTS process_sale_transaction(uuid, uuid, jsonb, numeric, text);

CREATE OR REPLACE FUNCTION process_sale_transaction(
  p_shop_id UUID,
  p_employee_id UUID, -- Can be NULL if not tracked or Director
  p_items JSONB, -- Array of { product_id, quantity }
  p_total NUMERIC,
  p_payment_method TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER -- Runs with privileges of the creator (usually postgres/service_role) to ensure consistency
AS $$
DECLARE
  item JSONB;
  v_product_id UUID;
  v_quantity INTEGER;
  v_current_stock INTEGER;
  v_sale_id UUID;
  v_product_name TEXT;
  v_selling_price NUMERIC;
BEGIN
  -- 1. Create Sale Record
  INSERT INTO sales (shop_id, employee_id, total, payment_method, timestamp)
  VALUES (p_shop_id, p_employee_id, p_total, p_payment_method, NOW())
  RETURNING id INTO v_sale_id;

  -- 2. Process Items
  FOR item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_product_id := (item->>'product_id')::UUID;
    v_quantity := (item->>'quantity')::INTEGER;

    -- Lock product row for update to prevent race conditions
    SELECT quantity, name, selling_price INTO v_current_stock, v_product_name, v_selling_price
    FROM products
    WHERE id = v_product_id AND shop_id = p_shop_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product % not found', v_product_id;
    END IF;

    -- Check Stock
    IF v_current_stock < v_quantity THEN
      RAISE EXCEPTION 'Insufficient stock for product: % (Requested: %, Available: %)', v_product_name, v_quantity, v_current_stock;
    END IF;

    -- Deduct Stock
    UPDATE products
    SET quantity = quantity - v_quantity
    WHERE id = v_product_id;

    -- Insert Sale Item (assuming a sale_items table exists, if not, we might store in sales.items_json)
    -- Based on types.ts, Sale has 'items' which implies a JSON structure or a separate table.
    -- The current syncService.ts maps 'sale_items' from the DB.
    -- Let's assume a 'sale_items' table exists.
    INSERT INTO sale_items (sale_id, product_id, product_name, quantity, selling_price)
    VALUES (v_sale_id, v_product_id, v_product_name, v_quantity, v_selling_price);
    
  END LOOP;

  RETURN jsonb_build_object('success', true, 'sale_id', v_sale_id);

EXCEPTION WHEN OTHERS THEN
  -- Rollback happens automatically on exception
  RETURN jsonb_build_object('success', false, 'message', SQLERRM);
END;
$$;
