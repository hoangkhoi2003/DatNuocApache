import { env } from "cloudflare:workers";
import { ensureState, errorResponse, guestIdentity, identity } from "../../../../lib/server";
import { canViewPaymentQr } from "../../../../lib/payments";
import { UserError } from "../../../../lib/mutations";
import type { State } from "../../../../lib/model";
export const dynamic = "force-dynamic";
export async function GET(request: Request, context: {params: Promise<{id: string}>}) {
  try {
    const {id} = await context.params;
    if (!/^[a-f0-9-]+\.(png|jpg|webp)$/.test(id)) throw new UserError("Không tìm thấy ảnh.", 404);
    const state = JSON.parse((await ensureState()).value) as State;
    const user = await identity(), guest = await guestIdentity(request);
    const userId = user?.userId === state.ownerId ? user.userId : guest.userId;
    if (!canViewPaymentQr(state, userId, id)) throw new UserError("QR hiện chưa mở cho bill của bạn.", 403);
    const image = await env.BUCKET?.get("payments/" + id);
    if (!image) throw new UserError("Không tìm thấy ảnh QR.", 404);
    return new Response(image.body, {headers:{"Content-Type":image.httpMetadata?.contentType || "image/png", "Cache-Control":"private, no-store", "X-Content-Type-Options":"nosniff"}});
  } catch (e) { return errorResponse(e); }
}
