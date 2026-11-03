import { getAdminIdentity } from "./admin-auth";
import { UserError } from "./mutations";
export { database,ensureState,readRow } from "./state-store";
export { publicState } from "./privacy";
export const identity=getAdminIdentity;
export async function guestIdentity(request: Request) {
  const secure = new URL(request.url).protocol === "https:";
  const name = secure ? "__Host-tram_guest" : "tram_guest";
  const raw = request.headers.get("cookie")?.split(";").map(s=>s.trim()).find(s=>s.startsWith(name+"="))?.slice(name.length+1);
  const existing = raw && /^[a-f0-9]{64}$/.test(raw) ? raw : null;
  const token = existing || Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
  const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
  const userId = "guest:" + Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
  return {userId, cookie: existing ? undefined : name+"="+token+"; Path=/; HttpOnly; SameSite=Lax; Max-Age=15552000"+(secure?"; Secure":"")};
}
export function response(data: unknown, status = 200, cookie?: string) {
  const headers = new Headers({"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"});
  if(cookie) headers.set("Set-Cookie",cookie);
  return Response.json(data, {status, headers});
}
export function errorResponse(e: unknown) {
  if (e instanceof UserError) return response({ error: e.message }, e.status);
  console.error(e instanceof Error ? e.message : "Request failed");
  return response({error: "Không thể lưu thay đổi. Dữ liệu chưa được cập nhật, vui lòng thử lại."}, 500);
}
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if ((origin && origin !== new URL(request.url).origin) || request.headers.get("sec-fetch-site")==="cross-site") throw new UserError("Yêu cầu không hợp lệ.", 403);
}
