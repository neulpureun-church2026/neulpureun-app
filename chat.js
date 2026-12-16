/* 소통방 채팅 (카톡처럼). 방 단위로 켜고 끄며(g.ch2), 글은 Supabase chat_msg 표에 하나씩 저장해요.
   앱 전체 데이터(app_state)와 섞지 않아서 글이 많아져도 저장이 무거워지지 않아요.
   읽음 표시는 chat_read 표(방·사람별 마지막으로 본 시각)로 계산해요.
   화면은 render()와 따로 그리는 전체 화면(#chOv)이라 새 글이 와도 입력하던 글이 안 지워져요. */
(function(){
const X=()=>window.NPCX,SS=()=>X().S,me=()=>X().me(),myName=()=>X().myName(),grps=()=>X().grps(),isLeader=g=>X().isLeader(g),opAdm=()=>X().opAdm(),canMod=()=>X().canMod(),phSb=()=>X().phSb(),phUpload=(f,n)=>X().phUpload(f,n),alertMsg=t=>X().alertMsg(t),confirmBox=(a,b,c,d)=>X().confirmBox(a,b,c,d);
const EMO=['👍','❤️','🙏','😂','😮'];
const CH={g:null,msgs:[],reads:{},ch:null,more:true,q:'',sel:null,reply:null,imgs:[],pinOpen:false,busy:false,err:''};
const $c=id=>document.getElementById(id);
const E=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const myU=()=>SS().user, myN=()=>myName();
const timeS=ts=>{const d=new Date(ts);const h=d.getHours();return (h<12?'오전 ':'오후 ')+((h+11)%12+1)+':'+String(d.getMinutes()).padStart(2,'0')};
const dayS=ts=>{const d=new Date(ts),w='일월화수목금토'[d.getDay()];return d.getFullYear()+'년 '+(d.getMonth()+1)+'월 '+d.getDate()+'일 ('+w+')'};
const dayK=ts=>{const d=new Date(ts);return d.getFullYear()+'-'+d.getMonth()+'-'+d.getDate()};
const staff=g=>me().role==='pastor'||isLeader(g)||opAdm()||canMod();
const memNames=g=>[...new Set((g.members||[]).concat(g.leader?[g.leader]:[]).map(id=>(SS().members.find(m=>m.id===id)||{}).name||"").filter(Boolean))];
function ensureCss(){if($c('chCss'))return;const s=document.createElement('style');s.id='chCss';s.textContent=`
#chOv{position:fixed;inset:0;z-index:10002;background:#b9ccd8;display:flex;flex-direction:column;max-width:900px;margin:0 auto}
#chOv .chh{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#fff;border-bottom:1px solid #dde;flex:0 0 auto}
#chOv .chh b{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#chOv .chh button{border:0;background:none;font-size:20px;min-height:36px;padding:0 6px;cursor:pointer}
#chOv .chpin{background:#fff8dc;padding:8px 12px;font-size:14px;border-bottom:1px solid #eadf9d;flex:0 0 auto;cursor:pointer;white-space:pre-wrap}
#chOv .chlist{flex:1;overflow-y:auto;padding:10px 10px 14px;-webkit-overflow-scrolling:touch}
#chOv .chd{text-align:center;margin:10px 0}#chOv .chd span{background:rgba(0,0,0,.25);color:#fff;border-radius:12px;padding:3px 10px;font-size:12px}
#chOv .chr{display:flex;margin:6px 0;align-items:flex-end;gap:5px}#chOv .chr.me{flex-direction:row-reverse}
#chOv .chn{font-size:12px;margin:0 0 2px 4px;color:#33475b}
#chOv .chb{max-width:100%;padding:8px 11px;border-radius:14px;background:#fff;font-size:16px;line-height:1.45;white-space:pre-wrap;word-break:break-word;position:relative}
#chOv .chr.me .chb{background:#ffe94f}
#chOv .chb img{display:block;max-width:100%;border-radius:10px;margin:4px 0}
#chOv .chm{font-size:11px;color:#4a5b6b;white-space:nowrap;text-align:right}#chOv .chm b{color:#e58a00;display:block}
#chOv .chq{border-left:3px solid #999;padding:2px 8px;margin-bottom:5px;font-size:13px;color:#555;background:rgba(0,0,0,.05);border-radius:4px}
#chOv .chrx{display:flex;gap:4px;flex-wrap:wrap;margin-top:4px}#chOv .chrx span{background:rgba(255,255,255,.9);border:1px solid #ccd;border-radius:12px;padding:1px 7px;font-size:13px}
#chOv .cha{display:flex;gap:6px;flex-wrap:wrap;background:#fff;border-radius:12px;padding:6px 8px;margin:2px 0 6px;box-shadow:0 2px 8px rgba(0,0,0,.15);align-self:flex-start}
#chOv .cha button{border:1px solid #ccd;background:#f6f8fa;border-radius:10px;padding:5px 9px;font-size:14px;min-height:34px}
#chOv .chmen{color:#0b6fb5;font-weight:700}
#chOv .chf{flex:0 0 auto;background:#fff;padding:8px;border-top:1px solid #dde}
#chOv .chf .row{display:flex;gap:6px;align-items:flex-end}
#chOv textarea{flex:1;border:1px solid #ccd;border-radius:18px;padding:8px 12px;font-size:16px;max-height:110px;resize:none}
#chOv .chgo{background:#ffe94f;border:0;border-radius:18px;padding:0 14px;min-height:40px;font-weight:700;font-size:15px}
#chOv .chth{display:flex;gap:6px;margin-bottom:6px;overflow-x:auto}#chOv .chth img{width:54px;height:54px;object-fit:cover;border-radius:8px}
#chOv .chrep{background:#eef3f7;border-radius:8px;padding:4px 8px;font-size:13px;margin-bottom:6px;display:flex;justify-content:space-between}
#chOv .chmore{display:block;margin:6px auto;border:0;background:rgba(255,255,255,.7);border-radius:12px;padding:5px 12px;font-size:13px}
#chOv .chlb{position:fixed;inset:0;background:#000;z-index:10;display:flex;align-items:center;justify-content:center}#chOv .chlb img{max-width:100%;max-height:100%}
`;document.head.appendChild(s)}
function mentionHtml(t,g){let h=E(t);memNames(g).sort((a,b)=>b.length-a.length).forEach(n=>{h=h.split('@'+E(n)).join('<span class="chmen">@'+E(n)+'</span>')});return h}
function unread(m,g){const tot=memNames(g).length;let rd=0;Object.keys(CH.reads).forEach(u=>{if(u!==m.uid&&CH.reads[u]>=m.ts)rd++});const n=Math.max(0,tot-1-rd);return n}
function sorted(){return CH.msgs.filter(m=>!m.del&&(!CH.q||(m.body||'').includes(CH.q))).sort((a,b)=>a.ts<b.ts?-1:1)}
function draw(keep){const g=CH.g;if(!g)return;const ov=$c('chOv');if(!ov)return;const L=ov.querySelector('.chlist');const atEnd=!L||L.scrollHeight-L.scrollTop-L.clientHeight<120;const y=L?L.scrollTop:0;
 const list=sorted(),pin=CH.msgs.filter(m=>m.pinned&&!m.del).sort((a,b)=>a.ts<b.ts?1:-1)[0];let last='';
 const rows=list.map(m=>{const me_=m.uid===myU(),d=dayK(m.ts);let h='';if(d!==last){last=d;h=`<div class="chd"><span>${dayS(m.ts)}</span></div>`}
  const rep=m.reply&&CH.msgs.find(x=>x.id===m.reply);const mr=m.react||{};const rx=Object.keys(mr).filter(k=>Object.values(mr[k]||{}).length||Array.isArray(mr[k])&&mr[k].length);
  const rxh=EMO.map(e=>{const us=mr[e]||[];return us.length?`<span data-chrx="${m.id}|${e}">${e} ${us.length}</span>`:''}).join('');
  const un=unread(m,g);
  const body=(m.imgs||[]).map(u=>`<img src="${E(u)}" alt="" data-chimg="${E(u)}" loading="lazy">`).join('')+(m.body?mentionHtml(m.body,g):'');
  const act=CH.sel===m.id?`<div class="cha" style="${me_?'align-self:flex-end':''}"><button data-chrp="${m.id}">↩ 답장</button>${EMO.map(e=>`<button data-chrx="${m.id}|${e}">${e}</button>`).join('')}<button data-chcp="${m.id}">📋 복사</button>${staff(g)?`<button data-chpn="${m.id}">${m.pinned?'📌 공지 내리기':'📌 공지로'}</button>`:''}${me_||staff(g)?`<button data-chdl="${m.id}">🗑 삭제</button>`:''}</div>`:'';
  return h+`<div class="chr ${me_?'me':''}"><div style="max-width:78%;display:flex;flex-direction:column;${me_?'align-items:flex-end':''}">${me_?'':`<div class="chn">${E(m.name)}</div>`}<div class="chb" data-chsel="${m.id}">${rep?`<div class="chq">${E(rep.name)}: ${E((rep.body||'📷 사진').slice(0,40))}</div>`:''}${body}${rxh?`<div class="chrx">${rxh}</div>`:''}</div>${act}</div><div class="chm">${un?`<b>${un}</b>`:''}${timeS(m.ts)}</div></div>`}).join('');
 const more=CH.more&&!CH.q&&CH.msgs.length>=60?'<button class="chmore" id="chMore">이전 대화 더 보기</button>':'';
 L?(L.innerHTML=more+(rows||`<p style="text-align:center;margin-top:40px;color:#33475b">${CH.err?E(CH.err):'첫 메시지를 남겨 보세요.'}</p>`)):0;
 const pb=ov.querySelector('.chpinw');if(pb)pb.innerHTML=pin?`<div class="chpin" id="chPin">📌 ${E((pin.body||'📷 사진').slice(0,CH.pinOpen?500:60))} <small style="color:#999">— ${E(pin.name)}</small></div>`:'';
 const rp=ov.querySelector('.chrepw');if(rp)rp.innerHTML=CH.reply?`<div class="chrep"><span>↩ ${E(CH.reply.name)}: ${E((CH.reply.body||'📷 사진').slice(0,40))}</span><button data-chrpx style="border:0;background:none">✕</button></div>`:'';
 const th=ov.querySelector('.chthw');if(th)th.innerHTML=CH.imgs.length?`<div class="chth">${CH.imgs.map(u=>`<img src="${E(u)}" alt="">`).join('')}</div>`:'';
 if(L){if(keep==='bottom'||(keep!=='stay'&&atEnd))L.scrollTop=L.scrollHeight;else L.scrollTop=y}}
async function markRead(){const sb=phSb();if(!sb||!CH.g)return;const now=new Date().toISOString();CH.reads[myU()]=now;try{await sb.from('chat_read').upsert({room:CH.g.id,uid:myU(),seen:now})}catch(_){}}
async function load(older){const sb=phSb();if(!sb){CH.err='연결이 안 돼요. 잠시 뒤 다시 열어 주세요.';draw();return}
 let q=sb.from('chat_msg').select('*').eq('room',CH.g.id).order('ts',{ascending:false}).limit(60);
 if(older&&CH.msgs.length){const o=CH.msgs.reduce((a,b)=>a.ts<b.ts?a:b);q=q.lt('ts',o.ts)}
 const {data,error}=await q;if(error){CH.err='채팅 저장소가 아직 준비되지 않았어요. 관리자에게 알려 주세요.';draw();return}
 CH.err='';if(older&&(!data||data.length<60))CH.more=false;(data||[]).forEach(m=>{if(!CH.msgs.some(x=>x.id===m.id))CH.msgs.push(m)});
 const r=await sb.from('chat_read').select('uid,seen').eq('room',CH.g.id);if(r.data)r.data.forEach(x=>{CH.reads[x.uid]=x.seen});
 draw(older?'stay':'bottom')}
function sub(){const sb=phSb();if(!sb||!CH.g)return;CH.ch=sb.channel('ch-'+CH.g.id)
 .on('postgres_changes',{event:'*',schema:'public',table:'chat_msg',filter:'room=eq.'+CH.g.id},p=>{const m=p.new;if(!m||!m.id)return;const i=CH.msgs.findIndex(x=>x.id===m.id);if(i>=0)CH.msgs[i]=m;else CH.msgs.push(m);draw();if(m.uid!==myU())markRead()})
 .on('postgres_changes',{event:'*',schema:'public',table:'chat_read',filter:'room=eq.'+CH.g.id},p=>{const r=p.new;if(r&&r.uid){CH.reads[r.uid]=r.seen;draw('stay')}})
 .subscribe()}
async function send(){const sb=phSb();const t=$c('chText');const body=(t.value||'').trim();if((!body&&!CH.imgs.length)||CH.busy||!sb)return;CH.busy=true;
 const row={room:CH.g.id,uid:myU(),name:myN(),body,imgs:CH.imgs,reply:CH.reply?CH.reply.id:null};
 const {data,error}=await sb.from('chat_msg').insert(row).select().single();CH.busy=false;
 if(error){alertMsg('보내지 못했어요. 잠시 뒤 다시 눌러 주세요.');return}
 t.value='';t.style.height='';CH.imgs=[];CH.reply=null;if(!CH.msgs.some(x=>x.id===data.id))CH.msgs.push(data);draw('bottom');markRead();
 try{fetch('/api/push',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'chat',room:CH.g.id,id:data.id})}).catch(()=>{})}catch(_){}}
