import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({ 
    status: 'ok', 
    service: 'Kadamakudy Ops Bridge',
    timestamp: new Date().toISOString() 
  });
}
