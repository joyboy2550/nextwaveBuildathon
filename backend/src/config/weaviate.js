import weaviate from 'weaviate-ts-client';

let client = null;

export async function initWeaviate() {
  try {
    const url = process.env.WEAVIATE_URL || 'http://localhost:8080';
    
    client = weaviate.client({
      scheme: 'http',
      host: url.replace('http://', '').replace('https://', ''),
    });

    const isReady = await client.misc.readyChecker().do();
    if (isReady) {
      console.log('✓ Weaviate connected');
    }
    
    return client;
  } catch (error) {
    console.error('✗ Weaviate connection failed:', error.message);
    console.log('Weaviate is optional for MVP. Continuing without it.');
    return null;
  }
}

export function getWeaviateClient() {
  return client;
}