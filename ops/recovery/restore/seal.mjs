// Domain-separated key from the high-entropy operator token. Never log keys.
import {hkdfSync,randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const [mode,input,output]=process.argv.slice(2);
assert(['open','seal'].includes(mode));
const token=process.env.SUPABASE_ACCESS_TOKEN;
assert(token && token.length>=32);
const key=hkdfSync('sha256',token,'octagon-hq-2759-v1','restore-archive-only',32);
const data=readFileSync(input);
const nonce=mode==='seal'?randomBytes(12):data.subarray(0,12);
const options={flag:'wx',mode:0o600};
if(mode==='seal'){
 const cipher=createCipheriv('aes-256-gcm',key,nonce);
 writeFileSync(output,Buffer.concat([nonce,cipher.update(data),cipher.final(),cipher.getAuthTag()]),options);
}else{
 const cipher=createDecipheriv('aes-256-gcm',key,nonce);
 cipher.setAuthTag(data.subarray(-16));
 const plaintext=cipher.update(data.subarray(12,-16));
 cipher.final();
 writeFileSync(output,plaintext,options);
}
