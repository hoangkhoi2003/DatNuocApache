import { env } from "cloudflare:workers";
import { errorResponse } from "../../../../lib/server";
import { UserError } from "../../../../lib/mutations";
export async function GET(_request: Request, context: {params: Promise<{id: string}>}) {
  try {
    const {id} = await context.params;
    if (!/^[a-f0-9-]+\.(png|jpg|webp)$/.test(id)) throw new UserError("Không tìm thấy ảnh.", 404);
    const image = await env.BUCKET?.get("menus/" + id);
    if (!image) throw new UserError("Không tìm thấy ảnh.", 404);
    return new Response(image.body, {headers: {"Content-Type": image.httpMetadata?.contentType || "image/jpeg", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff"}});
  } catch(e) { return errorResponse(e); }
}
