/* 소통방 채팅 (카톡처럼). 방 단위로 켜고 끄며(g.ch2), 글은 Supabase chat_msg 표에 하나씩 저장해요.
   앱 전체 데이터(app_state)와 섞지 않아서 글이 많아져도 저장이 무거워지지 않아요.
   읽음 표시는 chat_read 표(방·사람별 마지막으로 본 시각)로 계산해요.
   화면은 render()와 따로 그리는 전체 화면(#chOv)이라 새 글이 와도 입력하던 글이 안 지워져요. */
(function(){
const X=()=>window.NPCX,SS=()=>X().S,me=()=>X().me(),myName=()=>X().myName(),grps=()=>X().grps(),isLeader=g=>X().isLeader(g),opAdm=()=>X().opAdm(),canMod=()=>X().canMod(),phSb=()=>X().phSb(),phSt=()=>X().phSt(),phUpload=(f,n)=>X().phUpload(f,n),alertMsg=t=>X().alertMsg(t),confirmBox=(a,b,c,d)=>X().confirmBox(a,b,c,d);
const EMO=['👍','❤️','🙏','😂','😮'];
/* 늘푸른 친구들 움직이는 이모티콘(2026-12-23, 집사님 요청): 그림은 emo/e번호.webp(움직임), 고르는 화면은 emo/sheet.jpg 한 장(가로 8칸·세로 4칸, 번호 순서). EMOS 한 줄은 [번호, 말, 누구(EMOG 순서)]. 보낼 때는 사진처럼 imgs에 주소를 넣어요(아직 새 화면을 안 받은 폰에서도 사진으로 보이게). 새로 넣으려면 그림 파일과 sheet.jpg를 올리고 이 목록에 한 줄 추가 */
const EMOG=['늘봄이','믿음이','기쁨이','소망이','사랑이','다 같이'];
const EMOS=[['02','환영해요!',0],['07','최고예요!',0],['15','안아 줄게요',0],['16','야호~!',0],['17','힘내요!',0],['18','감동이에요',0],
 ['03','아멘!',1],['08','큐티했어요?',1],['19','찬양해요',1],['20','오늘의 말씀',1],['21','참 잘했어요',1],['22','정말요?!',1],
 ['01','안녕하세요!',2],['06','좋은 아침!',2],['11','생일 축하해요!',2],['12','저요! 저요!',2],['13','빼꼼~',2],['14','ㅋㅋㅋㅋ',2],
 ['04','기도할게요',3],['09','잘 자요',3],['23','감사합니다',3],['24','부탁해요~',3],['25','죄송해요',3],['26','행복해요~',3],
 ['05','사랑해유~',4],['10','고마워유~',4],['27','힘내유~!',4],['28','웃겨유 ㅋㅋ',4],['29','괜찮아유~',4],['30','밥 먹었슈?',4],
 ['31','메리 크리스마스!',5],['32','새해 복 많이 받으세요!',5]];
const emoOf=u=>{const m=/^\/?emo\/e(\d\d)\.webp$/.exec(String(u||''));return m?EMOS.find(x=>x[0]===m[1])||null:null};
const emoOnly=m=>!!m&&!m.body&&!(m.files||[]).length&&!m.card&&(m.imgs||[]).length===1&&!!emoOf(m.imgs[0]);
const sumOf=m=>m.body||(emoOnly(m)?'😊 '+emoOf(m.imgs[0])[1]:'📷 사진');
const CH={g:null,msgs:[],reads:{},ch:null,more:true,q:'',sel:null,reply:null,edit:null,imgs:[],files:[],menu:false,panel:null,mres:[],sch:[],pinOpen:false,busy:false,err:''};
const $c=id=>document.getElementById(id);
const E=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const myU=()=>SS().user, myN=()=>myName();
const eTxt=e=>{try{return e?' ('+[e.code,e.message,'계정 '+myU()].filter(Boolean).join(' · ')+')':''}catch(_){return ''}};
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
#chOv .chb a.chlk{color:#0b5fa5;text-decoration:underline;word-break:break-all}
#chOv .chm{font-size:11px;color:#4a5b6b;white-space:nowrap;text-align:right}#chOv .chm b{color:#e58a00;display:block}#chOv .chm i{display:block;font-style:normal;color:#7a8794}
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
#chOv .chb.emo,#chOv .chr.me .chb.emo{background:none;padding:0}#chOv .chb img.chemo{width:150px;height:150px;border-radius:18px;margin:0}#chOv .chemt{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 8px}#chOv .chemt button{flex:0 0 auto;border:1px solid #ccd;background:#fff;border-radius:999px;padding:6px 12px;font-size:13px;min-height:34px;white-space:nowrap;color:#2a3a34}#chOv .chemt button.on{background:#0E8F87;border-color:#0E8F87;color:#fff;font-weight:700}#chOv .chemg{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;max-height:250px;overflow:auto}#chOv .chemg button{border:0;border-radius:14px;padding:0;aspect-ratio:1/1;background:#eef1f4 url(emo/sheet.jpg) no-repeat;background-size:800% 400%}#chOv .chst{width:150px;border-radius:16px;padding:8px 6px 10px;text-align:center}#chOv .chst svg{width:130px;height:126px;display:block;margin:0 auto}#chOv .chst b{display:block;margin-top:6px;font-size:15px;color:#2a3a34}#chOv .chstg{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;max-height:230px;overflow:auto;margin-top:6px}#chOv .chstg button{border:0;border-radius:12px;padding:8px 2px;font-size:11px;color:#2a3a34}#chOv .chstg button svg{width:100%;height:60px;display:block}#chOv .chcard{border-radius:10px;background:rgba(0,0,0,.05);padding:8px 10px;margin:2px 0}#chOv .chcard a{display:inline-block;margin:6px 8px 0 0;color:#0b6fb5;font-weight:700;text-decoration:none}
#chOv .chmus img{width:100%;border-radius:8px;display:block}#chOv .chmus iframe{width:100%;aspect-ratio:16/9;border:0;border-radius:8px}
#chOv .chfile{display:block;background:rgba(0,0,0,.05);border-radius:8px;padding:6px 9px;margin:3px 0;color:#0b6fb5;text-decoration:none;word-break:break-all}
#chOv .chlb{position:fixed;inset:0;background:#000;z-index:10;display:flex;align-items:center;justify-content:center}#chOv .chlb img{max-width:100%;max-height:100%}
`;document.head.appendChild(s)}
/* 글 속의 주소(http://, https://)는 누르면 새 창으로 열려요. 주소가 아닌 부분만 글자 바꾸기·@이름 표시를 해요(2026-12-23) */
function mentionHtml(t,g){const ns=memNames(g).sort((a,b)=>b.length-a.length),men=x=>{let h=E(x);ns.forEach(n=>{h=h.split('@'+E(n)).join('<span class="chmen">@'+E(n)+'</span>')});return h};
 return String(t).split(/(https?:\/\/[A-Za-z0-9\-._~:\/?#@!$&()*+,;=%]+)/g).map((x,i)=>{if(i%2===0)return men(x);const m=x.match(/[.,!?:;)]+$/),tail=m?m[0]:'',u=tail?x.slice(0,-tail.length):x;return '<a class="chlk" href="'+E(u)+'" target="_blank" rel="noopener">'+E(u)+'</a>'+men(tail)}).join('')}
const STKS=(()=>{
const G='#7ccf6a',GD='#3b8f36',L='#b4e69f',INK='#25382a';
const sp=(x,y,s,c)=>`<path d="M${x} ${y-s}l${s*.28} ${s*.72} ${s*.72} ${s*.28}-${s*.72} ${s*.28}-${s*.28} ${s*.72}-${s*.28}-${s*.72}-${s*.72}-${s*.28} ${s*.72}-${s*.28}z" fill="${c||'#ffcf2e'}"/>`;
const ht=(x,y,s,c)=>`<path transform="translate(${x},${y}) scale(${s})" d="M0 8C-14-4-6-16 0-8 6-16 14-4 0 8z" fill="${c||'#ff6f8e'}"/>`;
const nt=(x,y,c)=>`<g transform="translate(${x},${y})" fill="${c||'#3a6fd8'}" stroke="${c||'#3a6fd8'}" stroke-width="2.4" stroke-linecap="round"><ellipse cx="0" cy="0" rx="4.6" ry="3.4" stroke="none"/><path d="M4.2 0V-15l8 3.5" fill="none"/></g>`;
const dots=(a)=>a.map(([x,y,c,r])=>`<rect x="${x}" y="${y}" width="5" height="5" rx="1" fill="${c}" transform="rotate(${r} ${x} ${y})"/>`).join('');
const arm=(x,y,r)=>`<ellipse cx="${x}" cy="${y}" rx="7" ry="12" transform="rotate(${r} ${x} ${y})" fill="${G}" stroke="${GD}" stroke-width="2.5"/>`;
const hand=(x,y,r)=>`<circle cx="${x}" cy="${y}" r="${r||7}" fill="${L}" stroke="${GD}" stroke-width="2.5"/>`;
const EYE={open:`<circle cx="47" cy="64" r="4.6" fill="${INK}"/><circle cx="73" cy="64" r="4.6" fill="${INK}"/><circle cx="48.6" cy="62.4" r="1.5" fill="#fff"/><circle cx="74.6" cy="62.4" r="1.5" fill="#fff"/>`,
 happy:`<path d="M41 67q6-10 12 0M67 67q6-10 12 0" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/>`,
 closed:`<path d="M41 63q6 6 12 0M67 63q6 6 12 0" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/>`,
 star:`<g fill="#ffcf2e" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"><path d="M47 56l2.4 5.6 5.6 2.4-5.6 2.4L47 72l-2.4-5.6L39 64l5.6-2.4z"/><path d="M73 56l2.4 5.6 5.6 2.4-5.6 2.4L73 72l-2.4-5.6L65 64l5.6-2.4z"/></g>`,
 sad:`<path d="M41 65q6-6 12 0M67 65q6-6 12 0" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/><path d="M45 70q-3 6 0 8q3-2 0-8zM75 70q-3 6 0 8q3-2 0-8z" fill="#8fcaf5"/>`};
const MOU={smile:`<path d="M52 76q8 9 16 0" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>`,
 open:`<path d="M50 74q10 17 20 0z" fill="#d4574f" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><path d="M55 83q5-4 10 0q-5 3-10 0z" fill="#ff9aa2"/>`,
 flat:`<path d="M54 78h12" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>`,
 o:`<ellipse cx="60" cy="79" rx="3.6" ry="4.4" fill="#d4574f" stroke="${INK}" stroke-width="2"/>`};
const SUN=`<g stroke="#f5a623" stroke-width="3" stroke-linecap="round"><path d="M22 4v5M22 39v5M4 22h5M35 22h5M9 9l3.5 3.5M31.5 31.5L35 35M9 35l3.5-3.5M31.5 12.5L35 9"/></g><circle cx="22" cy="22" r="10" fill="#ffd54a" stroke="#f5a623" stroke-width="2.5"/>`;
const MOON=`<path d="M100 8a15 15 0 1 0 8 24a12 12 0 0 1-8-24z" fill="#ffe27a" stroke="#e0b73e" stroke-width="2"/>`;
const CROSS=`<g fill="#f0b429" stroke="#b98412" stroke-width="1.5" stroke-linejoin="round"><rect x="57" y="0" width="6" height="26" rx="1.5"/><rect x="49" y="7" width="22" height="6" rx="1.5"/></g>`;
const FLAME=`<path d="M60 -2c9 9 12 16 7 24-2-4-4-4-7-2-3-2-5-2-7 2-5-8-2-15 7-24z" fill="#ff8a2b" stroke="#e0561a" stroke-width="2" stroke-linejoin="round"/><path d="M60 10c4 5 5 8 2 12-1-2-2-2-2-2s-1 0-2 2c-3-4-2-7 2-12z" fill="#ffd54a"/>`;
const DOVE=`<g transform="translate(8,6)"><ellipse cx="24" cy="20" rx="14" ry="8" fill="#fff" stroke="#9db4c8" stroke-width="2"/><path d="M22 18c-6-12-14-12-18-8c6 0 10 4 14 10z" fill="#fff" stroke="#9db4c8" stroke-width="2" stroke-linejoin="round"/><circle cx="35" cy="14" r="6" fill="#fff" stroke="#9db4c8" stroke-width="2"/><path d="M40 13l6 2-6 2z" fill="#f5a623"/><circle cx="36" cy="13" r="1.4" fill="${INK}"/><path d="M12 26l-8 8c4 0 8-2 10-5z" fill="#fff" stroke="#9db4c8" stroke-width="2" stroke-linejoin="round"/><path d="M44 28c-4-3-8-2-9 1 4 2 7 1 9-1z" fill="#7ccf6a" stroke="${GD}" stroke-width="1.5"/></g>`;
const CHURCH=`<g transform="translate(3,14)"><rect x="2" y="18" width="30" height="22" fill="#f3e9d8" stroke="#a58b66" stroke-width="2"/><path d="M-2 20L17 4l19 16z" fill="#d9695f" stroke="#a5453d" stroke-width="2" stroke-linejoin="round"/><rect x="13" y="28" width="8" height="12" rx="4" fill="#8a5a3a"/><rect x="15.4" y="-8" width="3.2" height="11" fill="#f0b429"/><rect x="12" y="-5" width="10" height="3" fill="#f0b429"/></g>`;
const BOOK=`<g><rect x="38" y="84" width="44" height="26" rx="3" fill="#b8793a" stroke="#7a4a1c" stroke-width="2.5"/><rect x="41" y="87" width="17" height="20" fill="#fffaf0"/><rect x="62" y="87" width="17" height="20" fill="#fffaf0"/><path d="M60 86v22" stroke="#7a4a1c" stroke-width="2"/><path d="M44 93h10M44 98h10M65 93h10M65 98h10" stroke="#c9b99a" stroke-width="1.6"/></g>`;
const HAT=`<path d="M60 -4L46 30h28z" fill="#ff7aa8" stroke="#d94a7d" stroke-width="2.5" stroke-linejoin="round"/><circle cx="60" cy="-4" r="5" fill="#ffd54a"/><path d="M52 18l16 0M49 26l22 0" stroke="#fff" stroke-width="2.4"/>`;
const D={
amen:['closed','smile','fold',sp(22,30,9)+sp(100,24,7)+sp(96,52,5)],
hall:['star','open','up',dots([[14,20,'#ff6f8e',20],[100,14,'#3a6fd8',-20],[8,48,'#ffd54a',10],[108,44,'#7ccf6a',35]])+sp(60,12,8)],
love:['happy','smile','heart',ht(60,26,1.8)],
sprout:['open','smile','fist',sp(20,34,8)+'<path d="M4 76h10M2 84h10" stroke="#9bb59a" stroke-width="3" stroke-linecap="round"/>'],
pray:['closed','flat','fold',`<circle cx="60" cy="16" r="22" fill="#fff3b8" opacity=".7"/>`+sp(60,16,9,'#f0b429')],
bless:['happy','smile','up',sp(18,22,10)+sp(102,18,8)+sp(60,10,7)+sp(104,60,5)],
praise:['open','open','wave',nt(16,28)+nt(30,12,'#e0568a')+nt(104,22,'#3a6fd8')],
word:['happy','smile','hold',BOOK],
peace:['closed','smile','down',DOVE],
cross:['closed','smile','fold',CROSS],
morning:['happy','open','wave',SUN],
thanks:['closed','smile','fold',ht(20,32,1,'#ff6f8e')+ht(100,24,.8,'#ff9ab0')+ht(104,60,.6,'#ff6f8e')],
fight:['open','smile','fist','<path d="M100 28l8-6M104 38h10M98 48l9 5" stroke="#f5733b" stroke-width="3" stroke-linecap="round"/>'+sp(16,30,8)],
fire:['star','open','up',FLAME],
church:['happy','smile','wave',CHURCH],
light:['closed','smile','fold',`<circle cx="60" cy="60" r="56" fill="#fff0b0" opacity=".55"/>`+sp(20,22,9)+sp(100,26,8)+sp(60,8,7)],
joy:['happy','open','up',dots([[12,24,'#ff6f8e',20],[100,10,'#3a6fd8',-20],[14,58,'#ffd54a',10],[106,50,'#7ccf6a',35],[30,6,'#a77bf0',15],[88,30,'#ff9a3b',-10]])],
night:['closed','smile','down',MOON+sp(16,18,6)+sp(40,8,4)+`<text x="86" y="52" font-size="16" font-weight="800" fill="#6b6bd1" font-family="sans-serif">z</text><text x="96" y="40" font-size="12" font-weight="800" fill="#6b6bd1" font-family="sans-serif">z</text>`],
prayreq:['sad','flat','fold',`<path d="M10 22a9 9 0 0 1 17-4a8 8 0 0 1 13 2a7 7 0 0 1-2 14H15a8 8 0 0 1-5-12z" fill="#dfe8f2" stroke="#9db4c8" stroke-width="2"/>`+ht(100,24,.7,'#ff9ab0')],
birthday:['happy','open','up',HAT+dots([[12,30,'#ff6f8e',20],[100,24,'#3a6fd8',-20],[10,64,'#ffd54a',10],[108,60,'#7ccf6a',35]])]
};
const back=(a)=>{if(a==='down')return arm(26,84,12)+arm(94,84,-12);if(a==='up')return arm(22,56,-38)+arm(98,56,38);if(a==='heart')return arm(30,52,-24)+arm(90,52,24);if(a==='fist')return arm(26,84,12)+arm(97,62,28);if(a==='wave')return arm(26,84,12)+arm(98,62,30);if(a==='hold')return arm(30,90,-10)+arm(90,90,10);return arm(26,86,10)+arm(94,86,-10)};
const front=(a)=>{if(a==='fold')return hand(54,92,8)+hand(66,92,8);if(a==='fist')return hand(103,50,8);if(a==='wave')return hand(104,50,7);if(a==='heart')return hand(24,40,7)+hand(96,40,7);if(a==='up')return hand(16,42,7)+hand(104,42,7);if(a==='hold')return hand(42,96,6)+hand(78,96,6);return ''};
return function(id){const d=D[id];if(!d)return '';const [e,m,a,p]=d;
 const behind=/^<circle cx="60" cy="(60|16)"/.test(p)?p.match(/^<circle[^>]*\/>/)[0]:'';const rest=behind?p.slice(behind.length):p;
 return `<svg viewBox="-4 -6 128 124" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${behind}${back(a)}<ellipse cx="46" cy="108" rx="10" ry="5" fill="${GD}"/><ellipse cx="74" cy="108" rx="10" ry="5" fill="${GD}"/><ellipse cx="60" cy="76" rx="36" ry="32" fill="${G}" stroke="${GD}" stroke-width="3"/><ellipse cx="60" cy="86" rx="22" ry="17" fill="${L}" opacity=".6"/><path d="M58 45C50 30 36 28 30 34c2 12 14 18 28 11z" fill="${G}" stroke="${GD}" stroke-width="2.5" stroke-linejoin="round"/><path d="M62 45C70 30 84 28 90 34c-2 12-14 18-28 11z" fill="${G}" stroke="${GD}" stroke-width="2.5" stroke-linejoin="round"/><path d="M60 46v-6" stroke="${GD}" stroke-width="3" stroke-linecap="round"/><circle cx="37" cy="74" r="5.5" fill="#ff9aa8" opacity=".65"/><circle cx="83" cy="74" r="5.5" fill="#ff9aa8" opacity=".65"/>${EYE[e]}${MOU[m]}${front(a)}${m==='x'?'':''}${rest}</svg>`}})();

