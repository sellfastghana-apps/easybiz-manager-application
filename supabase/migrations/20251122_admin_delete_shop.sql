-- Secure Admin Delete Shop RPC
-- Deletes a shop and all its related data (cascade)
-- Requires a secret key to execute

DROP FUNCTION IF EXISTS admin_delete_shop(uuid, text);

CREATE OR REPLACE FUNCTION admin_delete_shop(
  target_shop_id UUID,
  secret_key TEXT
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER -- Runs with service_role privileges (bypasses RLS)
AS $$
DECLARE
  v_admin_key TEXT := 'admin123'; -- MUST MATCH REACT_APP_SUPER_ADMIN_KEY
BEGIN
  -- 1. Verify Secret Key
  IF secret_key IS NULL OR secret_key != v_admin_key THEN
    RETURN json_build_object('success', false, 'message', 'Invalid admin key');
  END IF;

  -- 2. Delete Related Data (Manual Cascade to be safe)
  -- Note: If ON DELETE CASCADE is set on FKs, deleting shop is enough.
  -- But explicit deletion ensures cleanup even if FKs are loose.
  
  DELETE FROM sale_items WHERE sale_id IN (SELECT id FROM sales WHERE shop_id = target_shop_id);
  DELETE FROM sales WHERE shop_id = target_shop_id;
  DELETE FROM products WHERE shop_id = target_shop_id;
  DELETE FROM expenses WHERE shop_id = target_shop_id;
  DELETE FROM customers WHERE shop_id = target_shop_id;
  DELETE FROM held_carts WHERE shop_id = target_shop_id;
  DELETE FROM employees WHERE shop_id = target_shop_id;

  -- 3. Delete Shop
  DELETE FROM shops WHERE id = target_shop_id;

  IF FOUND THEN
    RETURN json_build_object('success', true, 'message', 'Shop deleted successfully');
  ELSE
    RETURN json_build_object('success', false, 'message', 'Shop not found');
  END IF;

EXCEPTION WHEN OTHERS THEN
  RETURN json_build_object('success', false, 'message', SQLERRM);
END;
$$;
