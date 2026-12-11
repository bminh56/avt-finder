const $ = id => document.getElementById(id);
const API_BASE = (window.AVATAR_FINDER_CONFIG && window.AVATAR_FINDER_CONFIG.apiBase || "").replace(/\/$/, "");
const state = { platform: "facebook", current: null };
const cfg = {
 facebook:{label:"LINK PROFILE FACEBOOK",placeholder:"https://www.facebook.com/username",hint:"Dán đường dẫn trang cá nhân Facebook công khai.",symbol:"↗"},
 tiktok:{label:"LINK PROFILE TIKTOK",placeholder:"https://www.tiktok.com/@username",hint:"Dán đường dẫn profile TikTok công khai.",symbol:"↗"},
};
document.querySelectorAll(".platform").forEach(b=>b.addEventListener("click",()=>selectPlatform(b.dataset.platform)));
function selectPlatform(p){state.platform=p;document.querySelectorAll(".platform").forEach(b=>{let a=b.dataset.platform===p;b.classList.toggle("active",a);b.setAttribute("aria-selected",String(a))});$("input-label").textContent=cfg[p].label;$("lookup-input").placeholder=cfg[p].placeholder;$("lookup-input").value="";$("hint").textContent=cfg[p].hint;$("input-symbol").textContent=cfg[p].symbol;resetResult()}
$("clear-btn").onclick=()=>{$("lookup-input").value="";$("lookup-input").focus()};
$("lookup-form").addEventListener("submit",async e=>{e.preventDefault();await lookup(state.platform,$("lookup-input").value.trim(),true)});
async function lookup(platform,value,showMain){
 if(!value)return null;
 if(showMain){loading(true);hide("error-box");hide("profile-result");hide("empty-state");$("status").textContent="SEARCHING"}
 try{
  const endpoint="/api/lookup/profile";
  const payload={platform,url:value,size:$("size-select").value};
  const response=await fetch(API_BASE+endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
  const data=await response.json();if(!response.ok||!data.ok)throw new Error(data.error||"Đã xảy ra lỗi.");
  if(showMain){renderResult(data.result);if($("remember-check").checked)saveHistory(data.result,value)}
  return data.result;
 }catch(err){
  if(showMain){$("error-message").textContent=err.message;show("error-box");$("status").textContent="NOT FOUND"}
  throw err;
 }finally{if(showMain)loading(false)}
}
function renderResult(r){state.current=r;$("avatar-img").src=r.avatar;$("avatar-img").onerror=()=>{$("avatar-img").onerror=null;$("error-message").textContent="Avatar được tìm thấy nhưng máy chủ ảnh không cho tải ảnh.";hide("profile-result");show("error-box");$("status").textContent="IMAGE ERROR"};$("profile-name").textContent=r.username||"Không rõ tên";$("profile-handle").textContent=r.handle?"@"+r.handle:"";$("source-tag").textContent=r.source||"Profile metadata";$("download-btn").href=r.avatar;$("copy-btn").onclick=async()=>{try{await navigator.clipboard.writeText(r.avatar);$("copy-btn").textContent="✓ Đã sao chép";setTimeout(()=>$("copy-btn").textContent="▣ Sao chép URL",1500)}catch{$("copy-btn").textContent="Không thể sao chép"}};$("open-btn").onclick=()=>window.open(r.avatar,"_blank","noopener,noreferrer");hide("empty-state");hide("error-box");show("profile-result");$("status").textContent="SUCCESS"}
function loading(v){$("submit-btn").disabled=v;$("submit-text").textContent=v?"ĐANG TRA CỨU...":"TÌM AVATAR"}
function show(id){$(id).classList.remove("hidden")}function hide(id){$(id).classList.add("hidden")}
function resetResult(){hide("profile-result");hide("error-box");show("empty-state");$("status").textContent="WAITING"}
const HISTORY_KEY="avatar-finder-v2-history";
function getHistory(){try{return JSON.parse(localStorage.getItem(HISTORY_KEY)||"[]")}catch{return []}}
function saveHistory(r,input){let h=getHistory().filter(x=>x.avatar!==r.avatar);h.unshift({platform:r.platform,username:r.username,handle:r.handle||"",avatar:r.avatar,input,source:r.source,at:Date.now()});localStorage.setItem(HISTORY_KEY,JSON.stringify(h.slice(0,20)));renderHistory()}
function renderHistory(){const list=$("history-list"),h=getHistory();list.innerHTML="";if(!h.length){list.innerHTML='<p class="history-empty">Chưa có lịch sử tra cứu trên thiết bị này.</p>';return}h.forEach((x,i)=>{const item=document.createElement("div");item.className="history-item";const img=document.createElement("img");img.src=x.avatar;img.alt="";const info=document.createElement("div");const b=document.createElement("b");b.textContent=x.username||x.input;const sm=document.createElement("small");sm.textContent=x.platform+" · "+new Date(x.at).toLocaleString();info.append(b,sm);const open=document.createElement("button");open.textContent="Xem";open.onclick=()=>{renderResult(x);window.scrollTo({top:$("result-panel").offsetTop,behavior:"smooth"})};const del=document.createElement("button");del.className="delete";del.textContent="×";del.title="Xóa mục";del.onclick=()=>{let a=getHistory();a.splice(i,1);localStorage.setItem(HISTORY_KEY,JSON.stringify(a));renderHistory()};item.append(img,info,open,del);list.append(item)})}
$("clear-history").onclick=()=>{if(confirm("Xóa toàn bộ lịch sử trên trình duyệt này?")){localStorage.removeItem(HISTORY_KEY);renderHistory()}};
$("batch-toggle").onclick=()=>{$("batch-area").classList.toggle("hidden")};
$("batch-run").onclick=async()=>{const lines=$("batch-input").value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean).slice(0,10);if(!lines.length)return;const p=state.platform;const results=$("batch-results");results.innerHTML="";show("batch-results");for(const value of lines){const row=document.createElement("div");row.className="batch-row";const label=document.createElement("div");const b=document.createElement("b");b.textContent=value;const sm=document.createElement("small");sm.textContent="Đang xử lý...";label.append(b,sm);row.append(label);results.append(row);try{const r=await lookup(p,value,false);sm.textContent="Thành công · "+(r.username||"Avatar found");if($("remember-check").checked)saveHistory(r,value);const img=document.createElement("img");img.src=r.avatar;row.prepend(img);const a=document.createElement("a");a.href=r.avatar;a.target="_blank";a.rel="noopener";a.textContent="Mở ảnh";row.append(a)}catch(err){sm.textContent="Lỗi · "+err.message}}};
renderHistory();
