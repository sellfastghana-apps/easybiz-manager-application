-- Grant permissions for admin_delete_shop
-- Ensure authenticated and anonymous users can CALL the function
-- The function itself handles security via the secret_key check

GRANT EXECUTE ON FUNCTION admin_delete_shop(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION admin_delete_shop(uuid, text) TO anon;
GRANT EXECUTE ON FUNCTION admin_delete_shop(uuid, text) TO service_role;

-- Verify function exists (will error if not)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc 
    WHERE proname = 'admin_delete_shop'
  ) THEN
    RAISE EXCEPTION 'Function admin_delete_shop does not exist';
  END IF;
END $$;
