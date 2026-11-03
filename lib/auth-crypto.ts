const enc = new TextEncoder();
export const randomToken = () => Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
export const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
export async function digest(value: string) { return hex(await crypto.subtle.digest("SHA-256",enc.encode(value))); }
export function equalSecret(a: string,b: string) { let diff=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)diff|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return diff===0; }
export async function hashPassword(password:string,pepper:string,salt= randomToken().slice(0,32)) {
  const pepperKey=await crypto.subtle.importKey("raw",enc.encode(pepper),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const input=await crypto.subtle.sign("HMAC",pepperKey,enc.encode(password));
  const key=await crypto.subtle.importKey("raw",input,"PBKDF2",false,["deriveBits"]);
  const saltBytes=Uint8Array.from(salt.match(/../g)!,x=>parseInt(x,16));
  const hash=hex(await crypto.subtle.deriveBits({name:"PBKDF2",salt:saltBytes,iterations:100000,hash:"SHA-256"},key,256));
  return "pbkdf2-sha256:100000:"+salt+":"+hash;
}
export async function verifyPassword(password:string,stored:string,pepper:string) {
  if(!/^pbkdf2-sha256:100000:[a-f0-9]{32}:[a-f0-9]{64}$/.test(stored)||!pepper)return false;
  return equalSecret(await hashPassword(password,pepper,stored.split(":")[2]),stored);
}
export function sessionValid(row:{expires_at:number;credential_version:string}|null,version:string,now=Date.now()) {
  return !!row && row.expires_at>now && equalSecret(row.credential_version,version);
}
