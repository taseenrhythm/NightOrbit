(function(root,factory){const e=factory();if(typeof module==='object'&&module.exports)module.exports=e;else root.OrbitEngine=e;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const modes=['focus','short','long'];
const defaults={focus:25,short:5,long:15,cycle:4,goal:4,auto:false,sound:true,vibrate:true,keepScreen:false,pauseExternal:true,landscape:true,accent:'#a99cff',background:'#090d1d',clock:'orbit',volume:35};
const ranks=[{name:'Stargazer',xp:0,glyph:'✦'},{name:'Moonwalker',xp:60,glyph:'☾'},{name:'Navigator',xp:160,glyph:'✧'},{name:'Pathfinder',xp:320,glyph:'◇'},{name:'Constellation',xp:600,glyph:'✷'},{name:'Aurora',xp:1000,glyph:'✺'},{name:'Cosmic Sage',xp:1600,glyph:'✹'}];
const uid=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);
function dayKey(t=Date.now()){const d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function dateBack(t,days){const d=new Date(t);d.setDate(d.getDate()-days);return d.getTime();}
function fresh(){return {version:1,settings:{...defaults},profile:{name:'Stargazer',goal:'Make progress, one orbit at a time.',avatar:''},timer:{mode:'focus',remaining:defaults.focus*60000,end:0,token:'',initial:defaults.focus*60000,taskId:''},sessions:[],tasks:[],tracks:[],usage:{},activeTask:'',cycleCount:0,clockImage:''};}
function load(raw){const base=fresh();if(!raw||typeof raw!=='object')return base;
const s={...base,...raw,settings:{...base.settings,...raw.settings},profile:{...base.profile,...raw.profile},timer:{...base.timer,...raw.timer}};
for(const k of ['sessions','tasks','tracks'])if(!Array.isArray(s[k]))s[k]=[];
if(!s.usage||typeof s.usage!=='object'||Array.isArray(s.usage))s.usage={};
for(const k of ['focus','short','long','cycle','goal','volume']){
 const n=Number(s.settings[k]); const max={focus:120,short:60,long:90,cycle:8,goal:12,volume:100}[k];s.settings[k]=Number.isFinite(n)?Math.min(max,Math.max(k==='volume'?0:1,Math.round(n))):defaults[k];
}
if(!modes.includes(s.timer.mode)||!Number.isFinite(s.timer.remaining)||!Number.isFinite(s.timer.initial)||s.timer.initial<=0||!Number.isFinite(s.timer.end))s.timer=base.timer;
return s;}
function duration(s,mode){return s.settings[mode]*60000;}
function remaining(s,now=Date.now()){return Math.max(0,s.timer.end?s.timer.end-now:s.timer.remaining);}
function select(s,mode){if(!modes.includes(mode))return;s.timer={mode,remaining:duration(s,mode),end:0,token:'',initial:duration(s,mode),taskId:mode==='focus'?s.activeTask:''};}
function newest(nativeRaw,webRaw){
  const valid=v=>v&&typeof v==='object'&&!Array.isArray(v)&&v.settings&&v.timer;
  const a=valid(nativeRaw)?nativeRaw:null,b=valid(webRaw)?webRaw:null;
  if(!a)return b;if(!b)return a;
  return (Number(a.savedAt)||0)>=(Number(b.savedAt)||0)?a:b;
}
function reset(s){select(s,s.timer.mode);}
function skip(s){
  const mode=s.timer.mode;
  if(mode==='long')s.cycleCount=0;
  select(s,mode==='focus'?(s.cycleCount>=s.settings.cycle?'long':'short'):'focus');
}
function start(s,now=Date.now()){if(s.timer.end)return;if(s.timer.remaining<=0)select(s,s.timer.mode);
s.timer.end=now+s.timer.remaining;s.timer.token=uid();if(s.timer.mode==='focus'&&s.timer.remaining===s.timer.initial)s.timer.taskId=s.activeTask;}
function pause(s,now=Date.now()){if(!s.timer.end)return; s.timer.remaining=remaining(s,now);s.timer.end=0;s.timer.token='';}
function complete(s,now=Date.now()){
const t=s.timer;if(!t.end||t.end>now)return null;
const end=t.end,mode=t.mode,token=t.token;
if(mode==='focus'){
  const task=s.tasks.find(x=>x.id===t.taskId);
  if(!s.sessions.some(x=>x.id===token)){
    s.sessions.push({id:token,at:end,day:dayKey(end),minutes:Math.round(t.initial/60000),mode,task:task?task.title:'Unassigned',taskId:t.taskId});
    if(task)task.sessions=(task.sessions||0)+1;
    s.cycleCount=(s.cycleCount||0)+1;
  }
  select(s,s.cycleCount>=s.settings.cycle?'long':'short');
}else{
  if(!s.sessions.some(x=>x.id===token))s.sessions.push({id:token,at:end,day:dayKey(end),minutes:Math.round(t.initial/60000),mode,task:'Break',taskId:''});
  if(mode==='long')s.cycleCount=0;
  select(s,'focus');
}
return {mode,end,token,next:s.timer.mode};
}
function stats(s,now=Date.now()){const focus=s.sessions.filter(x=>x.mode==='focus');const breaks=s.sessions.filter(x=>x.mode!=='focus');const days={};for(const x of focus){const d=x.day||dayKey(x.at);(days[d]??=[]).push(x);}
const today=dayKey(now);const todayRows=days[today]||[];let streak=0,i=0;if(!days[today])i=1;while(days[dayKey(dateBack(now,i))]){streak++;i++;}
const xp=Object.values(days).reduce((n,a)=>n+Math.min(3,a.length)*10,0);
let rankIndex=0;for(let j=0;j<ranks.length;j++)if(xp>=ranks[j].xp)rankIndex=j;
const week=Array.from({length:7},(_,i)=>{const t=dateBack(now,6-i);const d=dayKey(t);const rows=days[d]||[];return {day:d,label:new Date(t).toLocaleDateString(undefined,{weekday:'short'}),minutes:rows.reduce((n,x)=>n+x.minutes,0),sessions:rows.length};});
return {today:todayRows.length,todayMinutes:todayRows.reduce((n,x)=>n+x.minutes,0),totalMinutes:focus.reduce((n,x)=>n+x.minutes,0),total:focus.length,breaks:breaks.length,streak,xp,rank:ranks[rankIndex],next:ranks[rankIndex+1]||null,week,activeDays:Object.keys(days).length};}
function validLink(value,provider){try{const u=new URL(value.trim());const host=u.hostname.toLowerCase();const valid=provider==='youtube'?['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','youtu.be']:provider==='soundcloud'?['soundcloud.com','www.soundcloud.com','m.soundcloud.com','on.soundcloud.com']:[];
return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&valid.includes(host)?u.href:null;}catch(e){return null;}}
function formatTime(ms){const sec=Math.ceil(Math.max(0,ms)/1000);return String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');}
return {defaults,ranks,fresh,load,newest,dayKey,uid,duration,remaining,select,reset,skip,start,pause,complete,stats,validLink,formatTime};
});
