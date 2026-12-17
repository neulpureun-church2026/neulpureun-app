/* 소통방 채팅 (카톡처럼). 방 단위로 켜고 끄며(g.ch2), 글은 Supabase chat_msg 표에 하나씩 저장해요.
   앱 전체 데이터(app_state)와 섞지 않아서 글이 많아져도 저장이 무거워지지 않아요.
   읽음 표시는 chat_read 표(방·사람별 마지막으로 본 시각)로 계산해요.
   화면은 render()와 따로 그리는 전체 화면(#chOv)이라 새 글이 와도 입력하던 글이 안 지워져요. */
(function(){
const X=()=>window.NPCX,SS=()=>X().S,me=()=>X().me(),myName=()=>X().myName(),grps=()=>X().grps(),isLeader=g=>X().isLeader(g),opAdm=()=>X().opAdm(),canMod=()=>X().canMod(),phSb=()=>X().phSb(),phUpload=(f,n)=>X().phUpload(f,n),alertMsg=t=>X().alertMsg(t),confirmBox=(a,b,c,d)=>X().confirmBox(a,b,c,d);
const EMO=['👍','❤️','🙏','😂','😮'];
const CH={g:null,msgs:[],reads:{},ch:null,more:true,q:'',sel:null,reply:null,imgs:[],files:[],menu:false,panel:null,mres:[],sch:[],pinOpen:false,busy:false,err:''};
const $c=id=>document.getElementById(id);
const E=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const myU=()=>SS().user, myN=()=>myName();
const timeS=ts=>{const d=new Date(ts);const h=d.getHours();return (h<12?'오전 ':'오후 ')+((h+11)%12+1)+':'+String(d.getMinutes()).padStart(2,'0')};
const dayS=ts=>{const d=new Date(ts),w='일월화수목금토'[d.getDay()];return d.getFullYear()+'년 '+(d.getMonth()+1)+'월 '+d.getDate()+'일 ('+w+')'};
const dayK=ts=>{const d=new Date(ts);return d.getFullYear()+'-'+d.getMonth()+'-'+d.getDate()};
const staff=g=>g.dm?false:me().role==='pastor'||isLeader(g)||opAdm()||canMod();
const memNames=g=>g.cat==='전체'?[...new Set(SS().members.filter(m=>m.status!=='예시').map(m=>m.name))]:[...new Set((g.members||[]).concat(g.leader?[g.leader]:[]).map(id=>(SS().members.find(m=>m.id===id)||{}).name||"").filter(Boolean))];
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
#chOv .chpanel{background:#f4f6f8;border-radius:12px;padding:10px;margin-bottom:6px;font-size:15px}
#chOv .chgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center}#chOv .chgrid button{border:0;background:#fff;border-radius:12px;padding:10px 0;font-size:13px;min-height:64px}#chOv .chgrid button i{display:block;font-style:normal;font-size:24px}
#chOv .chpanel input,#chOv .chpanel textarea{width:100%;box-sizing:border-box;border:1px solid #ccd;border-radius:10px;padding:8px 10px;font-size:16px;margin:4px 0}
#chOv .chpanel button.p{border:0;background:#ffe94f;border-radius:10px;padding:9px 14px;font-weight:700;min-height:40px;margin:4px 4px 0 0}#chOv .chpanel button.g{border:1px solid #ccd;background:#fff;border-radius:10px;padding:8px 12px;min-height:38px;margin:4px 4px 0 0}
#chOv .chst{width:132px;border-radius:16px;padding:12px 6px 10px;text-align:center}#chOv .chst i{display:block;font-style:normal;font-size:56px;line-height:1.1}#chOv .chst b{display:block;margin-top:6px;font-size:15px;color:#2a3a34}#chOv .chstg{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;max-height:230px;overflow:auto;margin-top:6px}#chOv .chstg button{border:0;border-radius:12px;padding:8px 2px;font-size:11px;color:#2a3a34}#chOv .chstg button i{display:block;font-style:normal;font-size:30px}#chOv .chcard{border-radius:10px;background:rgba(0,0,0,.05);padding:8px 10px;margin:2px 0}#chOv .chcard a{display:inline-block;margin:6px 8px 0 0;color:#0b6fb5;font-weight:700;text-decoration:none}
#chOv .chmus img{width:100%;border-radius:8px;display:block}#chOv .chmus iframe{width:100%;aspect-ratio:16/9;border:0;border-radius:8px}
#chOv .chfile{display:block;background:rgba(0,0,0,.05);border-radius:8px;padding:6px 9px;margin:3px 0;color:#0b6fb5;text-decoration:none;word-break:break-all}
#chOv .chlb{position:fixed;inset:0;background:#000;z-index:10;display:flex;align-items:center;justify-content:center}#chOv .chlb img{max-width:100%;max-height:100%}
`;document.head.appendChild(s)}
function mentionHtml(t,g){let h=E(t);memNames(g).sort((a,b)=>b.length-a.length).forEach(n=>{h=h.split('@'+E(n)).join('<span class="chmen">@'+E(n)+'</span>')});return h}
const STK=[['amen','🙏','아멘!','#fff4d6'],['hall','🙌','할렐루야!','#ffe9e0'],['love','❤️','주님 사랑해요','#ffe3ea'],['sprout','🌱','늘푸른 파이팅!','#e3f6e6'],['pray','🤲','기도할게요','#efe7ff'],['bless','🌟','축복해요','#fff8d0'],['praise','🎶','찬양해요','#e4efff'],['word','📖','말씀 감사해요','#f2ece0'],['peace','🕊️','평안하세요','#e6f4fb'],['cross','✝️','십자가의 사랑','#f0f0f4'],['morning','☀️','좋은 아침!','#fff1d2'],['thanks','😊','감사합니다','#fff0d9'],['fight','💪','힘내세요!','#ffe8d6'],['fire','🔥','성령 충만!','#ffe2d6'],['church','⛪','주일에 만나요','#e9eefc'],['together','🤝','함께해요','#e5f5ec'],['light','🕯️','빛 가운데','#fdf3d9'],['joy','😄','기뻐해요','#fff3cf'],['night','🌙','평안한 밤','#e8e8fa'],['grace','🌿','은혜로워요','#e1f3e4']];
function cardHtml(k){if(!k)return '';
 if(k.t==='st'){const x=STK.find(y=>y[0]===k.i);return x?`<div class="chst" style="background:${x[3]}"><i>${x[1]}</i><b>${E(x[2])}</b></div>`:''}
 if(k.t==='map'){const q=encodeURIComponent(k.a||k.n||'');return `<div class="chcard">📍 <b>${E(k.n||'장소')}</b>${k.a?`<div style="font-size:14px">${E(k.a)}</div>`:''}<a href="https://map.kakao.com/?q=${q}" target="_blank" rel="noopener">카카오맵</a><a href="https://map.naver.com/p/search/${q}" target="_blank" rel="noopener">네이버지도</a></div>`}
 if(k.t==='music'&&/^[\w-]{11}$/.test(k.v||''))return `<div class="chcard chmus" data-chmp="${E(k.v)}"><img src="https://i.ytimg.com/vi/${E(k.v)}/mqdefault.jpg" alt=""><div style="margin-top:4px">🎵 <b>${E(k.n||'찬양')}</b> <span style="color:#0b6fb5">▶ 눌러서 듣기</span></div></div>`;
 return ''}
function unread(m,g){const tot=memNames(g).length;let rd=0;Object.keys(CH.reads).forEach(u=>{if(u!==m.uid&&CH.reads[u]>=m.ts)rd++});const n=Math.max(0,tot-1-rd);return n}
function sorted(){return CH.msgs.filter(m=>!m.del&&(!CH.q||(m.body||'').includes(CH.q))).sort((a,b)=>a.ts<b.ts?-1:1)}
function draw(keep){const g=CH.g;if(!g)return;const ov=$c('chOv');if(!ov)return;const L=ov.querySelector('.chlist');const atEnd=!L||L.scrollHeight-L.scrollTop-L.clientHeight<120;const y=L?L.scrollTop:0;
 const list=sorted(),pin=CH.msgs.filter(m=>m.pinned&&!m.del).sort((a,b)=>a.ts<b.ts?1:-1)[0];let last='';
 const rows=list.map(m=>{const me_=m.uid===myU(),d=dayK(m.ts);let h='';if(d!==last){last=d;h=`<div class="chd"><span>${dayS(m.ts)}</span></div>`}
  const rep=m.reply&&CH.msgs.find(x=>x.id===m.reply);const mr=m.react||{};const rx=Object.keys(mr).filter(k=>Object.values(mr[k]||{}).length||Array.isArray(mr[k])&&mr[k].length);
  const rxh=EMO.map(e=>{const us=mr[e]||[];return us.length?`<span data-chrx="${m.id}|${e}">${e} ${us.length}</span>`:''}).join('');
  const un=unread(m,g);
  const body=(m.imgs||[]).map(u=>`<img src="${E(u)}" alt="" data-chimg="${E(u)}" loading="lazy">`).join('')+(m.files||[]).map(f=>`<a class="chfile" href="${E(f.u)}" target="_blank" rel="noopener">📎 ${E(f.n)}</a>`).join('')+cardHtml(m.card)+(m.body?mentionHtml(m.body,g):'');
  const act=CH.sel===m.id?`<div class="cha" style="${me_?'align-self:flex-end':''}"><button data-chrp="${m.id}">↩ 답장</button>${EMO.map(e=>`<button data-chrx="${m.id}|${e}">${e}</button>`).join('')}<button data-chcp="${m.id}">📋 복사</button>${staff(g)?`<button data-chpn="${m.id}">${m.pinned?'📌 공지 내리기':'📌 공지로'}</button>`:''}${me_||staff(g)?`<button data-chdl="${m.id}">🗑 삭제</button>`:''}</div>`:'';
  return h+`<div class="chr ${me_?'me':''}"><div style="max-width:78%;display:flex;flex-direction:column;${me_?'align-items:flex-end':''}">${me_?'':`<div class="chn">${E(m.name)}</div>`}<div class="chb" data-chsel="${m.id}">${rep?`<div class="chq">${E(rep.name)}: ${E((rep.body||'📷 사진').slice(0,40))}</div>`:''}${body}${rxh?`<div class="chrx">${rxh}</div>`:''}</div>${act}</div><div class="chm">${un?`<b>${un}</b>`:''}${timeS(m.ts)}</div></div>`}).join('');
 const more=CH.more&&!CH.q&&CH.msgs.length>=60?'<button class="chmore" id="chMore">이전 대화 더 보기</button>':'';
 L?(L.innerHTML=more+(rows||`<p style="text-align:center;margin-top:40px;color:#33475b">${CH.err?E(CH.err):'첫 메시지를 남겨 보세요.'}</p>`)):0;
 const pb=ov.querySelector('.chpinw');if(pb)pb.innerHTML=pin?`<div class="chpin" id="chPin">📌 ${E((pin.body||'📷 사진').slice(0,CH.pinOpen?500:60))} <small style="color:#999">— ${E(pin.name)}</small></div>`:'';
 const rp=ov.querySelector('.chrepw');if(rp)rp.innerHTML=CH.reply?`<div class="chrep"><span>↩ ${E(CH.reply.name)}: ${E((CH.reply.body||'📷 사진').slice(0,40))}</span><button data-chrpx style="border:0;background:none">✕</button></div>`:'';
 const th=ov.querySelector('.chthw');if(th)th.innerHTML=(CH.imgs.length?`<div class="chth">${CH.imgs.map(u=>`<img src="${E(u)}" alt="">`).join('')}</div>`:'')+CH.files.map((f,i)=>`<div class="chrep"><span>📎 ${E(f.n)}</span><button data-chfx="${i}" style="border:0;background:none">✕</button></div>`).join('');
 drawPanel();
 if(L){if(keep==='bottom'||(keep!=='stay'&&atEnd))L.scrollTop=L.scrollHeight;else L.scrollTop=y}}
function drawPanel(){const ov=$c('chOv');const w=ov&&ov.querySelector('.chpw');if(!w)return;const act=w.dataset.k;
 if(!CH.menu){w.innerHTML='';w.dataset.k='';return}
 const k=CH.panel||'menu';if(act===k)return;w.dataset.k=k;
 if(k==='menu'){w.innerHTML='<div class="chpanel"><div class="chgrid"><button data-chm="pic"><i>📷</i>사진</button><button data-chm="file"><i>📎</i>파일</button><button data-chm="map"><i>📍</i>지도</button><button data-chm="music"><i>🎵</i>뮤직</button><button data-chm="sched"><i>⏰</i>예약</button><button data-chm="st"><i>😊</i>스티커</button></div></div>';return}
 if(k==='st'){w.innerHTML='<div class="chpanel"><b>😊 교회 스티커</b><div class="chstg">'+STK.map(x=>`<button data-chst="${x[0]}" style="background:${x[3]}"><i>${x[1]}</i>${E(x[2])}</button>`).join('')+'</div><button class="g" data-chmx style="margin-top:6px">닫기</button></div>';return}
 if(k==='map'){w.innerHTML='<div class="chpanel"><b>📍 장소 보내기</b><input id="chMapN" placeholder="장소 이름 (예: 늘푸른교회)"><input id="chMapA" placeholder="주소 (예: 경기도 안산시 상록구 수암길 19)"><button class="g" data-chmapc>교회 넣기</button><button class="p" data-chmapgo>보내기</button><button class="g" data-chmx>닫기</button></div>';return}
 if(k==='music'){w.innerHTML='<div class="chpanel"><b>🎵 찬양 보내기</b><input id="chMusQ" placeholder="찬양 제목 또는 유튜브 주소"><button class="p" data-chmusfind>찾기</button><button class="g" data-chmx>닫기</button><div id="chMusR">'+CH.mres.map(r=>`<button class="g" style="display:block;width:100%;text-align:left" data-chmus="${E(r.id)}">${E(r.title)}</button>`).join('')+'</div></div>';return}
 if(k==='sched'){const mine=CH.sch.map(x=>`<div style="display:flex;justify-content:space-between;gap:6px;margin:4px 0;font-size:14px"><span>⏰ ${new Date(x.send_at).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit'})} — ${E((x.body||'').slice(0,30))}</span><button data-chsdel="${x.id}" style="border:0;background:none">🗑</button></div>`).join('');
  w.innerHTML='<div class="chpanel"><b>⏰ 예약메시지</b><textarea id="chSchT" rows="2" placeholder="보낼 내용"></textarea><input type="datetime-local" id="chSchD"><div style="font-size:12px;color:#556">정한 시간 뒤 5분 안에 자동으로 보내져요. 내 이름으로 올라가요.</div><button class="p" data-chschgo>예약하기</button><button class="g" data-chmx>닫기</button>'+(mine?'<div style="margin-top:8px"><b style="font-size:14px">내 예약</b>'+mine+'</div>':'')+'</div>'}}
async function loadSch(){const sb=phSb();if(!sb||!CH.g)return;const r=await sb.from('chat_sched').select('*').eq('room',CH.g.id).eq('uid',myU()).eq('sent',false).order('send_at',{ascending:true});CH.sch=r.data||[]}
async function upFile(f){const sb=phSb();if(!sb)throw new Error('nosb');if(f.size>10*1024*1024)throw new Error('big');const ext=((f.name.match(/\.([A-Za-z0-9]{1,5})$/)||[])[1]||'bin').toLowerCase();const rnd=[...crypto.getRandomValues(new Uint8Array(12))].map(x=>x.toString(16).padStart(2,'0')).join('');const path='chat/'+rnd+'.'+ext;const r=await sb.storage.from('photos').upload(path,f,{contentType:f.type||'application/octet-stream'});if(r.error)throw r.error;return {u:sb.storage.from('photos').getPublicUrl(path).data.publicUrl,n:f.name,s:f.size}}
async function sendCard(card,body){const sb=phSb();if(!sb||CH.busy)return;CH.busy=true;const {data,error}=await sb.from('chat_msg').insert({room:CH.g.id,uid:myU(),name:myN(),body:body||'',card}).select().single();CH.busy=false;if(error){alertMsg('보내지 못했어요. 잠시 뒤 다시 눌러 주세요.');return}
 if(!CH.msgs.some(x=>x.id===data.id))CH.msgs.push(data);CH.menu=false;CH.panel=null;draw('bottom');markRead();pushChat(data.id)}
function pushChat(id){try{fetch('/api/push',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'chat',room:CH.g.id,id})}).catch(()=>{})}catch(_){}}
function ytId(s){const m=String(s||'').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);return m?m[1]:/^[\w-]{11}$/.test(s)?s:''}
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
async function send(){const sb=phSb();const t=$c('chText');const body=(t.value||'').trim();if((!body&&!CH.imgs.length&&!CH.files.length)||CH.busy||!sb)return;CH.busy=true;
 const row={room:CH.g.id,uid:myU(),name:myN(),body,imgs:CH.imgs,files:CH.files,reply:CH.reply?CH.reply.id:null};
 const {data,error}=await sb.from('chat_msg').insert(row).select().single();CH.busy=false;
 if(error){alertMsg('보내지 못했어요. 잠시 뒤 다시 눌러 주세요.');return}
 t.value='';t.style.height='';CH.imgs=[];CH.files=[];CH.menu=false;CH.panel=null;CH.reply=null;if(!CH.msgs.some(x=>x.id===data.id))CH.msgs.push(data);draw('bottom');markRead();
 pushChat(data.id)}
