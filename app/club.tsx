"use client";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { ArrowUpRight, Check, ChevronDown, ChevronRight, Clock3, Coffee, Copy, Download, Leaf, LoaderCircle, Minus, Plus, Search, ShoppingBag, Store, Sun, Trash2, Upload, Users, X, Pencil, RefreshCw, CalendarDays, AlertCircle, FileImage, ImagePlus, Snowflake, Gift, ReceiptText, LayoutDashboard } from "lucide-react";
import { Brand, ItemArt, Empty, Modal, ProductModal } from "./ui";
import ImportMenu from "./import-menu";
import { ChristmasRibbon, FestiveMotionButton } from "./festive";
import { MenuGallery } from "./menu-gallery";
import { ExportOrderImage } from "./export-order-image";
import { AdminPayment, GuestPayments } from "./payments";
import { InvitationBanner, InvitationManager } from "./invitation";
import { AdminOrders } from "./admin-orders";
import { AdminMenu } from "./admin-menu";
import { RoundForm } from "./round-form";
import { shopOrderText, type ExportAudience } from "../lib/order-export";
import { BRAND_NAME, roundShopIds, itemShopId, itemShopName, ordersForShop, roundEditReason, isOpen, itemKind, itemOptions, quantityLabel, money, normalize, seedState, type CartItem, type Drink, type Order, type PublicState, type PaymentView, type Round, type Shop } from "../lib/model";

const time = (s:string) => new Intl.DateTimeFormat("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",hour:"2-digit",minute:"2-digit"}).format(new Date(s));
const date = (s:string) => new Intl.DateTimeFormat("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",day:"2-digit",month:"2-digit"}).format(new Date(s));
const statusNames = {open:"Đang nhận đơn",closed:"Đã chốt đơn",ordered:"Đã đặt quán",arrived:"Nước tới rồi"};
type View = "menu"|"shops"|"orders"|"admin";
const mainLinks = [
  { id: "menu", label: "Đặt món", icon: Coffee },
  { id: "shops", label: "Quán", icon: Store },
  { id: "orders", label: "Đơn của tui", icon: ReceiptText },
  { id: "admin", label: "Quản lý", icon: LayoutDashboard },
] as const;

function moveGlassHighlight(event: PointerEvent<HTMLElement>) {
  const nav = event.currentTarget;
  const bounds = nav.getBoundingClientRect();
  nav.style.setProperty("--glint-x", (event.clientX - bounds.left) + "px");
  nav.style.setProperty("--glint-y", (event.clientY - bounds.top) + "px");
}

