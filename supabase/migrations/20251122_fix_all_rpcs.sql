-- FIX ALL RPCs SCRIPT
-- Run this to fix both Dashboard Stats and Delete Shop issues

-- 1. FIX DASHBOARD STATS (Robust Version)
DROP FUNCTION IF EXISTS get_dashboard_stats(uuid, timestamp, timestamp);
DROP FUNCTION IF EXISTS get_dashboard_stats(uuid, text, text);

CREATE OR REPLACE FUNCTION get_dashboard_stats(
  p_shop_id UUID,
  p_start_date TEXT,
  p_end_date TEXT
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_start_ts TIMESTAMP;
  v_end_ts TIMESTAMP;
  v_total_sales NUMERIC;
  v_transaction_count INTEGER;
  v_top_products JSON;
BEGIN
  -- Cast text to timestamp
  v_start_ts := p_start_date::TIMESTAMP;
  v_end_ts := p_end_date::TIMESTAMP;

  -- Calculate total sales and transaction count
  SELECT 
    COALESCE(SUM(total), 0),
    COUNT(*)
  INTO v_total_sales, v_transaction_count
  FROM sales
  WHERE shop_id = p_shop_id
    AND timestamp >= v_start_ts
    AND timestamp <= v_end_ts;

  -- Get top 5 products by quantity sold
  SELECT COALESCE(json_agg(top_prods), '[]'::json)
  INTO v_top_products
  FROM (
    SELECT 
      si.product_name as name,
      SUM(si.quantity) as quantity
    FROM sale_items si
    JOIN sales s ON s.id = si.sale_id
    WHERE s.shop_id = p_shop_id
      AND s.timestamp >= v_start_ts
      AND s.timestamp <= v_end_ts
    GROUP BY si.product_name
    ORDER BY SUM(si.quantity) DESC
    LIMIT 5
  ) top_prods;

  RETURN json_build_object(
    'totalSales', v_total_sales,
    'transactionCount', v_transaction_count,
    'topProducts', v_top_products
  );
END;
$$;

-- 2. FIX ADMIN DELETE SHOP (Secure Version)
DROP FUNCTION IF EXISTS admin_delete_shop(uuid, text);

CREATE OR REPLACE FUNCTION admin_delete_shop(
  target_shop_id UUID,
  secret_key TEXT
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_admin_key TEXT := 'admin123';
BEGIN
  IF secret_key IS NULL OR secret_key != v_admin_key THEN
    RETURN json_build_object('success', false, 'message', 'Invalid admin key');
  END IF;

  -- Delete Related Data
  DELETE FROM sale_items WHERE sale_id IN (SELECT id FROM sales WHERE shop_id = target_shop_id);
  DELETE FROM sales WHERE shop_id = target_shop_id;
  DELETE FROM products WHERE shop_id = target_shop_id;
  DELETE FROM expenses WHERE shop_id = target_shop_id;
  DELETE FROM customers WHERE shop_id = target_shop_id;
  DELETE FROM held_carts WHERE shop_id = target_shop_id;
  DELETE FROM employees WHERE shop_id = target_shop_id;

  -- Delete Shop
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

-- 3. GRANT PERMISSIONS (Crucial)
GRANT EXECUTE ON FUNCTION get_dashboard_stats(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION get_dashboard_stats(uuid, text, text) TO anon;
GRANT EXECUTE ON FUNCTION get_dashboard_stats(uuid, text, text) TO service_role;

GRANT EXECUTE ON FUNCTION admin_delete_shop(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION admin_delete_shop(uuid, text) TO anon;
GRANT EXECUTE ON FUNCTION admin_delete_shop(uuid, text) TO service_role;
