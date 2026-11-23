import { MAX_MENU_IMAGES, artFor, canAdjustSugar, sugarSettingsRevision, iceOptions, isOpen, itemKind, itemShopId, orderRevision, roundEditReason, roundRevision, roundShopIds, sugarOptions, type CartItem, type Drink, type State } from "./model";
import { paymentRecipients } from "./payments";
export class UserError extends Error { constructor(message: string, public status = 400) { super(message); } }
function str(value: unknown, max = 100, min = 1): string {
  if (typeof value !== "string" || value.trim().length < min || value.length > max) throw new UserError("Thông tin chưa hợp lệ. Vui lòng kiểm tra lại.");
  return value.trim();
}
function price(value: unknown): number {
  if (!Number.isInteger(value) || Number(value) < 0 || Number(value) > 2000000) throw new UserError("Giá phải là số nguyên từ 0 đến 2.000.000đ.");
  return Number(value);
}
function variants(value: unknown, allowEmpty = false) {
  if (!Array.isArray(value) || value.length > 20 || (!allowEmpty && !value.length)) throw new UserError("Mỗi món cần ít nhất một mức giá.");
  const items = value.map(v => ({ name: str(v.name, 60), price: price(v.price) }));
  if (new Set(items.map(v => v.name)).size !== items.length) throw new UserError("Tên size hoặc topping bị trùng.");
  return items;
}
function menuImageIds(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > MAX_MENU_IMAGES || value.some(id => typeof id !== "string" || !/^[a-f0-9-]+\.(png|jpg|webp)$/.test(id)) || new Set(value).size !== value.length) throw new UserError("Chọn tối đa " + MAX_MENU_IMAGES + " ảnh menu hợp lệ, không trùng nhau.");
  return value as string[];
}
function selectedShopIds(state: State, payload: Record<string, unknown>): string[] {
  const ids = payload.shopIds ?? [payload.shopId];
  if (!Array.isArray(ids) || !ids.length || ids.length > 50 || new Set(ids).size !== ids.length ||
    ids.some(id => typeof id !== "string" || !state.shops.some(shop => shop.id === id && !shop.archived))) {
    throw new UserError("Quán không tồn tại hoặc danh sách chưa hợp lệ. Chọn ít nhất một quán đang có trong thư viện, không trùng nhau.");
  }
  return ids as string[];
}
function roundTimes(payload: Record<string, unknown>, now: number) {
  const deadline = new Date(String(payload.deadline)), delivery = new Date(String(payload.delivery));
  if (!Number.isFinite(deadline.getTime()) || deadline.getTime() <= now || deadline.getTime() > now + 90 * 86400000) {
    throw new UserError("Giờ chốt phải ở tương lai, trong vòng 90 ngày.");
  }
  if (!Number.isFinite(delivery.getTime()) || delivery < deadline) throw new UserError("Giờ nhận cần sau giờ chốt.");
  return {deadline: deadline.toISOString(), delivery: delivery.toISOString()};
}
export function applyMutation(state: State, userId: string, payload: Record<string, unknown>, now = Date.now()): State {
  const admin = !!state.ownerId && state.ownerId === userId;
  const action = payload.action;
  const ownerActions = ["saveShop", "setSugarOptions", "setMenuImages", "setItemImage", "removeOrderItem", "deleteShop", "createRound", "updateRound", "setStatus", "toggleAvailable", "markPaid", "savePayment", "setPaymentStatus", "markRecipientPaid", "setInvitation"];
  if (ownerActions.includes(String(action)) && !admin) throw new UserError("Chỉ người quản lý được thực hiện thao tác này.", 403);
  if (action === "setInvitation") {
    const round = state.rounds.find(r => r.id === payload.roundId);
    if (!round) throw new UserError("Không tìm thấy đợt đặt.", 404);
    if (typeof payload.active !== "boolean") throw new UserError("Chọn chế độ mời nước hợp lệ.");
    if (payload.invitationVersion !== (round.invitation?.version || 0) || payload.version !== (round.payment?.version || 0)) throw new UserError("Thông tin đợt vừa được cập nhật. Bấm Làm mới rồi thử lại.", 409);
    const host = payload.active ? str(payload.host, 80) : (round.invitation?.host || "");
    const message = payload.active ? str(payload.message || "", 300, 0) : (round.invitation?.message || "");
    round.invitation = {active:payload.active, host, message, version:(round.invitation?.version || 0) + 1, updatedAt:new Date(now).toISOString()};
    // Inviting or cancelling an invitation never opens collection automatically.
    if (round.payment) {round.payment.status = "paused";round.payment.version++;}
  } else if (["savePayment", "setPaymentStatus", "reportPayment", "markRecipientPaid"].includes(String(action))) {
    const round = state.rounds.find(r => r.id === payload.roundId);
    if (!round) throw new UserError("Không tìm thấy đợt đặt.", 404);
    if (round.invitation?.active) throw new UserError("Đợt này đã có người mời nước. Thanh toán đã đóng, team không cần chuyển tiền.");
    if ((payload.invitationVersion ?? 0) !== (round.invitation?.version || 0)) throw new UserError("Chế độ mời nước vừa thay đổi. Bấm Làm mới rồi thử lại.", 409);
    if (round.status === "open") throw new UserError("Hãy chốt đợt đặt trước khi chốt bill và mở thanh toán.");
    const previous = round.payment;
    if (payload.version !== (previous?.version || 0)) throw new UserError("Bill vừa được cập nhật. Bấm Làm mới rồi thử lại.", 409);
    const orders = state.orders.filter(o => o.roundId === round.id);
    if (!orders.length) throw new UserError("Đợt này chưa có đơn để chia bill.");
    if (action === "savePayment") {
      if (previous?.status === "open") throw new UserError("Tạm đóng thanh toán trước khi sửa thông tin ngân hàng.");
      if (!Number.isSafeInteger(payload.finalTotal) || Number(payload.finalTotal) < 0 || Number(payload.finalTotal) > 1000000000) throw new UserError("Tổng bill phải là số nguyên từ 0 đến 1.000.000.000đ.");
      if (previous?.locked && payload.finalTotal !== previous.finalTotal) throw new UserError("Bill đã mở thanh toán: giữ nguyên số tiền để đối soát các giao dịch.");
      if (!previous && orders.some(o => o.paid)) throw new UserError("Có đơn đã thu theo giá cũ. Hãy đối chiếu và bỏ đánh dấu đã thu trước khi chia lại bill.");
      const qrImage = str(payload.qrImage || "", 100, 0);
      if (qrImage && !/^[a-f0-9-]+\.(png|jpg|webp)$/.test(qrImage)) throw new UserError("Ảnh QR chưa hợp lệ. Hãy tải lại ảnh.");
      if (payload.open === true && Number(payload.finalTotal) > 0 && !qrImage) throw new UserError("Tải mã QR ngân hàng trước khi mở thanh toán.");
      round.payment = {version:(previous?.version || 0) + 1, status:payload.open === true ? "open" : previous?.status || "draft", locked:payload.open === true || previous?.locked || false, finalTotal:Number(payload.finalTotal), qrImage,
        bankName:str(payload.bankName || "", 80, 0), accountNumber:str(payload.accountNumber || "", 50, 0), accountHolder:str(payload.accountHolder || "", 100, 0), note:str(payload.note || "", 300, 0)};
    } else {
      if (!previous) throw new UserError("Lưu bill cuối cùng trước khi mở thanh toán.");
      if (action === "setPaymentStatus") {
        if (payload.status !== "open" && payload.status !== "paused") throw new UserError("Trạng thái thanh toán chưa hợp lệ.");
        if (payload.status === previous.status) return state;
        if (payload.status === "open" && previous.finalTotal > 0 && !previous.qrImage) throw new UserError("Tải mã QR ngân hàng trước khi mở thanh toán.");
        previous.status = payload.status;
        if (payload.status === "open") previous.locked = true;
        previous.version++;
      } else {
        const recipient = paymentRecipients(round, orders).find(r => r.id === payload.recipientId);
        if (!recipient) throw new UserError("Không tìm thấy bill của người nhận.", 404);
        const memberOrders = orders.filter(o => recipient.orderIds.includes(o.id));
        if (action === "reportPayment") {
          if (memberOrders.some(o => o.userId !== userId)) throw new UserError("Bạn chỉ có thể báo chuyển tiền cho bill của mình.", 403);
          if (previous.status !== "open") throw new UserError("Người quản lý chưa mở hoặc đã tạm đóng thanh toán.");
          if (!recipient.amount) throw new UserError("Bill này bằng 0đ, bạn không cần chuyển tiền.");
          if (!recipient.paid) for (const order of memberOrders) order.paymentReportedAt ||= new Date(now).toISOString();
        } else {
          if (!previous.locked) throw new UserError("Mở thanh toán trước khi xác nhận đã nhận tiền.");
          if (typeof payload.paid !== "boolean") throw new UserError("Trạng thái nhận tiền chưa hợp lệ.");
          for (const order of memberOrders) order.paid = payload.paid;
        }
      }
    }
  } else if (action === "saveShop") {
    const body = payload.shop as Record<string, unknown>;
    if (!body || !Array.isArray(body.items) || !body.items.length || body.items.length > 300) throw new UserError("Menu cần từ 1 đến 300 món.");
    const old = state.shops.find(s => s.id === body.id);
    if (old?.archived) throw new UserError("Quán đã được xóa khỏi thư viện.");
    if (old && body.expectedSugarSettings !== undefined && body.expectedSugarSettings !== sugarSettingsRevision(old)) throw new UserError("Lựa chọn lượng đường vừa thay đổi. Đóng và mở lại menu trước khi lưu.", 409);
    if (body.sugarAdjustable !== undefined && typeof body.sugarAdjustable !== "boolean") throw new UserError("Chọn cài đặt lượng đường hợp lệ.");
    if (!old && state.shops.length >= 50) throw new UserError("Thư viện đã đạt 50 quán.");
    const items: Drink[] = body.items.map((raw: Record<string, unknown>) => {
      const previous = old?.items.find(i => i.id === raw.id);
      if (raw.sugarAdjustable !== undefined && typeof raw.sugarAdjustable !== "boolean") throw new UserError("Chọn cài đặt lượng đường hợp lệ.");
      if (raw.kind !== undefined && raw.kind !== "drink" && raw.kind !== "food") throw new UserError("Chọn loại món là đồ uống hoặc đồ ăn.");
      const kind = raw.kind === "food" || raw.kind === "drink" ? raw.kind : previous?.kind ?? itemKind({ name: String(raw.name), category: String(raw.category) });
      const image = raw.image === undefined ? (previous?.image || "") : str(raw.image, 100, 0);
      if (image && !/^[a-f0-9-]+\.(png|jpg|webp)$/.test(image)) throw new UserError("Ảnh món chưa hợp lệ. Hãy tải lại ảnh JPG, PNG hoặc WebP.");
      return {
      id: old?.items.some(i => i.id === raw.id) ? String(raw.id) : crypto.randomUUID(), name: str(raw.name, 120), category: str(raw.category, 60),
      description: str(raw.description || "", 300, 0), variants: variants(raw.variants), toppings: variants(raw.toppings || [], true),
      available: raw.available !== false, kind, image, sugarAdjustable: raw.sugarAdjustable as boolean | undefined ?? previous?.sugarAdjustable, art: kind === "food" ? "food" : artFor(String(raw.name) + " " + String(raw.category)),
    }; });
    const images = menuImageIds(body.images ?? old?.images ?? []);
    const coverImage = body.coverImage === undefined ? (old?.coverImage || "") : str(body.coverImage, 100, 0);
    if (coverImage && !/^[a-f0-9-]+\.(png|jpg|webp)$/.test(coverImage)) throw new UserError("Ảnh quán không hợp lệ. Hãy tải lại ảnh JPG, PNG hoặc WebP.");
    const toppingMenu = variants(body.toppingMenu ?? old?.toppingMenu ?? [], true);
    const shop = { id: old?.id || crypto.randomUUID(), name: str(body.name, 80), description: str(body.description || "", 200, 0), items, images, coverImage, toppingMenu, sugarAdjustable: body.sugarAdjustable as boolean | undefined ?? old?.sugarAdjustable, updatedAt: new Date(now).toISOString(), sample: old?.sample || false };
    if (old) state.shops[state.shops.indexOf(old)] = shop; else state.shops.push(shop);

  } else if (action === "setSugarOptions") {
    const shop = state.shops.find(s => s.id === payload.shopId && !s.archived);
    if (!shop) throw new UserError("Không tìm thấy quán.", 404);
    if (typeof payload.sugarAdjustable !== "boolean") throw new UserError("Chọn cài đặt lượng đường hợp lệ.");
    if (payload.expectedSettings !== sugarSettingsRevision(shop)) throw new UserError("Menu vừa thay đổi. Bấm Làm mới rồi thử lại.", 409);
    if (payload.drinkId !== undefined) {
      const item = shop.items.find(item => item.id === payload.drinkId && itemKind(item) === "drink");
      if (!item) throw new UserError("Không tìm thấy đồ uống.", 404);
      item.sugarAdjustable = payload.sugarAdjustable;
    } else {
      shop.sugarAdjustable = payload.sugarAdjustable;
      for (const item of shop.items) delete item.sugarAdjustable;
    }
    shop.updatedAt = new Date(now).toISOString();
  } else if (action === "setItemImage") {
    const shop = state.shops.find(s => s.id === payload.shopId && !s.archived);
    const item = shop?.items.find(i => i.id === payload.drinkId);
    if (!shop || !item) throw new UserError("Không tìm thấy món trong menu.", 404);
    const image = str(payload.image, 100, 0);
    if (image && !/^[a-f0-9-]+\.(png|jpg|webp)$/.test(image)) throw new UserError("Ảnh món chưa hợp lệ. Hãy tải lại ảnh.");
    if (payload.expectedImage !== (item.image || "")) throw new UserError("Ảnh món vừa thay đổi. Bấm Làm mới rồi chọn lại ảnh.", 409);
    item.image = image; shop.updatedAt = new Date(now).toISOString();
  } else if (action === "removeOrderItem") {
    const order = state.orders.find(o => o.id === payload.orderId);
    const round = state.rounds.find(r => r.id === order?.roundId && r.id === payload.roundId);
    if (!order || !round) throw new UserError("Đơn không còn tồn tại. Bấm Làm mới để xem lại.", 409);
    if (payload.expectedOrder !== orderRevision(order) || payload.version !== (round.payment?.version || 0) || payload.invitationVersion !== (round.invitation?.version || 0)) throw new UserError("Đơn hoặc bill vừa thay đổi. Bấm Làm mới rồi kiểm tra lại trước khi xóa.", 409);
    if (round.status === "ordered" || round.status === "arrived") throw new UserError("Đợt đã gửi quán hoặc đã nhận món, không thể xóa món khỏi đơn này.");
    const roundOrders = state.orders.filter(o => o.roundId === round.id);
    if (round.payment?.locked || round.payment?.status === "open" || roundOrders.some(o => o.paid || o.paymentReportedAt)) throw new UserError("Đợt đã mở thanh toán hoặc có thông tin chuyển tiền. Giữ nguyên đơn để đối soát.");
    const item = order.items.find(i => i.key === payload.itemKey);
    if (!item) throw new UserError("Món này không còn trong đơn. Bấm Làm mới để xem lại.", 409);
    if (!Number.isInteger(payload.quantity) || Number(payload.quantity) < 1 || Number(payload.quantity) > item.quantity) throw new UserError("Số lượng xóa phải từ 1 đến số lượng món trong đơn.");
    const removedTotal = item.price * Number(payload.quantity);
    order.items = order.items.map(i => i.key === item.key ? {...i, quantity:i.quantity - Number(payload.quantity)} : i).filter(i => i.quantity > 0);
    order.total = order.items.reduce((n, i) => n + i.price * i.quantity, 0);
    order.updatedAt = new Date(now).toISOString();
    if (!order.items.length) state.orders = state.orders.filter(o => o.id !== order.id);
    if (round.payment) {
      // Retain the discount/fee amount on an uncollected bill; totals and shares
      // are recalculated from the remaining orders. Never alter collected bills.
      round.payment.finalTotal = state.orders.some(o => o.roundId === round.id) ? Math.max(0, round.payment.finalTotal - removedTotal) : 0;
      round.payment.status = "draft"; round.payment.version++;
    }
  } else if (action === "setMenuImages") {
    const shop = state.shops.find(s => s.id === payload.shopId && !s.archived);
    if (!shop) throw new UserError("Không tìm thấy quán.", 404);
    const images = menuImageIds(payload.images), expected = menuImageIds(payload.expectedImages);
    if (JSON.stringify(expected) !== JSON.stringify(shop.images)) throw new UserError("Ảnh menu vừa được cập nhật. Đóng và mở lại bộ ảnh trước khi lưu.", 409);
    shop.images = [...images]; shop.updatedAt = new Date(now).toISOString();
  } else if (action === "deleteShop") {
    const shop = state.shops.find(s => s.id === payload.shopId);
    if (!shop) throw new UserError("Không tìm thấy quán.",404);
    if (shop.archived) return state;
    const active = state.rounds.find(r => r.id === state.activeRoundId && roundShopIds(r).includes(shop.id));
    if (active && active.status !== "arrived") throw new UserError("Quán đang dùng cho đợt hiện tại. Hãy hoàn tất đợt hoặc chuyển sang quán khác trước khi xóa.");
    shop.archived = true;
    shop.updatedAt = new Date(now).toISOString();
    if (active) state.activeRoundId = "";
  } else if (action === "createRound") {
    const shopIds = selectedShopIds(state, payload);
    const times = roundTimes(payload, now);
    const title = str(payload.title, 120);
    const old = state.rounds.find(r => r.id === state.activeRoundId);
    if (old && isOpen(old, now) && state.orders.some(o => o.roundId === old.id)) throw new UserError("Hãy chốt đợt hiện tại trước khi mở đợt mới.");
    if (old && old.status === "open") old.status = "closed";
    if (state.rounds.length >= 300) throw new UserError("Đã đạt giới hạn 300 đợt.");
    const round = { id: crypto.randomUUID(), shopId: shopIds[0], shopIds, title, ...times, status: "open" as const, createdAt: new Date(now).toISOString() };
    state.rounds.push(round); state.activeRoundId = round.id;
  } else if (action === "updateRound") {
    const round = state.rounds.find(r => r.id === payload.roundId);
    if (!round) throw new UserError("Không tìm thấy đợt đặt.", 404);
    if (payload.expectedRound !== roundRevision(round)) throw new UserError("Đợt vừa được cập nhật. Đóng và mở lại phần sửa đợt.", 409);
    const reason = roundEditReason(round, state.orders);
    if (reason) throw new UserError(reason);
    const shopIds = selectedShopIds(state, payload);
    const times = roundTimes(payload, now);
    const title = str(payload.title, 120);
    if (payload.reopen !== undefined && typeof payload.reopen !== "boolean") throw new UserError("Trạng thái mở lại chưa hợp lệ.");
    if (payload.reopen && round.id !== state.activeRoundId) throw new UserError("Chỉ có thể mở lại đợt hiện tại.");
    const removedWithOrders = state.orders.some(order => order.roundId === round.id &&
      order.items.some(item => !shopIds.includes(itemShopId(item, round))));
    if (removedWithOrders) throw new UserError("Quán đã có món được đặt trong đợt, không thể bỏ quán này.");
    // Keep the legacy fallback stable even if the displayed shops are reordered.
    round.shopId = shopIds.includes(round.shopId) ? round.shopId : shopIds[0];
    round.shopIds = shopIds; round.title = title;
    round.deadline = times.deadline; round.delivery = times.delivery;
    if (payload.reopen) round.status = "open";
  } else if (action === "setStatus") {
    const round = state.rounds.find(r => r.id === payload.roundId);
    if (!round) throw new UserError("Không tìm thấy đợt đặt.");
    if (!["closed", "ordered", "arrived"].includes(String(payload.status))) throw new UserError("Trạng thái không hợp lệ.");
    const next: Record<string, string[]> = { open: ["closed"], closed: ["ordered"], ordered: ["arrived"], arrived: [] };
    if (!next[round.status].includes(String(payload.status))) throw new UserError("Đợt đặt đã chuyển sang trạng thái khác. Hãy tải lại.");
    round.status = payload.status as "closed" | "ordered" | "arrived";
  } else if (action === "toggleAvailable") {
    const shop = state.shops.find(s => s.id === payload.shopId);
    const item = !shop?.archived ? shop?.items.find(i => i.id === payload.drinkId) : undefined;
    if (!item) throw new UserError("Không tìm thấy món.");
    item.available = payload.available === true;
  } else if (action === "placeOrder") {
    const id = str(payload.id, 80);
    const existing = state.orders.find(o => o.id === id);
    if (existing) { if (existing.userId !== userId) throw new UserError("Mã đơn đã tồn tại.", 409); return state; }
    const round = state.rounds.find(r => r.id === payload.roundId);
    if (!isOpen(round, now) || round!.id !== state.activeRoundId) throw new UserError("Đợt này đã chốt. Bạn không thể đặt hoặc sửa món.");
    const edit = payload.editId ? state.orders.find(o => o.id === payload.editId && o.userId === userId && o.roundId === round!.id) : undefined;
    if (payload.editId && !edit) throw new UserError("Bạn chỉ có thể sửa đơn của mình.", 403);
    if (edit?.paid) throw new UserError("Đơn đã đánh dấu thanh toán. Nhờ người quản lý bỏ đánh dấu trước khi sửa.");
    if (!Array.isArray(payload.items) || !payload.items.length || payload.items.length > 30) throw new UserError("Mỗi đơn cần từ 1 đến 30 dòng món.");
    const items: CartItem[] = payload.items.map(raw => {
      if (!raw || typeof raw !== "object") throw new UserError("Món trong giỏ chưa hợp lệ.");
      const shopId = raw.shopId ?? round!.shopId;
      if (!roundShopIds(round).includes(shopId)) throw new UserError("Quán này không được mở trong đợt. Hãy chọn lại món.");
      const shop = state.shops.find(s => s.id === shopId && !s.archived);
      if (!shop) throw new UserError("Quán không còn nhận món trong đợt này.");
      const item = shop.items.find(i => i.id === raw.drinkId);
      if (!item || !item.available) throw new UserError("Một món trong giỏ đã hết. Vui lòng kiểm tra lại.");
      const variant = item.variants.find(v => v.name === raw.size);
      const kind = itemKind(item);
      const adjustable = canAdjustSugar(item, shop);
      if (!variant || (kind === "drink" && !iceOptions.includes(raw.ice)) || (adjustable && !sugarOptions.includes(raw.sugar))) throw new UserError("Tùy chọn món đã thay đổi. Hãy chọn lại món.");
      // Accept old default carts, but ask the buyer to review a custom choice
      // when the shop has stopped offering sugar adjustments.
      if (kind === "drink" && !adjustable && raw.sugar && raw.sugar !== "Bình thường") throw new UserError(item.name + " có độ ngọt cố định. Xóa món khỏi giỏ và chọn lại nhé.");
      if (!Number.isInteger(raw.quantity) || raw.quantity < 1 || raw.quantity > 20) throw new UserError("Số lượng phải từ 1 đến 20 mỗi dòng.");
      if (!Array.isArray(raw.toppings) || raw.toppings.length > 20 || new Set(raw.toppings).size !== raw.toppings.length) throw new UserError("Topping không hợp lệ.");
      const toppings = raw.toppings.map((t: unknown) => {
        const v = item.toppings.find(topping => topping.name === t);
        if (!v) throw new UserError("Topping đã thay đổi. Hãy chọn lại.");
        return v;
      });
      return { key: crypto.randomUUID(), drinkId: item.id, shopId: shop.id, shopName: shop.name, name: item.name, size: variant.name, price: variant.price + toppings.reduce((n: number, t: {price: number}) => n + t.price, 0), sugar: adjustable ? raw.sugar : "", ice: kind === "drink" ? raw.ice : "", toppings: toppings.map((t: {name: string}) => t.name).sort(), note: str(raw.note || "", 200, 0), quantity: raw.quantity, art: item.art, kind, image: item.image || "" };
    });
    if (state.orders.length >= 5000) throw new UserError("Đã đạt giới hạn lưu trữ đơn.");
    const order = { id, userId, roundId: round!.id, name: str(payload.name, 60, 2), items, total: items.reduce((n, i) => n + i.price * i.quantity, 0), createdAt: edit?.createdAt || new Date(now).toISOString(), updatedAt: new Date(now).toISOString(), paid: false };
    if (edit) state.orders[state.orders.indexOf(edit)] = order; else state.orders.push(order);
  } else if (action === "cancelOrder") {
    const order = state.orders.find(o => o.id === payload.orderId && o.userId === userId);
    if (!order) throw new UserError("Không tìm thấy đơn của bạn.", 403);
    if (order.paid) throw new UserError("Đơn đã thanh toán. Nhờ người quản lý bỏ đánh dấu trước khi hủy.");
    if (!isOpen(state.rounds.find(r => r.id === order.roundId), now)) throw new UserError("Đơn đã chốt, không thể hủy.");
    state.orders = state.orders.filter(o => o.id !== order.id);
  } else if (action === "markPaid") {
    const order = state.orders.find(o => o.id === payload.orderId);
    if (!order) throw new UserError("Không tìm thấy đơn.");
    if (state.rounds.find(r => r.id === order.roundId)?.invitation?.active) throw new UserError("Đợt này đã có người mời nước. Giữ lại thông tin đã thu để đối chiếu.");
    if (state.rounds.find(r => r.id === order.roundId)?.payment) throw new UserError("Xác nhận nhận tiền theo người ở phần Bill & thanh toán.");
    order.paid = payload.paid === true;
  } else throw new UserError("Thao tác không hợp lệ.");
  return state;
}
