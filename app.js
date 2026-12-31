const VIDEO='', $=q=>document.querySelector(q), el=id=>$('#'+id), txt=(id,v)=>el(id).textContent=v
const params=new URLSearchParams(location.search),start=Date.now(),epoch=Date.parse((params.get('now')||'').replace(' ','+'))||start
const now=()=>epoch+Date.now()-start,day=Date.parse('2027-01-01T00:00:00+06:00'),seconds=()=>(now()-day)/1000
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
let en=false,dusk=false,playing=true,live=false,selected=null,enabled=false,ac,order,field,lo,hi,t,previous,transition=0,from=0,readyAt=0
const L=(a,b)=>en?b:a,N=n=>en?String(n):String(n).replace(/\d/g,c=>'০১২৩৪৫৬৭৮৯'[c]),name=d=>en?d.en:d.bn
function stamp(s){let n=Math.floor(s);return N((Math.floor(n/3600)%12||12)+':'+String(Math.floor(n/60)%60).padStart(2,0)+':'+String(n%60).padStart(2,0))}
const image=async src=>{let i=new Image();i.src='img/'+src;await i.decode();return i}
const [rows,relief,raw]=await Promise.all([fetch('data/districts.json').then(r=>r.json()),image('land.webp'),image('time.png')])
for(let d of rows){d.x=(d.lon-87.4)/6;d.y=(27.6-d.lat)/8}
const map=el('land'),lamps=el('lights'),ctx=lamps.getContext('2d'),gl=(()=>{try{return map.getContext('webgl2',{alpha:false,antialias:false})}catch{return null}})()
function canvas(w,h){let c=document.createElement('canvas');c.width=w;c.height=h;return c}
const size=348,grid=canvas(size,size*4/3),gc=grid.getContext('2d')
gc.drawImage(raw,0,0,grid.width,grid.height)
const pixels=gc.getImageData(0,0,grid.width,grid.height)
// Smooth the coarse terrain field, anchoring the wave at the roof times.
let seed=74513
for(let i=0;i<pixels.data.length;i+=4){
 let x=(i/4%size+.5)/size,y=(Math.floor(i/4/size)+.5)/grid.height
 let rise=24100-1440*(x-.5)-1010*(y-.5),set=62600-1440*(x-.5)+1010*(y-.5)
 let a=0,b=0,w=0
 for(let d of rows){
 let dx=d.x-x,dy=d.y-y,q=1/(1e-10+(dx*dx+dy*dy)**2)
 a+=q*(d.sunrise+1440*dx+1010*dy);b+=q*(d.sunset+1440*dx-1010*dy);w+=q
 }
 let k=w/(w+40000)
 let r=(23160+pixels.data[i]*8)*.4+rise*.6
 let summit=Math.hypot((x-.85347)*.75,y-.76344)
 pixels.data[i]=clamp((Math.min(r*(1-k)+a/w*k,23251+summit*4850)-23160)/8,0,255)
 pixels.data[i+1]=clamp(((set*(1-k)+b/w*k)-60840)/10,0,255)
 pixels.data[i+2]=(seed=Math.imul(seed,1664525)+1013904223|0)>>>24
}
gc.putImageData(pixels,0,0)
let render
if(gl){
 const p=gl.createProgram()
 function shader(type,src){let s=gl.createShader(type);gl.shaderSource(s,'#version 300 es\n'+src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));gl.attachShader(p,s)}
 shader(gl.VERTEX_SHADER,`out vec2 uv;
 void main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=vec2(v.x,1.-v.y);gl_Position=vec4(v*2.-1.,0.,1.);}`)
 shader(gl.FRAGMENT_SHADER,`precision highp float;
 in vec2 uv;out vec4 color;
 uniform sampler2D land,field;
 uniform vec4 box,phase;uniform float wide;
 float noise(vec2 p){return texture(field,fract(p)).b;}
 void main(){
 vec2 u=uv*box.xy+box.zw;
 vec3 h=texture(land,u).rgb;
 float mask=clamp(2.*h.g-h.r,0.,1.);
 float ground=smoothstep(.12,.46,h.r);
 vec2 v=clamp(u,0.,1.);
 
 vec2 f=texture(field,v).rg;
 float rise=phase.x-(23160.+2040.*f.x);
 float set=(60840.+2550.*f.y)-phase.y;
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
 let wide=uniform("wide"),box=uniform('box'),phase=uniform('phase')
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
 let key=(m>.5?'s':'r')+Math.round((m>.5?s:r)/(el('editor').open?1:30))
 if(key!==lastKey){
 lastKey=key
 let out=fc.createImageData(frame.width,frame.height)
 for(let i=0;i<im.data.length;i+=4){
 let idx=4*(Math.floor((i/4/frame.width|0)*grid.height/frame.height)*size+Math.floor(i/4%frame.width*size/frame.width))
 let age=m>.5?60840+10*pixels.data[idx+1]-s:r-23160-8*pixels.data[idx]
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
 for(let d of rows){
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
 const s=seconds()
 return s<22800?'before':s<24840?'rise':s<62000?'day':s<63180?'set':'after'
}
const inWindow=()=>period()===(dusk?'set':'rise')
function mode(evening,animate=true){
 if(animate&&!reduced){transition=performance.now()/1000;from=t}else transition=0
 dusk=evening;field=dusk?'sunset':'sunrise'
 order=[...rows].sort((a,b)=>a[field]-b[field])
 lo=dusk?62000:23251;hi=dusk?63180:24840
 live=inWindow();playing=animate||!['day','after'].includes(period());t=live?seconds():playing?lo:hi;previous=t
 Object.assign(el('band'),{min:lo,max:hi})
 labels()
}
function labels(){
 dirty=true
 txt('estimate',L('হিসাব','Estimate'))
 for(let f of document.querySelectorAll('.fog'))f.textContent=dusk?L('হিসাব করা সূর্যাস্ত। পশ্চিমে পাহাড় থাকলে সূর্য আগেই আড়ালে যায়।','Calculated sunset. Hills to the west hide the sun early.'):L('হিসাব করা সময়, পাহাড়ের আড়াল ধরে। কুয়াশা থাকলে রোদ একটু দেরিতে দেখা যাবে।','Estimated, hills included. Fog can delay the first glimpse of sun.')
 txt('other',L('অন্য জেলা','Change district'))
 txt('copy',L('কপি','Copy'))
 txt('hint',L('ছবিটা চেপে ধরে সেভ করো\nনা হলে উপরের ⋮ থেকে Chrome-এ খোলো','Hold the image to save it\nOr open in Chrome from ⋮ above'))
 document.documentElement.lang=en?'en':'bn'
 txt('lang',L('EN','বাংলা'))
 $('h1').innerHTML=dusk?L('নতুন বছরের প্রথম সন্ধ্যা<br><b>কখন তোমার জেলায়?</b>','When does dusk fall<br><b>in your district?</b>'):L('নতুন বছরের প্রথম রোদ<br><b>কখন তোমার জেলায়?</b>','The first light of 2027<br><b>When will it reach you?</b>')
 for(let [id,label] of [['rise',L('রোদ আসে','Sunrise')],['set',L('সন্ধ্যা নামে','Sunset')],['find',L('আমার জেলা খুঁজি','Find my district')]]){
 $('#'+id+' span').textContent=label;el(id).classList.toggle('active',id===(dusk?'set':'rise'))
 }
 if(period()==='day'&&!dusk)$('h1').innerHTML=L('আজকে রোদ সবার ঘরে<br><b>পৌঁছে গেছে</b>','Sunlight has reached<br><b>every home today</b>')
 txt('data',L('পাহাড়ের উচ্চতা: Copernicus DEM · শহরের জায়গা: © OpenStreetMap contributors','Heights: Copernicus DEM · Town positions: © OpenStreetMap contributors'))
 el('query').placeholder=L('জেলার নাম লেখো','Type your district')
 el('person').placeholder=L('তোমার নাম','Your name')
 txt('make',L('আমার কার্ড','My card'));txt('privacy',L('লিংকে তোমার নাম আর জেলা যাবে।','Your link includes your name and district.'))
 txt('share',L('শেয়ার করো','Share'));txt('save',L('ছবি রাখো','Save image'))
 el('band').ariaLabel=L('সময়','Time')
 for(let b of document.querySelectorAll('.close'))b.ariaLabel=L('ফিরে যাও','Back')
 if(VIDEO){el('film').href=VIDEO;el('film').hidden=false;txt('film',L('ভিডিওটা দেখো','Watch the film'))}
 soundUI();controls();status()
}
function controls(){
 wake()
 el('play').innerHTML='<svg viewBox="0 0 24 24"><path d="'+(playing?'M6 4h4v16H6zM14 4h4v16h-4z':'M6 3v18l15-9z')+'"/></svg>'
 el('play').ariaLabel=playing?L('থামাও','Pause'):L('চালাও','Play')
}
function status(){
 txt('clock',L('এখন ','Now ')+N(new Date(now()+21600000).toISOString().slice(11,19)))
 let wait=Math.ceil(23251-seconds()),hours=Math.floor(wait/3600)
 let msg=!playing&&['day','after'].includes(period())?L('আবার দেখতে ▶ চাপো','Press ▶ to replay'):live?L('এখন, সত্যি সময়ে','Live in Bangladesh'):!dusk&&wait>0?L('প্রথম রোদ আসতে আর ','First light in ')+N(hours+':'+String(Math.floor(wait/60)%60).padStart(2,'0')+':'+String(wait%60).padStart(2,'0')):L('১ জানুয়ারি ২০২৭','1 January 2027')
 if(el('status').dataset.msg===msg&&!!el('status').childElementCount===(inWindow()))return
 el('status').dataset.msg=msg;txt('status',msg)
 if(inWindow()){
 let b=document.createElement('button');b.textContent=live?L('দ্রুত দেখো','Play fast'):L('এখন দেখো','Live')
 b.onclick=()=>{live=!live;playing=true;t=live?seconds():lo;previous=t;controls();status()}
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
 else if(playing&&ms>readyAt&&!transition){
 t=Math.min(hi,t+Math.min(dt,100)*.06)
 if(t===hi){playing=false;controls();status()}
 }
 if(previous<t&&t-previous<120)for(let d of rows)if(previous<d[field]&&t>=d[field])note(d)
 previous=t
 if(sec!==Math.floor(seconds())){sec=Math.floor(seconds());status()}
 if(el('time').textContent!==stamp(t))txt('time',stamp(t))
 el('band').value=t;el('band').ariaValueText=stamp(t)
 el('track').style.setProperty('--x',clamp((t-lo)/(hi-lo))*100+'%')
 let target=selected?1:0
 zoom+= (target-zoom)*(reduced?1:1-Math.exp(-dt/265))
 if(zoom<.001&&!selected){if(focus)dirty=true;focus=null;zoom=0}
 if(zoom>.999&&selected&&zoom!==1){dirty=true;zoom=1}
 if(!el('editor').open&&!el('list').open&&(dirty||drawn!==t||transition||zoom!==target)){
 draw(ctx,map.width,map.height,ratio,ms/1000);drawn=t;dirty=false
 }
 if(zoom!==target)dirty=true
 if(!el('list').open&&!el('editor').open&&(playing||transition||zoom!==target))wake()
 else timer=setTimeout(wake,1000-now()%1000)
}
let timer,pending=false
function wake(){
 clearTimeout(timer)
 if(!pending){pending=true;requestAnimationFrame(ms=>{pending=false;frame(ms)})}
}
function stop(v){t=v;live=playing=false;transition=0;controls();status()}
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
 for(let d of [...rows].sort((a,b)=>name(a).localeCompare(name(b),en?'en':'bn'))){
 if(!normalize(d.bn+d.en).includes(normalize(el('query').value)))continue
 let b=document.createElement('button'),s=document.createElement('small')
 b.textContent=name(d);s.textContent=en?d.bn:d.en;b.append(s);if(picking&&d===selected)continue;b.onclick=()=>{if(picking){receiver=d;el('list').close();promptLink()}else openTown(d)};box.append(b)
 }
 if(!box.childElementCount)box.textContent=L('অন্য বানানে লিখে দেখো','Try another spelling')
 box.scrollTop=0
}
el('find').onclick=()=>choose(false)
el('other').onclick=()=>choose(true)
function choose(other){picking=other;el('query').value='';search();el('list').showModal()}
el('query').oninput=search
for(let b of document.querySelectorAll('.close'))b.onclick=()=>b.parentElement.close()
const art={bandarban:'peak',coxsbazar:'coxs',chattogram:'ctg',dhaka:'roof',jashore:'rosh',rajshahi:'rajshahi',rangpur:'rangpur',panchagarh:'mother'}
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
 let pair=place[d.id]||region?.slice(1)|| (i<16?['সকাল সবে পথে নেমেছে, তোমার ঘরে এসে গেছে।','Morning has barely set out and it’s already home.']:i<45?['এক শহর থেকে আরেক শহর, এবার তোমার জানালায়।','Along the way, the sun finds you too.']:['এতটা পথ পেরিয়েও রোদটা তোমার জন্য নতুন।','After all these miles, the light is still new for you.'])
 return L(...pair)
}
function gap(d){
 let p=order[order.indexOf(d)-1]
 return p?L('আগের জেলার '+N(d[field]-p[field])+' সেকেন্ড পরে',(d[field]-p[field])+' seconds after the previous district'):L('৬৪ জেলার শহরগুলোর মধ্যে প্রথম','First among 64 district towns')
}
function openTown(d){
 el('list').close();focus=selected=d;stop(d[field]);note(d)
 let i=order.indexOf(d),p=order[i-1],n=order[i+1],delay=d[field]-order[0][field]
 let line=dusk?L('প্রথম শহরের পরে ','After the first town · ')+N(Math.floor(delay/60))+L(' মিনিট ','m ')+N(delay%60)+L(' সেকেন্ড','s'):L('থানচির প্রথম রোদের ', 'After Thanchi · ')+N(Math.floor(d.first/60))+L(' মিনিট ','m ')+N(d.first%60)+L(' সেকেন্ড পরে','s')
 let before=p?L(name(p)+' থেকে '+N(d[field]-p[field])+' সেকেন্ড পরে',(d[field]-p[field])+'s after '+name(p)):L('সবার আগে','First')
 let after=n?L('এরপর ','Next · ')+name(n):L('সবার শেষে','Last')
 el('story').innerHTML='<small>'+L('৬৪ জেলার মধ্যে '+N(i+1)+' নম্বরে', 'No. '+(i+1)+' of 64')+'</small><h2>'+name(d)+'</h2><strong>'+stamp(d[field])+'</strong><p>'+line+'<br>'+before+'<br>'+after+'</p><p>'+wish(d,i)+'</p>'
 let id=art[d.id],pic=el('picture');pic.replaceChildren()
 txt('credit',id?L('ছবি AI দিয়ে আঁকা','AI illustrations'):'')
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
const town=id=>rows.find(d=>d.id===id)
function limit(s){
 return Array.from((s||'').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'')).slice(0,32).join('')
}
let painting,receiver,feedback
function card(){
 const c=poster.getContext('2d'),d=selected,i=order.indexOf(d)
 c.resetTransform();c.shadowBlur=0
 c.fillStyle='#051124';c.fillRect(0,0,1080,1350)
 if(painting){
 c.drawImage(painting,0,260,810,600,0,0,1080,800)
 }else draw(c,1080,1350,3,0,true)
 let shade=c.createLinearGradient(0,0,0,800)
 for(let [i,a] of [[0,.8],[.24,.04],[.52,0],[.73,.46],[.93,.97],[1,1]])shade.addColorStop(i,'rgba(5,17,36,'+a+')')
 c.fillStyle=shade;c.fillRect(0,0,1080,800)
 c.fillStyle='#051124';c.fillRect(0,800,1080,550)
 c.textAlign='center';c.shadowBlur=14;c.shadowColor='#031027'
 function line(s,y,size,font='A',color='#fff5da'){
 c.fillStyle=color;c.font=size+'px '+font
 if(c.measureText(s).width>954)c.font=Math.floor(size*954/c.measureText(s).width)+'px '+font
 c.fillText(s,540,y)
 }
 const gold='#ffd27a'
 line(L('১ জানুয়ারি ২০২৭','1 January 2027'),85,42,'A')
 line(person.value.trim()||L('তোমার জন্য','For you'),751,134,'K')
 line(name(d)+' · '+(dusk?L('সন্ধ্যা ','Dusk '):L('সকাল ','Morning '))+stamp(d[field]),862,68,'A',gold)
 line((i?gap(d)+' · ':'')+L('৬৪-র মধ্যে '+N(i+1)+' নম্বর', 'No. '+(i+1)+' of 64'),942,43)
 c.drawImage(halo,489,969,102,102)
 line(L('সবার ঘরে রোদ আসুক।','May sunlight reach every home.'),1133,60)
 line(L('তোমার ঘরেও।','Yours too.'),1219,67,'K',gold)
 line(L('হিসাব করা সময়','Estimated time'),1312,29,'A','#bbc8dc')
 if(embedded){el('held').src=poster.toDataURL();el('held').alt=name(d)+' · '+stamp(d[field])}
 poster.dataset.ready=d.id
}
async function editor(){
 const d=selected,id=art[d.id]
 receiver=rows[rows.indexOf(d)+1]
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
el('save').onclick=()=>{if(!poster.dataset.ready)return;let a=document.createElement('a');a.href=poster.toDataURL();a.download=selected.id+'-2027.png';a.click()}
el('share').onclick=()=>poster.toBlob(async blob=>{
 try{await navigator.share({files:[new File([blob],'2027.png',{type:'image/png'})]})}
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
function link(){
 return location.origin+location.pathname+'#'+new URLSearchParams({d:receiver.id,n:limit(person.value).trim(),from:selected.id})
}
async function copyLink(){
 const url=link(),input=el('manual')
 try{await navigator.clipboard.writeText(url)}
 catch{
 input.value=url;input.hidden=false;input.focus();input.select();input.setSelectionRange(0,url.length)
 try{if(!document.execCommand('copy'))return}catch{return}
 input.hidden=true
 }
 txt('copy',L('কপি হইছে','Copied'))
 feedback=setTimeout(()=>txt('copy',L('কপি','Copy')),1800)
}
el('copy').onclick=copyLink
el('pass').onclick=async()=>{
 if(!receiver)return choose(true)
 try{await navigator.share({text:L(name(selected)+' থেকে তোমাকে রোদ পাঠাইছি','Sending you sunlight from '+name(selected)),url:link()})}
 catch(e){if(e.name!=='AbortError')copyLink()}
}

// Keep the terrain still beneath the travelling light.
function flight(ms){
 const {from,to,begin}=gift
 const age=(ms-begin)/1000
 if(dirty){
 draw(ctx,map.width,map.height,ratio,0)
 gift.base=canvas(lamps.width,lamps.height);gift.base.getContext('2d').drawImage(lamps,0,0)
 dirty=false
 }
 ctx.clearRect(0,0,lamps.width,lamps.height);ctx.drawImage(gift.base,0,0)
 const [x,y]=points.find(p=>p[2]===from),[u,v]=points.find(p=>p[2]===to)
 const q=reduced?1:clamp((age-.85)/2.05),p=q*q*(3-2*q),bloom=clamp((age-2.9)/1.4)
 const lift=Math.min(128,Math.max(47,Math.hypot(u-x,v-y)*.32),Math.min(y,v)*.56)
 const vertical=Math.abs(v-y)>Math.abs(u-x)
 const bend=vertical?(x<innerWidth*.72?1:-1):.32
 const at=k=>[x+(u-x)*k+Math.sin(Math.PI*k)*lift*bend,y+(v-y)*k-Math.sin(Math.PI*k)*lift*(vertical?.22:1)]
 ctx.save();ctx.scale(ratio,ratio)
 function glow(x,y,r,alpha){
 ctx.globalAlpha=alpha;ctx.drawImage(halo,x-r,y-r,2*r,2*r)
 }
 glow(x,y,36,.95-p*.55)
 if(!reduced)for(let i=1;i<=70;i++){
 const k=p*i/70,[a,b]=at(k),[a0,b0]=at(k-p/70)
 ctx.globalAlpha=(.15+.75*i/70)*(1-bloom)
 ctx.strokeStyle='#ffe6a1';ctx.lineWidth=1.5;ctx.lineCap='round'
 ctx.beginPath();ctx.moveTo(a0,b0);ctx.lineTo(a,b);ctx.stroke()
 if(i%5===0)glow(a,b,7,.5*(1-bloom))
 }
 const [a,b]=at(p)
 glow(a,b,65+bloom*95,.55);glow(a,b,25,1)
 if(p===1){
 ctx.globalAlpha=1-bloom*.75;ctx.strokeStyle='#ffe5ae'
 ctx.beginPath();ctx.arc(u,v,10+40*bloom,0,Math.PI*2);ctx.stroke()
 if(!$('#gift b').textContent)$('#gift b').textContent=name(to)+' · '+stamp(to.sunrise)
 }
 ctx.restore()
 if(age<(reduced?3:4.65)){wake();return}
 gift=null;el('gift').hidden=true;$('main').inert=false;dirty=true;openTown(to)
}
const hash=new URLSearchParams(location.hash.length<2048?location.hash.slice(1):''),direct=town(hash.get('d')),sender=town(hash.get('from')),who=limit(hash.get('n')).trim()
mode(!direct&&period()==='set',false)
readyAt=performance.now()+1500
if(direct&&sender&&sender!==direct){
 stop(23000)
 gift={from:sender,to:direct,begin:performance.now()}
 $('main').inert=true;el('gift').hidden=false
 $('#gift span').textContent=L((who||'কেউ')+' '+sender.bn+' থেকে তোমাকে রোদ পাঠাইছে',(who||'Someone')+' sent you sunlight from '+sender.en)
}else if(direct&&!hash.has('from')){
 person.value=who;openTown(direct)
 if(who)editor()
}else if(!location.hash&&town(params.get('d')))openTown(town(params.get('d')))

