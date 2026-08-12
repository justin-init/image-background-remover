import {
  handleRemoveBackground,
  methodNotAllowedResponse,
  type RemoveBackgroundEnv,
} from "../lib/remove-background";

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname !== "/api/remove-background") {
      return new Response(null, {
        status: 404,
        headers: {
          "Cache-Control": "no-store, max-age=0",
          "CDN-Cache-Control": "no-store",
          "Cloudflare-CDN-Cache-Control": "no-store",
        },
      });
    }

    if (request.method !== "POST") {
      return methodNotAllowedResponse();
    }

    return handleRemoveBackground(request, env);
  },
} satisfies ExportedHandler<RemoveBackgroundEnv>;