function CategoryTabs({ categories, selected, onSelect }: {
  categories: string[];
  selected: string;
  onSelect: (category: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  // Keep the active category in the first row even when the list is collapsed.
  const third = Math.max(2, categories.indexOf(selected));
  return <div className="category-picker">
    <div className="category-tabs" id="drink-categories" role="group" aria-label="Danh mục món">
      {categories.map((category, index) => <button key={category}
        className={selected === category ? "active" : undefined}
        data-folded={!expanded && index > 1 && index !== third ? true : undefined}
        aria-pressed={selected === category} onClick={() => onSelect(category)}>
        {index === 0 && <Coffee size={15} aria-hidden="true"/>}
        {category}
      </button>)}
    </div>
    {categories.length > 3 && <button className="category-toggle" aria-controls="drink-categories"
      aria-expanded={expanded} aria-label={expanded ? "Thu gọn danh mục" : "Xem tất cả danh mục"}
      onClick={() => setExpanded(!expanded)}>
      <ChevronDown size={19} aria-hidden="true"/>
    </button>}
  </div>;
}

export default function Club({initialView="menu"}:{initialView?:View}) {
  const [data,setData]=useState<PublicState>(()=>{const {ownerId,...s}=seedState();return {...s,team:{people:0,cups:0},viewer:{signedIn:false,name:"",admin:false}};});
  const [loading,setLoading]=useState(true),[syncError,setSyncError]=useState(""),[posting,setPosting]=useState(false),[view,setView]=useState<View>(initialView),[now,setNow]=useState(Date.now());
  const [menuKind,setMenuKind]=useState("all");
  const [selectedShopId,setSelectedShopId]=useState(""),[adminShopId,setAdminShopId]=useState("");
  const [editingRound,setEditingRound]=useState<Round|null>(null);
  const [category,setCategory]=useState("Tất cả"),[search,setSearch]=useState(""),[product,setProduct]=useState<{drink:Drink;shop:Shop}|null>(null),[cart,setCart]=useState<CartItem[]>([]),[name,setName]=useState(""),[cartVisible,setCartVisible]=useState(false);
  const [importer,setImporter]=useState<{shop?:Shop}|null>(null),[roundShop,setRoundShop]=useState<string|null>(null),[previewShop,setPreviewShop]=useState<Shop|null>(null),[menuImages,setMenuImages]=useState<Shop|null>(null);
  const [toast,setToast]=useState(""),[editing,setEditing]=useState<string|null>(null),[cancelTarget,setCancelTarget]=useState<Order|null>(null),[exportText,setExportText]=useState<string|null>(null),[adminRound,setAdminRound]=useState("");
  const [showExport, setShowExport] = useState(false);
  const [adminPanel,setAdminPanel]=useState<"orders"|"payment"|"invitation"|"menu">("orders");
  const adminNavigation = useRef<HTMLDivElement>(null);
  const cartTrigger = useRef<HTMLButtonElement>(null);
  const cartClose = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!cartVisible || view !== "menu" || !window.matchMedia("(max-width: 700px)").matches) return;
    const trigger = cartTrigger.current;
    cartClose.current?.focus({ preventScroll: true });
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setCartVisible(false);
    }
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      trigger?.focus({ preventScroll: true });
    };
  }, [cartVisible, view]);
  const [exportImage,setExportImage]=useState<{round:Round;shop:Shop;shops:Shop[];orders:Order[];payment?:PaymentView;initialAudience:ExportAudience}|null>(null);
  const [deleteTarget,setDeleteTarget]=useState<Shop|null>(null),[deleteError,setDeleteError]=useState("");
  const libraryShops=data.shops.filter(s=>!s.archived);
  const nonce=useRef<string|null>(null),hydrate=useRef(""),toastTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const round=data.rounds.find(r=>r.id===data.activeRoundId),open=isOpen(round,now);
  const roundShops=roundShopIds(round).map(id=>data.shops.find(s=>s.id===id)).filter((s):s is Shop=>!!s);
  const shop=roundShops.find(s=>s.id===selectedShopId)||roundShops[0];
  const activeOrders=data.orders.filter(o=>o.roundId===round?.id),myOrders=data.orders.filter(o=>o.mine).slice().reverse();
  const cups=data.team.cups,people=data.team.people;
  const total=cart.reduce((n,i)=>n+i.price*i.quantity,0),quantity=cart.reduce((n,i)=>n+i.quantity,0);
  const kindItems=shop?.items.filter(i=>menuKind==="all"||itemKind(i)===menuKind)||[];
  const cats=["Tất cả",...new Set(kindItems.map(i=>i.category))];
  const filtered=kindItems.filter(i=>(category==="Tất cả"||i.category===category)&&normalize(i.name+" "+i.description).includes(normalize(search)))||[];
  const notify=(text:string)=>{setToast(text);if(toastTimer.current)clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setToast(""),5000);};
  const refresh=useCallback(async()=>{
    try{const res=await fetch("/api/club",{cache:"no-store"});const body=await res.json() as PublicState & {error?:string};if(!res.ok)throw new Error(body.error);setData(body);setSyncError("");}
    catch(e){setSyncError(e instanceof Error?e.message:"Không kết nối được. Thử tải lại.");}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{refresh();const interval=setInterval(()=>{if(document.visibilityState==="visible")refresh();},15000);const clock=setInterval(()=>setNow(Date.now()),1000);return()=>{clearInterval(interval);clearInterval(clock);if(toastTimer.current)clearTimeout(toastTimer.current);};},[refresh]);
  useEffect(()=>{
    if(loading||hydrate.current===data.activeRoundId)return;
    hydrate.current=data.activeRoundId;setEditing(null);setSelectedShopId("");setProduct(null);setMenuKind("all");setCategory("Tất cả");setSearch("");
    try{const stored=JSON.parse(localStorage.getItem("tram-cart-"+data.activeRoundId)||"[]");setCart(Array.isArray(stored)?stored.filter(i=>i&&typeof i.name==="string"&&Array.isArray(i.toppings)&&Number.isFinite(i.price)&&Number.isInteger(i.quantity)):[]);setName(localStorage.getItem("tram-name")||"");}catch{setCart([]);}
  },[data.activeRoundId,loading]);
  useEffect(()=>{if(loading||hydrate.current!==data.activeRoundId)return;try{localStorage.setItem("tram-cart-"+data.activeRoundId,JSON.stringify(cart));localStorage.setItem("tram-name",name);}catch{}nonce.current=null;},[cart,name,data.activeRoundId,loading]);
  async function mutate(payload:Record<string,unknown>,message?:string){
    setPosting(true);
    try{const res=await fetch("/api/club",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});const body=await res.json() as PublicState & {error?:string};if(!res.ok)throw new Error(body.error||"Không lưu được thay đổi.");setData(body);setSyncError("");if(message)notify(message);return body as PublicState;}
    finally{setPosting(false);}
  }
  async function safeMutation(payload:Record<string,unknown>,message:string){try{await mutate(payload,message);}catch(e){notify(e instanceof Error?e.message:"Không lưu được.");}}
  async function logout(){setPosting(true);try{const res=await fetch("/api/auth/logout",{method:"POST"});if(!res.ok)throw new Error("Chưa đăng xuất được. Thử lại nhé.");window.location.assign("/");}catch(e){notify(e instanceof Error?e.message:"Chưa đăng xuất được.");setPosting(false);}}
  function addItem(item:CartItem){if(!product)return;const scopedItem={...item,shopId:product.shop.id,shopName:product.shop.name};setCart(old=>[...old,scopedItem]);setProduct(null);notify("Đã thêm "+item.name+" vào giỏ.");}
  function updateQuantity(key:string,delta:number){setCart(old=>old.map(i=>i.key===key?{...i,quantity:Math.min(20,i.quantity+delta)}:i).filter(i=>i.quantity>0));}
  function goToView(next: View) {
    if (next === "admin") {
      window.location.assign("/admin");
      return;
    }
    setCartVisible(false);
    setView(next);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function selectAdminPanel(panel: typeof adminPanel) {
    setAdminPanel(panel);
    if (window.matchMedia("(max-width: 700px)").matches) {
      requestAnimationFrame(() => adminNavigation.current?.scrollIntoView({ block: "start" }));
    }
  }
  async function placeOrder(){
    if(!name.trim()||name.trim().length<2){notify("Điền tên của bạn (ít nhất 2 ký tự) trước nhé.");return;}
    if(!round||!open){notify("Đợt đặt đã chốt.");return;}
    if(!nonce.current)nonce.current=crypto.randomUUID();
    try{await mutate({action:"placeOrder",id:nonce.current,roundId:round.id,name,items:cart,editId:editing},editing?"Đã cập nhật đơn của bạn.":"Đặt nước thành công. Hẹn một buổi sáng thật vui!");
      setCart([]);setEditing(null);nonce.current=null;setCartVisible(false);goToView("orders");
    }catch(e){notify(e instanceof Error?e.message:"Chưa gửi được đơn. Giỏ của bạn vẫn được giữ lại.");}
  }
  function editOrder(order:Order){setCart(order.items.map(i=>({...i,key:crypto.randomUUID()})));setName(order.name);setEditing(order.id);goToView("menu");setCartVisible(true);notify("Bạn đang sửa đơn. Bấm Cập nhật đơn để lưu thay đổi.");}
  async function copy(text:string){try{await navigator.clipboard.writeText(text);notify("Đã copy nội dung.");}catch{setExportText(text);}}
  function csv(orders:Order[]){
    const cell=(s:string|number)=>'"'+String(s).replace(/^[=+@-]/,"'$&").replace(/"/g,'""')+'"';
    const rows=[["Tên","Quán","Món","Size / phần","Đường","Đá","Topping","Ghi chú","Số lượng","Đơn giá","Thành tiền","Đã thanh toán"],...orders.flatMap(o=>o.items.map(i=>[o.name,itemShopName(i,data.rounds.find(r=>r.id===o.roundId)!,data.shops),i.name,i.size,i.sugar,i.ice,i.toppings.join(", "),i.note,i.quantity,i.price,i.quantity*i.price,o.paid?"Có":"Chưa"]))];
    const url=URL.createObjectURL(new Blob(["\ufeff"+rows.map(r=>r.map(cell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="tram-nuoc-don-hang.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  const cartContent=<>
    <div className="cart-heading"><span className="bag-circle"><ShoppingBag size={19}/></span><div><h3>{editing?"Chỉnh đơn của bạn":"Giỏ món của bạn"}</h3><p>{quantity?quantityLabel(cart)+", thêm chút niềm vui":"Món ngon đang chờ bạn"}</p></div>{cartVisible&&<button ref={cartClose} className="icon-button mobile-only" onClick={()=>setCartVisible(false)} aria-label="Đóng giỏ"><X size={19}/></button>}</div>
    {!cart.length?<Empty title="Chọn một món bạn thích" text="Thêm món yêu thích vào giỏ để đặt chung cùng cả team."/>:<div className="cart-items">{cart.map(i=><div className="cart-item" key={i.key}><ItemArt item={i} small/><div className="cart-item-info"><strong>{i.name}</strong>{round&&roundShops.length>1&&<small className="item-shop-name">{itemShopName(i,round,data.shops)}</small>}<span>{itemOptions(i)}</span>{!!i.toppings.length&&<span>+ {i.toppings.join(", ")}</span>}{i.note&&<span className="note-text">{i.note}</span>}<div className="cart-item-bottom"><div className="stepper mini"><button onClick={()=>updateQuantity(i.key,-1)} aria-label={"Bớt "+i.name}><Minus size={12}/></button><b>{i.quantity}</b><button disabled={i.quantity>=20} onClick={()=>updateQuantity(i.key,1)} aria-label={"Thêm "+i.name}><Plus size={12}/></button></div><b>{money(i.price*i.quantity)}</b></div></div><button className="remove-item" aria-label={"Bỏ "+i.name} onClick={()=>setCart(cart.filter(c=>c.key!==i.key))}><X size={13}/></button></div>)}</div>}
    <div className="cart-checkout"><label className="field">Tên người nhận<input maxLength={60} placeholder="Team gọi bạn là gì?" value={name} onChange={e=>setName(e.target.value)}/></label><div className="cart-total"><span>{round?.invitation?.active?"Giá món trong giỏ":"Tạm tính"}</span><strong>{money(total)}</strong></div><p className="helper">{round?.invitation?.active?<><strong>{round.invitation.host}</strong> mời đợt này · Bạn không cần thanh toán.</>:"Tiền món và topping, chưa gồm phí giao hàng."}</p>
    {<button className="primary full" disabled={!cart.length||!open||posting||loading||!!syncError} onClick={placeOrder}>{posting?<LoaderCircle size={17} className="spin"/>:<ShoppingBag size={17}/>} {!open?"Đã hết giờ đặt":editing?"Cập nhật đơn":"Đặt món thôi"}</button>}
    {editing&&<button className="text-button full" onClick={()=>{setEditing(null);setCart([]);}}>Bỏ chỉnh sửa</button>}<div className="cart-footnote"><Check size={13}/>Không cần tài khoản · sửa đơn trên thiết bị này</div></div>
  </>;
  const chosenRound=data.rounds.find(r=>r.id===(adminRound||data.activeRoundId))||round,chosenOrders=data.orders.filter(o=>o.roundId===chosenRound?.id);
  const chosenShops=roundShopIds(chosenRound).map(id=>data.shops.find(s=>s.id===id)).filter((s):s is Shop=>!!s);
  const chosenShop=chosenShops.find(s=>s.id===adminShopId)||chosenShops[0];
  const chosenShopOrders=chosenRound&&chosenShop?ordersForShop(chosenRound,chosenShop.id,chosenOrders):[];
  const chosenPayment=data.payments?.find(p=>p.roundId===chosenRound?.id);
  const editRoundReason=chosenRound?roundEditReason(chosenRound,chosenOrders,chosenPayment?.version):"";
  const ownPayments=(data.payments||[]).map(p=>({...p,recipients:p.recipients.filter(r=>r.orderIds.some(id=>myOrders.some(o=>o.id===id)))})).filter(p=>p.recipients.length);
  const paymentDue=ownPayments.some(p=>p.status==="open"&&p.recipients.some(r=>!r.paid&&r.amount>0));
  const links = mainLinks.filter(link => link.id !== "admin" || data.viewer.admin || initialView === "admin");
  const activeLink = links.findIndex(link => link.id === view);
  return <div className={`app-shell${initialView==="admin"?" admin-shell":""}${view==="admin"?" is-admin":""}`}>
    {view!=="admin"&&<ChristmasRibbon/>}
    <header className="site-header">
      <div className="header-inner">
        <button className="brand-button" onClick={()=>initialView==="admin"?window.location.assign("/"):goToView("menu")} aria-label={`${BRAND_NAME} — Trang chủ`}><Brand/></button>
        <nav className="glass-nav" aria-label="Điều hướng chính"
          style={{ "--tab-count": links.length, "--tab-index": activeLink } as CSSProperties}
          onPointerDown={moveGlassHighlight} onPointerMove={moveGlassHighlight}>
          <span className="nav-glider" aria-hidden="true">
            <span key={view} className="glass-lens"/>
          </span>
          {links.map(({ id, label, icon: Icon }) => (
            <button key={id} className={view === id ? "nav-active" : undefined}
              aria-current={view === id ? "page" : undefined} onClick={() => goToView(id)}>
              <Icon className="nav-icon" size={20} strokeWidth={1.8} aria-hidden="true"/>
              <span>{label}</span>
              {id === "orders" && myOrders.length > 0 &&
                <span className="nav-count">{myOrders.length > 99 ? "99+" : myOrders.length}</span>}
            </button>
          ))}
        </nav>
        <div className="header-right">
          <span className="morning-note"><Snowflake size={16}/> Merry Christmas!</span>
        </div>
      </div>
    </header>
    <main className="page" key={view}>
    {syncError&&<div className="sync-error" role="alert"><AlertCircle size={17}/><span>{syncError}</span><button onClick={refresh}><RefreshCw size={14}/>Thử lại</button></div>}
    {view==="menu"&&round?.invitation?.active&&<InvitationBanner round={round}/>}
    {view==="menu"&&paymentDue&&<div className="payment-notice"><div><strong>Bill nước đã sẵn sàng.</strong><span>Xem phần khuyến mãi của bạn và QR chuyển khoản.</span></div><button className="primary" onClick={()=>goToView("orders")}>Thanh toán<ChevronRight size={17}/></button></div>}
    {view==="menu"&&<>
      <div className="section-intro christmas-intro"><div className="christmas-intro-copy"><span className="eyebrow"><Snowflake size={13}/> A CUP OF CHRISTMAS</span><h1>Menu <em>mùa Noel</em></h1><p>Chọn món hợp gu, cùng team đón lễ.</p></div><img className="christmas-intro-photo" src="/noel-light-juice.jpg" alt="" aria-hidden="true" decoding="async"/></div>
      <div className="order-layout"><section className="menu-area" id="menu">
        <div className="round-card"><div className="shop-mark">{shop?.coverImage ? <img src={"/api/images/"+shop.coverImage} alt={shop.name}/> : <Coffee size={25} strokeWidth={1.4}/>}</div><div className="round-info"><div><h3>{roundShops.length>1?round?.title:shop?.name||"Chưa có quán"}</h3>{shop?.sample&&<span className="sample-tag">Menu mẫu</span>}</div><p>{roundShops.length>1?roundShops.length+" quán cùng nhận đơn":round?.title||"Chờ người quản lý mở đợt"}{round&&" · "+date(round.deadline)}</p></div><div className="round-time"><span className={"status-pill "+(open?"":"closed")}><i/>{open?"Đang nhận đơn":round?statusNames[round.status==="open"?"closed":round.status]:"Chưa mở"}</span>{round&&<small><Clock3 size={13}/> Chốt {time(round.deadline)} · Nhận {time(round.delivery)}</small>}</div></div>
        {roundShops.length>1&&<><p className="shop-tabs-intro">Chọn quán để xem menu. Bạn có thể thêm món từ nhiều quán vào cùng giỏ.</p><div className="shop-tabs" role="group" aria-label="Quán trong đợt">{roundShops.map(s=><button key={s.id} aria-pressed={s.id===shop?.id} onClick={()=>{setSelectedShopId(s.id);setMenuKind("all");setCategory("Tất cả");setSearch("");setProduct(null);}}>{s.coverImage?<img src={"/api/images/"+s.coverImage} alt=""/>:<Store size={23}/>}<span><strong>{s.name}</strong><small>{s.items.length} món · {cart.filter(i=>round&&itemShopId(i,round)===s.id).reduce((n,i)=>n+i.quantity,0)} trong giỏ</small></span></button>)}</div></>}
        <div className="menu-tools">
          <label className="search-box">
            <Search size={18} aria-hidden="true"/>
            <input aria-label="Tìm món" placeholder="Tìm món…" value={search} onChange={e=>setSearch(e.target.value)}/>
            {search && <button aria-label="Xóa tìm kiếm" onClick={()=>setSearch("")}><X size={16}/></button>}
          </label>
          {shop && (shop.images.length > 0 || data.viewer.admin) && <button className="outline-button" onClick={()=>setMenuImages(shop)}>
            <FileImage size={17} aria-hidden="true"/>Ảnh menu{shop.images.length > 0 && " ("+shop.images.length+")"}
          </button>}
        </div>
        {!!shop?.items.some(i=>itemKind(i)==="food")&&<div className="menu-kind-tabs" role="group" aria-label="Nhóm món">{[{id:"all",label:"Tất cả món"},{id:"drink",label:"Đồ uống"},{id:"food",label:"Đồ ăn"}].map(k=><button key={k.id} aria-pressed={menuKind===k.id} className={menuKind===k.id?"active":""} onClick={()=>{setMenuKind(k.id);setCategory("Tất cả");}}>{k.label}<span>{shop.items.filter(i=>k.id==="all"||itemKind(i)===k.id).length}</span></button>)}</div>}
        <CategoryTabs key={`${shop?.id}-${menuKind}`} categories={cats} selected={category} onSelect={setCategory}/>
        <div className="menu-count"><span>{filtered.length} món trong menu mùa Noel</span><span>Giá theo size / phần đã chọn</span></div>
        {!shop?<Empty title="Chưa có đợt đặt nước" text="Người quản lý sẽ chọn quán và mở đợt mới cho team."/>:!filtered.length?<Empty title="Chưa tìm thấy món này" text="Thử từ khóa khác hoặc chọn một danh mục mới."><button className="secondary" onClick={()=>{setMenuKind("all");setCategory("Tất cả");setSearch("");}}>Xem tất cả món</button></Empty>:<div className="product-grid" key={`${shop.id}-${menuKind}-${category}`}>{filtered.map((drink,i)=><article className={"product-card "+(!drink.available?"unavailable":"")} style={{"--card-i":Math.min(i,8)} as CSSProperties} key={drink.id}><button className="product-image-button" onClick={()=>shop&&setProduct({drink,shop})} disabled={!drink.available||!open||loading} aria-label={"Chọn "+drink.name}><ItemArt item={drink}/>{i===0&&category==="Tất cả"&&<span className="product-label"><Snowflake size={12}/>Chút ngọt mùa Noel</span>}{!drink.available&&<span className="sold-out">Tạm hết món</span>}{!drink.image&&<span className="art-caption">MINH HỌA</span>}</button><div className="product-body"><span className="product-category">{drink.category}</span><h3>{drink.name}</h3><p>{drink.description||(itemKind(drink)==="food"?"Chọn phần, món thêm và ghi chú theo ý bạn.":"Chọn size, đường và đá theo gu của bạn.")}</p><div className="product-price"><span><small>{drink.variants.length>1?"từ":""}</small><strong>{money(Math.min(...drink.variants.map(v=>v.price)))}</strong></span><button className="add-button" aria-label={"Thêm "+drink.name} disabled={!drink.available||!open||loading} onClick={()=>shop&&setProduct({drink,shop})}><Plus size={20}/></button></div></div></article>)}</div>}
        {shop?.sample&&<p className="sample-disclaimer">Đây là quán và giá minh họa để thử trải nghiệm. Người quản lý sẽ cập nhật menu quán thật cho team.</p>}
      </section>
      <aside id="order-cart" aria-label="Giỏ hàng" className={"cart-sidebar "+(cartVisible?"mobile-open":"")}><div className="cart-card">{cartContent}</div><div className="team-note"><div className="team-icon"><Users size={20}/></div><div><strong>Noel cùng team, vui hơn.</strong><p>{people?people+" tên người nhận · "+cups+" món trong đợt này.":"Chưa có ai đặt. Mở hàng cho team nhé!"}</p></div></div><div className="little-note"><Gift size={18}/><p>Một ly ngon, một lời chúc.<br/>Mùa vui bắt đầu từ điều nhỏ.</p></div></aside></div>
    </>}
    {view==="shops"&&<section className="inner-page"><div className="page-heading"><div><span className="eyebrow">THE CHRISTMAS COLLECTION</span><h1>Quán quen, <em>gu mới.</em></h1><p>Lưu menu một lần. Những buổi sáng sau chỉ cần chọn lại.</p></div>{data.viewer.admin&&<button className="primary" onClick={()=>setImporter({})}><Plus size={18}/>Thêm quán & nhập menu</button>}</div>
      {!data.viewer.admin&&<div className="info-banner">Khám phá menu các quán. Người quản lý sẽ chọn quán và mở đợt đặt cho team.</div>}
      <div className="shops-grid">{libraryShops.map((s,i)=><article className="shop-card" key={s.id}><div className={"shop-cover cover-"+i%3}>{s.coverImage ? <img className="shop-cover-photo" src={"/api/images/"+s.coverImage} alt={"Ảnh quán "+s.name} loading="lazy"/> : <><span className="shop-cover-monogram">{s.name.split(" ")[0]}</span><Coffee size={65} strokeWidth={.8}/></>}{roundShopIds(round).includes(s.id)&&<span className="shop-current"><span/>Quán của đợt này</span>}</div><div className="shop-card-body"><div className="flex-between"><h2>{s.name}</h2>{s.sample&&<span className="sample-tag">Mẫu</span>}</div><p>{s.description||"Thêm một lựa chọn cho những buổi sáng."}</p><div className="shop-meta"><span>{s.items.length} món</span><span>{new Set(s.items.map(i=>i.category)).size} danh mục</span></div><div className="shop-actions"><button className="secondary" onClick={()=>setPreviewShop(s)}>Xem menu<ChevronRight size={16}/></button>{(s.images.length > 0 || data.viewer.admin) && <button className="icon-button" aria-label={"Xem ảnh menu "+s.name} onClick={()=>setMenuImages(s)}><FileImage size={17}/></button>}{data.viewer.admin&&<><button className="icon-button" aria-label={"Sửa menu "+s.name} onClick={()=>setImporter({shop:s})}><Pencil size={17}/></button><button className="primary" onClick={()=>setRoundShop(s.id)}>Mở đợt<Plus size={16}/></button><button className="icon-button danger" aria-label={"Xóa quán "+s.name} onClick={()=>{setDeleteError("");setDeleteTarget(s);}}><Trash2 size={17}/></button></>}</div></div></article>)}{data.viewer.admin&&<button className="new-shop-card" onClick={()=>setImporter({})}><span><Upload size={28}/></span><h3>Khám phá một quán mới</h3><p>Nhập file TXT hoặc ảnh menu.<br/>Thêm ảnh quán, lưu lại gu của team.</p><b>Thêm quán<Plus size={16}/></b></button>}</div>
    </section>}
    {view==="orders"&&<section className="inner-page"><div className="page-heading"><div><span className="eyebrow">YOUR CHRISTMAS PICKS</span><h1>Món ngon <em>của tui.</em></h1><p>Đơn đặt trên thiết bị này. Bạn có thể sửa trước giờ chốt. Dùng cùng trình duyệt và giữ cookie để xem lại.</p></div><button className="secondary" onClick={()=>goToView("menu")}>Đặt thêm món<Plus size={17}/></button></div>
      <GuestPayments payments={ownPayments} rounds={data.rounds} mutate={mutate} posting={posting}/>
      {!myOrders.length?<Empty title="Chưa có đơn nào của bạn" text="Chọn món yêu thích trong menu, đơn của bạn sẽ được lưu lại tại đây."><button className="primary" onClick={()=>goToView("menu")}>Khám phá menu<ArrowUpRight size={17}/></button></Empty>:<div className="my-orders">{myOrders.map(o=>{const r=data.rounds.find(r=>r.id===o.roundId)!;const bill=ownPayments.find(p=>p.roundId===o.roundId)?.recipients.find(p=>p.orderIds.includes(o.id));return <article className="my-order" key={o.id}><div className="my-order-head"><div><small>{[...new Set(o.items.map(i=>itemShopName(i,r,data.shops)))].join(" · ")} · {date(o.createdAt)} {time(o.createdAt)}</small><h3>{o.name}</h3></div><span className={"status-pill "+(o.paid||r?.invitation?.active?"":"closed")}>{r?.invitation?.active?"Được mời · Không cần chuyển":bill?.amount===0?"Không cần chuyển":o.paid?"Đã nhận tiền":bill?.reportedAt?"Chờ xác nhận":bill?"Xem thanh toán ở trên":"Chờ mở thanh toán"}</span></div>{o.items.map(i=><div className="order-line" key={i.key}><ItemArt item={i} small/><div><strong>{i.quantity} × {i.name}</strong>{roundShopIds(r).length>1&&<small className="item-shop-name">{itemShopName(i,r,data.shops)}</small>}<p>{itemOptions(i)}{i.toppings.length?" · "+i.toppings.join(", "):""}</p>{i.note&&<small>{i.note}</small>}</div><b>{money(i.price*i.quantity)}</b></div>)}<div className="my-order-foot"><span>Tiền món trước giảm <strong>{money(o.total)}</strong></span><div>{r.id===data.activeRoundId&&isOpen(r,now)&&!o.paid&&<><button className="text-button danger" disabled={posting} onClick={()=>setCancelTarget(o)}>Hủy đơn</button><button className="secondary" onClick={()=>editOrder(o)}><Pencil size={15}/>Sửa đơn</button></>}{!isOpen(r,now)&&<span className="muted"><Check size={14}/>{statusNames[r?.status==="open"?"closed":r?.status]||"Đã chốt"}</span>}</div></div></article>;})}</div>}
    </section>}
    {view==="admin"&&loading&&<div className="admin-loading" role="status"><LoaderCircle className="spin" size={22}/>Đang tải trang quản lý…</div>}
    {view==="admin"&&!loading&&!data.viewer.admin&&!syncError&&<Empty title="Đăng nhập để quản lý" text="Phiên đăng nhập đã hết. Đăng nhập lại để tiếp tục."><a className="primary" href="/admin">Đăng nhập quản lý</a></Empty>}
    {view==="admin"&&data.viewer.admin&&<section className="inner-page admin-page"><div className="page-heading"><div><h1>Quản lý đơn</h1><p>Đơn hàng, thanh toán và menu của team.</p></div><button className="primary" onClick={()=>setRoundShop(shop?.id||libraryShops[0]?.id||"")}><Plus size={17}/>Mở đợt mới</button></div>
      <div className="admin-toolbar">
        <label className="field">
          <span className="admin-desktop">Đợt đặt</span>
          <span className="admin-mobile round-selection" aria-hidden="true">
            <CalendarDays size={18}/>{chosenRound?.title || "Chưa có đợt đặt"}<ChevronDown size={17}/>
          </span>
          <select aria-label="Đợt đặt" value={chosenRound?.id||""} onChange={e=>{setAdminRound(e.target.value);setAdminShopId("");setAdminPanel("orders");}}>
            {[...data.rounds].reverse().map(r=><option key={r.id} value={r.id}>{r.title} · {date(r.deadline)} · {time(r.deadline)}</option>)}
          </select>
        </label>
        <button className="secondary" aria-label="Làm mới" onClick={refresh}><RefreshCw size={17}/><span className="admin-desktop">Làm mới</span></button>
      </div>
      {chosenRound&&chosenShop&&<>
      <div className="stats-grid">
        <div><span>Đơn đã nhận</span><strong>{chosenOrders.length}<small> đơn</small></strong><Users size={23}/></div>
        <div><span>Món đã đặt</span><strong>{chosenOrders.reduce((n,o)=>n+o.items.reduce((m,i)=>m+i.quantity,0),0)}<small> món</small></strong><Coffee size={23}/></div>
        <div><span>{chosenRound.invitation?.active?"Cần thu từ team":chosenPayment?.version?"Tổng bill cần thu":"Tổng tiền món"}</span><strong>{money(chosenRound.invitation?.active?0:chosenPayment?.version?chosenPayment.finalTotal!:chosenOrders.reduce((n,o)=>n+o.total,0))}</strong><ShoppingBag size={23}/></div>
        <div><span>{chosenRound.invitation?.active?"Đã thu trước khi mời":"Đã xác nhận thu"}</span><strong>{money(chosenRound.invitation?.active?(chosenPayment?.recipients.reduce((n,r)=>n+(r.receivedAmount||0),0)||0):chosenPayment?.version?chosenPayment.recipients.filter(r=>r.paid).reduce((n,r)=>n+r.amount,0):chosenOrders.filter(o=>o.paid).reduce((n,o)=>n+o.total,0))}</strong><Check size={23}/></div>
      </div>
      <div className="admin-round">
        <div>
          <h3>{chosenShops.map(s=>s.name).join(" · ")}</h3>
          <p>
            <span className="round-deadline"><Clock3 size={14}/>Chốt {time(chosenRound.deadline)} · {date(chosenRound.deadline)}</span>
            <span className="status-pill">{statusNames[chosenRound.status==="open"&&!isOpen(chosenRound,now)?"closed":chosenRound.status]}</span>
          </p>
        </div>
        <div className="action-buttons">
          <button className="secondary" disabled={posting||!!editRoundReason} title={editRoundReason} onClick={()=>setEditingRound(chosenRound)}><Pencil size={16}/>Sửa giờ & quán</button>
          {chosenRound.status==="open"&&<button className="primary" disabled={posting} onClick={()=>safeMutation({action:"setStatus",roundId:chosenRound.id,status:"closed"},"Đã chốt đơn của team.")}>Chốt đợt này<Check size={16}/></button>}
          {chosenRound.status==="closed"&&<button className="primary" disabled={posting} onClick={()=>safeMutation({action:"setStatus",roundId:chosenRound.id,status:"ordered"},"Đã đánh dấu đặt quán.")}>Đã đặt với quán<Check size={16}/></button>}
          {chosenRound.status==="ordered"&&<button className="primary" disabled={posting} onClick={()=>safeMutation({action:"setStatus",roundId:chosenRound.id,status:"arrived"},"Nước tới rồi. Chúc team ngon miệng!")}>Nước tới rồi<Check size={16}/></button>}
        </div>
      </div>
      {editRoundReason&&<p className="round-edit-help">{editRoundReason} Chức năng sửa giờ và quán đã khóa.</p>}
      {chosenShops.length>1&&<label className="field shop-export-select">Quán đang xem<select value={chosenShop.id} onChange={e=>setAdminShopId(e.target.value)}>{chosenShops.map(s=><option key={s.id} value={s.id}>{s.name} · {ordersForShop(chosenRound,s.id,chosenOrders).reduce((n,o)=>n+o.items.reduce((m,i)=>m+i.quantity,0),0)} món đã đặt</option>)}</select></label>}
      {chosenRound.invitation?.active&&adminPanel!=="invitation"&&<InvitationBanner key={chosenRound.id} round={chosenRound}/>}
      <div ref={adminNavigation} className="admin-view-switch" role="group" aria-label="Khu vực quản lý">
        <button aria-pressed={adminPanel==="orders"} onClick={()=>selectAdminPanel("orders")}><ShoppingBag size={17}/>Đơn & đối soát<span>{chosenOrders.length}</span></button>
        <button aria-pressed={adminPanel==="payment"} onClick={()=>selectAdminPanel("payment")}><Coffee size={17}/>Bill & thanh toán</button>
        <button aria-pressed={adminPanel==="invitation"} onClick={()=>selectAdminPanel("invitation")}><Sun size={17}/>Người mời nước</button>
        <button aria-pressed={adminPanel==="menu"} onClick={()=>selectAdminPanel("menu")}><ImagePlus size={17}/>Menu & ảnh món</button>
      </div>
      <div hidden={adminPanel!=="orders"}>
      <button className="admin-mobile export-toggle" aria-expanded={showExport} aria-controls="export-options" onClick={()=>setShowExport(!showExport)}>
        <Download size={17}/>Gửi đơn & xuất file<ChevronDown size={18}/>
      </button>
      <div className="export-bar" id="export-options">
        <div><h3>Gửi {chosenShop.name}</h3><p>Copy và ảnh gửi quán gồm món của quán đã chọn. Bill team tổng hợp mọi quán trong đợt.</p></div>
        <div className="action-buttons">
          <button className="primary" disabled={!chosenShopOrders.length} onClick={()=>copy(shopOrderText(chosenRound,chosenShop,data.orders))}><Copy size={16}/>Copy đơn gửi quán</button>
          <button className="secondary" disabled={!chosenShopOrders.length} onClick={()=>copy(shopOrderText(chosenRound,chosenShop,data.orders,true))}><Users size={16}/>Theo tên</button>
          <button className="secondary" disabled={!chosenShopOrders.length} onClick={()=>setExportImage({round:chosenRound,shop:chosenShop,shops:chosenShops,orders:chosenOrders,payment:chosenPayment,initialAudience:"shop"})}><FileImage size={16}/>Ảnh gửi quán</button>
          <button className="secondary" disabled={!chosenOrders.length} onClick={()=>setExportImage({round:chosenRound,shop:chosenShop,shops:chosenShops,orders:chosenOrders,payment:chosenPayment,initialAudience:"team"})}><FileImage size={16}/>Ảnh bill team</button>
          <button className="icon-button" disabled={!chosenOrders.length} aria-label="Tải danh sách CSV" onClick={()=>csv(chosenOrders)}><Download size={18}/><span className="admin-mobile">Tải CSV</span></button>
        </div>
      </div>
      {chosenPayment&&<AdminOrders key={chosenRound.id+":"+!!chosenRound.invitation?.active} shops={data.shops} round={chosenRound} orders={chosenOrders} payment={chosenPayment} posting={posting} mutate={mutate} onCopy={copy}/>}
      </div>
      <div hidden={adminPanel!=="payment"}>{chosenPayment&&(chosenRound.invitation?.active?<section className="gift-bill-overview"><span className="eyebrow">CHẦU NƯỚC ĐƯỢC MỜI</span><h2>Team không cần chuyển tiền.</h2><div className="payment-math"><div><span>{chosenPayment.version?"Bill quán đã lưu":"Tiền món hiện tại"}</span><b>{money(chosenPayment.finalTotal??chosenPayment.subtotal??0)}</b></div><div><span>Thu từ team</span><strong>0đ</strong></div></div><p>Thanh toán đã đóng. Xem từng đơn và các khoản cần đối chiếu ở mục Đơn & đối soát.</p><button className="secondary" onClick={()=>setAdminPanel("invitation")}>Quản lý lời mời</button></section>:<AdminPayment shops={chosenShops} orders={chosenOrders} key={chosenRound.id+":"+chosenPayment.version+(!chosenPayment.version?":"+chosenRound.status+":"+chosenPayment.subtotal:"")} round={chosenRound} payment={chosenPayment} mutate={mutate} posting={posting} onCopy={copy}/>)}</div>
      <div hidden={adminPanel!=="invitation"}>{chosenPayment&&<InvitationManager key={chosenRound.id+":invite:"+(chosenRound.invitation?.version||0)} round={chosenRound} payment={chosenPayment} posting={posting} mutate={mutate}/>}</div>
      <div hidden={adminPanel!=="menu"}><AdminMenu key={chosenShop.id} shop={chosenShop} posting={posting} mutate={mutate} onEdit={()=>setImporter({shop:chosenShop})}/></div></>}
    {!chosenRound&&<Empty title="Chưa có đợt đặt món" text="Chọn quán và giờ chốt để bắt đầu nhận đơn."><button className="secondary" onClick={()=>goToView("shops")}>Xem danh sách quán</button></Empty>}
    </section>}
    <footer className="site-footer">{view!=="admin"&&<><Brand/><p>Gửi chút ngọt ngào, đón mùa an lành.</p></>}<div className="footer-meta">{view!=="admin"&&<><span className="footer-note">MERRY CHRISTMAS, TEAM <Snowflake size={13}/></span><FestiveMotionButton/></>}<div className="footer-admin"><a href="/admin">{data.viewer.admin?"Trang quản lý":"Đăng nhập quản lý"}</a>{data.viewer.admin&&<button disabled={posting} onClick={logout}>Đăng xuất</button>}</div></div></footer>
    </main>
    {view === "menu" &&
      <button ref={cartTrigger} className="mobile-cart-bar" onClick={() => setCartVisible(true)}
        aria-label={`Mở giỏ hàng, ${quantityLabel(cart)}, ${money(round?.invitation?.active ? 0 : total)}`}
        aria-expanded={cartVisible} aria-controls="order-cart">
        <span><ShoppingBag size={19} aria-hidden="true"/>{quantityLabel(cart)} {round?.invitation?.active ? "được mời" : "trong giỏ"}</span>
        <strong>{money(round?.invitation?.active ? 0 : total)}<ChevronRight size={18} aria-hidden="true"/></strong>
      </button>}
    {view==="menu"&&cartVisible&&<button className="cart-shade" aria-label="Đóng giỏ" onClick={()=>setCartVisible(false)}/>}
    {toast&&<div className="toast" role="status"><Check size={18}/><span>{toast}</span><button aria-label="Đóng thông báo" onClick={()=>setToast("")}><X size={16}/></button></div>}
    {product&&<ProductModal drink={product.drink} shop={product.shop} onClose={()=>setProduct(null)} onAdd={addItem}/>}
    {importer&&<ImportMenu shop={importer.shop} onClose={()=>setImporter(null)} onSave={async shop=>{await mutate({action:"saveShop",shop},"Menu đã được lưu vào thư viện.");setImporter(null);}}/>}
    {roundShop!==null&&<RoundForm shops={libraryShops} initialShopId={roundShop} activeRoundId={data.activeRoundId} onClose={()=>setRoundShop(null)} onSave={async payload=>{await mutate(payload,"Đã mở đợt đặt mới.");setRoundShop(null);goToView("menu");setAdminRound("");setAdminShopId("");}}/>}
    {editingRound&&<RoundForm shops={libraryShops} round={editingRound} orders={data.orders} activeRoundId={data.activeRoundId} onClose={()=>setEditingRound(null)} onSave={async payload=>{await mutate(payload,"Đã cập nhật giờ chốt và quán trong đợt.");setEditingRound(null);}}/>}
    {previewShop&&<Modal title={previewShop.name} subtitle={previewShop.description} onClose={()=>setPreviewShop(null)} wide>{previewShop.coverImage&&<img className="preview-shop-cover" src={"/api/images/"+previewShop.coverImage} alt={"Ảnh quán "+previewShop.name}/>}<div className="preview-menu">{[...new Set(previewShop.items.map(i=>i.category))].map(c=><section key={c}><h3>{c}</h3>{previewShop.items.filter(i=>i.category===c).map(i=><div key={i.id} className="preview-menu-item"><ItemArt item={i} small/><span>{i.name}{!i.available&&<small> · Tạm hết</small>}</span><b>{i.variants.map(v=>(i.variants.length>1?v.name+" ":"")+money(v.price)).join(" / ")}</b></div>)}</section>)}</div>{data.viewer.admin&&!previewShop.archived&&<div className="modal-foot"><button className="secondary" onClick={()=>{setImporter({shop:previewShop});setPreviewShop(null);}}><Pencil size={16}/>Chỉnh menu</button><button className="primary" onClick={()=>{setRoundShop(previewShop.id);setPreviewShop(null);}}>Mở đợt với quán này<ArrowUpRight size={17}/></button></div>}</Modal>}
    {menuImages&&<MenuGallery key={menuImages.id} shop={menuImages} admin={data.viewer.admin&&!menuImages.archived} onClose={()=>setMenuImages(null)} onSave={async(images,expectedImages)=>{const result=await mutate({action:"setMenuImages",shopId:menuImages.id,images,expectedImages},"Đã cập nhật ảnh menu.");setMenuImages(result.shops.find(s=>s.id===menuImages.id)||null);}}/>}
    {deleteTarget&&<Modal title={"Xóa quán "+deleteTarget.name+"?"} subtitle="Quán sẽ được bỏ khỏi thư viện. Lịch sử đơn và bill cũ vẫn được giữ để đối chiếu." onClose={()=>!posting&&setDeleteTarget(null)}>{deleteError&&<div className="modal-body"><p className="login-error" role="alert">{deleteError}</p></div>}<div className="modal-foot"><button className="secondary" disabled={posting} onClick={()=>setDeleteTarget(null)}>Giữ lại quán</button><button className="primary danger-bg" disabled={posting} onClick={async()=>{try{await mutate({action:"deleteShop",shopId:deleteTarget.id},"Đã xóa quán khỏi thư viện.");setDeleteTarget(null);}catch(e){setDeleteError(e instanceof Error?e.message:"Chưa xóa được quán.");}}}>{posting?"Đang xóa…":"Xóa quán"}</button></div></Modal>}
    {cancelTarget&&<Modal title="Hủy đơn này?" subtitle="Các món trong đơn sẽ được bỏ khỏi danh sách của team." onClose={()=>setCancelTarget(null)}><div className="modal-foot"><button className="secondary" onClick={()=>setCancelTarget(null)}>Giữ đơn</button><button className="primary danger-bg" disabled={posting} onClick={async()=>{try{await mutate({action:"cancelOrder",orderId:cancelTarget.id},"Đã hủy đơn.");setCancelTarget(null);}catch(e){notify(e instanceof Error?e.message:"Chưa hủy được.");}}}>Hủy đơn</button></div></Modal>}
    {exportImage&&data.viewer.admin&&<ExportOrderImage {...exportImage} onClose={()=>setExportImage(null)}/>}
    {exportText!==null&&<Modal title="Nội dung cần sao chép" subtitle="Chọn toàn bộ nội dung rồi sao chép." onClose={()=>setExportText(null)}><div className="modal-body"><textarea className="export-text" rows={16} readOnly value={exportText} onFocus={e=>e.target.select()}/></div></Modal>}
  </div>;
}
