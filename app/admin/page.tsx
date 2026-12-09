import Club from "../club";
import { identity } from "../../lib/server";
import { Brand } from "../ui";
import LoginForm from "./login-form";
import { FestiveMotionButton, HolidayGarland } from "../festive";
export const dynamic="force-dynamic";
export default async function AdminPage(){
  if(await identity())return <Club initialView="admin"/>;
  return <main className="admin-login"><HolidayGarland/><a href="/" className="login-brand"><Brand/></a><section className="login-card"><span className="eyebrow">THE CHRISTMAS HOST</span><div className="login-symbol" aria-hidden="true">❄</div><h1>Góc nhỏ<br/>của <em>quản lý.</em></h1><p>Đăng nhập tài khoản riêng để quản lý menu<br/>và tổng hợp những ly ngon của cả team.</p><LoginForm/><small>Chỉ dành cho người quản lý.</small><a className="login-back" href="/">← Về trang đặt nước · không cần đăng nhập</a><FestiveMotionButton/></section></main>;
}
