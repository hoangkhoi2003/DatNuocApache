import { applyMutation, UserError } from "../../../lib/mutations";
import { database, ensureState, errorResponse, identity, guestIdentity, publicState, response, sameOrigin } from "../../../lib/server";
import type { State } from "../../../lib/model";
import { env } from "cloudflare:workers";
export const dynamic = "force-dynamic";
async function context(request: Request) {
  const user = await identity(), guest = await guestIdentity(request);
  const row = await ensureState();
  const admin = !!user && JSON.parse(row.value).ownerId === user.userId;
  return { row, user, cookie: guest.cookie, viewer: {userId:admin?user!.userId:guest.userId,signedIn:!!user,name:user?.displayName||""} };
}
export async function GET(request: Request) {
  try {
    const ctx = await context(request);
    return response(publicState(JSON.parse(ctx.row.value), ctx.viewer),200,ctx.cookie);
  } catch (e) { return errorResponse(e); }
}
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const ctx = await context(request);
    const raw = await request.text();
    if (raw.length > 500000) throw new UserError("Menu quá lớn. Hãy chia nhỏ dữ liệu.");
    let payload;
    try { payload = JSON.parse(raw); } catch { throw new UserError("Dữ liệu không hợp lệ."); }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new UserError("Dữ liệu không hợp lệ.");
    if (payload.action === "savePayment" && payload.qrImage && ctx.viewer.userId === JSON.parse(ctx.row.value).ownerId) {
      if (typeof payload.qrImage !== "string" || !/^[a-f0-9-]+\.(png|jpg|webp)$/.test(payload.qrImage) || !await env.BUCKET?.head("payments/" + payload.qrImage)) throw new UserError("Ảnh QR chưa được tải lên. Hãy chọn lại ảnh.");
    }
    if (payload.action === "setItemImage" && payload.image && ctx.viewer.userId === JSON.parse(ctx.row.value).ownerId) {
      if (typeof payload.image !== "string" || !/^[a-f0-9-]+\.(png|jpg|webp)$/.test(payload.image) || !await env.BUCKET?.head("menus/" + payload.image)) throw new UserError("Ảnh món chưa được tải lên. Hãy chọn lại ảnh.");
    }
    // Requiring a cookie established by GET avoids losing ownership if a first submission is retried.
    if (ctx.cookie && ["placeOrder","cancelOrder","reportPayment"].includes(payload.action)) throw new UserError("Vui lòng cho phép cookie và tải lại trang để lưu đơn trên thiết bị này.",409);
    for (let attempt = 0; attempt < 6; attempt++) {
      const row = attempt ? await ensureState() : ctx.row;
      const state = applyMutation(JSON.parse(row.value) as State, ctx.viewer.userId, payload);
      const value = JSON.stringify(state);
      if (value.length > 1800000) throw new UserError("Kho dữ liệu đã đầy. Vui lòng liên hệ người quản lý.");
      const write = await database().prepare("UPDATE club_state SET value = ?, revision = revision + 1 WHERE id = ? AND revision = ?").bind(value, "main", row.revision).run();
      if (write.meta.changes === 1) return response(publicState(state, ctx.viewer),200,ctx.cookie);
    }
    throw new UserError("Có nhiều người đang đặt cùng lúc. Vui lòng thử lại.", 409);
  } catch (e) { return errorResponse(e); }
}