async function patch(id,f){const sb=phSb();const {data,error}=await sb.from('chat_msg').update(f).eq('id',id).select().single();if(error){alertMsg('처리하지 못했어요.');return}const i=CH.msgs.findIndex(x=>x.id===id);if(i>=0)CH.msgs[i]=data;draw('stay')}
function open(g){if(CH.g&&$c('chOv'))return;ensureCss();Object.assign(CH,{g,msgs:[],reads:{},more:true,q:'',sel:null,reply:null,imgs:[],files:[],menu:false,panel:null,mres:[],sch:[],pinOpen:false,busy:false,err:''});
 const ov=document.createElement('div');ov.id='chOv';ov.innerHTML=`<div class="chh"><button id="chBack" aria-label="뒤로">‹</button><b>${E(g.name)}</b><span style="font-size:12px;color:#667">${g.dm?'1:1':memNames(g).length+'명'}</span><button id="chSrch" aria-label="검색">🔍</button></div><div class="chsw"></div><div class="chpinw"></div><div class="chlist"></div><div class="chf"><div class="chrepw"></div><div class="chthw"></div><div class="chpw"></div><input type="file" id="chPic" accept="image/*" multiple style="display:none"><input type="file" id="chFile" accept=".pdf,.doc,.docx,.hwp,.hwpx,.xls,.xlsx,.ppt,.pptx,.txt,.zip" multiple style="display:none"><div class="row"><button id="chPlus" aria-label="더하기" style="border:0;background:#eef1f4;border-radius:50%;width:40px;height:40px;font-size:24px;flex:0 0 auto">＋</button><textarea id="chText" rows="1" placeholder="메시지 입력 (@이름 으로 부를 수 있어요)"></textarea><button class="chgo" id="chGo">보내기</button></div></div>`;
 document.body.appendChild(ov);history.pushState({ch:1},'');load();sub();markRead()}