const STK=[['amen','아멘!','#fff4d6'],['hall','할렐루야!','#ffe9e0'],['love','주님 사랑해요','#ffe3ea'],['sprout','늘푸른 파이팅!','#e3f6e6'],['pray','기도할게요','#efe7ff'],['bless','축복해요','#fff8d0'],['praise','찬양해요','#e4efff'],['word','말씀 감사해요','#f2ece0'],['peace','평안하세요','#e6f4fb'],['cross','십자가의 사랑','#f0f0f4'],['morning','좋은 아침!','#fff1d2'],['thanks','감사합니다','#fff0d9'],['fight','힘내세요!','#ffe8d6'],['fire','성령 충만!','#ffe2d6'],['church','주일에 만나요','#e9eefc'],['light','빛 가운데','#fdf3d9'],['joy','기뻐해요','#fff3cf'],['night','평안한 밤','#e8e8fa'],['prayreq','기도 부탁해요','#e8eef5'],['birthday','생일 축하해요','#ffe6f0']];
function cardHtml(k){if(!k)return '';
 if(k.t==='st'){const x=STK.find(y=>y[0]===k.i);return x?`<div class="chst" style="background:${x[2]}">${STKS(x[0])}<b>${E(x[1])}</b></div>`:''}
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
  const eo=emoOnly(m);const body=(m.imgs||[]).map(u=>{const em=emoOf(u);return em?`<img class="chemo" src="${E(u)}" alt="이모티콘 ${E(em[1])}" width="150" height="150">`:`<img src="${E(u)}" alt="" data-chimg="${E(u)}" loading="lazy">`}).join('')+(m.files||[]).map(f=>`<a class="chfile" href="${E(f.u)}" target="_blank" rel="noopener">📎 ${E(f.n)}</a>`).join('')+cardHtml(m.card)+(m.body?mentionHtml(m.body,g):'');
  const act=CH.sel===m.id?`<div class="cha" style="${me_?'align-self:flex-end':''}"><button data-chrp="${m.id}">↩ 답장</button>${EMO.map(e=>`<button data-chrx="${m.id}|${e}">${e}</button>`).join('')}<button data-chcp="${m.id}">📋 복사</button>${me_&&m.body?`<button data-ched="${m.id}">✏️ 수정</button>`:''}${staff(g)?`<button data-chpn="${m.id}">${m.pinned?'📌 공지 내리기':'📌 공지로'}</button>`:''}${me_||staff(g)?`<button data-chdl="${m.id}">🗑 삭제</button>`:''}</div>`:'';
  return h+`<div class="chr ${me_?'me':''}"><div style="max-width:78%;display:flex;flex-direction:column;${me_?'align-items:flex-end':''}">${me_?'':`<div class="chn">${E(m.name)}</div>`}<div class="chb${eo?' emo':''}" data-chsel="${m.id}">${rep?`<div class="chq">${E(rep.name)}: ${E(sumOf(rep).slice(0,40))}</div>`:''}${body}${rxh?`<div class="chrx">${rxh}</div>`:''}</div>${act}</div><div class="chm">${un?`<b>${un}</b>`:''}${mr._ed?'<i>수정됨</i>':''}${timeS(m.ts)}</div></div>`}).join('');
 const more=CH.more&&!CH.q&&CH.msgs.length>=60?'<button class="chmore" id="chMore">이전 대화 더 보기</button>':'';
 L?(L.innerHTML=more+(rows||`<p style="text-align:center;margin-top:40px;color:#33475b">${CH.err?E(CH.err):'첫 메시지를 남겨 보세요.'}</p>`)):0;
 const pb=ov.querySelector('.chpinw');if(pb)pb.innerHTML=pin?`<div class="chpin" id="chPin">📌 ${E(sumOf(pin).slice(0,CH.pinOpen?500:60))} <small style="color:#999">— ${E(pin.name)}</small></div>`:'';
 const go=$c('chGo');if(go)go.textContent=CH.edit?'고치기':'보내기';const pl=$c('chPlus');if(pl){pl.disabled=!!CH.edit;pl.style.opacity=CH.edit?'.35':''}/* 고치는 중에는 사진·파일을 더하지 않아요 */
 const rp=ov.querySelector('.chrepw');if(rp)rp.innerHTML=CH.edit?`<div class="chrep"><span>✏️ 내 글 고치는 중</span><button data-chedx style="border:0;background:none">✕ 취소</button></div>`:CH.reply?`<div class="chrep"><span>↩ ${E(CH.reply.name)}: ${E(sumOf(CH.reply).slice(0,40))}</span><button data-chrpx style="border:0;background:none">✕</button></div>`:'';
 const th=ov.querySelector('.chthw');if(th)th.innerHTML=(CH.imgs.length?`<div class="chth">${CH.imgs.map(u=>`<img src="${E(u)}" alt="">`).join('')}</div>`:'')+CH.files.map((f,i)=>`<div class="chrep"><span>📎 ${E(f.n)}</span><button data-chfx="${i}" style="border:0;background:none">✕</button></div>`).join('');
 drawPanel();
 if(L){if(keep==='bottom'||(keep!=='stay'&&atEnd))L.scrollTop=L.scrollHeight;else L.scrollTop=y}}
