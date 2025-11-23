-- Dashboard Stats RPC
-- Calculates total sales, transaction count, and top products for a date range

DROP FUNCTION IF EXISTS get_dashboard_stats(uuid, timestamp, timestamp);

CREATE OR REPLACE FUNCTION get_dashboard_stats(
  p_shop_id UUID,
  p_start_date TIMESTAMP,
  p_end_date TIMESTAMP
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_total_sales NUMERIC;
  v_transaction_count INTEGER;
  v_top_products JSON;
BEGIN
  -- Calculate total sales and transaction count
  SELECT 
    COALESCE(SUM(total), 0),
    COUNT(*)
  INTO v_total_sales, v_transaction_count
  FROM sales
  WHERE shop_id = p_shop_id
    AND timestamp >= p_start_date
    AND timestamp <= p_end_date;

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
      AND s.timestamp >= p_start_date
      AND s.timestamp <= p_end_date
    GROUP BY si.product_name
    ORDER BY SUM(si.quantity) DESC
    LIMIT 5
  ) top_prods;

  -- Return combined result
  RETURN json_build_object(
    'totalSales', v_total_sales,
    'transactionCount', v_transaction_count,
    'topProducts', v_top_products
  );
END;
$$;