function close(){const ov=$c('chOv');if(ov)ov.remove();if(CH.ch){try{phSb().removeChannel(CH.ch)}catch(_){}CH.ch=null}CH.g=null}
window.addEventListener('popstate',()=>{if($c('chOv')){close();if($c('dmOv'))dmLoad()}else if($c('dmOv'))$c('dmOv').remove()});
document.addEventListener('click',e=>{const t=e.target;if(!t.closest)return;
 const q=a=>t.closest('['+a+']');let x;
 if(x=q('data-chopen')){const g=grps().find(y=>y.id===x.dataset.chopen);if(g)open(g);return}
 if(!$c('chOv')||!$c('chOv').contains(t))return;
 if(t.closest('#chBack')){history.back();return}
 if(t.closest('#chGo')){send();return}
 if(t.closest('#chSrch')){const s=$c('chOv').querySelector('.chsw');if(s.innerHTML){s.innerHTML='';CH.q='';draw('stay')}else{s.innerHTML='<div style="background:#fff;padding:6px 10px"><input id="chQ" placeholder="대화 찾기" style="width:100%;border:1px solid #ccd;border-radius:14px;padding:7px 12px;font-size:16px"></div>';$c('chQ').oninput=ev=>{CH.q=ev.target.value.trim();draw('stay')};$c('chQ').focus()}return}
 if(t.closest('#chPin')){CH.pinOpen=!CH.pinOpen;draw('stay');return}
 if(t.closest('#chMore')){CH.more&&load(true);return}
 if(t.closest('#chPlus')){CH.menu=!CH.menu;CH.panel=null;$c('chOv').querySelector('.chpw').dataset.k='x';drawPanel();return}
 if(x=t.closest('[data-chm]')){const k=x.dataset.chm;if(k==='pic'){$c('chPic').click();return}if(k==='file'){$c('chFile').click();return}CH.panel=k;if(k==='sched')loadSch().then(()=>{$c('chOv').querySelector('.chpw').dataset.k='x';drawPanel()});$c('chOv').querySelector('.chpw').dataset.k='x';drawPanel();return}
 if(x=t.closest('[data-chst]')){sendCard({t:'st',i:x.dataset.chst});return}
 if(t.closest('[data-chmx]')){CH.menu=false;CH.panel=null;drawPanel();return}
 if(t.closest('[data-chmapc]')){$c('chMapN').value='늘푸른교회';$c('chMapA').value='경기도 안산시 상록구 수암길 19';return}
 if(t.closest('[data-chmapgo]')){const n=$c('chMapN').value.trim(),a=$c('chMapA').value.trim();if(!n&&!a){alertMsg('장소 이름이나 주소를 적어 주세요.');return}sendCard({t:'map',n,a});return}
 if(t.closest('[data-chmusfind]')){const q=$c('chMusQ').value.trim();if(!q)return;const y=ytId(q);if(y){sendCard({t:'music',v:y,n:'찬양'});return}
  CH.mres=[];const b=t.closest('[data-chmusfind]');b.textContent='찾는 중…';fetch('/api/ytsearch?q='+encodeURIComponent(q)+'&p='+encodeURIComponent('찬양'),{signal:AbortSignal.timeout(12000)}).then(r=>r.json()).then(j=>{CH.mres=(j.list&&j.list.length?j.list:(j.id?[{id:j.id,title:j.title}]:[])).slice(0,5);if(!CH.mres.length)alertMsg('찾지 못했어요. 유튜브 주소를 붙여 넣어 주세요.')}).catch(()=>alertMsg('검색이 안 돼요. 유튜브 주소를 붙여 넣어 주세요.')).finally(()=>{const w=$c('chOv')&&$c('chOv').querySelector('.chpw');if(w){w.dataset.k='x';drawPanel()}});return}
 if(x=t.closest('[data-chmus]')){const r=CH.mres.find(y=>y.id===x.dataset.chmus);sendCard({t:'music',v:x.dataset.chmus,n:r?r.title:'찬양'});return}
 if(x=t.closest('[data-chmp]')){const v=x.dataset.chmp;x.innerHTML='<iframe src="https://www.youtube-nocookie.com/embed/'+E(v)+'?autoplay=1&playsinline=1" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>';x.removeAttribute('data-chmp');return}
 if(x=t.closest('[data-chfx]')){CH.files.splice(+x.dataset.chfx,1);draw('stay');return}
 if(t.closest('[data-chschgo]')){const body=$c('chSchT').value.trim(),dv=$c('chSchD').value;if(!body||!dv){alertMsg('보낼 내용과 시간을 정해 주세요.');return}const at=new Date(dv);if(!(at.getTime()>Date.now()+60000)){alertMsg('지금보다 뒤의 시간으로 정해 주세요.');return}
  phSb().from('chat_sched').insert({room:CH.g.id,uid:myU(),name:myN(),body,send_at:at.toISOString()}).then(async r=>{if(r.error){alertMsg('예약하지 못했어요.');return}alertMsg('예약했어요. 정한 시간 뒤 5분 안에 보내져요.');await loadSch();const w=$c('chOv').querySelector('.chpw');w.dataset.k='x';drawPanel()});return}
 if(x=t.closest('[data-chsdel]')){phSb().from('chat_sched').delete().eq('id',x.dataset.chsdel).then(async()=>{await loadSch();const w=$c('chOv').querySelector('.chpw');w.dataset.k='x';drawPanel()});return}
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
 try{for(const f of fs){CH.imgs.push(await phUpload(f,1280))}}catch(_){alertMsg('사진을 올리지 못했어요.')}CH.busy=false;CH.menu=false;CH.panel=null;draw('stay')});
