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

// Optimasi 4: Pola Cache-Aside singkat (TTL 2 detik) selaras interval polling klien
// Menekan lonjakan query berulang ke Supabase Mumbai saat diakses banyak pengguna bersamaan
interface ApiCacheEntry {
  body: string;
  expiresAt: number;
}
const API_CACHE_TTL_MS = 2000;
const MAX_API_CACHE_KEYS = 32;
const apiCache = new Map<string, ApiCacheEntry>();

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
    const cacheKey = sinceId !== null ? `since:${sinceId}` : 'full';
    const now = Date.now();
    const cached = apiCache.get(cacheKey);
    if (cached && now < cached.expiresAt) {
      return new NextResponse(cached.body, {
        status: 200,
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'public, max-age=1, s-maxage=2, stale-while-revalidate=3',
          'x-edge-cache': 'HIT',
        },
      });
    }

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

    const body = JSON.stringify({ logs: data ?? [] });
    if (apiCache.size >= MAX_API_CACHE_KEYS) {
      const oldestKey = apiCache.keys().next().value;
      if (oldestKey !== undefined) apiCache.delete(oldestKey);
    }
    apiCache.set(cacheKey, { body, expiresAt: Date.now() + API_CACHE_TTL_MS });

    return new NextResponse(body, {
      status: 200,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'public, max-age=1, s-maxage=2, stale-while-revalidate=3',
        'x-edge-cache': 'MISS',
      },
    });
  } catch (err: unknown) {
    console.error('Server API exception:', err);
    const message = err instanceof Error ? err.message : 'Internal server error';
    return NextResponse.json({ error: message, logs: [] }, { status: 500 });
  }
}