async function patch(id,f){const sb=phSb();const {data,error}=await sb.from('chat_msg').update(f).eq('id',id).select().single();if(error){alertMsg('처리하지 못했어요.');return}const i=CH.msgs.findIndex(x=>x.id===id);if(i>=0)CH.msgs[i]=data;draw('stay')}
function open(g){if(CH.g&&$c('chOv'))return;ensureCss();Object.assign(CH,{g,msgs:[],reads:{},more:true,q:'',sel:null,reply:null,imgs:[],pinOpen:false,busy:false,err:''});
 const ov=document.createElement('div');ov.id='chOv';ov.innerHTML=`<div class="chh"><button id="chBack" aria-label="뒤로">‹</button><b>${E(g.name)}</b><span style="font-size:12px;color:#667">${memNames(g).length}명</span><button id="chSrch" aria-label="검색">🔍</button></div><div class="chsw"></div><div class="chpinw"></div><div class="chlist"></div><div class="chf"><div class="chrepw"></div><div class="chthw"></div><div class="row"><label style="cursor:pointer;font-size:22px;padding:0 4px">📷<input type="file" id="chPic" accept="image/*" multiple style="display:none"></label><textarea id="chText" rows="1" placeholder="메시지 입력 (@이름 으로 부를 수 있어요)"></textarea><button class="chgo" id="chGo">보내기</button></div></div>`;
 document.body.appendChild(ov);history.pushState({ch:1},'');load();sub();markRead()}
