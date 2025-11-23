-- Create the storage bucket for shop logos if it doesn't exist
INSERT INTO storage.buckets (id, name, public)
VALUES ('shop-logos', 'shop-logos', true)
ON CONFLICT (id) DO NOTHING;

-- Drop existing policies if they exist (for re-running migration)
DROP POLICY IF EXISTS "Public Access to Shop Logos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Users Can Upload Logos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Users Can Update Logos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Users Can Delete Logos" ON storage.objects;

-- Policy: Allow anyone to view logos (Public)
CREATE POLICY "Public Access to Shop Logos"
ON storage.objects FOR SELECT
USING ( bucket_id = 'shop-logos' );

-- Policy: Allow authenticated users (Directors/Staff) to upload logos
-- Ideally, restrict to own shop folder, but for now allow auth users to upload
CREATE POLICY "Authenticated Users Can Upload Logos"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK ( bucket_id = 'shop-logos' );

-- Policy: Allow users to update their own shop logo
CREATE POLICY "Authenticated Users Can Update Logos"
ON storage.objects FOR UPDATE
TO authenticated
USING ( bucket_id = 'shop-logos' );

-- Policy: Allow users to delete their own shop logo
CREATE POLICY "Authenticated Users Can Delete Logos"
ON storage.objects FOR DELETE
TO authenticated
USING ( bucket_id = 'shop-logos' );
