import {createSky,valid,midnight,JANUARY} from './sky.js'
const VIDEO='', $=q=>document.querySelector(q), el=id=>$('#'+id), txt=(id,v)=>el(id).textContent=v
const params=new URLSearchParams(location.search),start=Date.now(),epoch=Date.parse((params.get('now')||'').replace(' ','+'))||start
const now=()=>epoch+Date.now()-start,seconds=()=>(now()-day)/1000,dhaka=(plus=0)=>new Date(now()+21600000+plus*864e5).toISOString().slice(0,10)
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
let date,day,light,fixed,en=false,dusk=false,playing=true,live=false,selected=null,enabled=false,ac,order,field,lo,hi,t,previous,transition=0,from=0,readyAt=0,near=''
const title=document.title
const L=(a,b)=>en?b:a,N=n=>en?String(n):String(n).replace(/\d/g,c=>'০১২৩৪৫৬৭৮৯'[c]),name=d=>en?d.en:d.bn
function stamp(s){let n=Math.floor(s);return N((Math.floor(n/3600)%12||12)+':'+String(Math.floor(n/60)%60).padStart(2,0)+':'+String(n%60).padStart(2,0))}
const hm=s=>stamp(s).slice(0,-3)
function span(s){
 const h=Math.floor(s/3600),m=Math.floor(s/60)%60,r=Math.floor(s%60),one=(n,b,e)=>L(N(n)+' '+b,n+' '+e+(n===1?'':'s'))
 return (h?[one(h,'ঘণ্টা','hour'),m&&one(m,'মিনিট','minute')]:[m&&one(m,'মিনিট','minute'),(r||!m)&&one(r,'সেকেন্ড','second')]).filter(Boolean).join(' ')
}
// "at 6:27" as it is said: ৬:২৭-এ, on the full hour ৫টায়
const at=t=>L(t.endsWith(':০০')?t.slice(0,-3)+'টায়':t+'-এ',t)
const image=async src=>{let i=new Image();i.src='img/'+src;await i.decode();return i}
const json=r=>r.json(),[rows,relief,raw,ridges,bytes]=await Promise.all([fetch('data/districts.json').then(json),image('land.webp'),image('time.png'),fetch('data/horizon.json').then(json),fetch('data/horizon.bin').then(r=>r.arrayBuffer())])
rows.forEach((d,i)=>{d.x=(d.lon-87.4)/6;d.y=(27.6-d.lat)/8;d.place=i})
const extra={...ridges.edge[0],place:-1,also:'তেতুলিয়া tentulia'};extra.x=(extra.lon-87.4)/6;extra.y=(27.6-extra.lat)/8
const sky=createSky(rows,ridges,bytes),xs=Float64Array.from(rows,d=>d.x),ys=Float64Array.from(rows,d=>d.y)
const hash=new URLSearchParams(location.hash.length<4096?location.hash.slice(1):''),special=()=>date===JANUARY
// Up to 1 January 2027 that day; afterwards today until 20 minutes after the last sunrise, then tomorrow.
function nextDawn(){
 const today=dhaka()
 return today<=JANUARY?JANUARY:(now()-midnight(today))/1000<sky(today).lastTown.sunrise+1200?today:dhaka(1)
}
function startDate(){
 if(valid(hash.get('on'))){fixed=true;return hash.get('on')}
 if(hash.has('d')||params.has('d')){fixed=true;return JANUARY}
 return nextDawn()
}
const map=el('land'),lamps=el('lights'),ctx=lamps.getContext('2d'),gl=(()=>{try{return map.getContext('webgl2',{alpha:false,antialias:false})}catch{return null}})()
function canvas(w,h){let c=document.createElement('canvas');c.width=w;c.height=h;return c}
const size=348,grid=canvas(size,size*4/3),gc=grid.getContext('2d')
gc.drawImage(raw,0,0,grid.width,grid.height)
const pixels=gc.getImageData(0,0,grid.width,grid.height)
const terrain=pixels.data.filter((v,i)=>i%4===0)
for(let i=0,seed=74513;i<pixels.data.length;i+=4)pixels.data[i+2]=(seed=Math.imul(seed,1664525)+1013904223|0)>>>24
// Smooth the coarse terrain field, anchoring the wave at the roof times.
function paint(){
 const {rise:am,set:pm,towns,top}=light,out=pixels.data,H=grid.height,count=towns.length,january=sky(JANUARY).rise,rock=.4*light.terrain
 const mornings=Float64Array.from(towns,d=>d.sunrise),evenings=Float64Array.from(towns,d=>d.sunset)
 const px=special()?.85347:(top.lon-87.4)/6,py=special()?.76344:(27.6-top.lat)/8
 for(let n=0,i=0;n<terrain.length;n++,i+=4){
 let x=(n%size+.5)/size,y=(Math.floor(n/size)+.5)/H,X=x-.5,Y=y-.5
 let rise=am.mid+am.x*X+am.y*Y,set=pm.mid+pm.x*X+pm.y*Y
 let a=0,b=0,w=0
 for(let c=0;c<count;c++){
 let dx=xs[c]-x,dy=ys[c]-y,e=dx*dx+dy*dy,q=1/(1e-10+e*e)
 a+=q*(mornings[c]-am.x*dx-am.y*dy);b+=q*(evenings[c]-pm.x*dx-pm.y*dy);w+=q
 }
 let k=w/(w+40000),r=rise
 if(rock)r=(23160+terrain[n]*8+(rise-(january.mid+january.x*X+january.y*Y)))*rock+rise*(1-rock)
 let summit=Math.hypot((x-px)*.75,y-py)
 out[i]=clamp((Math.min(r*(1-k)+a/w*k,top.sunrise+summit*4850)-am.zero)/8,0,255)
 out[i+1]=clamp(((set*(1-k)+b/w*k)-pm.zero)/10,0,255)
 }
 gc.putImageData(pixels,0,0)
}
function setDate(v){
 date=v;day=midnight(v);light=sky(v)
 for(let d of rows){const {sunrise,sunset}=light.towns[d.place];Object.assign(d,{sunrise,sunset,first:sunrise-light.first.sunrise})}
 Object.assign(extra,{sunrise:light.edge[0].sunrise,sunset:light.edge[0].sunset,first:light.edge[0].sunrise-light.first.sunrise})
 rows.sort((a,b)=>a.sunrise-b.sunrise||a.place-b.place)
 paint()
}
setDate(startDate())
let upload=()=>{}
let render
if(gl){
 const p=gl.createProgram()
 function shader(type,src){let s=gl.createShader(type);gl.shaderSource(s,'#version 300 es\n'+src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));gl.attachShader(p,s)}
 shader(gl.VERTEX_SHADER,`out vec2 uv;
 void main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=vec2(v.x,1.-v.y);gl_Position=vec4(v*2.-1.,0.,1.);}`)
 shader(gl.FRAGMENT_SHADER,`precision highp float;
 in vec2 uv;out vec4 color;
 uniform sampler2D land,field;
 uniform vec4 box,phase;uniform vec2 zero;uniform float wide;
 float noise(vec2 p){return texture(field,fract(p)).b;}
 void main(){
 vec2 u=uv*box.xy+box.zw;
 vec3 h=texture(land,u).rgb;
 float mask=clamp(2.*h.g-h.r,0.,1.);
 float ground=smoothstep(.12,.46,h.r);
 vec2 v=clamp(u,0.,1.);
 
 vec2 f=texture(field,v).rg;
 float rise=phase.x-(zero.x+2040.*f.x);
 float set=(zero.y+2550.*f.y)-phase.y;
 float age=mix(clamp(rise,-600.,600.),clamp(set,-600.,600.),phase.z);
 float light=smoothstep(-90.,85.,age);
 float edge=exp(-abs(age)*.009);
 vec2 q=u*vec2(.022,.055)+vec2(.11+phase.w*.00032,.28);
 float mist=.49*noise(q)+.29*noise(q*2.3)+.15*noise(q*5.)+.07*noise(q*11.);
 float grain=noise(u*2.);
 float bounds=smoothstep(.0,.095,min(min(u.x,u.y),min(1.-u.x,1.-u.y)));
 float fade=bounds*(.09+.91*mask);
 float relief=.22+1.25*h.r+.14*grain;
 vec3 night=vec3(.084,.195,.32)*relief;
 vec3 day=mix(vec3(.24,.36,.43),vec3(.80,.57,.33)*relief,ground);
 vec3 c=mix(night,day,light);
 c+=vec3(1.,.50,.14)*edge*(.12+.34*h.r)*ground;
 c+=vec3(1.,.82,.48)*exp(-abs(age)*.043)*.23;
 vec3 base=vec3(.018,.052,.114);
 c=mix(base,c,fade);
 c+=mix(vec3(.16,.27,.42),vec3(.95,.63,.35),light*bounds)*pow(mist,2.)*(.32+bounds*(.32*mask+.38*edge-.26*light));
 c+=.016*(grain-.5);
 c=mix(c,vec3(.07,.125,.235)+mist*.065,.46*sin(3.14159*phase.z));
 color=vec4(mix(base,c,mix(smoothstep(0.,.23,uv.y)*(1.-smoothstep(.685,.86,uv.y)),smoothstep(.23,.45,uv.x),wide)),1.);
 }`)
 gl.linkProgram(p);gl.useProgram(p)
 const uniform=n=>gl.getUniformLocation(p,n)
 ;[relief,grid].forEach((im,i)=>{
 gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
 for(let k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im)
 gl.uniform1i(uniform(i?'field':'land'),i)
 })
 let wide=uniform("wide"),box=uniform('box'),phase=uniform('phase'),zero=uniform('zero')
 const base=()=>gl.uniform2f(zero,light.rise.zero,light.set.zero)
 base()
 upload=()=>{gl.activeTexture(gl.TEXTURE1);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,grid);base()}
 render=(x,y,w,h,r,s,m,clock)=>{
 gl.uniform1f(wide,split.matches&&!selected?1:0);gl.viewport(0,0,map.width,map.height)
 gl.uniform4f(box,map.width/w,map.height/h,-x/w,-y/h)
 gl.uniform4f(phase,r,s,m,reduced?0:clock)
 gl.drawArrays(gl.TRIANGLES,0,3)
 }
}else{
 const c=map.getContext('2d'),still=canvas(relief.width,relief.height),z=still.getContext('2d')
 z.drawImage(relief,0,0)
 let im=z.getImageData(0,0,still.width,still.height)
 for(let i=0;i<im.data.length;i+=4){let a=im.data,v=a[i]/255*clamp((2*a[i+1]-a[i])/255);a[i]=5+38*v;a[i+1]=17+78*v;a[i+2]=36+120*v}
 z.putImageData(im,0,0)
 let lastKey,frame=canvas(still.width,still.height),fc=frame.getContext('2d')
 render=(x,y,w,h,r,s,m)=>{
 let key=date+(m>.5?'s':'r')+Math.round((m>.5?s:r)/(el('editor').open?1:30))
 if(key!==lastKey){
 lastKey=key
 let out=fc.createImageData(frame.width,frame.height)
 for(let i=0;i<im.data.length;i+=4){
 let idx=4*(Math.floor((i/4/frame.width|0)*grid.height/frame.height)*size+Math.floor(i/4%frame.width*size/frame.width))
 let age=m>.5?light.set.zero+10*pixels.data[idx+1]-s:r-light.rise.zero-8*pixels.data[idx]
 let v=im.data[i+1]-17,l=clamp(.5+age/150),e=Math.exp(-Math.abs(age)/55)
 out.data[i]=im.data[i]+v*(l*3.4+e*1.5)
 out.data[i+1]=im.data[i+1]+v*(l*1.8+e)
 out.data[i+2]=im.data[i+2]+v*e*.5;out.data[i+3]=255
 }
 fc.putImageData(out,0,0)
 }
 c.fillStyle='#051124';c.fillRect(0,0,map.width,map.height);c.drawImage(frame,x,y,w,h)
 }
}
const split=matchMedia('(min-width:760px) and (min-aspect-ratio:1/1)')
let dirty=true,gift,picking=false
let ratio=Math.min(2,devicePixelRatio),zoom=0,focus,points=[],last=performance.now(),frameTimes=[]
function resize(){
 dirty=true
 for(let c of [map,lamps]){c.width=Math.round(innerWidth*ratio);c.height=Math.round(innerHeight*ratio)}
}
resize();addEventListener('resize',()=>{resize();wake()})
const halo=canvas(96,96),hc=halo.getContext('2d'),gradient=hc.createRadialGradient(48,48,0,48,48,48)
;['#fffadf','#ffcd70','#ff922974','#ff8a291c','#ff8a2900'].forEach((c,i)=>gradient.addColorStop([0,.1,.25,.6,1][i],c))
hc.fillStyle=gradient;hc.fillRect(0,0,96,96)
function draw(c,W,H,D,clock,card=false){
 let k=card?1:zoom,aim=card?selected:focus
 let h=Math.min(H*(H/D<701?.675:.72),W*1.63)*(1+k*(card?1.75:2.2)),w=h*.69
 let x=W*.5-w*(.5+k*((aim?.x??.5)-.5)),y=H*((H/D<701&&!card?.45:.475)-k*(card?.09:.193))-h*(.5+k*((aim?.y??.5)-.5))
 if(!card&&split.matches&&!aim){
 h=Math.min(H*1.19,W*1.13);w=h*.69;x=W*.68-w*.5;y=H*.5-h*.5
 }
 if(!card&&!aim&&!split.matches&&W/D>=600){
 h=.815*H;w=h*.69;x=(W-w)/2;y=.47*H-h/2
 }
 if(card)y=H*.275-h*aim.y
 let mix=dusk?1:0
 if(!card&&transition){let a=clamp((clock-transition)/1.6);mix=dusk?a:1-a;if(a===1)transition=0}
 let rise=dusk?from:t,set=dusk?t:from
 if(card){map.width=W;map.height=H}
 render(x,y,w,h,rise,set,mix,clock)
 if(card)c.drawImage(map,0,0)
 else {c.clearRect(0,0,W,H);points=[]}
 for(let d of aim===extra||gift&&(gift.from===extra||gift.to===extra)?[...rows,extra]:rows){
 let X=x+w*d.x,Y=y+h*d.y,age=(rise-d.sunrise)*(1-mix)+(d.sunset-set)*mix
 if(card&&Y<H*.09)continue
 if(!card)points.push([X/D,Y/D,d])
 let lit=clamp(.5-age/22),R=D*(1+.3*k)*(d===aim&&k>.5?1.55:1)
 c.globalAlpha=(.18+.82*lit)*(gift&&!card?.18:1)
 c.drawImage(halo,X-18*R,Y-18*R,36*R,36*R)
 c.globalAlpha=1;c.beginPath();c.arc(X,Y,R*(1.55+.7*lit),0,Math.PI*2);c.fillStyle=gift&&!card?'#927c59':lit>.25?'#fff5cd':'#674526';c.fill()
 let pulse=absAge(age);if(d===aim&&k>.5){c.beginPath();c.arc(X,Y,R*2.4,0,Math.PI*2);c.fillStyle='#562e1a';c.fill()}
 if(d===aim&&k>.5||pulse<1&&!reduced&&!card){
 c.beginPath();c.arc(X,Y,R*(d===aim?9:3+11*pulse),0,Math.PI*2);c.strokeStyle='#fff3ca';if(card){c.shadowColor='#331506';c.shadowBlur=11};c.lineWidth=D*1.6;c.globalAlpha=d===aim?1:1-pulse;c.stroke();c.globalAlpha=1
 }
 }
 if(card){c.shadowBlur=0;resize()}
}
function absAge(age){return Math.abs(age)/48}