function drawPanel(){const ov=$c('chOv');const w=ov&&ov.querySelector('.chpw');if(!w)return;const act=w.dataset.k;
 if(!CH.menu){w.innerHTML='';w.dataset.k='';return}
 const k=CH.panel||'menu';if(act===k)return;w.dataset.k=k;
 if(k==='menu'){w.innerHTML='<div class="chpanel"><div class="chgrid"><button data-chm="pic"><i>📷</i>사진</button><button data-chm="file"><i>📎</i>파일</button><button data-chm="map"><i>📍</i>지도</button><button data-chm="music"><i>🎵</i>뮤직</button><button data-chm="sched"><i>⏰</i>예약</button><button data-chm="st"><i>😊</i>스티커</button></div></div>';return}
 if(k==='st'){const tb=CH.emoTab||0;w.innerHTML='<div class="chpanel"><b>😊 늘푸른 친구들</b> <span style="font-size:12px;color:#556">누르면 바로 보내요</span><div class="chemt">'+EMOG.map((n,i)=>`<button data-chemt="${i}"${i===tb?' class="on"':''}>${E(n)}</button>`).join('')+`<button data-chemt="9"${tb===9?' class="on"':''}>교회 스티커</button></div>`+(tb===9?'<div class="chstg">'+STK.map(x=>`<button data-chst="${x[0]}" style="background:${x[2]}">${STKS(x[0])}${E(x[1])}</button>`).join('')+'</div>':'<div class="chemg">'+EMOS.filter(x=>x[2]===tb).map(x=>{const n=+x[0]-1;return `<button data-chemo="${x[0]}" aria-label="${E(x[1])}" title="${E(x[1])}" style="background-position:${(n%8)/7*100}% ${Math.floor(n/8)/3*100}%"></button>`}).join('')+'</div>')+'<button class="g" data-chmx style="margin-top:6px">닫기</button></div>';return}
 if(k==='map'){w.innerHTML='<div class="chpanel"><b>📍 장소 보내기</b><input id="chMapN" placeholder="장소 이름 (예: 늘푸른교회)"><input id="chMapA" placeholder="주소 (예: 경기도 안산시 상록구 수암길 19)"><button class="g" data-chmapc>교회 넣기</button><button class="p" data-chmapgo>보내기</button><button class="g" data-chmx>닫기</button></div>';return}
 if(k==='music'){w.innerHTML='<div class="chpanel"><b>🎵 찬양 보내기</b><input id="chMusQ" placeholder="찬양 제목 또는 유튜브 주소"><button class="p" data-chmusfind>찾기</button><button class="g" data-chmx>닫기</button><div id="chMusR">'+CH.mres.map(r=>`<button class="g" style="display:block;width:100%;text-align:left" data-chmus="${E(r.id)}">${E(r.title)}</button>`).join('')+'</div></div>';return}
 if(k==='sched'){const mine=CH.sch.map(x=>`<div style="display:flex;justify-content:space-between;gap:6px;margin:4px 0;font-size:14px"><span>⏰ ${new Date(x.send_at).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit'})} — ${E((x.body||'').slice(0,30))}</span><button data-chsdel="${x.id}" style="border:0;background:none">🗑</button></div>`).join('');
  w.innerHTML='<div class="chpanel"><b>⏰ 예약메시지</b><textarea id="chSchT" rows="2" placeholder="보낼 내용"></textarea><input type="datetime-local" id="chSchD"><div style="font-size:12px;color:#556">정한 시간 뒤 5분 안에 자동으로 보내져요. 내 이름으로 올라가요.</div><button class="p" data-chschgo>예약하기</button><button class="g" data-chmx>닫기</button>'+(mine?'<div style="margin-top:8px"><b style="font-size:14px">내 예약</b>'+mine+'</div>':'')+'</div>'}}
