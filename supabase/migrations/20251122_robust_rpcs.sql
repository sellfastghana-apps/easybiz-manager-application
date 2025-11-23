-- Robust RPCs with TEXT date parameters
-- Accepts ISO strings and casts them to TIMESTAMP

-- 1. Dashboard Stats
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

-- 2. Sales Report
DROP FUNCTION IF EXISTS get_sales_report(uuid, timestamp, timestamp, text);
DROP FUNCTION IF EXISTS get_sales_report(uuid, text, text, text);

CREATE OR REPLACE FUNCTION get_sales_report(
  p_shop_id UUID,
  p_start_date TEXT,
  p_end_date TEXT,
  p_interval TEXT
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_start_ts TIMESTAMP;
  v_end_ts TIMESTAMP;
  v_result JSON;
BEGIN
  v_start_ts := p_start_date::TIMESTAMP;
  v_end_ts := p_end_date::TIMESTAMP;

  SELECT json_agg(report_data)
  INTO v_result
  FROM (
    SELECT 
      date_trunc(p_interval, timestamp) as period,
      SUM(total) as total_sales,
      COUNT(*) as transaction_count
    FROM sales
    WHERE shop_id = p_shop_id
      AND timestamp >= v_start_ts
      AND timestamp <= v_end_ts
    GROUP BY date_trunc(p_interval, timestamp)
    ORDER BY period DESC
  ) report_data;

  RETURN COALESCE(v_result, '[]'::json);
END;
$$;

-- 3. Expense Summary
DROP FUNCTION IF EXISTS get_expense_summary(uuid, timestamp, timestamp);
DROP FUNCTION IF EXISTS get_expense_summary(uuid, text, text);

CREATE OR REPLACE FUNCTION get_expense_summary(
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
  v_result JSON;
BEGIN
  v_start_ts := p_start_date::TIMESTAMP;
  v_end_ts := p_end_date::TIMESTAMP;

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
          AND incurred_at >= v_start_ts
          AND incurred_at <= v_end_ts
        GROUP BY category
        ORDER BY SUM(amount) DESC
      ) cat_data
    )
  )
  INTO v_result
  FROM expenses
  WHERE shop_id = p_shop_id
    AND incurred_at >= v_start_ts
    AND incurred_at <= v_end_ts;

  RETURN v_result;
END;
$$;
