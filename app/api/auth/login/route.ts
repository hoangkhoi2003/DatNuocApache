import { authOrigin, loginAdmin } from "../../../../lib/admin-auth";
import { response,errorResponse } from "../../../../lib/server";
import { UserError } from "../../../../lib/mutations";
export const dynamic="force-dynamic";
export async function POST(request:Request){
  try{
    authOrigin(request);
    if(!request.headers.get("content-type")?.startsWith("application/json"))throw new UserError("Dữ liệu không hợp lệ.",415);
    const raw=await request.text();
    if(raw.length>2048)throw new UserError("Dữ liệu không hợp lệ.",413);
    let data;try{data=JSON.parse(raw);}catch{throw new UserError("Dữ liệu không hợp lệ.");}
    if(!data||typeof data!=="object"||Array.isArray(data))throw new UserError("Dữ liệu không hợp lệ.");
    return response({ok:true},200,await loginAdmin(request,data.username,data.password));
  }catch(e){return errorResponse(e);}
}