async function loadSch(){const sb=phSb();if(!sb||!CH.g)return;const r=await sb.from('chat_sched').select('*').eq('room',CH.g.id).eq('uid',myU()).eq('sent',false).order('send_at',{ascending:true});CH.sch=r.data||[]}
async function upFile(f){const sb=phSt();if(!sb)throw new Error('nosb');if(f.size>10*1024*1024)throw new Error('big');const ext=((f.name.match(/\.([A-Za-z0-9]{1,5})$/)||[])[1]||'bin').toLowerCase();const rnd=[...crypto.getRandomValues(new Uint8Array(12))].map(x=>x.toString(16).padStart(2,'0')).join('');const path='chat/'+rnd+'.'+ext;const r=await sb.storage.from('photos').upload(path,f,{contentType:f.type||'application/octet-stream'});if(r.error)throw r.error;return {u:sb.storage.from('photos').getPublicUrl(path).data.publicUrl,n:f.name,s:f.size}}
async function sendCard(card,body){const sb=phSb();if(!sb||CH.busy)return;CH.busy=true;const {data,error}=await sb.from('chat_msg').insert({room:CH.g.id,uid:myU(),name:myN(),body:body||'',card}).select().single();CH.busy=false;if(error){alertMsg('보내지 못했어요. 잠시 뒤 다시 눌러 주세요.'+eTxt(error));return}
 if(!CH.msgs.some(x=>x.id===data.id))CH.msgs.push(data);CH.menu=false;CH.panel=null;draw('bottom');markRead();pushChat(data.id)}
