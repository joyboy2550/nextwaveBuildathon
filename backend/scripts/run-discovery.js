/**
 * Manual Discovery Trigger Script
 * Usage: npm run discovery
 */

import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load .env from project root
dotenv.config({ path: join(__dirname, '../../.env') });

import { connectDB } from '../src/config/database.js';
import discoveryService from '../src/services/discoveryService.js';

async function main() {
  try {
    console.log('\n🔗 Connecting to MongoDB...');
    await connectDB();
    console.log('✓ MongoDB connected\n');

    console.log('🔍 Starting discovery process...\n');
    const result = await discoveryService.runDiscovery();

    if (result.totalErrors > 0) {
      console.log(`\n⚠️  Completed with ${result.totalErrors} errors`);
      process.exit(1);
    } else {
      console.log('\n✅ Discovery completed successfully!');
      process.exit(0);
    }
  } catch (error) {
    console.error('\n❌ Error:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

main();