document.addEventListener('change',async e=>{if(!e.target||e.target.id!=='chFile')return;const fs=[...e.target.files].slice(0,3-CH.files.length);e.target.value='';if(!fs.length)return;CH.busy=true;
 try{for(const f of fs){CH.files.push(await upFile(f))}}catch(er){alertMsg(er&&er.message==='big'?'10MB보다 큰 파일은 올릴 수 없어요.':'파일을 올리지 못했어요. 파일 종류를 확인해 주세요.')}CH.busy=false;CH.menu=false;CH.panel=null;draw('stay')});
document.addEventListener('input',e=>{if(e.target&&e.target.id==='chText'){e.target.style.height='auto';e.target.style.height=Math.min(110,e.target.scrollHeight)+'px'}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&$c('chOv')&&CH.g){load();markRead()}});

/* ===== 1:1 대화 (같은 채팅방 사람끼리, 둘만 보여요) =====
   방 번호는 'dm:두 계정id'(작은 쪽 먼저). 관리자·목사님 화면에는 다른 사람의 1:1이 나오지 않아요.
   지금은 표 규칙이 열려 있어서 서버 잠금 때 '두 사람만 읽기'로 바꿔야 완전해요. */
const allAcc=()=>{const m=new Map();(X().users?X().users():[]).concat(SS().accounts||[]).forEach(a=>{if(a&&a.id&&!m.has(a.id))m.set(a.id,a)});return [...m.values()]};
const accOf=id=>allAcc().find(a=>a.id===id);
const nm1=s=>String(s||'').split(' ')[0];
const dmId=(a,b)=>'dm:'+[a,b].sort().join(':');
const dmOther=room=>{const p=String(room).split(':');return p[1]===myU()?p[2]:p[2]===myU()?p[1]:null};
function dmCands(){const S=SS(),mid=X().myMid(),out=new Map();
 grps().filter(g=>g.ch2&&g.cat!=='전체'&&((g.members||[]).includes(mid)||g.leader===mid)).forEach(g=>{
  (g.members||[]).concat(g.leader?[g.leader]:[]).forEach(id=>{const m=S.members.find(x=>x.id===id);if(!m||m.status==='예시'||id===mid)return;
   allAcc().filter(a=>nm1(a.name)===m.name&&a.id!==myU()).forEach(a=>{const o=out.get(a.id)||{uid:a.id,name:a.name,rooms:[]};if(!o.rooms.includes(g.name))o.rooms.push(g.name);out.set(a.id,o)})})});
 return [...out.values()].sort((x,y)=>x.name.localeCompare(y.name,'ko'))}
