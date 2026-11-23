import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
const out = ".sites-runtime/tests";
mkdirSync(out,{recursive:true});
writeFileSync(out+"/package.json",JSON.stringify({type:"commonjs"}));
const compile=spawnSync(process.execPath,["node_modules/typescript/bin/tsc","lib/model.ts","lib/payments.ts","lib/bill-png.ts","lib/menu-parser.ts","lib/menu-ocr.ts","lib/menu-txt.ts","lib/mutations.ts","lib/privacy.ts","lib/auth-crypto.ts","--outDir",out,"--module","commonjs","--target","es2022","--skipLibCheck","--esModuleInterop","--types","node"],{stdio:"inherit"});
if(compile.status!==0)process.exit(compile.status||1);
const result=spawnSync(process.execPath,["--test","tests/domain.cjs","tests/menu-import.cjs","tests/menu-txt.cjs","tests/order-export.cjs","tests/payments.cjs","tests/food-menu.cjs","tests/admin-actions.cjs","tests/multi-shop.cjs","tests/sugar-qr.cjs"],{stdio:"inherit"});
process.exit(result.status||0);