async function sendEmo(id){const sb=phSb();if(!sb||CH.busy||!CH.g||!EMOS.some(x=>x[0]===id))return;CH.busy=true;const {data,error}=await sb.from('chat_msg').insert({room:CH.g.id,uid:myU(),name:myN(),body:'',imgs:['emo/e'+id+'.webp']}).select().single();CH.busy=false;if(error){alertMsg('보내지 못했어요. 잠시 뒤 다시 눌러 주세요.'+eTxt(error));return}
 if(!CH.msgs.some(x=>x.id===data.id))CH.msgs.push(data);CH.menu=false;CH.panel=null;draw('bottom');markRead();pushChat(data.id)}
function pushChat(id){try{fetch('/api/push',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'chat',room:CH.g.id,id})}).catch(()=>{})}catch(_){}}
function ytId(s){const m=String(s||'').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);return m?m[1]:/^[\w-]{11}$/.test(s)?s:''}
async function markRead(){const sb=phSb();if(!sb||!CH.g)return;const now=new Date().toISOString();CH.reads[myU()]=now;try{await sb.from('chat_read').upsert({room:CH.g.id,uid:myU(),seen:now})}catch(_){}}
async function load(older){const sb=phSb();if(!sb){CH.err='연결이 안 돼요. 잠시 뒤 다시 열어 주세요.';draw();return}
 let q=sb.from('chat_msg').select('*').eq('room',CH.g.id).order('ts',{ascending:false}).limit(60);
 if(older&&CH.msgs.length){const o=CH.msgs.reduce((a,b)=>a.ts<b.ts?a:b);q=q.lt('ts',o.ts)}
 const {data,error}=await q;if(error){CH.err='채팅 저장소가 아직 준비되지 않았어요. 관리자에게 알려 주세요.'+eTxt(error);draw();return}
 CH.err='';if(older&&(!data||data.length<60))CH.more=false;(data||[]).forEach(m=>{if(!CH.msgs.some(x=>x.id===m.id))CH.msgs.push(m)});
 const r=await sb.from('chat_read').select('uid,seen').eq('room',CH.g.id);if(r.data)r.data.forEach(x=>{CH.reads[x.uid]=x.seen});
 draw(older?'stay':'bottom')}
