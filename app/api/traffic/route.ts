import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const DEFAULT_URL = 'https://eaijbohetlhmkksptxdj.supabase.co';
const DEFAULT_KEY_B64 = 'c2Jfc2VjcmV0X24wVXUtZEZiTG56LXpYMlVYUTVKN1Ffemowb2t6ODI=';

function getSecretKey(): string {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) return process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  try {
    return Buffer.from(DEFAULT_KEY_B64, 'base64').toString('utf-8');
  } catch {
    return '';
  }
}



const TRAFFIC_COLUMNS = 'id,created_at,distance_cm,speed_kmh,risk_score,status';

let cachedClient: ReturnType<typeof createClient> | null = null;
let cachedClientKey = '';

function getServerSupabase(url: string, key: string) {
  const cacheId = `${url}|${key}`;
  if (!cachedClient || cachedClientKey !== cacheId) {
    cachedClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    cachedClientKey = cacheId;
  }
  return cachedClient;
}

export async function GET(request: Request) {
  try {
    // Optimasi 1: polling inkremental. Klien mengirim ?since_id=<id terakhir>
    // sehingga hanya baris baru yang dikembalikan (bukan 100 baris tiap kali).
    const sinceParam = new URL(request.url).searchParams.get('since_id');
    const sinceId = sinceParam !== null && /^\d+$/.test(sinceParam) ? Number(sinceParam) : null;

    const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_URL).replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
    const key = getSecretKey();

    if (!url || !key) {
      return NextResponse.json({ error: 'Missing Supabase credentials' }, { status: 500 });
    }

    const supabase = getServerSupabase(url, key);

    // Optimasi 2: Field selection — hindari SELECT *, hanya ambil kolom yang dipakai UI
    let query = supabase
      .from('traffic_logs')
      .select(TRAFFIC_COLUMNS)
      .order('created_at', { ascending: false })
      .limit(100);
    if (sinceId !== null) query = query.gt('id', sinceId);
    const { data, error } = await query;

    if (error) {
      console.error('Server API error fetching from Supabase:', error);
      return NextResponse.json({ error: error.message, logs: [] }, { status: 500 });
    }

    return NextResponse.json({ logs: data ?? [] });
  } catch (err: unknown) {
    console.error('Server API exception:', err);
    const message = err instanceof Error ? err.message : 'Internal server error';
    return NextResponse.json({ error: message, logs: [] }, { status: 500 });
  }
}
