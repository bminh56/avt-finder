const ALLOWED = {
  facebook: new Set(["facebook.com", "www.facebook.com", "m.facebook.com", "web.facebook.com"]),
  tiktok: new Set(["tiktok.com", "www.tiktok.com", "m.tiktok.com"])
};
const corsHeaders = origin => ({
  "Access-Control-Allow-Origin": origin || "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Vary": "Origin"
});
function reply(data,status,origin){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...corsHeaders(origin)}})}
function validOrigin(request,env){
 const origin=request.headers.get("Origin");
 if(!origin)return null;
 const allowed=(env.ALLOWED_ORIGINS||"").split(",").map(x=>x.trim()).filter(Boolean);
 if(allowed.includes("*"))return origin;
 if(allowed.includes(origin))return origin;
 return false;
}
function decode(s){return s.replace(/&amp;/gi,"&").replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/&#x([0-9a-f]+);/gi,(_,h)=>String.fromCodePoint(parseInt(h,16))).replace(/&#([0-9]+);/g,(_,n)=>String.fromCodePoint(Number(n)))}
function getMeta(html,key){
 const esc=key.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
 const patterns=[
  new RegExp(`<meta\\b(?=[^>]*(?:property|name)\\s*=\\s*["']${esc}["'])(?=[^>]*content\\s*=\\s*["']([^"']+)["'])[^>]*>`,"i"),
  new RegExp(`<meta\\b(?=[^>]*content\\s*=\\s*["']([^"']+)["'])(?=[^>]*(?:property|name)\\s*=\\s*["']${esc}["'])[^>]*>`,"i")
 ];
 for(const re of patterns){const m=html.match(re);if(m)return decode(m[1])}
 return null;
}
function findJsonAvatar(html){
 const patterns=[
  /"avatarLarger"\s*:\s*\{\s*"uri"\s*:\s*"([^"]+)"/i,
  /"avatarMedium"\s*:\s*\{\s*"uri"\s*:\s*"([^"]+)"/i,
  /"avatarThumb"\s*:\s*\{\s*"uri"\s*:\s*"([^"]+)"/i,
  /"profile_pic_url"\s*:\s*"([^"]+)"/i,
  /"profilePic(?:_url|Url)?"\s*:\s*"([^"]+)"/i
 ];
 for(const re of patterns){const m=html.match(re);if(m)return decode(m[1].replace(/\\u002F/g,"/").replace(/\\\//g,"/"))}
 return null;
}
function validateProfile(raw,platform){
 if(typeof raw!=="string"||raw.length>2048)return null;
 try{const u=new URL(raw.trim());if(u.protocol!=="https:"||!ALLOWED[platform].has(u.hostname.toLowerCase())||u.username||u.password)return null;return u}catch{return null}
}
async function getHtml(url,platform){
 let current=url;
 for(let i=0;i<4;i++){
  const response=await fetch(current,{redirect:"manual",signal:AbortSignal.timeout(12000),headers:{"User-Agent":"Mozilla/5.0 (compatible; AvatarFinder/2.0)","Accept":"text/html,application/xhtml+xml"}});
  if([301,302,303,307,308].includes(response.status)){
   const loc=response.headers.get("Location");if(!loc)throw new Error("Redirect không hợp lệ.");
   const next=new URL(loc,current);if(next.protocol!=="https:"||!ALLOWED[platform].has(next.hostname.toLowerCase()))throw new Error("Profile chuyển hướng sang domain không được hỗ trợ.");current=next;continue;
  }
  if(!response.ok)throw new Error(`Không tải được profile (HTTP ${response.status}).`);
  if(!(response.headers.get("content-type")||"").includes("text/html"))throw new Error("URL không trả về HTML.");
  const html=await response.text();if(html.length>4_000_000)throw new Error("HTML profile vượt giới hạn xử lý.");
  return html;
 }
 throw new Error("Profile chuyển hướng quá nhiều lần.");
}
function sized(url,size){
 try{const u=new URL(url);if(u.hostname==="cdn.discordapp.com"){u.searchParams.set("size",String(size));return u.href}return url}catch{return url}
}
async function profileLookup(body){
 const platform=body.platform;if(!["facebook","tiktok"].includes(platform))throw new Error("Nền tảng không hợp lệ.");
 const url=validateProfile(body.url,platform);if(!url)throw new Error(`Hãy nhập link HTTPS hợp lệ từ ${platform}.`);
 const html=await getHtml(url,platform);
 const avatar=getMeta(html,"og:image:secure_url")||getMeta(html,"og:image")||getMeta(html,"twitter:image")||findJsonAvatar(html);
 if(!avatar)throw new Error("Không tìm thấy avatar trong HTML/metadata. Profile có thể riêng tư, yêu cầu đăng nhập hoặc nền tảng chặn truy cập tự động.");
 let image;try{image=new URL(avatar)}catch{throw new Error("URL avatar trong profile không hợp lệ.")}
 if(!["https:","http:"].includes(image.protocol))throw new Error("Giao thức ảnh không hợp lệ.");
 return {platform,username:getMeta(html,"og:title")||getMeta(html,"twitter:title")||"Không đọc được tên tài khoản",avatar:image.href,source:"HTML metadata / profile JSON"};
}
export default {
 async fetch(request,env){
  const origin=validOrigin(request,env);
  if(origin===false)return reply({ok:false,error:"Origin không được phép."},403,null);
  const cors=corsHeaders(origin);
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
  const url=new URL(request.url);
  if(url.pathname==="/api/health"&&request.method==="GET")return reply({ok:true,service:"Avatar Finder API",version:"2.0.0"},200,origin);
  if(request.method!=="POST"||url.pathname!=="/api/lookup/profile")return reply({ok:false,error:"API endpoint không tồn tại."},404,origin);
  try{
   const body=await request.json();const size=[256,512,1024].includes(Number(body.size))?Number(body.size):1024;
   const result=await profileLookup(body);
   result.avatar=sized(result.avatar,size);
   return reply({ok:true,result},200,origin);
  }catch(err){return reply({ok:false,error:err.name==="TimeoutError"?"Request timeout.":err.message||"Lookup failed."},422,origin)}
 }
};