function sub(){const sb=phSb();if(!sb||!CH.g)return;CH.ch=sb.channel('ch-'+CH.g.id)
 .on('postgres_changes',{event:'*',schema:'public',table:'chat_msg',filter:'room=eq.'+CH.g.id},p=>{const m=p.new;if(!m||!m.id)return;const i=CH.msgs.findIndex(x=>x.id===m.id);if(i>=0)CH.msgs[i]=m;else CH.msgs.push(m);draw();if(m.uid!==myU())markRead()})
 .on('postgres_changes',{event:'*',schema:'public',table:'chat_read',filter:'room=eq.'+CH.g.id},p=>{const r=p.new;if(r&&r.uid){CH.reads[r.uid]=r.seen;draw('stay')}})
 .subscribe()}
async function send(){if(CH.edit)return saveEdit();const sb=phSb();const t=$c('chText');const body=(t.value||'').trim();if((!body&&!CH.imgs.length&&!CH.files.length)||CH.busy||!sb)return;CH.busy=true;
 const row={room:CH.g.id,uid:myU(),name:myN(),body,imgs:CH.imgs,files:CH.files,reply:CH.reply?CH.reply.id:null};
 const {data,error}=await sb.from('chat_msg').insert(row).select().single();CH.busy=false;
 if(error){alertMsg('보내지 못했어요. 잠시 뒤 다시 눌러 주세요.'+eTxt(error));return}
 t.value='';t.style.height='';CH.imgs=[];CH.files=[];CH.menu=false;CH.panel=null;CH.reply=null;if(!CH.msgs.some(x=>x.id===data.id))CH.msgs.push(data);draw('bottom');markRead();
 pushChat(data.id)}
