"use client";
import {useRef, useState} from "react";
import {ImagePlus, LoaderCircle, Pencil, Search, Trash2} from "lucide-react";
import {canAdjustSugar, sugarSettingsRevision, itemKind, money, normalize, type Drink, type PublicState, type Shop} from "../lib/model";
import {Empty, ItemArt} from "./ui";

type Mutate = (payload:Record<string,unknown>, message?:string)=>Promise<PublicState>;
export function AdminMenu({shop, posting, mutate, onEdit}:{shop:Shop;posting:boolean;mutate:Mutate;onEdit:()=>void}) {
  const [query,setQuery]=useState(""),[kind,setKind]=useState("all"),[busy,setBusy]=useState(""),[error,setError]=useState("");
  const fileInput=useRef<HTMLInputElement>(null), target=useRef<Drink|null>(null);
  const rows=shop.items.filter(i=>(kind==="all"||itemKind(i)===kind)&&normalize(i.name+" "+i.category).includes(normalize(query)));
  const disabled=posting||!!busy;
  const drinks = shop.items.filter(item => itemKind(item) === "drink");
  const enabled = drinks.filter(item => canAdjustSugar(item, shop)).length;
  const sugarChoice = enabled === drinks.length ? "yes" : enabled === 0 ? "no" : "mixed";
  async function setSugar(sugarAdjustable: boolean, drinkId?: string) {
    setError("");
    try {
      await mutate({action:"setSugarOptions", shopId:shop.id, drinkId, sugarAdjustable, expectedSettings:sugarSettingsRevision(shop)},
        "Đã cập nhật lựa chọn lượng đường.");
    } catch (error) { setError(error instanceof Error ? error.message : "Chưa lưu được cài đặt."); }
  }
  async function setPhoto(item:Drink,file?:File) {
    setError("");
    if(file&&(!["image/png","image/jpeg","image/webp"].includes(file.type)||!file.size||file.size>8*1024*1024)){setError("Chọn ảnh JPG, PNG hoặc WebP, tối đa 8 MB.");return;}
    setBusy(item.id);
    try {
      let image="";
      if(file){const form=new FormData();form.set("file",file);const res=await fetch("/api/uploads",{method:"POST",body:form});const body=await res.json().catch(()=>({})) as {id?:string;error?:string};if(!res.ok||!body.id)throw new Error(body.error||(res.status===413?"Ảnh quá lớn. Chọn ảnh dưới 8 MB.":"Không tải được ảnh. Thử lại nhé."));image=body.id;}
      await mutate({action:"setItemImage",shopId:shop.id,drinkId:item.id,image,expectedImage:item.image||""},file?"Đã cập nhật ảnh "+item.name+".":"Đã bỏ ảnh "+item.name+".");
    } catch(e){setError(e instanceof Error?e.message:"Chưa lưu được ảnh.");} finally{setBusy("");}
  }
  async function toggle(item:Drink,available:boolean){setError("");try{await mutate({action:"toggleAvailable",shopId:shop.id,drinkId:item.id,available},"Đã cập nhật tình trạng món.");}catch(e){setError(e instanceof Error?e.message:"Chưa cập nhật được.");}}
  return <section className="admin-menu-panel" aria-label="Quản lý món và ảnh">
    <div className="order-desk-heading"><div><span className="eyebrow">MENU CỦA QUÁN</span><h2>{shop.name}</h2><p>Thêm ảnh riêng cho từng món; bật hoặc tắt món đang bán.</p></div><button className="secondary" disabled={disabled} onClick={onEdit}><Pencil size={16}/>Sửa menu / thêm món</button></div>
    <div className="admin-menu-tools"><label className="search-box"><Search size={17}/><input aria-label="Tìm món trong menu quản lý" placeholder="Tìm tên món hoặc danh mục…" value={query} onChange={e=>setQuery(e.target.value)}/></label><select aria-label="Nhóm món quản lý" value={kind} onChange={e=>setKind(e.target.value)}><option value="all">Tất cả món</option><option value="food">Đồ ăn</option><option value="drink">Đồ uống</option></select></div>
    {!!drinks.length && <div className="shop-sugar-settings">
      <label className="field">Lượng đường của quán
        <select value={sugarChoice} disabled={disabled} onChange={e => void setSugar(e.target.value === "yes")}>
          <option value="yes">Cho chọn lượng đường</option>
          <option value="no">Độ ngọt cố định</option>
          <option value="mixed" disabled>Tùy từng món</option>
        </select>
      </label>
      <p className="helper">Áp dụng cho toàn bộ đồ uống và món mới. Có thể chỉnh riêng từng món bên dưới.</p>
    </div>}
    <input ref={fileInput} type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={e=>{const file=e.target.files?.[0],item=target.current;e.target.value="";if(file&&item)void setPhoto(item,file);}}/>
    {error&&<p className="form-error" role="alert">{error}</p>}
    <div className="admin-menu-list">{rows.map(item=><article className="admin-menu-item" key={item.id} aria-label={"Quản lý "+item.name}><ItemArt item={item} small/><div className="admin-menu-info"><span>{itemKind(item)==="food"?"Đồ ăn":"Đồ uống"} · {item.category}</span><h3>{item.name}</h3><p>{item.variants.map(v=>v.name+" · "+money(v.price)).join(" / ")}</p></div><div className="admin-menu-actions">{itemKind(item)==="drink" && <label className="check-row"><input type="checkbox" checked={canAdjustSugar(item,shop)} disabled={disabled} onChange={e=>void setSugar(e.target.checked,item.id)}/>Cho chọn lượng đường</label>}<label className="check-row"><input type="checkbox" checked={item.available} disabled={disabled} onChange={e=>void toggle(item,e.target.checked)}/>{item.available?"Còn món":"Tạm hết"}</label><div><button className="secondary" disabled={disabled} onClick={()=>{target.current=item;fileInput.current?.click();}} aria-label={(item.image?"Đổi ảnh ":"Thêm ảnh ")+item.name}>{busy===item.id?<LoaderCircle className="spin" size={16}/>:<ImagePlus size={16}/>} {item.image?"Đổi ảnh":"Thêm ảnh"}</button>{item.image&&<button className="icon-button danger" disabled={disabled} aria-label={"Bỏ ảnh "+item.name} onClick={()=>void setPhoto(item)}><Trash2 size={16}/></button>}</div></div></article>)}</div>
    {!rows.length&&<Empty title="Không có món phù hợp" text="Thử tên khác hoặc chọn tất cả món."/>}
    <p className="helper">Ảnh không bắt buộc · JPG, PNG, WebP · tối đa 8 MB. Lưu ngay sau khi chọn ảnh.</p>
  </section>;
}
