import mongoose from 'mongoose';

export async function connectDB() {
  try {
    const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/opportune-ai';
    
    // Connection options for better reliability
    const options = {
      serverSelectionTimeoutMS: 10000, // Timeout after 10s instead of 30s
      socketTimeoutMS: 45000, // Close sockets after 45s of inactivity
      connectTimeoutMS: 10000, // Give up initial connection after 10s
      maxPoolSize: 10, // Maintain up to 10 socket connections
      minPoolSize: 1, // Maintain at least 1 socket connection
      retryWrites: true,
      retryReads: true,
    };

    console.log(`Connecting to MongoDB...`);
    console.log(`URI: ${uri.replace(/\/\/[^:]+:[^@]+@/, '//***:***@')}`); // Hide credentials in logs
    
    await mongoose.connect(uri, options);
    console.log('✓ MongoDB connected successfully');
    
    // Handle connection events
    mongoose.connection.on('error', (err) => {
      console.error('✗ MongoDB connection error:', err.message);
    });

    mongoose.connection.on('disconnected', () => {
      console.warn('⚠️  MongoDB disconnected');
    });

    mongoose.connection.on('reconnected', () => {
      console.log('✓ MongoDB reconnected');
    });

  } catch (error) {
    console.error('✗ MongoDB connection failed:', error.message);
    
    // Provide helpful error messages
    if (error.message.includes('ETIMEDOUT') || error.message.includes('timeout')) {
      console.error('\n💡 Troubleshooting tips:');
      console.error('  1. Check if MongoDB server is running and accessible');
      console.error('  2. Verify MONGODB_URI in your .env file is correct');
      console.error('  3. For remote MongoDB, check firewall/network settings');
      console.error('  4. For MongoDB Atlas, ensure your IP is whitelisted');
      console.error('  5. Try using local MongoDB: mongodb://localhost:27017/opportune-ai');
    } else if (error.message.includes('authentication failed')) {
      console.error('\n💡 Authentication failed - check your MongoDB username and password');
    } else if (error.message.includes('ENOTFOUND') || error.message.includes('getaddrinfo')) {
      console.error('\n💡 DNS resolution failed - check your MongoDB hostname/IP');
    }
    
    // Don't exit immediately - allow the app to continue if possible
    // Some features might work without database (read-only mode)
    console.error('\n⚠️  Application will continue but database features will be unavailable');
    throw error;
  }
}