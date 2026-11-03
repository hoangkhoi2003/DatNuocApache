import type { PublicState, State } from "./model";
import { emptyPayment, recipientBills } from "./payments";
export type RequestViewer = { userId: string; signedIn: boolean; name: string };
export function publicState(state: State, viewer: RequestViewer): PublicState {
  const admin = !!state.ownerId && state.ownerId === viewer.userId;
  const active = state.orders.filter(o => o.roundId === state.activeRoundId);
  return {
    shops: state.shops, rounds: state.rounds.map(({payment, invitation, ...round}) => ({...round, ...(invitation ? {invitation:admin || invitation.active ? invitation : {...invitation,host:"",message:""}} : {})})), activeRoundId: state.activeRoundId,
    payments: state.rounds.flatMap(round => {
      const ownIds = new Set(state.orders.filter(o => o.userId === viewer.userId && o.roundId === round.id).map(o => o.id));
      if (!admin && (!ownIds.size || (!round.invitation?.active && (!round.payment || round.payment.status === "draft")))) return [];
      const all = recipientBills(round, state.orders), subtotal = all.reduce((n, r) => n + r.subtotal, 0);
      const config = round.payment || emptyPayment(subtotal);
      const {finalTotal, ...settings} = config;
      return [{...settings, roundId: round.id, ...(round.invitation?.active ? {status:"paused" as const} : {}),
        ...(!admin && (config.status !== "open" || round.invitation?.active) ? {qrImage:"",bankName:"",accountNumber:"",accountHolder:"",note:""} : {}),
        recipients: admin ? all : all.filter(r => r.orderIds.some(id => ownIds.has(id))),
        ...(admin ? {subtotal, finalTotal, people:all.length} : {}),
      }];
    }),
    orders: state.orders.filter(o => admin || o.userId === viewer.userId).map(({userId,...o}) => ({...o,userId:"",mine:userId===viewer.userId})),
    team: { people: new Set(active.map(o=>o.userId)).size, cups: active.reduce((n,o)=>n+o.items.reduce((m,i)=>m+i.quantity,0),0) },
    viewer: { signedIn: viewer.signedIn, name: viewer.name, admin },
  };
}