/* 내 글 고치기(2026-12-24 집사님 요청): 메뉴 「✏️ 수정」 → 입력칸에 그 글이 들어오고 「고치기」로 저장해요. 글자(body)만 바꿔요(사진·파일은 그대로).
   「수정됨」 표시는 표에 칸을 더하지 않고 공감 칸(react) 안에 `_ed: 고친 시각(숫자)`으로 적어요. 공감 그리기는 정해 둔 이모지 칸만 읽고,
   공감 누르기도 다른 칸은 그대로 두어서, 새 화면을 아직 안 받은 폰에서도 문제없이 글만 바뀌어 보여요.
   쓰던 글(draft)은 고치기를 끝내거나 취소하면 입력칸에 되돌려요. */
function endEdit(){const t=$c('chText'),ed=CH.edit;CH.edit=null;if(t){t.value=(ed&&ed.draft)||'';t.style.height='';if(t.value){t.style.height='auto';t.style.height=Math.min(110,t.scrollHeight)+'px'}}draw('stay')}
async function saveEdit(){const sb=phSb(),t=$c('chText'),ed=CH.edit;if(!ed||CH.busy||!sb||!t)return;const m=CH.msgs.find(x=>x.id===ed.id),body=(t.value||'').trim();
 if(!m||m.del||m.uid!==myU()){endEdit();alertMsg('고칠 글이 없어요. 이미 지워진 글이에요.');return}
 if(!body){alertMsg('내용을 적어 주세요.\n글을 없애려면 글을 누르고 「🗑 삭제」를 눌러요.');return}
 if(body===m.body){endEdit();return}
 CH.busy=true;const {data,error}=await sb.from('chat_msg').update({body,react:Object.assign({},m.react||{},{_ed:Date.now()})}).eq('id',ed.id).select().single();CH.busy=false;
 if(error){alertMsg('고치지 못했어요. 잠시 뒤 다시 눌러 주세요.'+eTxt(error));return}
 const i=CH.msgs.findIndex(x=>x.id===ed.id);if(i>=0)CH.msgs[i]=data;endEdit()}
