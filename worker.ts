import vinextHandler from "vinext/server/fetch-handler";

interface HtmlCacheEntry {
  body: ArrayBuffer;
  contentType: string;
  freshUntil: number;
  staleUntil: number;
}

const HTML_FRESH_MS = 60_000;
const HTML_STALE_MS = 300_000;
let rootHtmlCache: HtmlCacheEntry | null = null;
let revalidating = false;

async function refreshRootHtml(
  request: Request,
  env: unknown,
  ctx: { waitUntil(promise: Promise<unknown>): void }
): Promise<Response> {
  const upstream = await (vinextHandler as {
    fetch(req: Request, env: unknown, ctx: unknown): Promise<Response>;
  }).fetch(request, env, ctx);

  if (upstream.status === 200) {
    const contentType = upstream.headers.get("content-type") || "text/html; charset=utf-8";
    if (contentType.includes("text/html")) {
      const body = await upstream.arrayBuffer();
      const now = Date.now();
      rootHtmlCache = {
        body,
        contentType,
        freshUntil: now + HTML_FRESH_MS,
        staleUntil: now + HTML_STALE_MS,
      };
      const headers = new Headers(upstream.headers);
      headers.set("content-type", contentType);
      headers.set("cache-control", "public, max-age=0, s-maxage=60, stale-while-revalidate=300");
      headers.set("x-edge-cache", "MISS");
      return new Response(body, { status: 200, headers });
    }
  }
  return upstream;
}

const worker = {
  async fetch(
    request: Request,
    env: unknown,
    ctx: { waitUntil(promise: Promise<unknown>): void }
  ): Promise<Response> {
    if (request.method === "GET") {
      const url = new URL(request.url);
      const isPlainDocumentRequest =
        url.pathname === "/" &&
        url.search === "" &&
        !request.headers.has("rsc") &&
        !request.headers.has("next-router-state-tree");

      if (isPlainDocumentRequest) {
        const now = Date.now();
        if (rootHtmlCache && now < rootHtmlCache.staleUntil) {
          const isFresh = now < rootHtmlCache.freshUntil;
          if (!isFresh && !revalidating) {
            revalidating = true;
            ctx.waitUntil(
              refreshRootHtml(request.clone(), env, ctx).finally(() => {
                revalidating = false;
              })
            );
          }
          return new Response(rootHtmlCache.body, {
            status: 200,
            headers: {
              "content-type": rootHtmlCache.contentType,
              "cache-control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300",
              "x-edge-cache": isFresh ? "HIT" : "STALE",
            },
          });
        }
        return refreshRootHtml(request, env, ctx);
      }
    }

    return (vinextHandler as {
      fetch(req: Request, env: unknown, ctx: unknown): Promise<Response>;
    }).fetch(request, env, ctx);
  },
};

export default worker;
