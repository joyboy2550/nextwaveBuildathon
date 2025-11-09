/**
 * Manual Scraper Trigger Script
 * Usage: npm run scrapers [source]
 * 
 * Examples:
 *   npm run scrapers              # Run all scrapers
 *   npm run scrapers devpost      # Run only Devpost
 *   npm run scrapers internshala  # Run only Internshala
 *   npm run scrapers remoteok     # Run only RemoteOK
 */

import dotenv from 'dotenv';
dotenv.config();

import { connectDB } from '../src/config/database.js';
import ScraperManager from '../src/scrapers/index.js';

const args = process.argv.slice(2);
const source = args[0];

async function main() {
  try {
    console.log('\n🔗 Connecting to MongoDB...');
    await connectDB();
    console.log('✓ MongoDB connected\n');

    const manager = new ScraperManager();

    if (source) {
      console.log(`Running ${source} scraper...\n`);
      const result = await manager.runByName(source);
      
      if (!result.success) {
        process.exit(1);
      }
    } else {
      console.log('Running all scrapers...\n');
      const results = await manager.runAll();

      // Check if any failed
      if (results.some((r) => !r.success)) {
        process.exit(1);
      }
    }

    console.log('\n✅ Scraper run completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Error:', error.message);
    process.exit(1);
  }
}

main();