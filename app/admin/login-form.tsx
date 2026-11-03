"use client";
import { useEffect, useState } from "react";
import { Eye,EyeOff,LoaderCircle,LogIn } from "lucide-react";
export default function LoginForm(){
  const [username,setUsername]=useState(""),[password,setPassword]=useState(""),[show,setShow]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const [ready,setReady]=useState(false);
  useEffect(()=>setReady(true),[]);
  async function submit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();setBusy(true);setError("");
    try{
      const res=await fetch("/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username,password})});
      const body=await res.json() as {error?:string;ok?:boolean};
      if(!res.ok)throw new Error(body.error||"Chưa đăng nhập được.");
      window.location.assign("/admin");
    }catch(e){setError(e instanceof Error?e.message:"Không kết nối được. Vui lòng thử lại.");setBusy(false);}
  }
  return <form className="login-form" method="post" action="/api/auth/login" onSubmit={submit}>
    <label className="field">Tên đăng nhập<input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={100} value={username} onChange={e=>setUsername(e.target.value)} placeholder="Nhập tên đăng nhập"/></label>
    <label className="field">Mật khẩu<span className="password-field"><input name="password" type={show?"text":"password"} autoComplete="current-password" required maxLength={256} value={password} onChange={e=>setPassword(e.target.value)} placeholder="Nhập mật khẩu"/><button type="button" className="password-toggle" aria-label={show?"Ẩn mật khẩu":"Hiện mật khẩu"} onClick={()=>setShow(!show)}>{show?<EyeOff size={18}/>:<Eye size={18}/>}</button></span></label>
    {error&&<div className="login-error" role="alert">{error}</div>}
    <button className="primary full" type="submit" disabled={busy||!ready}>{busy||!ready?<LoaderCircle size={17} className="spin"/>:<LogIn size={17}/>} {!ready?"Đang tải…":busy?"Đang đăng nhập…":"Đăng nhập quản lý"}</button>
  </form>;
}
