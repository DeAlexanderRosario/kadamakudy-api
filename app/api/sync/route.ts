import { NextResponse } from 'next/server';
import clientPromise from '@/lib/mongodb';
import CryptoJS from 'crypto-js';

export async function POST(request: Request) {
  try {
    // 1. Authentication Check
    const apiKey = request.headers.get('x-api-key');
    const secretKey = process.env.SYNC_SECRET;

    if (!secretKey) {
      return NextResponse.json({ error: 'Server misconfigured: SYNC_SECRET missing' }, { status: 500 });
    }

    if (apiKey !== secretKey) {
      return NextResponse.json({ error: 'Unauthorized: Invalid API Key' }, { status: 401 });
    }

    // 2. Parse Body
    const { payload } = await request.json();
    if (!payload) {
      return NextResponse.json({ error: 'No payload provided' }, { status: 400 });
    }

    // 3. Decrypt Payload
    let data: {
      trips?: any[];
      groups?: any[];
      payments?: any[];
      expenses?: any[];
      exportDate?: string;
    };
    try {
      const bytes = CryptoJS.AES.decrypt(payload, secretKey);
      const decryptedStr = bytes.toString(CryptoJS.enc.Utf8);
      if (!decryptedStr) throw new Error('Decryption failed');
      data = JSON.parse(decryptedStr);
    } catch (e) {
      return NextResponse.json({ error: 'Decryption failed. Check your secret key.' }, { status: 401 });
    }

    // 4. Connect to MongoDB
    const client = await clientPromise;
    const db = client.db('KadamakudyOps');

    const { trips, groups, payments, expenses, exportDate } = data;
    let totalUpdated = 0;

    // Helper for bulk upsert
    const bulkUpsert = async (collectionName: string, items: any[]) => {
      if (!items || !items.length) return;
      const collection = db.collection(collectionName);
      
      const operations = items.map(item => ({
        updateOne: {
          filter: { id: item.id },
          update: { $set: item },
          upsert: true
        }
      }));

      const result = await collection.bulkWrite(operations);
      totalUpdated += (result.upsertedCount + result.modifiedCount);
    };

    if (trips) await bulkUpsert('trips', trips);
    if (groups) await bulkUpsert('groups', groups);
    if (payments) await bulkUpsert('payments', payments);
    if (expenses) await bulkUpsert('expenses', expenses);

    console.log(`Synced payload from ${exportDate}. Ops: ${totalUpdated}`);
    
    return NextResponse.json({ 
      success: true, 
      timestamp: new Date().toISOString(), 
      updated: totalUpdated 
    });

  } catch (error: any) {
    console.error('Sync error:', error);
    return NextResponse.json({ error: 'Internal server error', details: error.message }, { status: 500 });
  }
}