function period(){
 const s=seconds(),{rise,set}=light
 return s<rise.from?'before':s<rise.hi?'rise':s<set.from?'day':s<set.hi?'set':'after'
}
const months=[['জানুয়ারি','January'],['ফেব্রুয়ারি','February'],['মার্চ','March'],['এপ্রিল','April'],['মে','May'],['জুন','June'],['জুলাই','July'],['আগস্ট','August'],['সেপ্টেম্বর','September'],['অক্টোবর','October'],['নভেম্বর','November'],['ডিসেম্বর','December']]
function dateWords(){const [y,m,d]=date.split('-').map(Number);return N(d)+' '+L(...months[m-1])+' '+N(y)}
const nearWord=()=>date===dhaka()?L('আজ','Today'):date===dhaka(1)?L('কাল','Tomorrow'):''
const inWindow=()=>period()===(dusk?'set':'rise')
// The day's light runs over the country once; in the live hour it runs up to this very second.
let opening=null
// The next first light is still ahead: today's or tomorrow's, not a day somebody looked up.
const waiting=()=>!dusk&&(special()||!!nearWord())&&seconds()<light.first.sunrise
// When to come for the whole live run: the five minutes before the first light.
const come=l=>hm(Math.floor((l.first.sunrise-60)/300)*300)
let headline
// What is true right now: how long until the light, where it is, or that it has arrived and when it comes again.
function head(){
 const s=seconds(),first=light.first,today=date===dhaka(),who=special()?L('নতুন বছরের প্রথম রোদ','The first light of 2027'):near?L(near+'কের প্রথম রোদ',near+'’s first light'):''
 let a=who,b,way=''
 if(dusk){
  a=special()?L('নতুন বছরের প্রথম সন্ধ্যা','When does dusk fall'):near?L(near+'কের সন্ধ্যা','Dusk '+near.toLowerCase()):dateWords()
  b=special()?L('কখন তোমার জেলায়?','in your district?'):near?L('কখন তোমার জেলায়?','When will it reach you?'):L('সন্ধ্যা নামে কখন?','When does dusk fall?')
 }else if(!who){
  a=dateWords();b=L('রোদ ওঠে কখন?','When does the sun rise?')
  const [f,l]=[first,light.last].map(d=>name(town(d.id)||d));way=L(f+' থেকে '+l+', '+N(light.minutes)+' মিনিট',f+' to '+l+', '+light.minutes+' minutes')
 }else if(s<first.sunrise){
  b=L(span(first.sunrise-s)+' পরে','in '+span(first.sunrise-s))
  way=[first,light.towns.find(d=>d.id==='dhaka'),light.last].map(d=>L(hm(d.sunrise)+' '+name(town(d.id)||d),name(town(d.id)||d)+' '+hm(d.sunrise))).join(' · ')
 }else if(today&&s<light.rise.hi){
  const next=order[order.findIndex(d=>d.sunrise>s)]||(light.last.sunrise>s?light.last:null),lit=order.filter(d=>d.sunrise<=s),n=lit.length
  b=n?L(N(n)+' জেলায় পৌঁছে গেছে','has reached '+n+' district'+(n===1?'':'s')):special()?L('থানচির চূড়ায় পড়ছে','is on the Thanchi summit'):L('পাহাড়চূড়ায় পড়ছে','is on the hill tops')
  way=[n&&L('এইমাত্র ','Just now ')+name(lit.at(-1)),next&&L('এরপর ','Next ')+name(town(next.id)||next)].filter(Boolean).join(' · ')
 }else{
  const l=sky(dhaka(1))
  if(!special())a=L(today?'আজকের রোদ':dateWords()+'-এর রোদ',today?'Today’s sunlight':'The sunlight of '+dateWords())
  b=L('সবার ঘরে পৌঁছে গেছে','has reached every home')
  way=L('কাল আবার '+at(hm(l.first.sunrise))+'। লাইভ দেখতে '+at(come(l))+' এসো','Again tomorrow at '+hm(l.first.sunrise)+'. Come at '+come(l)+' to see it live')
 }
 const all=a+'<br><b>'+b+'</b>'
 if(headline!==all+way){headline=all+way;$('h1').innerHTML=all;el('way').hidden=!way;txt('way',way)}
}
function openingRun(){
 if(special()||reduced||waiting()||live&&t<=lo)return
 opening={};live=false;playing=true;t=previous=lo;controls();status()
}
function mode(evening,animate=true){
 opening=null
 if(animate&&!reduced){transition=performance.now()/1000;from=t}else transition=0
 dusk=evening;field=dusk?'sunset':'sunrise'
 order=[...rows].sort((a,b)=>a[field]-b[field])
 ;({lo,hi}=dusk?light.set:light.rise)
 live=inWindow();playing=animate||!['day','after'].includes(period());t=live?seconds():playing?lo:hi;previous=t
 Object.assign(el('band'),{min:lo,max:hi})
 labels()
}
function labels(){
 dirty=true;near=nearWord()
 for(let f of document.querySelectorAll('.fog'))f.textContent=dusk?L('হিসাব করা সূর্যাস্ত। পশ্চিমে পাহাড় থাকলে সূর্য আগেই আড়ালে যায়।','Calculated sunset. Hills to the west hide the sun early.'):L('হিসাব করা সময়, পাহাড়ের আড়াল ধরে। কুয়াশা থাকলে রোদ একটু দেরিতে দেখা যাবে।','Estimated, hills included. Fog can delay the first glimpse of sun.')
 txt('other',L('অন্য জেলা','Change district'))
 txt('copy',L('কপি','Copy'))
 txt('hint',L('ছবিটা চেপে ধরে সেভ করো\nনা হলে উপরের ⋮ থেকে Chrome-এ খোলো','Hold the image to save it\nOr open in Chrome from ⋮ above'))
 document.documentElement.lang=en?'en':'bn'
 txt('lang',L('EN','বাংলা'))
 document.title=special()?title:L('রোদ কখন তোমার জেলায়? · ','When does the sun rise? · ')+dateWords()
 for(let [id,label] of [['rise',L('রোদ আসে','Sunrise')],['set',L('সন্ধ্যা নামে','Sunset')],['find',L('আমার জেলায় কয়টায়?','When in my district?')]]){
 $('#'+id+' span').textContent=label;el(id).classList.toggle('active',id===(dusk?'set':'rise'))
 }
 txt('data',L('পাহাড়ের উচ্চতা: Copernicus DEM · শহরের জায়গা: © OpenStreetMap contributors · ছবি: AI','Heights: Copernicus DEM · Town positions: © OpenStreetMap contributors · Pictures: AI'))
 el('query').placeholder=L('জেলার নাম লেখো','Type your district')
 el('person').placeholder=L('তোমার নাম','Your name')
 txt('send',L('দূরের মানুষটা কয় মিনিট দূরে?','How many minutes away is your person?'));txt('make',L('আমার কার্ড','My card'));txt('privacy',L('লিংকে তোমার নাম আর জেলা যাবে।','Your link includes your name and district.'))
 txt('share',L('শেয়ার করো','Share'));txt('save',L('ছবি রাখো','Save image'))
 el('band').ariaLabel=L('সময়','Time')
 for(let b of document.querySelectorAll('.close'))b.ariaLabel=L('ফিরে যাও','Back')
 if(VIDEO){el('film').href=VIDEO;el('film').hidden=false;txt('film',L('ভিডিওটা দেখো','Watch the film'))}
 letterWords()
 soundUI();controls();status()
}
function controls(){
 wake()
 el('play').innerHTML='<svg viewBox="0 0 24 24"><path d="'+(playing?'M6 4h4v16H6zM14 4h4v16h-4z':'M6 3v18l15-9z')+'"/></svg>'
 el('play').ariaLabel=playing?L('থামাও','Pause'):L('চালাও','Play')
}
function status(){
 const c=((now()+21600000)%864e5+864e5)%864e5/1000,h=Math.floor(c/3600)
 txt('clock',L('এখন '+(h<4||h>19?'রাত':h<7?'ভোর':h<12?'সকাল':h<15?'দুপুর':h<18?'বিকাল':'সন্ধ্যা')+' ','Now ')+stamp(c)+L('',h<12?' am':' pm'))
 head()
 const real=live||!!opening&&inWindow(),soon=waiting(),idle=!playing&&!opening,again=()=>{live=false;opening=null;t=previous=lo;readyAt=0;playing=true;controls();status()}
 txt('estimate',real||!!opening?L('হিসাব','Estimate'):playing?soon?L('এভাবে আসবে, দ্রুত দেখাচ্ছি','How it will come, sped up'):L('দ্রুত দেখাচ্ছি','Sped up'):soon&&t>=hi?L('এভাবেই আসবে','This is how it will come'):L('হিসাব','Estimate'))
 let msg=dateWords(),act,go
 if(inWindow()){
  if(real)msg=L('এখন, সত্যি সময়ে','Live in Bangladesh')
  act=real?L('দ্রুত দেখো','Play fast'):L('এখন দেখো','Live')
  go=()=>{live=!live&&!opening;opening=null;playing=true;t=live?seconds():lo;previous=t;controls();status()}
 }else if(soon){
  msg=L('পুরোটা লাইভ দেখতে '+(date===dhaka()?'':'কাল ')+'ভোর '+at(come(light))+' এসো','Come at '+come(light)+' am'+(date===dhaka()?'':' tomorrow')+' to see it live')
  if(idle){act=L('কীভাবে আসবে, দেখো','See how it will come');go=again}
 }else if(idle&&date<=dhaka()&&['day','after'].includes(period())){
  msg='';act=dusk?L('কীভাবে নামে, দেখো','See how it falls'):L('কীভাবে আসলো, দেখো','See how it came');go=again
 }
 const key=[msg,act,real,soon].join()
 if(el('status').dataset.msg===key)return
 el('status').dataset.msg=key;txt('status',msg)
 if(act){
  const b=document.createElement('button');b.textContent=act;b.onclick=go
  if(!inWindow())b.className='wide'
  el('status').append(b)
 }
}
function soundUI(){
 el('waves').style.display=enabled?'':'none';el('mute').style.display=enabled?'none':''
 el('sound').ariaLabel=enabled?L('শব্দ বন্ধ','Mute'):L('শব্দ চালু','Unmute')
}
function audio(on){
 enabled=on
 if(on&&window.AudioContext){ac??=new AudioContext();ac.resume()}
 soundUI()
}
document.addEventListener('pointerdown',e=>{if(!el('sound').contains(e.target))audio(true)},{once:true})
el('sound').onclick=()=>audio(!enabled)
function note(d){
 if(!enabled||!ac)return
 let o=ac.createOscillator(),g=ac.createGain(),s=ac.currentTime
 o.frequency.value=220*2**(([0,2,4,7,9][Math.floor((d.lon-88)*3)%5]+(d.lat>24?12:0))/12)
 g.gain.setValueAtTime(0,s);g.gain.linearRampToValueAtTime(.038,s+.035);g.gain.exponentialRampToValueAtTime(.0001,s+1.6)
 o.connect(g).connect(ac.destination);o.start();o.stop(s+1.7)
}
let wasLive=period(),sec=-1,drawn
// Another day on the same page. fix: the visitor chose it, so it no longer moves on by itself.
function openDate(v,evening=dusk,fix=true){
 if(!valid(v))return
 fixed=fix;setDate(v);upload();wasLive=period();mode(evening,false)
}
function frame(ms){
 let dt=Math.max(0,ms-last);last=ms
 if(dt>0&&dt<180&&playing&&!document.hidden){
 frameTimes.push(dt)
 if(frameTimes.length===45){
 let avg=frameTimes.reduce((a,b)=>a+b)/45
 if(avg>21&&ratio>.75){ratio=Math.max(.75,ratio*.8);resize()}
 frameTimes=[]
 }
 }
 if(wasLive!==period()&&!selected&&!gift){
 wasLive=period();mode(wasLive==='set',false)
 }
 if(gift){flight(ms);return}
 if(live)t=seconds()
 else if(opening){
 opening.begin??=ms+350
 const k=clamp((ms-opening.begin)/2200),now=inWindow()
 t=lo+((now?clamp(seconds(),lo,hi):hi)-lo)*k*k*(3-2*k)
 if(k===1){opening=null;live=playing=now;controls();status()}
 }else if(playing&&ms>readyAt&&!transition){
 t=Math.min(hi,t+Math.min(dt,100)*.06)
 if(t===hi){playing=false;controls();status()}
 }
 if(previous<t&&t-previous<120)for(let d of rows)if(previous<d[field]&&t>=d[field])note(d)
 previous=t
 if(sec!==Math.floor(seconds())){sec=Math.floor(seconds())
 if(!fixed&&!selected&&!covered()&&date!==nextDawn())openDate(nextDawn(),false,false)
 else if(near!==nearWord())labels()
 else status()
 }
 if(el('time').textContent!==stamp(t))txt('time',stamp(t))
 el('band').value=t;el('band').ariaValueText=stamp(t)
 el('track').style.setProperty('--x',clamp((t-lo)/(hi-lo))*100+'%')
 let target=selected?1:0
 zoom+= (target-zoom)*(reduced?1:1-Math.exp(-dt/265))
 if(zoom<.001&&!selected){if(focus)dirty=true;focus=null;zoom=0}
 if(zoom>.999&&selected&&zoom!==1){dirty=true;zoom=1}
 if(!covered()&&(dirty||drawn!==t||transition||zoom!==target)){
 draw(ctx,map.width,map.height,ratio,ms/1000);drawn=t;dirty=false
 }
 if(zoom!==target)dirty=true
 if(!covered()&&(playing||transition||zoom!==target))wake()
 else timer=setTimeout(wake,1000-now()%1000)
}
let timer,pending=false
const covered=()=>['list','editor','letter'].some(id=>el(id).open)
function wake(){
 clearTimeout(timer)
 if(!pending){pending=true;requestAnimationFrame(ms=>{pending=false;frame(ms)})}
}
function stop(v){opening=null;t=v;live=playing=false;transition=0;controls();status()}
el('play').onclick=()=>{if(playing)stop(t);else{if(t>=hi)t=lo;playing=true;readyAt=0;controls();status()}}
el('band').oninput=e=>stop(+e.target.value)
el('rise').onclick=()=>{if(dusk)mode(false)}
el('set').onclick=()=>{if(!dusk)mode(true)}
el('lang').onclick=()=>{en=!en;labels()}
let drag
lamps.onpointerdown=e=>{lamps.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,t}}
lamps.onpointermove=e=>{
 if(!drag)return
 let dx=e.clientX-drag.x,dy=e.clientY-drag.y
 if(Math.hypot(dx,dy)>6||drag.moved){drag.moved=true;stop(clamp(drag.t+(dx-dy*.5)*(hi-lo)/Math.min(innerWidth,540),lo,hi))}
}
lamps.onpointercancel=()=>drag=null
lamps.onpointerup=e=>{
 if(drag&&!drag.moved){
 let dist=([x,y])=>Math.hypot(x-e.clientX,y-e.clientY)
 let near=points.sort((a,b)=>dist(a)-dist(b))[0]
 if(near&&dist(near)<23)openTown(near[2])
 }
 drag=null
}
const normalize=s=>s.normalize('NFC').toLowerCase().replace(/[\s'’.-]/g,'')
function search(){
 const box=el('results');box.replaceChildren()
 for(let d of [...rows,...el('query').value.trim()?[extra]:[]].sort((a,b)=>name(a).localeCompare(name(b),en?'en':'bn'))){
 if(!normalize(d.bn+d.en+(d.also||'')).includes(normalize(el('query').value)))continue
 let b=document.createElement('button'),s=document.createElement('small')
 b.textContent=name(d);s.textContent=(en?d.bn:d.en)+' · '+hm(d[field]);b.append(s);if(picking===true&&d===selected)continue;b.onclick=()=>{if(picking==='letter'){letter.to=d;el('list').close();letterWords()}else if(picking){receiver=d;el('list').close();promptLink()}else openTown(d)};box.append(b)
 }
 if(!box.childElementCount)box.textContent=L('অন্য বানানে লিখে দেখো','Try another spelling')
 box.scrollTop=0
}
el('find').onclick=()=>choose(false)
el('other').onclick=()=>choose(true)
function choose(other){picking=other;el('query').value='';search();el('list').showModal()}
el('query').oninput=search
for(let b of document.querySelectorAll('.close'))b.onclick=()=>b.parentElement.close()
const art={bandarban:'peak',coxsbazar:'coxs',chattogram:'ctg',dhaka:'roof',jashore:'rosh',rajshahi:'rajshahi',rangpur:'rangpur',panchagarh:'mother',tetulia:'mother'}
function wish(d,i){
 const place={
 bhola:['দ্বীপের চারপাশে পানি, মাঝখানে তোমার সকাল।','Water all around, your morning in the middle.'],
 coxsbazar:['ঢেউয়ের মাথায় আলো, তীরে তোমার নতুন বছর।','Light on the waves, a new year on your shore.'],
 bandarban:['পাহাড়ের ভাঁজে ভাঁজে জমে থাকা রাত শেষ হইলো।','Night slips out of the folds of the hills.'],
 dhaka:['এত ছাদের ভিড়ে তোমার ছাদেও এক টুকরো রোদ।','Among all these roofs, a patch of sun for yours.'],
 sylhet:['চা পাতার ডগায় রোদ এসে বসুক।','May the sun rest on the tips of tea leaves.'],
 rajshahi:['পদ্মার পানিতে আজ নতুন বছরের মুখ।','The new year looks back from the Padma.'],
 chapainawabganj:['আমের ডালে ডালে আলো, তোমার উঠোনেও।','Sunlight through mango branches, into your yard.'],
 dinajpur:['উত্তরের কুয়াশা পেরিয়ে এই রোদটুকু তোমার।','Through the northern mist, this sunlight is yours.'],
 panchagarh:['সবার শেষে এসে রোদটা একটু বেশি থাকুক।','Last to arrive, may the sun linger here.'],
 chandpur:['নদীর মোহনায় মিশুক গতকাল আর আজ।','Where rivers meet, yesterday meets today.']
 }
 if(dusk)return L('দিনের শেষ আলোটুকু থাকুক তোমার মনে।','Keep the last light of the day close.')
 let general=i>=0&&i<16?['সকাল সবে পথে নেমেছে, তোমার ঘরে এসে গেছে।','Morning has barely set out and it’s already home.']:i>=0&&i<45?['এক শহর থেকে আরেক শহর, এবার তোমার জানালায়।','Along the way, the sun finds you too.']:['এতটা পথ পেরিয়েও রোদটা তোমার জন্য নতুন।','After all these miles, the light is still new for you.']
 if(!special())return L(...general)
 let region=[
 ['chattogram barguna patuakhali noakhali','সাগরের হাওয়ায় ভেসে আসুক নতুন সকাল।','Let the sea breeze bring a new morning.'],
 ['khagrachhari rangamati','পাহাড়ের কাঁধ ছুঁয়ে রোদ নামুক তোমার ঘরে।','May light slip over the hills to your door.'],
 ['moulvibazar habiganj','চা বাগানের সবুজে আজ বছরের প্রথম আলো।','First light on the green of the tea gardens.'],
 ['sunamganj kishoreganj netrokona','হাওরের আকাশে আজ নতুন বছরের রোদ।','A new year dawns over the haors.'],
 ['khulna bagerhat satkhira','সুন্দরবনের পাতায় পাতায়, তোমার জানালাতেও।','On the leaves of the Sundarbans and at your window.'],
 ['pabna sirajganj tangail bogura gaibandha jamalpur','যমুনার বালুচরে রোদ, তোমার দুয়ারেও।','Sun on the Jamuna sandbars and at your door.'],
 ['jashore jhenaidah chuadanga','খেজুরের রসের মতো মিষ্টি হোক সকালটা।','May morning be as sweet as date palm sap.'],
 ['rangpur thakurgaon kurigram nilphamari lalmonirhat','উত্তরের শীতে এই উষ্ণতাটুকু তোমার।','A little warmth for you in the northern winter.']
 ].find(a=>a[0].split(' ').includes(d.id))
 let pair=place[d===extra?'panchagarh':d.id]||region?.slice(1)||general
 return L(...pair)
}
function gap(d){
 let p=order[order.indexOf(d)-1]
 return p?L('আগের জেলার '+N(d[field]-p[field])+' সেকেন্ড পরে',(d[field]-p[field])+' seconds after the previous district'):L('৬৪ জেলার শহরগুলোর মধ্যে প্রথম','First among 64 district towns')
}
function openTown(d){
 el('list').close();focus=selected=d;stop(d[field]);note(d)
 let i=order.indexOf(d),p=order[i-1],n=order[i+1],delay=d[field]-order[0][field]
 let line=dusk?L('প্রথম শহরের পরে ','After the first town · ')+N(Math.floor(delay/60))+L(' মিনিট ','m ')+N(delay%60)+L(' সেকেন্ড','s'):light.first.id===d.id?L('দেশের প্রথম রোদ','First light in the country'):(special()?L('থানচির প্রথম রোদের ', 'After Thanchi · '):light.hill?L('পাহাড়চূড়ার প্রথম রোদের ','After the first hill top · '):L('দেশের প্রথম রোদের ','After the first town · '))+N(Math.floor(d.first/60))+L(' মিনিট ','m ')+N(d.first%60)+L(' সেকেন্ড পরে','s')
 let before=p?L(name(p)+' থেকে '+N(d[field]-p[field])+' সেকেন্ড পরে',(d[field]-p[field])+'s after '+name(p)):L('সবার আগে','First')
 let after=n?L('এরপর ','Next · ')+name(n):L('সবার শেষে','Last')
 el('story').innerHTML=(i<0?'':'<small>'+L('৬৪ জেলার মধ্যে '+N(i+1)+' নম্বরে', 'No. '+(i+1)+' of 64')+'</small>')+'<h2>'+name(d)+'</h2><strong>'+stamp(d[field])+'</strong>'+(waiting()&&d.sunrise>seconds()?'<small class="day">'+L('আর '+span(d.sunrise-seconds())+' পরে','in '+span(d.sunrise-seconds()))+'</small>':date===nextDawn()?'':'<small class="day">'+dateWords()+'</small>')+'<p>'+line+(i<0?'':'<br>'+before+'<br>'+after)+'</p><p>'+wish(d,i)+'</p>'
 let id=art[d.id],pic=el('picture');pic.replaceChildren()

 if(id){
 let div=document.createElement('div'),one=['coxs','rajshahi','rangpur'].includes(id)
 let a='url(img/'+id+'-a.webp)',b=one?a:'url(img/'+id+'-b.webp)'
 div.style.setProperty('--a',dusk?b:a);div.style.setProperty('--b',dusk?a:b)
 div.style.setProperty('--warm',one?(dusk?'brightness(.52)':'brightness(1.45) sepia(.4)'):'none')
 pic.append(div)
 }
 el('detail').showModal()
}
for(let dlg of document.querySelectorAll('dialog'))dlg.addEventListener('close',()=>{dirty=true;wake()})
el('detail').onclose=()=>{selected=null;el('picture').replaceChildren()}

const poster=el('poster'),person=el('person'),embedded=/FBAN|FBAV|FB_IAB|Instagram/i.test(navigator.userAgent)
const town=id=>id===extra.id?extra:rows.find(d=>d.id===id)
function limit(s,most=32){
 return Array.from((s||'').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\u2028\u2029\u200e\u200f\ufeff]/g,'')).slice(0,most).join('')
}
let painting,receiver,feedback
function card(){
 const c=poster.getContext('2d'),d=selected,i=order.indexOf(d),any=!special(),low=any?760:800
 c.resetTransform();c.shadowBlur=0
 c.fillStyle='#051124';c.fillRect(0,0,1080,1350)
 if(painting){
 c.drawImage(painting,0,any?190:260,810,low*.75,0,0,1080,low)
 }else draw(c,1080,1350,3,0,true)
 let shade=c.createLinearGradient(0,0,0,low)
 for(let [i,a] of [[0,.8],[.24,.04],[.52,0],[.73,.46],[.93,.97],[1,1]])shade.addColorStop(i,'rgba(5,17,36,'+a+')')
 c.fillStyle=shade;c.fillRect(0,0,1080,low)
 c.fillStyle='#051124';c.fillRect(0,low,1080,1350-low)
 c.textAlign='center';c.shadowBlur=14;c.shadowColor='#031027'
 function line(s,y,size,font='A',color='#fff5da'){
 c.fillStyle=color;c.font=size+'px '+font
 if(c.measureText(s).width>954)c.font=Math.floor(size*954/c.measureText(s).width)+'px '+font
 c.fillText(s,540,y)
 }
 const gold='#ffd27a'
 const when=name(d)+' · '+(dusk?L('সন্ধ্যা ','Dusk '):L('সকাল ','Morning '))+stamp(d[field]),whose=person.value.trim()||L('তোমার জন্য','For you')
 line(dateWords(),any?72:85,42,'A')
 if(any){
 line(whose,882,134,'K')
 line(when,1003,66,'A',gold)
 line(dusk?L('এই সন্ধ্যাটা','May this evening'):date===dhaka()?L('আজকের সকালটা','May this morning'):L('এই সকালটা','May that morning'),1130,62)
 line(L('তোমার হোক।','be yours.'),1220,69,'K',gold)
 }else{
 line(whose,751,134,'K')
 line(when,862,68,'A',gold)
 if(i>=0)line((i?gap(d)+' · ':'')+L('৬৪-র মধ্যে '+N(i+1)+' নম্বর', 'No. '+(i+1)+' of 64'),942,43)
 c.drawImage(halo,489,969,102,102)
 line(L('সবার ঘরে আলো পৌঁছাক।','May the light reach every home.'),1133,60)
 line(L('তোমার ঘরেও।','Yours too.'),1219,67,'K',gold)
 line(L('হিসাব করা সময়','Estimated time'),1312,29,'A','#bbc8dc')
 }
 if(embedded){el('held').src=poster.toDataURL();el('held').alt=name(d)+' · '+stamp(d[field])}
 poster.dataset.ready=d.id
}
async function editor(){
 const d=selected,id=art[d.id]
 receiver=d===extra?null:rows[rows.indexOf(d)+1]
 promptLink()
 delete poster.dataset.ready
 el('editor').showModal()
 el('editor').scrollTop=0
 el('held').hidden=el('hint').hidden=!embedded
 poster.hidden=el('save').hidden=embedded
 el('share').hidden=true
 try{if(!embedded&&navigator.share&&navigator.canShare?.({files:[new File(['x'],'sun.png',{type:'image/png'})]}))el('share').hidden=false}catch{}
 const suffix=dusk||['coxs','rajshahi','rangpur'].includes(id)?'-a.webp':'-b.webp'
 const [pic]=await Promise.all([id?image(id+suffix).catch(()=>null):null,...['A','K'].map(f=>document.fonts.load('64px '+f,'রোদ Sun'))])
 if(selected===d&&el('editor').open){painting=pic;card()}
}
el('make').onclick=editor
person.oninput=e=>{
 if(e.isComposing)return
 const v=limit(person.value)
 if(v!==person.value)person.value=v
 if(poster.dataset.ready)card()
 promptLink()
}
person.oncompositionend=()=>person.oninput({})
el('save').onclick=()=>{if(!poster.dataset.ready)return;let a=document.createElement('a');a.href=poster.toDataURL();a.download=selected.id+'-'+(special()?'2027':date)+'.png';a.click()}
el('share').onclick=()=>poster.toBlob(async blob=>{
 try{await navigator.share({files:[new File([blob],(special()?'2027':date)+'.png',{type:'image/png'})]})}
 catch(e){if(e.name!=='AbortError')el('share').hidden=true}
})
function promptLink(){
 clearTimeout(feedback)
 el('manual').hidden=true
 txt('copy',L('কপি','Copy'))
 txt('pass',L('রোদটা এগিয়ে দাও','Pass the light'))
 el('copy').hidden=el('other').hidden=!receiver
 if(!receiver)return txt('prompt',L('রোদটা কাকে পাঠাবে?','Who gets your light?'))
 const s=receiver.sunrise-selected.sunrise,r=name(receiver)
 txt('prompt',(s===0?L(r+'ও একই সময়ে রোদ পাবে। ',r+' gets sunlight at the same time. '):s>0?L(N(s)+' সেকেন্ড পরে রোদ যাবে '+r+'। ',s+(s===1?' second':' seconds')+' later, sunlight reaches '+r+'. '):r+' · ')+L('ওখানে কে আছে তোমার?','Who do you know there?'))
}
function link(to=receiver,from=selected,n=limit(person.value).trim(),more={}){
 return location.origin+location.pathname+'#'+new URLSearchParams({d:to.id,n,from:from.id,...more,...special()&&dhaka()<=JANUARY?{}:{on:date}})
}
async function copyText(url,input){
 try{await navigator.clipboard.writeText(url)}
 catch{
 input.value=url;input.hidden=false;input.focus();input.select();input.setSelectionRange(0,url.length)
 try{if(!document.execCommand('copy'))return false}catch{return false}
 input.hidden=true
 }
 return true
}
async function copyLink(){
 if(!await copyText(link(),el('manual')))return
 txt('copy',L('কপি হইছে','Copied'))
 feedback=setTimeout(()=>txt('copy',L('কপি','Copy')),1800)
}
el('copy').onclick=copyLink
el('pass').onclick=async()=>{
 if(!receiver)return choose(true)
 try{await navigator.share({text:L(name(selected)+' থেকে তোমাকে রোদ পাঠাইছি','Sending you sunlight from '+name(selected)),url:link()})}
 catch(e){if(e.name!=='AbortError')copyLink()}
}

