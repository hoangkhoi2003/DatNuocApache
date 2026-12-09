"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { X, Minus, Plus, Check, ShoppingBag, Coffee, Snowflake, Salad } from "lucide-react";
import { BRAND_NAME, canAdjustSugar, iceOptions, itemKind, money, sugarOptions, type Drink, type CartItem, type Shop } from "../lib/model";

export function Brand() { return <div className="brand"><span className="brand-icon"><Snowflake size={16}/><Coffee size={24}/></span><span>{BRAND_NAME}<span className="brand-sub">THE CHRISTMAS CLUB</span></span></div>; }
export function Modal({ title, subtitle, children, onClose, wide = false }: { title: string; subtitle?: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), titleId = useId();
  useEffect(() => { const d = ref.current!; d.showModal(); return () => { d.close(); }; }, []);
  return <dialog ref={ref} className={"modal " + (wide ? "wide" : "")} aria-labelledby={titleId} onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="modal-head"><div><h2 id={titleId}>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button className="icon-button" onClick={onClose} aria-label="Đóng"><X size={21}/></button></div>{children}
  </dialog>;
}
export function DrinkArt({ type = "coffee", small = false }: { type?: string; small?: boolean }) {
  const id = useId().replace(/:/g,"");
  const palette: Record<string,string[]> = { coffee:["#a36a3c","#4b2e21","#e7c6a1"], matcha:["#95a86d","#49613e","#efecda"], tea:["#efbb67","#b96f29","#e9a846"], milk:["#bc9673","#75523e","#e1c8a7"], juice:["#ffc35e","#e8942d","#f8ae39"] };
  const colors = palette[type] || palette.coffee;
  if (type === "food") return <div className={"drink-art food" + (small ? " small" : "")} role="img" aria-label="Hình minh họa món ăn"><Salad size={80} strokeWidth={1}/></div>;
  return <div className={"drink-art " + type + (small ? " small" : "")}><svg viewBox="0 0 220 180" role="img" aria-label="Hình minh họa đồ uống">
    <defs><linearGradient id={id+"fill"} x1="0" y1="0" x2=".3" y2="1"><stop stopColor={colors[1]}/><stop offset=".52" stopColor={colors[0]}/><stop offset=".62" stopColor={colors[2]}/><stop offset="1" stopColor={colors[2]}/></linearGradient><linearGradient id={id+"glass"}><stop stopColor="white" stopOpacity=".5"/><stop offset=".3" stopColor="white" stopOpacity="0"/><stop offset="1" stopColor="white" stopOpacity=".35"/></linearGradient></defs>
    <ellipse cx="114" cy="157" rx="48" ry="9" fill="#423720" opacity=".10"/>
    <ellipse cx="113" cy="153" rx="62" ry="5" fill="#a38b59" opacity=".12"/>
    <path d="M76 50 L84 142 Q111 155 139 142 L148 50Z" fill={"url(#"+id+"fill)"} stroke="#fff" strokeOpacity=".7" strokeWidth="2"/>
    <ellipse cx="112" cy="50" rx="36" ry="10" fill={colors[1]}/>
    <g opacity=".55" fill="#fff"><rect x="87" y="43" width="18" height="12" rx="3" transform="rotate(-12 90 45)"/><rect x="111" y="44" width="22" height="13" rx="3" transform="rotate(15 120 45)"/><rect x="98" y="56" width="20" height="13" rx="3" transform="rotate(9 110 60)"/></g>
    <path d="M76 50 L84 142 Q111 155 139 142 L148 50Z" fill={"url(#"+id+"glass)"}/>
    {[87,96,105,114,123,132].map(x=><path key={x} d={"M"+x+" 69 L"+(x+2)+" 139"} stroke="white" strokeOpacity=".18" strokeWidth="2"/>)}
    <path d="M130 51 L147 13" stroke="#bca77a" strokeWidth="5" strokeLinecap="round"/>
    <path d="M130 51 L147 13" stroke="#f5e9c8" strokeWidth="2" strokeLinecap="round"/>
    {(type==="tea"||type==="juice") && <><circle cx="146" cy="61" r="19" fill="#f4ad3f" stroke="#ffe2a2" strokeWidth="4"/><path d="M132 47 L159 75 M129 63 L162 59 M144 43 L148 79" stroke="#ffe2a2" strokeWidth="2"/></>}
    {type==="matcha" && <><path d="M70 140 Q41 111 56 105 Q81 108 70 140" fill="#718250"/><path d="M70 140 Q85 110 94 120 Q93 137 70 140" fill="#98a577"/></>}
    {type==="coffee" && <g fill="#65452d"><ellipse cx="161" cy="143" rx="8" ry="5" transform="rotate(-30 161 143)"/><ellipse cx="173" cy="153" rx="8" ry="5" transform="rotate(20 173 153)"/><path d="M154 147 L166 139 M166 151 L180 155" stroke="#c1a281"/></g>}
    {type==="milk" && [95,108,122,100,116,130].map((x,i)=><circle key={i} cx={x} cy={134+(i%2)*7} r="5" fill="#534037" opacity=".9"/>)}
    <g aria-hidden="true"><path d="M81 110Q112 119 143 110L142 121Q112 130 82 121Z" fill="#9a3045"/><path d="M84 114Q112 121 141 114" stroke="#e3c38a" strokeWidth="1"/><path d="M112 116Q92 99 94 112Q93 128 112 118Q130 101 132 114Q134 129 112 118" fill="#b74052" stroke="#e8bf89" strokeWidth="1"/><path d="m108 119-6 18 7-3 4 4 3-19" fill="#9a3045"/><circle cx="112" cy="117" r="3" fill="#edcc96"/></g>
    <path d="M80 59 L86 114" stroke="#fff" strokeWidth="3" strokeOpacity=".6" strokeLinecap="round"/>
  </svg></div>;
}
export function ItemArt({ item, small = false }: {item: Pick<Drink, "name" | "art" | "kind" | "image">; small?: boolean}) {
  const [failedImage, setFailedImage] = useState("");
  if (item.image && failedImage !== item.image) return <div className={"item-photo" + (small ? " small" : "")}><img src={"/api/images/" + item.image} alt={item.name} loading={small ? "lazy" : "eager"} onError={() => setFailedImage(item.image || "")}/></div>;
  return <DrinkArt type={itemKind(item) === "food" ? "food" : item.art} small={small}/>;
}
export function Empty({title, text, children}: {title: string; text: string; children?: ReactNode}) { return <div className="empty"><span className="empty-icon"><ShoppingBag size={29} strokeWidth={1.3}/></span><h3>{title}</h3><p>{text}</p>{children}</div>; }
export function ProductModal({ drink, shop, onClose, onAdd }: {drink: Drink; shop?: Shop; onClose:()=>void; onAdd:(item:CartItem)=>void}) {
  const [size,setSize]=useState(drink.variants[0].name), [sugar,setSugar]=useState("Bình thường"), [ice,setIce]=useState("Bình thường"), [toppings,setToppings]=useState<string[]>([]), [qty,setQty]=useState(1), [note,setNote]=useState("");
  const food = itemKind(drink) === "food";
  const adjustableSugar = canAdjustSugar(drink, shop);
  const price = drink.variants.find(v=>v.name===size)!.price + drink.toppings.filter(t=>toppings.includes(t.name)).reduce((n,t)=>n+t.price,0);
  return <Modal title={drink.name} subtitle={drink.description || drink.category} onClose={onClose}>
    <div className="product-preview"><ItemArt item={drink}/>{!drink.image && <span>Ảnh minh họa</span>}</div>
    <div className="modal-body">
      <fieldset><legend>{food ? "Chọn phần / loại" : "Chọn kích cỡ"} <span>Bắt buộc</span></legend><div className="choice-grid">{drink.variants.map(v=><button key={v.name} className={"choice "+(size===v.name?"selected":"")} aria-pressed={size===v.name} onClick={()=>setSize(v.name)}>{v.name}<small>{money(v.price)}</small>{size===v.name&&<Check size={15}/>}</button>)}</div></fieldset>
      {adjustableSugar && <fieldset><legend>Độ ngọt</legend><div className="chips">{sugarOptions.map(v=><button key={v} className={"chip "+(sugar===v?"active":"")} aria-pressed={sugar===v} onClick={()=>setSugar(v)}>{v}</button>)}</div></fieldset>}
      {!food && !adjustableSugar && <p className="helper">Độ ngọt cố định theo công thức của quán.</p>}
      {!food && <fieldset><legend>Đá / nhiệt độ</legend><div className="chips">{iceOptions.map(v=><button key={v} className={"chip "+(ice===v?"active":"")} aria-pressed={ice===v} onClick={()=>setIce(v)}>{v}</button>)}</div></fieldset>}
      {!!drink.toppings.length&&<fieldset><legend>Thêm chút yêu thích <span>Tùy chọn</span></legend>{drink.toppings.map(t=><label className="check-row" key={t.name}><input type="checkbox" checked={toppings.includes(t.name)} onChange={()=>setToppings(toppings.includes(t.name)?toppings.filter(v=>v!==t.name):[...toppings,t.name])}/>{t.name}<span>+{money(t.price)}</span></label>)}</fieldset>}
      <label className="field">Lời nhắn cho quán<textarea maxLength={200} rows={2} placeholder={food ? "Ví dụ: ít cay, không hành, để sốt riêng…" : "Ví dụ: để đá riêng giúp mình nhé…"} value={note} onChange={e=>setNote(e.target.value)}/></label>
    </div>
    <div className="modal-foot"><div className="stepper"><button aria-label="Giảm số lượng" disabled={qty<=1} onClick={()=>setQty(qty-1)}><Minus size={16}/></button><strong>{qty}</strong><button aria-label="Tăng số lượng" disabled={qty>=20} onClick={()=>setQty(qty+1)}><Plus size={16}/></button></div><button className="primary grow" onClick={()=>onAdd({key:crypto.randomUUID(),drinkId:drink.id,name:drink.name,size,price,sugar:adjustableSugar?sugar:"",ice:food?"":ice,toppings,note,quantity:qty,art:drink.art,kind:itemKind(drink),image:drink.image})}>Thêm vào giỏ · {money(price*qty)}<Plus size={17}/></button></div>
  </Modal>;
}