function close(){const ov=$c('chOv');if(ov)ov.remove();if(CH.ch){try{phSb().removeChannel(CH.ch)}catch(_){}CH.ch=null}CH.g=null}
window.addEventListener('popstate',()=>{if($c('chOv'))close()});
document.addEventListener('click',e=>{const t=e.target;if(!t.closest)return;
 const q=a=>t.closest('['+a+']');let x;
 if(x=q('data-chopen')){const g=grps().find(y=>y.id===x.dataset.chopen);if(g)open(g);return}
 if(!$c('chOv')||!$c('chOv').contains(t))return;
 if(t.closest('#chBack')){history.back();return}
 if(t.closest('#chGo')){send();return}
 if(t.closest('#chSrch')){const s=$c('chOv').querySelector('.chsw');if(s.innerHTML){s.innerHTML='';CH.q='';draw('stay')}else{s.innerHTML='<div style="background:#fff;padding:6px 10px"><input id="chQ" placeholder="대화 찾기" style="width:100%;border:1px solid #ccd;border-radius:14px;padding:7px 12px;font-size:16px"></div>';$c('chQ').oninput=ev=>{CH.q=ev.target.value.trim();draw('stay')};$c('chQ').focus()}return}
 if(t.closest('#chPin')){CH.pinOpen=!CH.pinOpen;draw('stay');return}
 if(t.closest('#chMore')){CH.more&&load(true);return}
 if(x=t.closest('[data-chimg]')){const lb=document.createElement('div');lb.className='chlb';lb.innerHTML='<img src="'+E(x.dataset.chimg)+'" alt="">';lb.onclick=()=>lb.remove();$c('chOv').appendChild(lb);return}
 if(x=t.closest('[data-chrx]')){const [id,em]=x.dataset.chrx.split('|');const m=CH.msgs.find(y=>y.id===id);if(!m)return;const r=JSON.parse(JSON.stringify(m.react||{}));r[em]=r[em]||[];const k=r[em].indexOf(myU());if(k>=0)r[em].splice(k,1);else r[em].push(myU());if(!r[em].length)delete r[em];CH.sel=null;patch(id,{react:r});return}
 if(x=t.closest('[data-chrp]')){const m=CH.msgs.find(y=>y.id===x.dataset.chrp);CH.reply=m?{id:m.id,name:m.name,body:m.body}:null;CH.sel=null;draw('stay');$c('chText').focus();return}
 if(t.closest('[data-chrpx]')){CH.reply=null;draw('stay');return}
 if(x=t.closest('[data-chcp]')){const m=CH.msgs.find(y=>y.id===x.dataset.chcp);try{navigator.clipboard.writeText(m.body||'');alertMsg('복사했어요.')}catch(_){}CH.sel=null;draw('stay');return}
 if(x=t.closest('[data-chpn]')){const m=CH.msgs.find(y=>y.id===x.dataset.chpn);CH.sel=null;if(!m)return;
  const olds=CH.msgs.filter(y=>y.pinned&&y.id!==m.id);if(!m.pinned)olds.forEach(o=>patch(o.id,{pinned:false}));patch(m.id,{pinned:!m.pinned});return}
 if(x=t.closest('[data-chdl]')){const id=x.dataset.chdl;confirmBox('메시지 지우기','이 메시지를 지울까요?',()=>{CH.sel=null;patch(id,{del:true})});return}
 if(x=t.closest('[data-chsel]')){const id=x.dataset.chsel;CH.sel=CH.sel===id?null:id;draw('stay');return}
});
document.addEventListener('change',async e=>{if(!e.target||e.target.id!=='chPic')return;const fs=[...e.target.files].slice(0,10-CH.imgs.length);e.target.value='';if(!fs.length)return;CH.busy=true;
 try{for(const f of fs){CH.imgs.push(await phUpload(f,1280))}}catch(_){alertMsg('사진을 올리지 못했어요.')}CH.busy=false;draw('stay')});
document.addEventListener('input',e=>{if(e.target&&e.target.id==='chText'){e.target.style.height='auto';e.target.style.height=Math.min(110,e.target.scrollHeight)+'px'}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&$c('chOv')&&CH.g){load();markRead()}});
window.CHAT={open,close};
})();
