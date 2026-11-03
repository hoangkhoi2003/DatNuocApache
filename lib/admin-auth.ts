import { env } from "cloudflare:workers";
import { headers } from "next/headers";
import { database, ensureState } from "./state-store";
import { digest, randomToken, sessionValid, verifyPassword, equalSecret } from "./auth-crypto";
import { UserError } from "./mutations";
const SESSION_MS=12*60*60*1000, WINDOW_MS=15*60*1000;
function config(){
  if(!env.ADMIN_USERNAME||!env.ADMIN_PASSWORD_HASH||!env.ADMIN_AUTH_PEPPER)throw new UserError("Tài khoản quản lý chưa được cấu hình.",503);
  return {username:env.ADMIN_USERNAME,hash:env.ADMIN_PASSWORD_HASH,pepper:env.ADMIN_AUTH_PEPPER};
}
function tokenFrom(h:Pick<Headers,"get">){
  const cookies=(h.get("cookie")||"").split(";").map(s=>s.trim());
  const raw=cookies.find(s=>s.startsWith("__Host-tram_admin="))?.slice(18) || (env.LOCAL_DEV_AUTH==="true"?cookies.find(s=>s.startsWith("tram_admin="))?.slice(11):undefined);
  return raw&&/^[a-f0-9]{64}$/.test(raw)?raw:null;
}
async function version(){const c=config();return digest(c.username+"\0"+c.hash+"\0"+c.pepper);}
export async function getAdminIdentity(){
  const h=await headers(),token=tokenFrom(h);
  if(!token)return null;
  if(!env.ADMIN_USERNAME||!env.ADMIN_PASSWORD_HASH||!env.ADMIN_AUTH_PEPPER)return null;
  const session=await database().prepare("SELECT expires_at, credential_version FROM admin_sessions WHERE token_hash = ?").bind(await digest(token)).first<{expires_at:number;credential_version:string}>();
  if(!sessionValid(session,await version()))return null;
  const row=await ensureState();
  return {userId:JSON.parse(row.value).ownerId as string,displayName:config().username};
}
export function adminCookie(request:Request,token:string,maxAge=SESSION_MS/1000){
  const local=env.LOCAL_DEV_AUTH==="true"&&["localhost","127.0.0.1","[::1]"].includes(new URL(request.url).hostname)&&new URL(request.url).protocol==="http:";
  return (local?"tram_admin":"__Host-tram_admin")+"="+token+"; Path=/; HttpOnly; SameSite=Strict; Max-Age="+maxAge+(local?"":"; Secure");
}
export function authOrigin(request:Request){
  if(request.headers.get("origin")!==new URL(request.url).origin||request.headers.get("sec-fetch-site")==="cross-site")throw new UserError("Yêu cầu không hợp lệ. Hãy tải lại trang.",403);
}
async function reserveAttempt(key:string,limit:number,now:number){
  const row=await database().prepare("INSERT INTO admin_login_limits (key, attempts, expires_at) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET attempts = CASE WHEN expires_at <= ? THEN 1 ELSE attempts + 1 END, expires_at = CASE WHEN expires_at <= ? THEN excluded.expires_at ELSE expires_at END RETURNING attempts").bind(key,now+WINDOW_MS,now,now).first<{attempts:number}>();
  if(!row||row.attempts>limit)throw new UserError("Đã thử đăng nhập nhiều lần. Bạn thử lại sau 15 phút nhé.",429);
}
export async function loginAdmin(request:Request,username:unknown,password:unknown){
  const c=config();
  if(typeof username!=="string"||typeof password!=="string"||username.length>100||password.length>256||!password)throw new UserError("Tên đăng nhập hoặc mật khẩu chưa đúng.",401);
  const now=Date.now(),ipKey="ip:"+await digest(c.pepper+(request.headers.get("cf-connecting-ip")||"local"));
  await reserveAttempt(ipKey,5,now);
  await reserveAttempt("global",30,now);
  const passwordOK=await verifyPassword(password,c.hash,c.pepper);
  if(!passwordOK||!equalSecret(username.trim(),c.username))throw new UserError("Tên đăng nhập hoặc mật khẩu chưa đúng.",401);
  const old=tokenFrom(request.headers),token=randomToken();
  const statements=[
    database().prepare("DELETE FROM admin_sessions WHERE expires_at <= ?").bind(now),
    database().prepare("DELETE FROM admin_login_limits WHERE key = ? OR expires_at <= ?").bind(ipKey,now),
    database().prepare("INSERT INTO admin_sessions (token_hash, expires_at, credential_version) VALUES (?, ?, ?)").bind(await digest(token),now+SESSION_MS,await version()),
  ];
  if(old)statements.push(database().prepare("DELETE FROM admin_sessions WHERE token_hash = ?").bind(await digest(old)));
  await database().batch(statements);
  await ensureState();
  return adminCookie(request,token);
}
export async function logoutAdmin(request:Request){
  const token=tokenFrom(request.headers);
  if(token)await database().prepare("DELETE FROM admin_sessions WHERE token_hash = ?").bind(await digest(token)).run();
  return adminCookie(request,"",0);
}
