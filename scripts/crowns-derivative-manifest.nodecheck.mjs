import assert from "node:assert/strict";
import test from "node:test";
import {derivativePath,checkDerivativePair} from "./crowns-derivative-manifest.mjs";
const src="cards/2/back-6829b897-8ec5-4a6e-9e82-dc84769e2477.png";
const hash="a".repeat(64);
const rows=[
 {preset:"thumb",sourceSha256:hash,path:derivativePath(src,"thumb"),mime:"image/webp",bytes:64692,width:352,height:480,sha256:"b".repeat(64)},
 {preset:"viewer",sourceSha256:hash,path:derivativePath(src,"viewer"),mime:"image/webp",bytes:246240,width:880,height:1200,sha256:"c".repeat(64)}
];
test("requires two bounded, versioned WebP derivatives tied to the precise source and content hash",()=>{
 const yes=checkDerivativePair(src,hash,rows);
 assert.deepEqual(yes,{thumb:"derived/v1-"+src.replaceAll("/", "_")+"-thumb.webp",viewer:"derived/v1-"+src.replaceAll("/", "_")+"-viewer.webp"});
 for(const changes of [{bytes:75001},{width:481},{bytes:0},{height:0},{path:src},{path:yes.viewer},{path:yes.thumb+"?token=hello"},{mime:"image/png"},{sourceSha256:"d".repeat(64)},{sha256:hash},{sha256:rows[1].sha256},{preset:"constructor"}])
   assert.equal(checkDerivativePair(src,hash,[{...rows[0],...changes},rows[1]]),null);
 assert.equal(checkDerivativePair(src,hash,[rows[0]]),null);
 assert.equal(checkDerivativePair(src,hash,[rows[0],rows[0]]),null);
 for(const bad of ["https://example.com/"+src,"../"+src,src.replace("/2/","/2%2f/"),src+"\n",src.replace(".png",".svg")]) assert.equal(derivativePath(bad,"thumb"),null);
});