function dmAny(){try{return me().role!=='guest'&&dmCands().length>0}catch(_){return false}}
function dmOpen(uid){const a=accOf(uid);if(!a)return;const mid=X().myMid(),om=(SS().members.find(m=>m.name===nm1(a.name))||{}).id;
 open({id:dmId(myU(),uid),name:a.name,cat:'1대1',dm:true,members:[mid,om].filter(Boolean)})}
let DML=[];
async function dmLoad(){const sb=phSb();if(!sb)return;const r=await sb.from('chat_msg').select('room,uid,name,body,card,imgs,files,ts,del').like('room','dm:%').order('ts',{ascending:false}).limit(300);
 const seen=new Map();(r.data||[]).forEach(m=>{if(m.del||!dmOther(m.room)||seen.has(m.room))return;seen.set(m.room,m)});DML=[...seen.values()];dmDraw()}
function dmDraw(){const ov=$c('dmOv');if(!ov)return;const cands=dmCands(),ex=new Set(DML.map(m=>dmOther(m.room)));
 const prev=m=>m.body?m.body.slice(0,30):(m.card?'📍 보냈어요':(m.files||[]).length?'📎 파일':(m.imgs||[]).length?'📷 사진':'');
 const rows=DML.map(m=>{const o=dmOther(m.room),a=accOf(o);return `<button class="dmr" data-dmgo="${E(o)}"><b>${E(a?a.name:'(알 수 없음)')}</b><span>${E((m.uid===myU()?'나: ':'')+prev(m))}</span><i>${E(timeS(m.ts))}</i></button>`}).join('');
 const nw=cands.filter(x=>!ex.has(x.uid)).map(x=>`<button class="dmr" data-dmgo="${E(x.uid)}"><b>${E(x.name)}</b><span>${E(x.rooms.join(' · '))}</span></button>`).join('');
 ov.querySelector('.dmb').innerHTML=(rows?`<div class="dmh">대화 중</div>${rows}`:'')+`<div class="dmh">새로 대화하기</div>${nw||'<p style="padding:8px 14px;color:#667;font-size:14px">새로 대화할 수 있는 사람이 없어요. (같은 채팅방 사람만 가능해요)</p>'}`}