// The send sheet: a place, and if you like a name, one line and your own name.
let letter={},sent
// Counted as people count: a letter with its vowel signs, or one emoji, is one.
const signs=window.Intl?.Segmenter&&new Intl.Segmenter('bn')
function brief(s,most){
 s=limit(s,most*5/2)
 return (signs?[...signs.segment(s)].map(g=>g.segment):Array.from(s)).slice(0,most).join('')
}
const fields={toName:24,words:40,myName:32},value=id=>(id==='myName'?limit:brief)(el(id).value,fields[id]).trim()
// Seconds between two sunrises, in words. whole: the full way, so that a running count keeps its shape.
function apart(s,whole=s){
 if(!whole)return L('একই রোদ, একই সময়ে','The same light, at the same time')
 const m=Math.floor(s/60),r=s%60,one=(n,b,e)=>L(N(n)+' '+b,n+' '+e+(n===1?'':'s'))
 return [whole>=60&&one(m,'মিনিট','minute'),(whole<60||r||s!==whole)&&one(r,'সেকেন্ড','second')].filter(Boolean).join(' ')
}
function letterWords(){
 const words={toName:[L('কাকে?','Who is it for?'),L('মা','Ma')],words:[L('এক লাইনে কী বলবে?','One line to say?'),L('আসতেছি','I am on my way')],myName:[L('তোমার নাম','Your name'),'']}
 for(let id in words){el(id).placeholder=words[id][1];el(id).previousElementSibling.textContent=words[id][0]}
 const {from,to}=letter,gone=to?Math.abs(to.sunrise-from.sunrise):0
 el('where').classList.toggle('set',!!to);el('far').hidden=!to
 $('#where b').textContent=to?L(name(from)+' থেকে '+name(to),name(from)+' to '+name(to)):L('সে কোথায় থাকে?','Where do they live?')
 if(to){
 const first=name(to.sunrise<from.sunrise?to:from)
 $('#far strong').textContent=apart(gone);$('#far small').textContent=gone?L('আগে রোদ পায় '+first,first+' gets the light first'):''
 }
 clearTimeout(sent);txt('go',L('ওকে রোদ পাঠাও','Send them the light'));el('hold').hidden=el('address').hidden=true
 txt('hold',L('লিংকটা চেপে ধরে কপি করো','Hold the link to copy it'))
 txt('reply',L('ফেরত রোদ পাঠাও','Send light back'));txt('mine',L('আমার জেলা দেখি','See my district'))
}
function openLetter(from,to=null,toName='',myName=''){
 letter={from,to};el('toName').value=toName;el('words').value='';el('myName').value=myName
 letterWords();el('letter').showModal();el('letter').scrollTop=0
}
for(let id in fields){
 const box=el(id)
 box.oninput=e=>{if(e.isComposing)return;const v=(id==='myName'?limit:brief)(box.value,fields[id]);if(v!==box.value)box.value=v;if(!el('address').hidden)letterWords()}
 box.oncompositionend=()=>box.oninput({})
}
el('send').onclick=()=>openLetter(selected,null,'',person.value)
el('where').onclick=()=>choose('letter')
el('go').onclick=async()=>{
 const {from,to}=letter
 if(!to)return choose('letter')
 const toName=value('toName'),m=value('words'),url=link(to,from,value('myName'),{...toName&&{to:toName},...m&&{m}})
 try{await navigator.share({text:(toName&&toName+', ')+L(name(from)+' থেকে তোমাকে রোদ পাঠাইছি','sending you sunlight from '+name(from)),url})}
 catch(e){
 if(e.name==='AbortError')return
 if(await copyText(url,el('address'))){txt('go',L('লিংক কপি হইছে','Link copied'));clearTimeout(sent);sent=setTimeout(letterWords,2600)}
 else el('hold').hidden=false
 }
}

