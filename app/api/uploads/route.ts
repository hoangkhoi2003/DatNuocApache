import { env } from "cloudflare:workers";
import { ensureState, errorResponse, identity, response, sameOrigin } from "../../../lib/server";
import { UserError } from "../../../lib/mutations";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const user = await identity();
    if (!user) throw new UserError("Vui lòng đăng nhập.", 401);
    const row = await ensureState();
    if (JSON.parse(row.value).ownerId !== user.userId) throw new UserError("Chỉ người quản lý được tải ảnh.", 403);
    if (!env.BUCKET) throw new UserError("Kho ảnh chưa sẵn sàng.", 503);
    if (Number(request.headers.get("content-length")) > 9 * 1024 * 1024) throw new UserError("Ảnh tối đa 8 MB.");
    const form = await request.formData();
    const file = form.get("file"), purpose = form.get("purpose");
    if (purpose && purpose !== "payment") throw new UserError("Loại ảnh chưa hợp lệ.");
    if (!file || typeof file === "string" || !file.size || file.size > 8 * 1024 * 1024) throw new UserError("Vui lòng chọn ảnh dưới 8 MB.");
    const data = await file.arrayBuffer(), b = new Uint8Array(data);
    const png = b[0] === 137 && b[1] === 80 && b[2] === 78 && b[3] === 71;
    const jpg = b[0] === 255 && b[1] === 216 && b[2] === 255;
    const webp = new TextDecoder().decode(b.slice(0,4)) === "RIFF" && new TextDecoder().decode(b.slice(8,12)) === "WEBP";
    if (!png && !jpg && !webp) throw new UserError("Chỉ nhận ảnh PNG, JPG hoặc WebP.");
    const ext = png ? "png" : jpg ? "jpg" : "webp", id = crypto.randomUUID() + "." + ext;
    await env.BUCKET.put((purpose === "payment" ? "payments/" : "menus/") + id, data, {httpMetadata:{contentType: png ? "image/png" : jpg ? "image/jpeg" : "image/webp"}});
    return response({id});
  } catch (e) { return errorResponse(e); }
}
