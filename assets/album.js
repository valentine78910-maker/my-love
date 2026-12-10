"use strict";
const storageOrigin="https://vospominaniya-dlya-dvoih-a7m2.netlify.app";
let sessionToken="";
const el=id=>document.getElementById(id);
let items=[], current=0, unlocked=false, sending=false, loading=false, previewUrl;
const cards=new Map();
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function api(path,options={}) {
  const headers=new Headers(options.headers);
  if(sessionToken) headers.set("Authorization","Bearer "+sessionToken);
  const res=await fetch(storageOrigin+path,{cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",...options,headers});
  const body=await res.json();
  if(!res.ok){
    if(res.status===401 && path!=="/api/login"){
      sessionToken=""; unlocked=false; el("gate").hidden=false; el("inside").hidden=true;
      el("viewer").close(); el("composer").close();
      el("message").textContent="Введи пароль альбома.";
    }
    const error=new Error(body.error||"Не удалось связаться с альбомом.");
    error.status=res.status;
    throw error;
  }
  return body;
}
const jsonPost=(path,data,headers={})=>api(path,{method:"POST",headers:{"Content-Type":"application/json",...headers},body:JSON.stringify(data)});
function isVideo(item){return item.type.startsWith("video/");}
function makeMedia(type,url,title,controls=false) {
  const video=type.startsWith("video/");
  const media=document.createElement(video?"video":"img");
  if(video){
    media.playsInline=true; media.controls=controls; media.preload="metadata";
    media.muted=!controls;
  } else { media.alt=title; media.decoding="async"; if(!controls)media.loading="lazy"; }
  media.src=url;
  return media;
}
function titleOf(post){return post.title || (isVideo(post)?"Видео":"Фотография");}
function card(post){
  const button=document.createElement("button");
  button.className="print";button.type="button";button.setAttribute("aria-haspopup","dialog");
  const thumb=document.createElement("span");thumb.className="thumb";
  thumb.append(makeMedia(post.type,post.mediaUrl+(isVideo(post)?"#t=0.1":""),titleOf(post)));
  if(isVideo(post)){const play=document.createElement("span");play.className="play";play.textContent="▶ Видео";thumb.append(play);}
  const title=document.createElement("span");title.className="caption";title.textContent=titleOf(post);
  button.append(thumb,title);
  button.addEventListener("click",()=>{show(items.findIndex(p=>p.id===post.id));el("viewer").showModal();});
  return button;
}
function render(fresh){
  const active=items[current]?.id;
  items=fresh;
  const ids=new Set(fresh.map(p=>p.id));
  for(const [id,node] of cards)if(!ids.has(id)){node.remove();cards.delete(id);}
  const grid=el("gallery");
  fresh.forEach((post,i)=>{
    if(!cards.has(post.id))cards.set(post.id,card(post));
    const node=cards.get(post.id);
    if(grid.children[i]!==node)grid.insertBefore(node,grid.children[i]||null);
  });
  el("empty").hidden=fresh.length>0;
  if(el("viewer").open){
    const idx=items.findIndex(p=>p.id===active);
    if(idx===-1)el("viewer").close();
    else { current=idx;el("position").textContent=(idx+1)+" из "+items.length; }
  }
}
async function refresh(){
  if(!unlocked||loading||document.hidden)return;
  loading=true;
  try{
    const fresh=[];let cursor="";
    do {const page=await api("/api/posts"+(cursor?"?cursor="+encodeURIComponent(cursor):""));
      fresh.push(...page.items);cursor=page.cursor;
    } while(cursor);
    render(fresh);
  }catch(e){if(unlocked)el("message").textContent=e.message;}
  finally{loading=false;}
}
el("gate").addEventListener("submit",async e=>{
  e.preventDefault();const button=e.currentTarget.querySelector("button");
  button.disabled=true;
  try{
    const auth=await jsonPost("/api/login",{pin:el("access").value});
    if(!auth.token) throw new Error("Сеанс не открылся. Попробуй ещё раз.");
    sessionToken=auth.token;
    unlocked=true;el("access").value="";el("message").textContent="";
    el("gate").hidden=true;el("inside").hidden=false;await refresh();
  }catch(err){el("message").textContent=err.message;el("access").select();}
  finally{button.disabled=false;}
});
function show(index){
  if(!items.length)return;
  current=(index+items.length)%items.length;
  const p=items[current];
  el("screen").replaceChildren(makeMedia(p.type,p.mediaUrl,titleOf(p),true));
  el("picture-title").textContent=titleOf(p);el("position").textContent=(current+1)+" из "+items.length;
}
el("viewer").addEventListener("close",()=>el("screen").replaceChildren());
el("close").onclick=()=>el("viewer").close();
el("prev").onclick=()=>show(current-1);
el("next").onclick=()=>show(current+1);
el("viewer").addEventListener("keydown",e=>{if(e.target.tagName==="VIDEO")return;
  if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();show(current+(e.key==="ArrowLeft"?-1:1));}
});
el("remove").onclick=async()=>{
  const p=items[current];
  if(!p||!confirm("Удалить эту карточку из общего альбома?"))return;
  try{await api("/media/"+p.id,{method:"DELETE"});el("viewer").close();render(items.filter(x=>x.id!==p.id));}
  catch(e){el("viewer").close();el("message").textContent=e.message;}
};
el("add").onclick=()=>{el("progress").textContent="";el("composer").showModal();};
el("cancel").onclick=()=>el("composer").close();
el("composer").addEventListener("cancel",e=>{if(sending)e.preventDefault();});
function clearPreview(){
  el("preview").replaceChildren();el("preview").hidden=true;
  if(previewUrl)URL.revokeObjectURL(previewUrl);
  previewUrl=null;
}
el("composer").addEventListener("close",()=>{if(!sending){clearPreview();el("post-form").reset();}});
function mimeOf(file){
  const type=file.type.toLowerCase();
  if(type==="video/x-quicktime")return "video/quicktime";
  if(type && type!=="application/octet-stream")return type;
  const ext=file.name.split(".").pop().toLowerCase();
  return {mov:"video/quicktime",mp4:"video/mp4",m4v:"video/x-m4v",webm:"video/webm","3gp":"video/3gpp",
    jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",gif:"image/gif",webp:"image/webp",heic:"image/heic"}[ext]||"";
}
el("file").addEventListener("change",()=>{
  clearPreview();el("progress").textContent="";
  const f=el("file").files[0];if(!f)return;
  previewUrl=URL.createObjectURL(f);el("preview").hidden=false;
  el("preview").append(makeMedia(mimeOf(f),previewUrl,"Выбранное фото",true));
});
async function prepare(file) {
  const mime=mimeOf(file);
  if(file.size>1024**3)throw new Error("Выбери файл размером до 1 ГБ.");
  if(mime.startsWith("video/")||mime==="image/gif")return {blob:file,mime};
  if(!mime.startsWith("image/"))throw new Error("Выбери фотографию или видео.");
  const image=new Image(),url=URL.createObjectURL(file);
  try{
    image.src=url;await image.decode();
    const scale=Math.min(1,2400/Math.max(image.naturalWidth,image.naturalHeight));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.9));
    if(!blob)throw new Error();
    return {blob,mime:"image/jpeg"};
  }catch{throw new Error("Телефон не смог прочитать фото. Попробуй выбрать его в формате JPEG или PNG.");}
  finally{URL.revokeObjectURL(url);}
}
async function retry(fn){
  for(let i=0;;i++)try{return await fn();}catch(e){
    if(i>=2||(e.status&&e.status<500&&e.status!==429))throw e;
    await wait(600*2**i);
  }
}
el("post-form").addEventListener("submit",async e=>{
  e.preventDefault();if(sending||!el("file").files.length)return;
  sending=true;const controls=[el("file"),el("caption"),el("cancel"),el("publish")];
  controls.forEach(n=>n.disabled=true);
  let ticket;
  try{
    el("progress").textContent="Готовим файл…";
    const {blob,mime}=await prepare(el("file").files[0]);
    const upload=await jsonPost("/api/uploads",{size:blob.size,mime,title:el("caption").value.trim()});
    ticket=upload.ticket;
    const headers={"X-Upload-Ticket":ticket}, parts=[];
    for(let offset=0;offset<blob.size;offset+=upload.partSize){
      el("progress").textContent="Загружаем… "+Math.floor(100*offset/blob.size)+"%";
      const piece=blob.slice(offset,offset+upload.partSize);
      parts.push(await retry(()=>api("/api/part?n="+(parts.length+1),{method:"PUT",headers,body:piece})));
    }
    el("progress").textContent="Публикуем…";
    const saved=await retry(()=>jsonPost("/api/finish",parts,headers));
    ticket=null;sending=false;el("composer").close();
    render([saved,...items.filter(p=>p.id!==saved.id)]);el("message").textContent="Воспоминание опубликовано.";await refresh();
  }catch(err){
    if(ticket)api("/api/cancel",{method:"POST",headers:{"X-Upload-Ticket":ticket}}).catch(()=>{});
    el("progress").textContent=err.message||"Не удалось загрузить файл. Попробуй ещё раз.";
  }finally{sending=false;controls.forEach(n=>n.disabled=false);}
});
window.addEventListener("focus",refresh);
document.addEventListener("visibilitychange",refresh);
setInterval(refresh,12000);