// The note in at most two lines, as large as the screen allows.
function noteLines(text,most){
 for(let size=32;;size-=2){
 ctx.font='600 '+size+'px K,A,sans-serif'
 const lines=['']
 for(let w of text.split(/\s+/)){const longer=(lines.at(-1)+' '+w).trim();if(lines.at(-1)&&ctx.measureText(longer).width>most)lines.push(w);else lines[lines.length-1]=longer}
 const width=Math.max(...lines.map(l=>ctx.measureText(l).width))
 if(size<=10||lines.length<(size<26?4:3)&&width<=most)return {size,lines,width}
 }
}
function litWindow(x,y,a,s){
 const w=17*s,h=23*s
 ctx.save();ctx.globalAlpha=a;ctx.translate(x,y-h*.55)
 ctx.fillStyle='#1a1009';ctx.shadowColor='#ffaa46';ctx.shadowBlur=17*s*ratio;ctx.fillRect(-w/2-1.5*s,-h/2-1.5*s,w+3*s,h+3*s)
 const g=ctx.createLinearGradient(0,-h/2,0,h/2);g.addColorStop(0,'#ffe9b4');g.addColorStop(1,'#ffb052')
 ctx.fillStyle=g;ctx.fillRect(-w/2,-h/2,w,h);ctx.shadowBlur=0;ctx.fillStyle='#2a1a0e'
 for(let q of [-.18,.18])ctx.fillRect(w*q-.6*s,-h/2,1.2*s,h)
 ctx.fillRect(-w/2,-.6*s,w,1.2*s);ctx.restore()
}
// Keep the terrain still beneath the travelling light.
function flight(ms){
 const {from,to,begin,text}=gift
 if(gift.done)return
 const age=(ms-begin)/1000,opens=text?4.7:3.9
 if(reduced&&begin<Infinity||age>=opens)return arrive()
 if(dirty){
 draw(ctx,map.width,map.height,ratio,0)
 gift.base=canvas(lamps.width,lamps.height);gift.base.getContext('2d').drawImage(lamps,0,0)
 gift.note=null;dirty=false
 }
 ctx.clearRect(0,0,lamps.width,lamps.height);ctx.drawImage(gift.base,0,0)
 const [x,y]=points.find(p=>p[2]===from),[u,v]=points.find(p=>p[2]===to)
 const q=clamp((age-.85)/2.2),p=q*q*(3-2*q),land=clamp((age-2.9)/.5)
 const lift=Math.min(128,Math.max(47,Math.hypot(u-x,v-y)*.32),Math.min(y,v)*.56)
 const vertical=Math.abs(v-y)>Math.abs(u-x)
 const bend=vertical?(x<innerWidth*.72?1:-1):.32
 const at=k=>[x+(u-x)*k+Math.sin(Math.PI*k)*lift*bend,y+(v-y)*k-Math.sin(Math.PI*k)*lift*(vertical?.22:1)]
 ctx.save();ctx.scale(ratio,ratio)
 function glow(x,y,r,alpha){
 ctx.globalAlpha=alpha;ctx.drawImage(halo,x-r,y-r,2*r,2*r)
 }
 glow(x,y,36,.95-p*.55)
 for(let i=1;i<=70;i++){
 const k=p*i/70,[a,b]=at(k),[a0,b0]=at(k-p/70)
 ctx.globalAlpha=(.15+.75*i/70)*(1-.5*land)
 ctx.strokeStyle='#ffe6a1';ctx.lineWidth=1.5;ctx.lineCap='round'
 ctx.beginPath();ctx.moveTo(a0,b0);ctx.lineTo(a,b);ctx.stroke()
 if(i%5===0)glow(a,b,7,.5*(1-land))
 }
 const [a,b]=at(p)
 glow(a,b,65+land*30,.55);glow(a,b,25,1-land)
 if(land)$('#gift>span').classList.add('quiet')
 if(land)litWindow(u,v,land,1.1+.8*clamp((age-2.9)/1.6))
 ctx.textAlign='center';ctx.shadowColor='#1e0c02';ctx.shadowBlur=9*ratio
 if(land){
 ctx.globalAlpha=land;ctx.fillStyle='#fff5da';ctx.font='500 19px A,sans-serif'
 const half=ctx.measureText(name(to)).width/2+14;ctx.fillText(name(to),clamp(u,half,innerWidth-half),v+27)
 }
 if(text){
 gift.note??=noteLines(text,Math.min(innerWidth-44,440))
 const {size,lines,width}=gift.note,k=clamp((age-.1)/.4)
 const mid=clamp(a-14-width/2+(14+width/2)*p*p,width/2+22,innerWidth-width/2-22),top=b+size+14+24*p*p+(1-k)*8
 ctx.globalAlpha=k;ctx.font='600 '+size+'px K,A,sans-serif';ctx.fillStyle='#fff0cf';ctx.shadowBlur=size*.26*ratio
 for(let pass of ['#1e0c02','#ffaa50']){ctx.shadowColor=pass;lines.forEach((l,i)=>ctx.fillText(l,mid,top+i*size*1.25))}
 }
 if(age>.6){
 const way=Math.abs(to.sunrise-from.sunrise),under=gift.note?gift.note.lines.length*gift.note.size*1.25+30:14
 const line=(way?L('মাঝে ',''):'')+apart(Math.round(way*p),way)+(way?L('',' apart'):'')
 ctx.globalAlpha=clamp((age-.6)/.4);ctx.font='500 21px A,sans-serif';ctx.fillStyle='#ffd27a';ctx.shadowColor='#1e0c02';ctx.shadowBlur=7*ratio
 const half=ctx.measureText(line).width/2+16
 ctx.fillText(line,clamp((x+u)/2,half,innerWidth-half),Math.min(innerHeight-24,Math.max(y,v)+under+44))
 }
 ctx.restore();wake()
}
// The slit of light opens on the morning there, and it stays.
function arrive(){
 if(!gift||gift.done)return
 gift.done=true;$('#gift>span').hidden=true
 el('scene').replaceChildren(gift.scene)
 const said=gift.text||L('রোদটা তোমার।','This light is yours.')
 $('#said b').textContent=said;$('#said b').classList.toggle('long',said.length>44);$('#said small').textContent=(gift.who?gift.who+' · ':'')+name(gift.from)
 el('dawn').hidden=false
}
function dawnScene(d,pic){
 if(pic){
 const div=document.createElement('div');div.style.backgroundImage='url('+pic.src+')'
 if(['coxs','rajshahi','rangpur'].includes(art[d.id]))div.style.filter='brightness(1.45) sepia(.4)'
 return div
 }
 const c=canvas(map.width,map.height),keep=[selected,t];selected=d;t=d.sunrise+150
 draw(c.getContext('2d'),c.width,c.height,ratio,0,true);[selected,t]=keep
 return c
}
async function receive(from,to){
 const toName=brief(hash.get('to'),24).trim(),m=brief(hash.get('m'),40).trim(),id=art[to.id]
 stop(light.rise.lo-251)
 gift={from,to,who,toName,text:m&&toName&&!m.startsWith(toName)?toName+', '+m:m,begin:Infinity,scene:dawnScene(to)}
 $('main').inert=true;el('gift').hidden=false
 $('#gift>span').textContent=(toName&&toName+', ')+L((who||'কেউ')+' '+from.bn+' থেকে তোমাকে রোদ পাঠাইছে',(who||'Someone')+' sent you sunlight from '+from.en)
 $('#gift>span').classList.toggle('long',$('#gift>span').textContent.length>60)
 const mine=gift,pic=id?image(id+(['coxs','rajshahi','rangpur'].includes(id)?'-a.webp':'-b.webp')).then(i=>{if(!mine.done)mine.scene=dawnScene(to,i)}).catch(()=>{}):null
 await Promise.race([Promise.all([pic,...['K','A'].map(f=>document.fonts.load('600 32px '+f,'রোদ Sun'+mine.text).catch(()=>{}))]),new Promise(r=>setTimeout(r,1500))])
 mine.begin=performance.now();wake()
}
function leaveGift(){
 const g=gift;gift=null;el('gift').hidden=true;el('dawn').hidden=true;$('main').inert=false;dirty=true
 return g
}
el('gift').onclick=e=>{if(gift&&!gift.done){el('dawn').className='now';arrive()}}
el('mine').onclick=()=>openTown(leaveGift().to)
el('reply').onclick=()=>{const g=leaveGift();stop(lo);openLetter(g.to,g.from,g.who,g.toName)}
const direct=town(hash.get('d')),sender=town(hash.get('from')),who=limit(hash.get('n')).trim()
mode(!direct&&period()==='set',false)
readyAt=performance.now()+1500
if(!direct)openingRun()
if(direct&&sender)receive(sender,direct)
else if(direct&&!hash.has('from')){
 person.value=who;openTown(direct)
 if(who)editor()
}else if(!location.hash&&town(params.get('d')))openTown(town(params.get('d')))
