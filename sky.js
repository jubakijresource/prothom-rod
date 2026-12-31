// Sunrise and sunset of every town for any date, from the baked horizons. No page, no clock: numbers in, numbers out.
const {sin,cos,tan,asin,acos,round,floor,PI}=Math,R=PI/180
export const JANUARY='2027-01-01'
export function sun(jd){
 const T=(jd-2451545)/36525,L=(280.46646+T*(36000.76983+T*.0003032))%360,m=R*(357.52911+T*(35999.05029-.0001537*T)),e=.016708634-T*(.000042037+T*.0000001267)
 const C=sin(m)*(1.914602-T*(.004817+.000014*T))+sin(2*m)*(.019993-.000101*T)+sin(3*m)*.000289,p=R*(125.04-1934.136*T),lam=R*(L+C-.00569-.00478*sin(p)),ob=R*(23+(26+(21.448-T*(46.815+T*(.00059-T*.001813)))/60)/60+.00256*cos(p)),y=tan(ob/2)**2,l=R*L
 return [asin(sin(ob)*sin(lam)),4/R*(y*sin(2*l)-2*e*sin(m)+4*e*y*sin(m)*cos(2*l)-.5*y*y*sin(4*l)-1.25*e*e*sin(2*m))]
}
export const julian=date=>Date.parse(date+'T00:00:00Z')/864e5+2440587.5
export function valid(date){
 if(!/^\d{4}-\d\d-\d\d$/.test(date||''))return false
 const ms=Date.parse(date+'T00:00:00Z')
 return !isNaN(ms)&&new Date(ms).toISOString().slice(0,10)===date&&date>='1952'&&date<'2100'
}
// Clocks stood one hour ahead from 20 June to 31 December 2009.
export const clockShift=date=>date>='2009-06-20'&&date<='2009-12-31'?3600:0
export const midnight=date=>Date.parse(date+'T00:00:00+06:00')-1000*clockShift(date)
const hourAngle=(alt,y,dec)=>acos((sin(alt*R)-sin(y*R)*sin(dec))/(cos(y*R)*cos(dec)))/R
// s is 1 for the morning, -1 for the evening. ridge gives the horizon in degrees at an azimuth; without it the horizon is level.
export function moment(y,x,s,jd,ridge){
 let min=s>0?360:1080
 for(let n=0;n<3;n++){
  const [dec,eq]=sun(jd+(min/60-6)/24)
  let alt=-.8333
  if(ridge){
   const a=ridge(acos(sin(dec)/cos(y*R))/R)
   alt=a-(a>=0?1.02/tan(R*(a+10.3/(a+5.11)))/60*.5667/.483:.5667-.168*a)-.2667
  }
  min=1080-eq-4*(x+s*hourAngle(alt,y,dec))
 }
 return min*60
}
const LAT=23.6,LON=90.4
// The page as it was made for 1 January 2027; every other date is measured against it.
const january={
 rise:{from:22800,lo:23251,hi:24840,zero:23160,mid:24100,x:-1440,y:-1010},
 set:{from:62000,lo:62000,hi:63180,zero:60840,mid:62600,x:-1440,y:1010}
}
const plain=(date,s)=>moment(LAT,LON,s,julian(date))
function slope(s,jd){
 const [dec]=sun(jd+(s>0?0:.5)),H=hourAngle(-.8333,LAT,dec)
 return s*8*240*tan(dec)/(cos(LAT*R)**2*sin(H*R))
}
export function createSky(rows,horizon,bytes){
 const {from,step,count,low,edge,tops}=horizon,saved=new Map(),towns=rows.map(d=>({...d})),b=new Uint8Array(bytes)
 const value=i=>{const o=i*3>>1;return (low+(i&1?(b[o]&15)<<8|b[o+1]:b[o]<<4|b[o+1]>>4))/1000}
 const slot=new Map([...horizon.ids,...edge.map(d=>d.id),...tops.map(d=>d.id)].map((id,i)=>[id,i*count]))
 const ridge=id=>A=>{const u=Math.min(count-1.001,Math.max(0,(A-from)/step)),i=floor(u),o=slot.get(id)+i;return value(o)+(value(o+1)-value(o))*(u-i)}
 const rise=(d,jd)=>moment(d.lat,d.lon,1,jd,ridge(d.id))
 function compute(date){
  const jd=julian(date),shift=clockShift(date)
  return {
   towns:towns.map(d=>({id:d.id,sunrise:round(rise(d,jd))+shift,sunset:round(moment(d.lat,d.lon,-1,jd))+shift})),
   tops:tops.map(d=>({...d,sunrise:round(rise(d,jd))+shift})),
   edge:edge.map(d=>({...d,sunrise:round(rise(d,jd))+shift,sunset:round(moment(d.lat,d.lon,-1,jd))+shift}))
  }
 }
 function sky(date){
  if(saved.has(date))return saved.get(date)
  const is=date===JANUARY,day=compute(date)
  if(is){
   day.towns=towns.map(({id,sunrise,sunset})=>({id,sunrise,sunset}))
   day.tops[0].sunrise=january.rise.lo
  }
  const by=k=>[...day.towns].sort((a,b)=>a[k]-b[k]),am=by('sunrise'),pm=by('sunset')
  const top=[...day.tops].sort((a,b)=>a.sunrise-b.sunrise)[0],hill=top.sunrise<am[0].sunrise,first=hill?top:am[0]
  // First light on a hill top or in a town, whichever is earlier, to the last of the 64 towns; "whole" goes on to the ground at Tetulia, where the film ends, when that is later.
  const last=[am.at(-1),...day.edge].reduce((a,b)=>b.sunrise>a.sunrise?b:a),lit=am.at(-1).sunrise-first.sunrise,whole=last.sunrise-first.sunrise
  Object.assign(day,{date,first,hill,top,firstTown:am[0],lastTown:am.at(-1),last,lit,whole,minutes:round(whole/60)})
  if(is)Object.assign(day,january,{terrain:1})
  else{
   const jd=julian(date),shift=clockShift(date),make=(s,lo,from,hi,zero,base)=>({from,lo,hi,zero,mid:base.mid+plain(date,s)+shift-plain(JANUARY,s),x:-1440,y:slope(s,jd)})
   const a=first.sunrise,b=am.at(-1).sunrise,c=pm[0].sunset-75
   day.rise=make(1,a,a-451,b+77,a-91,january.rise)
   const e=pm.at(-1).sunset+169
   // The map holds 2550 seconds of evening; in summer the last towns need its far end.
   day.set=make(-1,c,c,e,Math.max(c-1160,e+100-2550),january.set)
   // The terrain picture was made for the low winter sun: whole from late November to late January, gone by early November and mid February.
   day.terrain=Math.min(1,Math.max(0,(-sun(jd)[0]/R-14)/6))
  }
  if(saved.size>40)saved.clear()
  saved.set(date,day)
  return day
 }
 return Object.assign(sky,{compute})
}
