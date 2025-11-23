
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

// Load env vars from .env.local or .env
// Note: In a real scenario, use 'dotenv' package. 
// For this script, we assume vars are passed or hardcoded for the run.
const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    console.error('Error: VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.');
    console.error('Usage: VITE_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/migrate_logos.js');
    process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

async function migrateLogos() {
    console.log('Starting logo migration...');

    // 1. Fetch all shops
    const { data: shops, error } = await supabase.from('shops').select('id, logo_url');
    if (error) {
        console.error('Error fetching shops:', error);
        return;
    }

    console.log(`Found ${shops.length} shops.`);

    for (const shop of shops) {
        if (!shop.logo_url || !shop.logo_url.startsWith('data:image')) {
            console.log(`Shop ${shop.id}: No Base64 logo found. Skipping.`);
            continue;
        }

        console.log(`Shop ${shop.id}: Processing Base64 logo...`);

        try {
            // 2. Decode Base64
            const matches = shop.logo_url.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
            if (!matches || matches.length !== 3) {
                console.warn(`Shop ${shop.id}: Invalid Base64 string.`);
                continue;
            }

            const type = matches[1];
            const buffer = Buffer.from(matches[2], 'base64');
            const extension = type.split('/')[1];
            const fileName = `${shop.id}/logo.${extension}`;

            // 3. Upload to Storage
            const { data: uploadData, error: uploadError } = await supabase
                .storage
                .from('shop-logos')
                .upload(fileName, buffer, {
                    contentType: type,
                    upsert: true
                });

            if (uploadError) {
                console.error(`Shop ${shop.id}: Upload failed:`, uploadError.message);
                continue;
            }

            // 4. Get Public URL
            const { data: { publicUrl } } = supabase
                .storage
                .from('shop-logos')
                .getPublicUrl(fileName);

            // 5. Update Shop Record
            const { error: updateError } = await supabase
                .from('shops')
                .update({ logo_url: publicUrl })
                .eq('id', shop.id);

            if (updateError) {
                console.error(`Shop ${shop.id}: DB update failed:`, updateError.message);
            } else {
                console.log(`Shop ${shop.id}: Successfully migrated logo to ${publicUrl}`);
            }

        } catch (e) {
            console.error(`Shop ${shop.id}: Unexpected error:`, e);
        }
    }

    console.log('Migration complete.');
}

migrateLogos();