function dmList(){if($c('dmOv'))return;ensureCss();if(!$c('dmCss')){const s=document.createElement('style');s.id='dmCss';s.textContent=`#dmOv{position:fixed;inset:0;z-index:10001;background:#f6faf8;display:flex;flex-direction:column;max-width:900px;margin:0 auto}#dmOv .chh{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#fff;border-bottom:1px solid #dde}#dmOv .chh b{flex:1}#dmOv .chh button{border:0;background:none;font-size:20px;min-height:36px;padding:0 6px}#dmOv .dmb{flex:1;overflow-y:auto}#dmOv .dmh{padding:12px 14px 4px;font-size:13px;color:#667;font-weight:700}#dmOv .dmr{display:grid;grid-template-columns:1fr auto;gap:2px 8px;width:100%;text-align:left;background:#fff;border:0;border-bottom:1px solid #eef;padding:11px 14px;min-height:56px}#dmOv .dmr b{font-size:16px}#dmOv .dmr span{grid-column:1;font-size:13px;color:#667;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}#dmOv .dmr i{grid-row:1;grid-column:2;font-style:normal;font-size:11px;color:#889}`;document.head.appendChild(s)}
 const ov=document.createElement('div');ov.id='dmOv';ov.innerHTML='<div class="chh"><button id="dmBack" aria-label="뒤로">‹</button><b>💌 1:1 대화</b></div><div class="dmb"></div>';document.body.appendChild(ov);history.pushState({dm:1},'');dmDraw();dmLoad()}
document.addEventListener('click',e=>{const t=e.target&&e.target.closest?e.target:null;if(!t)return;
 if(t.closest('[data-dmopen]')){dmList();return}
 if(t.closest('#dmBack')){history.back();return}
 const g=t.closest('[data-dmgo]');if(g){dmOpen(g.dataset.dmgo)}});
window.CHAT={open,close,dmAny,dmList};
})();
