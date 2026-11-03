import { env } from "cloudflare:workers";
import { seedState, type State } from "./model";
import { UserError } from "./mutations";
export function database() {
  if(!env.DB)throw new UserError("Kho dữ liệu chưa sẵn sàng. Vui lòng thử lại sau.",503);
  return env.DB;
}
export async function readRow(){return database().prepare("SELECT revision, value FROM club_state WHERE id = ?").bind("main").first<{revision:number;value:string}>();}
export async function ensureState(){
  let row=await readRow();
  if(!row){
    await database().prepare("INSERT OR IGNORE INTO club_state (id, revision, value) VALUES (?, ?, ?)").bind("main",0,JSON.stringify(seedState("single-admin"))).run();
    row=await readRow();
  }
  if(!row)throw new UserError("Không thể khởi tạo thư viện.",503);
  const state:State=JSON.parse(row.value);
  if(!state.ownerId){
    state.ownerId="single-admin";
    await database().prepare("UPDATE club_state SET value = ?, revision = revision + 1 WHERE id = ? AND revision = ?").bind(JSON.stringify(state),"main",row.revision).run();
    row=(await readRow())!;
  }
  return row;
}
