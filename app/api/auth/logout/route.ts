import { authOrigin,logoutAdmin } from "../../../../lib/admin-auth";
import { response,errorResponse } from "../../../../lib/server";
export const dynamic="force-dynamic";
export async function POST(request:Request){
  try{authOrigin(request);return response({ok:true},200,await logoutAdmin(request));}
  catch(e){return errorResponse(e);}
}