async function patch(id,f){const sb=phSb();const {data,error}=await sb.from('chat_msg').update(f).eq('id',id).select().single();if(error){alertMsg('처리하지 못했어요.');return}const i=CH.msgs.findIndex(x=>x.id===id);if(i>=0)CH.msgs[i]=data;draw('stay')}
function open(g){if(CH.g&&$c('chOv'))return;ensureCss();Object.assign(CH,{g,msgs:[],reads:{},more:true,q:'',sel:null,reply:null,edit:null,imgs:[],files:[],menu:false,panel:null,mres:[],sch:[],pinOpen:false,busy:false,err:''});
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
 if(x=t.closest('[data-chemt]')){CH.emoTab=+x.dataset.chemt;const pw=$c('chOv').querySelector('.chpw');if(pw)pw.dataset.k='x';drawPanel();return}
 if(x=t.closest('[data-chemo]')){sendEmo(x.dataset.chemo);return}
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
 if(x=t.closest('[data-ched]')){const m=CH.msgs.find(y=>y.id===x.dataset.ched),tx=$c('chText');CH.sel=null;if(!m||m.del||m.uid!==myU()||!m.body||!tx){draw('stay');return}
  CH.edit={id:m.id,draft:CH.edit?CH.edit.draft:tx.value};CH.reply=null;CH.menu=false;CH.panel=null;tx.value=m.body;tx.style.height='auto';tx.style.height=Math.min(110,tx.scrollHeight)+'px';draw('stay');tx.focus();return}
 if(t.closest('[data-chedx]')){endEdit();return}
 if(x=t.closest('[data-chrp]')){if(CH.edit)endEdit();const m=CH.msgs.find(y=>y.id===x.dataset.chrp);CH.reply=m?{id:m.id,name:m.name,body:m.body,imgs:m.imgs,files:m.files,card:m.card}:null;CH.sel=null;draw('stay');$c('chText').focus();return}
 if(t.closest('[data-chrpx]')){CH.reply=null;draw('stay');return}
 if(x=t.closest('[data-chcp]')){const m=CH.msgs.find(y=>y.id===x.dataset.chcp);try{navigator.clipboard.writeText(m.body||'');alertMsg('복사했어요.')}catch(_){}CH.sel=null;draw('stay');return}
 if(x=t.closest('[data-chpn]')){const m=CH.msgs.find(y=>y.id===x.dataset.chpn);CH.sel=null;if(!m)return;
  const olds=CH.msgs.filter(y=>y.pinned&&y.id!==m.id);if(!m.pinned)olds.forEach(o=>patch(o.id,{pinned:false}));patch(m.id,{pinned:!m.pinned});return}
 if(x=t.closest('[data-chdl]')){const id=x.dataset.chdl;confirmBox('메시지 지우기','이 메시지를 지울까요?',()=>{CH.sel=null;patch(id,{del:true})});return}
 if(x=t.closest('[data-chsel]')){if(t.closest('a'))return;/* 글 속 주소·파일을 누를 때는 메뉴를 열지 않아요 */const id=x.dataset.chsel;CH.sel=CH.sel===id?null:id;draw('stay');return}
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
