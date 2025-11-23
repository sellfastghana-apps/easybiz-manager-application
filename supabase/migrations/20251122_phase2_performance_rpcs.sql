-- Phase 2: Performance Improvement RPCs
-- Creates server-side functions for heavy calculations

-- ============================================
-- 1. Sales Report RPC (already exists, verify)
-- ============================================
DROP FUNCTION IF EXISTS get_sales_report(uuid, timestamp, timestamp, text);

CREATE OR REPLACE FUNCTION get_sales_report(
  p_shop_id UUID,
  p_start_date TIMESTAMP,
  p_end_date TIMESTAMP,
  p_interval TEXT -- 'day', 'week', 'month'
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_result JSON;
BEGIN
  -- Group sales by the specified interval
  SELECT json_agg(report_data)
  INTO v_result
  FROM (
    SELECT 
      date_trunc(p_interval, timestamp) as period,
      SUM(total) as total_sales,
      COUNT(*) as transaction_count
    FROM sales
    WHERE shop_id = p_shop_id
      AND timestamp >= p_start_date
      AND timestamp <= p_end_date
    GROUP BY date_trunc(p_interval, timestamp)
    ORDER BY period DESC
  ) report_data;

  RETURN COALESCE(v_result, '[]'::json);
END;
$$;

-- ============================================
-- 2. Top Products RPC
-- ============================================
DROP FUNCTION IF EXISTS get_top_products(uuid, integer);

CREATE OR REPLACE FUNCTION get_top_products(
  p_shop_id UUID,
  p_limit INTEGER DEFAULT 10
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_result JSON;
BEGIN
  SELECT json_agg(top_prods)
  INTO v_result
  FROM (
    SELECT 
      si.product_name as name,
      SUM(si.quantity) as quantity_sold,
      SUM(si.quantity * si.selling_price) as revenue
    FROM sale_items si
    JOIN sales s ON s.id = si.sale_id
    WHERE s.shop_id = p_shop_id
    GROUP BY si.product_name
    ORDER BY SUM(si.quantity) DESC
    LIMIT p_limit
  ) top_prods;

  RETURN COALESCE(v_result, '[]'::json);
END;
$$;

-- ============================================
-- 3. Inventory Valuation RPC
-- ============================================
DROP FUNCTION IF EXISTS get_inventory_valuation(uuid);

CREATE OR REPLACE FUNCTION get_inventory_valuation(
  p_shop_id UUID
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_total_value NUMERIC;
  v_total_cost NUMERIC;
  v_product_count INTEGER;
  v_low_stock_count INTEGER;
BEGIN
  -- Calculate inventory metrics
  SELECT 
    SUM(quantity * selling_price),
    SUM(quantity * cost_price),
    COUNT(*),
    COUNT(*) FILTER (WHERE quantity <= low_stock_alert)
  INTO v_total_value, v_total_cost, v_product_count, v_low_stock_count
  FROM products
  WHERE shop_id = p_shop_id;

  RETURN json_build_object(
    'totalValue', COALESCE(v_total_value, 0),
    'totalCost', COALESCE(v_total_cost, 0),
    'productCount', COALESCE(v_product_count, 0),
    'lowStockCount', COALESCE(v_low_stock_count, 0),
    'potentialProfit', COALESCE(v_total_value - v_total_cost, 0)
  );
END;
$$;

-- ============================================
-- 4. Expense Summary RPC
-- ============================================
DROP FUNCTION IF EXISTS get_expense_summary(uuid, timestamp, timestamp);

CREATE OR REPLACE FUNCTION get_expense_summary(
  p_shop_id UUID,
  p_start_date TIMESTAMP,
  p_end_date TIMESTAMP
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_result JSON;
BEGIN
  SELECT json_build_object(
    'total', COALESCE(SUM(amount), 0),
    'count', COUNT(*),
    'byCategory', (
      SELECT json_agg(cat_data)
      FROM (
        SELECT 
          category,
          SUM(amount) as total,
          COUNT(*) as count
        FROM expenses
        WHERE shop_id = p_shop_id
          AND incurred_at >= p_start_date
          AND incurred_at <= p_end_date
        GROUP BY category
        ORDER BY SUM(amount) DESC
      ) cat_data
    )
  )
  INTO v_result
  FROM expenses
  WHERE shop_id = p_shop_id
    AND incurred_at >= p_start_date
    AND incurred_at <= p_end_date;

  RETURN v_result;
END;
$$;
