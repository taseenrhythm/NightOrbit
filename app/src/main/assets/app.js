'use strict';
const E=OrbitEngine,$=id=>document.getElementById(id),$$=sel=>[...document.querySelectorAll(sel)];
const native=typeof window.Android!=='undefined',KEY='nightorbit.v1';
function parseState(value){try{return JSON.parse(value||'null');}catch(e){return null;}}
let storedWeb=null;try{storedWeb=parseState(localStorage.getItem(KEY));}catch(e){}
let state=E.load(E.newest(parseState(nativeCall('loadState')),storedWeb));
let lastSavedAt=Number(state.savedAt)||0;
let currentPage='focus',toastTimeout,editId='',pendingAvatar='',webTrack='',webCustom='',webCustomName='',storageWarned=false;
const modes={focus:'Focus session',short:'Short break',long:'Long break'};
const tracks={rain:'Midnight rain',cosmic:'Cosmic drift',ocean:'Quiet ocean',custom:'Imported audio'};
const icon=name=>'<svg aria-hidden="true"><use href="#i-'+name+'"/></svg>';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const validColor=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
const imagePattern=/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const imageOk=v=>typeof v==='string'&&v.length<850000&&imagePattern.test(v);
function nativeCall(name,...args){try{return native&&typeof Android[name]==='function'?Android[name](...args):undefined;}catch(e){console.warn(name,e);}}
function notify(msg){$('toast').textContent=msg;$('toast').classList.add('show');clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>$('toast').classList.remove('show'),2700);}
function save(){
    state.savedAt=lastSavedAt=Math.max(Date.now(),lastSavedAt+1,(Number(state.savedAt)||0)+1);
    const data=JSON.stringify(state);
    let nativeSaved=false,webSaved=false;
    if(native)nativeSaved=nativeCall('saveState',data)===true;
    try{localStorage.setItem(KEY,data);webSaved=true;}catch(e){}
    const ok=nativeSaved||webSaved;
    if($('storageStatus'))$('storageStatus').textContent=ok?(nativeSaved?'Settings and history saved in private device storage.':'Settings and history saved in local storage.'):'Could not save. Export a backup before closing.';
    if(!ok&&!storageWarned){storageWarned=true;notify('Storage is unavailable. Export a backup before closing.');}
    if(ok)storageWarned=false;
    return ok;
}
function safeImage(el,data){el.innerHTML='';if(imageOk(data)){const img=document.createElement('img');img.src=data;img.alt='Profile photo';el.append(img);}else el.innerHTML=icon('user');}
function alarm(){if(native&&state.timer.end)nativeCall('scheduleAlarm',state.timer.end,state.timer.token,state.timer.mode,state.settings.sound,state.settings.vibrate);}
function cancelAlarm(){nativeCall('cancelAlarm');}
function visible(){return !document.hidden&&(!native||nativeCall('appVisible')!==false);}
let bellContext=null;
function primeBrowserBell(){
    if(native||!state.settings.sound)return;
    try{if(!bellContext)bellContext=new (window.AudioContext||window.webkitAudioContext)();if(bellContext.state==='suspended')bellContext.resume().catch(()=>{});}catch(e){}
}
function browserBell(){
    if(native||!state.settings.sound||!bellContext)return;
    try{[659.25,783.99,987.77].forEach((hz,i)=>{const a=bellContext,o=a.createOscillator(),g=a.createGain(),t=a.currentTime+i*.18;o.connect(g);g.connect(a.destination);o.frequency.value=hz;g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(.1,t+.02);g.gain.exponentialRampToValueAtTime(.001,t+.7);o.start(t);o.stop(t+.72);});}catch(e){}
}
function onTimerStarted(){
    // Only an explicit start (or opted-in automatic next session) requests pause.
    // No pause/reset/skip/completion path sends playback or opens a link.
    if(state.settings.pauseExternal && native) nativeCall('pauseExternalMedia');
    primeBrowserBell();
    alarm();
}
function switchPage(page){document.body.classList.remove('zen');$('zenBtn').textContent='Zen view · distraction-free';if(!['focus','insights','music','settings'].includes(page))return;currentPage=page;$$('.page').forEach(el=>el.classList.toggle('active',el.id===page+'Page'));$$('[data-page]').forEach(el=>el.classList.toggle('active',el.dataset.page===page));window.scrollTo(0,0);render();}
function renderTheme(){const s=state.settings;const a=validColor(s.accent)?s.accent:E.defaults.accent,b=validColor(s.background)?s.background:E.defaults.background;const rgb=[1,3,5].map(i=>parseInt(a.slice(i,i+2),16));document.documentElement.style.setProperty('--accent',a);document.documentElement.style.setProperty('--accent-rgb',rgb.join(','));document.documentElement.style.setProperty('--bg',b);document.documentElement.style.setProperty('--primary-text',(rgb[0]*.299+rgb[1]*.587+rgb[2]*.114)<125?'#f9f9ff':'#101224');$('accentPicker').value=a;$('bgPicker').value=b;$$('.palette').forEach(el=>el.classList.toggle('active',el.dataset.accent===a&&el.dataset.background===b));}
function renderProfile(){const p=state.profile;$('welcome').textContent='Welcome, '+(p.name||'Stargazer');const dot=document.createElement('span');dot.textContent='.';$('welcome').append(dot);$('profileName').textContent=p.name||'Stargazer';$('profileGoal').textContent=p.goal||'No motto set';safeImage($('headerAvatar'),p.avatar);safeImage($('settingsAvatar'),p.avatar);}
function renderClock(){const t=state.timer,ms=E.remaining(state),fraction=Math.max(0,Math.min(1,ms/t.initial));const type=['orbit','analog','minimal','custom'].includes(state.settings.clock)?state.settings.clock:'orbit';$('clockWrap').className='clock-wrap '+type;
if($('clockArt').dataset.loaded!==state.clockImage){$('clockArt').style.backgroundImage=imageOk(state.clockImage)?'url("'+state.clockImage+'")':'';$('clockArt').dataset.loaded=state.clockImage;}
$('clockLabel').textContent=modes[t.mode].toUpperCase();$('clockTime').textContent=E.formatTime(ms);$('clockSub').textContent=t.end?'In your orbit':t.remaining<t.initial?'Paused · ready when you are':'Ready to launch';
$('progress').style.strokeDashoffset=829.38*(1-fraction);const angle=2*Math.PI*fraction-Math.PI/2;$('satellite').setAttribute('cx',150+132*Math.cos(angle));$('satellite').setAttribute('cy',150+132*Math.sin(angle));
$('minuteHand').style.transform='rotate('+((ms/60000)%60)*6+'deg)';$('secondHand').style.transform='rotate('+((ms/1000)%60)*6+'deg)';
$('startText').textContent=t.end?'Pause':t.remaining<t.initial?'Resume':t.mode==='focus'?'Start focus':'Start break';$('startIcon').setAttribute('href',t.end?'#i-pause':'#i-play');
$$('[data-mode]').forEach(b=>{b.classList.toggle('selected',b.dataset.mode===t.mode);b.setAttribute('aria-pressed',b.dataset.mode===t.mode);});
document.title=(t.end?E.formatTime(ms)+' · ':'')+'NightOrbit';}
function renderCycle(){const c=state.cycleCount||0,cap=state.settings.cycle;$('cycleDots').innerHTML=Array.from({length:cap},(_,i)=>'<i class="'+(i<c?'done':i===c?'current':'')+'"></i>').join('');$('cycleText').textContent=state.timer.mode==='long'?'Long break · reset your orbit':('Orbit '+Math.min(c+1,cap)+' of '+cap);}
function renderTasks(){const tasks=state.tasks;$('taskCount').textContent=tasks.filter(t=>!t.done).length+' open';const list=$('tasks');list.innerHTML=tasks.length?tasks.map(t=>'<div class="task-row '+(t.done?'done':'')+'"><button class="task-check" data-task-action="toggle" data-id="'+esc(t.id)+'" aria-label="'+(t.done?'Mark incomplete':'Mark complete')+'">'+(t.done?icon('check'):'')+'</button><div class="task-name" role="button" tabindex="0" data-task-action="edit" data-id="'+esc(t.id)+'"><strong>'+esc(t.title)+'</strong><small>'+esc(t.tag||'Mission')+' · '+(Number(t.sessions)||0)+' sessions'+(t.notes?' · notes':'')+'</small></div><button class="icon-btn" data-task-action="delete" data-id="'+esc(t.id)+'" aria-label="Delete '+esc(t.title)+'">'+icon('trash')+'</button></div>').join(''):'<div class="empty">Your next mission starts here.</div>';
const selector=$('activeTask');selector.innerHTML='<option value="">No task selected</option>';for(const t of tasks){if(!t.done||t.id===state.timer.taskId){const opt=document.createElement('option');opt.value=t.id;opt.textContent=t.title;selector.append(opt);}}
selector.value=state.timer.end||state.timer.remaining<state.timer.initial?state.timer.taskId:state.activeTask;selector.disabled=state.timer.mode!=='focus'||!!state.timer.end||state.timer.remaining<state.timer.initial;}
const pretty=m=>m>=60?Math.floor(m/60)+'h '+m%60+'m':m+'m';
function renderStats(){const x=E.stats(state);$('goalCount').textContent=x.today+' / '+state.settings.goal;$('goalBar').style.width=Math.min(100,x.today/state.settings.goal*100)+'%';$('rankGlyph').textContent=x.rank.glyph;$('rankName').textContent=x.rank.name;$('xpValue').textContent=x.xp+' XP';$('rankHint').textContent=x.today>=state.settings.goal?'Daily goal reached. Enjoy your downtime.':x.today>=3?'You earned today’s rank XP. No need to rush.':'Small steps add up. Take breaks along the way.';
$('statsGlyph').textContent=x.rank.glyph;$('statsRank').textContent=x.rank.name;$('nextRank').textContent=x.next?'Next: '+x.next.name:'Highest rank reached';$('xpBar').style.width=(x.next?((x.xp-x.rank.xp)/(x.next.xp-x.rank.xp))*100:100)+'%';$('xpDetail').textContent=x.xp+' XP'+(x.next?' · '+(x.next.xp-x.xp)+' XP until next rank':' · All ranks unlocked');$('todayMin').textContent=pretty(x.todayMinutes);$('totalMin').textContent=pretty(x.totalMinutes);$('streak').textContent=x.streak;$('totalSessions').textContent=x.total;$('weekTotal').textContent=x.week.reduce((n,d)=>n+d.minutes,0)+' min';
const max=Math.max(1,...x.week.map(d=>d.minutes));$('weekChart').innerHTML=x.week.map((d,i)=>'<div class="bar-col '+(i===6?'current':'')+'"><span class="bar-val">'+d.minutes+'</span><div class="bar-track"><div class="bar-fill" style="height:'+(d.minutes/max*100)+'%"></div></div><span class="bar-label">'+esc(d.label)+'</span></div>').join('');
$('history').innerHTML=state.sessions.length?[...state.sessions].reverse().slice(0,30).map(s=>'<div class="history-row"><div class="mini-icon">'+icon(s.mode==='focus'?'orbit':'moon')+'</div><div><strong>'+esc(s.mode==='focus'?s.task:modes[s.mode])+'</strong><small>'+esc(new Date(s.at).toLocaleDateString(undefined,{month:'short',day:'numeric'})+' · '+new Date(s.at).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}))+'</small></div><strong>'+s.minutes+'m</strong></div>').join(''):'<div class="empty">Complete a session to start your logbook.</div>';
$('rankLadder').innerHTML=E.ranks.map(r=>'<div class="ladder-row '+(x.xp<r.xp?'locked':'')+'"><div class="rank-symbol">'+r.glyph+'</div><div class="name"><strong>'+r.name+'</strong><small>'+r.xp+' XP</small></div><span class="pill">'+(x.rank.name===r.name?'Current':x.xp>=r.xp?'Unlocked':'Locked')+'</span></div>').join('');}
let lastUsage=Date.now(),usagePending=0;
function usageTick(force=false){const now=Date.now(),elapsed=Math.min(2000,Math.max(0,now-lastUsage));lastUsage=now;if(visible()||force){const d=E.dayKey(now);state.usage[d]=(state.usage[d]||0)+elapsed;usagePending+=elapsed;if(usagePending>=15000||force){save();usagePending=0;}}}
function renderUsage(){const today=E.dayKey(),m=Object.values(state.usage).reduce((a,b)=>a+(Number(b)||0),0);$('usageToday').textContent=pretty(Math.floor((state.usage[today]||0)/60000))+' today';$('usageTotal').textContent=pretty(Math.floor(m/60000))+' total foreground app time (separate from completed focus time).';const days={};for(const row of state.sessions)if(row.mode==='focus')days[row.day]=(days[row.day]||0)+1;$('activityCalendar').innerHTML=Array.from({length:28},(_,i)=>{const d=new Date();d.setDate(d.getDate()-27+i);const date=E.dayKey(d),n=days[date]||0;return '<span class="day-cell level-'+Math.min(3,n)+'" title="'+date+' · '+n+' completed sessions" aria-label="'+date+': '+n+' completed focus sessions"></span>';}).join('');}
const palettes=[['Midnight','#a99cff','#090d1d'],['Nebula','#f4a9e6','#170b23'],['Eclipse','#79ded0','#071b22'],['Moonlight','#a6c8ff','#111a28'],['Solar','#f5c777','#211709'],['Aurora','#a3e4a7','#0a1917']];
$('palettes').innerHTML=palettes.map(([name,a,b])=>'<button class="palette" aria-label="'+name+'" title="'+name+'" data-accent="'+a+'" data-background="'+b+'" style="background:linear-gradient(145deg,'+a+' 0 48%,'+b+' 49% 100%)"></button>').join('');
function renderSettings(){const s=state.settings;for(const [id,k] of [['sFocus','focus'],['sShort','short'],['sLong','long'],['sCycle','cycle'],['sGoal','goal']])$(id).value=s[k];for(const [id,k] of [['sAuto','auto'],['sKeep','keepScreen'],['sLandscape','landscape'],['sPauseExternal','pauseExternal'],['sSound','sound'],['sVibration','vibrate']])$(id).checked=!!s[k];$$('[data-clock]').forEach(b=>b.classList.toggle('active',b.dataset.clock===s.clock));$('nativePermissions').classList.toggle('hidden',!native);document.body.classList.toggle('landscape-enabled',!!s.landscape);
    if(native){
        const exact=!!nativeCall('exactAlarms'),alerts=!!nativeCall('notifications');
        const channel=nativeCall('alertChannelEnabled',s.sound,s.vibrate)!==false;
        $('notifyBtn').disabled=alerts;$('notifyBtn').textContent=alerts?'Notifications enabled':'Enable notifications';
        $('exactBtn').disabled=exact;$('exactBtn').textContent=exact?'Precise alarms enabled':'Allow precise timer alarms';
        $('channelBtn').disabled=!alerts;
        const status=!alerts?('Notifications are off. Completion sound uses Alarm volume; enable notifications only for the lock-screen countdown and reminders.'+(!exact?' Precise alarms are not allowed; screen-off alerts may be delayed.':'')):!exact?'Precise alarms are not allowed. Screen-off alerts may be delayed.':!channel?'Completion notifications are disabled. The alarm chime is independent.':'Timer alerts and lock-screen countdown are ready. Alarm volume and Do Not Disturb still apply.';
        $('permissionHint').textContent=status;
        $('alertSetup').classList.toggle('hidden',alerts&&exact&&channel);
        $('alertSetupText').textContent=status;
    }else $('alertSetup').classList.add('hidden');
}
function renderMusic(){const custom=native?nativeCall('audioName'):webCustomName;const playing=native?nativeCall('playing'):webTrack;const title=playing?(playing==='custom'?custom||tracks.custom:tracks[playing]||'Audio'):'Choose your atmosphere';$('playingTitle').textContent=title;$('miniMusicTitle').textContent=playing?title:'Soundscape';$('miniMusicSub').textContent=playing?'Now playing · local audio':'Find your focus frequency';$('audioStop').disabled=!playing;$('soundwave').classList.toggle('active',!!playing);$('volume').value=state.settings.volume;$('volumeValue').textContent=state.settings.volume+'%';$('customAudioBtn').classList.toggle('hidden',!custom);$('customAudioBtn').textContent=custom?'Play '+custom:'Play imported audio';$$('[data-track]').forEach(b=>b.classList.toggle('active',b.dataset.track===playing));$('links').innerHTML=state.tracks.length?state.tracks.map(t=>'<div class="link-row"><div class="link-name" role="button" tabindex="0" data-link-action="open" data-id="'+esc(t.id)+'"><strong>'+esc(t.name)+'</strong><small>'+esc(t.provider==='soundcloud'?'SoundCloud':'YouTube · Brave')+'</small></div><button class="icon-btn" data-link-action="open" data-id="'+esc(t.id)+'" aria-label="Open link">'+icon('external')+'</button><button class="icon-btn" data-link-action="delete" data-id="'+esc(t.id)+'" aria-label="Remove link">'+icon('trash')+'</button></div>').join(''):'<div class="empty">Save your favourite study mixes here.</div>';}
function render(){renderTheme();renderProfile();renderClock();renderCycle();renderTasks();renderStats();renderUsage();renderSettings();renderMusic();}
function updateTimer(allowAuto=true){
    const result=E.complete(state);
    if(!result){renderClock();return false;}
    save();
    nativeCall('finishAlarm',result.token,result.end,result.mode,state.settings.sound,state.settings.vibrate);
    if(!native && Date.now()-result.end<2000){browserBell();if(state.settings.vibrate&&navigator.vibrate)navigator.vibrate([120,80,120]);}
    notify(result.mode==='focus'?'Focus complete. Take a well-earned break.':'Break complete. Ready when you are.');
    if(allowAuto&&state.settings.auto&&visible()&&Date.now()-result.end<2000){
        E.start(state);save();onTimerStarted();
    }
    render();return true;
}
$('startBtn').addEventListener('click',()=>{
    if(updateTimer(false))return;
    if(state.timer.end){E.pause(state);cancelAlarm();save();render();return;}
    E.start(state);save();onTimerStarted();render();
});
$('resetBtn').addEventListener('click',()=>{
    updateTimer(false);cancelAlarm();E.reset(state);save();render();notify('Timer reset. Unfinished time is not logged.');
});
$('skipBtn').addEventListener('click',()=>{
    updateTimer(false);cancelAlarm();E.skip(state);save();render();notify('Next session ready. Skipped time is not logged.');
});
$$('[data-mode]').forEach(b=>b.addEventListener('click',()=>{if(state.timer.mode===b.dataset.mode)return;if((state.timer.end||state.timer.remaining<state.timer.initial)&&!confirm('Switch modes and discard the unfinished session?'))return;cancelAlarm();E.select(state,b.dataset.mode);save();render();}));
$$('[data-page]').forEach(b=>b.addEventListener('click',()=>switchPage(b.dataset.page)));$('musicShortcut').onclick=()=>switchPage('music');$('zenBtn').onclick=()=>{const active=document.body.classList.toggle('zen');$('zenBtn').textContent=active?'Exit Zen view':'Zen view · distraction-free';window.scrollTo(0,0);};
$('taskForm').onsubmit=e=>{e.preventDefault();const title=$('taskInput').value.trim();if(!title)return;state.tasks.unshift({id:E.uid(),title,tag:'',notes:'',done:false,sessions:0});$('taskInput').value='';save();renderTasks();};
function taskAction(el){const t=state.tasks.find(x=>x.id===el.dataset.id);if(!t)return;switch(el.dataset.taskAction){case 'toggle':t.done=!t.done;if(t.done&&state.activeTask===t.id)state.activeTask='';save();renderTasks();break;case 'delete':if(!confirm('Delete this task? Its previous sessions will remain in the logbook.'))return;state.tasks=state.tasks.filter(x=>x.id!==t.id);if(state.activeTask===t.id)state.activeTask='';save();renderTasks();break;case 'edit':editId=t.id;$('editTaskName').value=t.title;$('editTaskTag').value=t.tag||'';$('editTaskNotes').value=t.notes||'';$('taskDialog').showModal();break;}}
$('tasks').onclick=e=>{const el=e.target.closest('[data-task-action]');if(el)taskAction(el);};$('tasks').onkeydown=e=>{if((e.key==='Enter'||e.key===' ')&&e.target.classList.contains('task-name')){e.preventDefault();taskAction(e.target);}};
$('taskEditForm').onsubmit=e=>{e.preventDefault();const t=state.tasks.find(x=>x.id===editId);if(t){t.title=$('editTaskName').value.trim()||t.title;t.tag=$('editTaskTag').value.trim();t.notes=$('editTaskNotes').value.trim();save();renderTasks();}$('taskDialog').close();};
$('activeTask').onchange=e=>{state.activeTask=e.target.value;if(!state.timer.end&&state.timer.remaining===state.timer.initial)state.timer.taskId=state.activeTask;save();};
function profileDialog(){pendingAvatar=state.profile.avatar||'';$('nameInput').value=state.profile.name;$('goalInput').value=state.profile.goal;safeImage($('dialogAvatar'),pendingAvatar);$('profileDialog').showModal();}
$('profileBtn').onclick=profileDialog;$('editProfileBtn').onclick=profileDialog;$$('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
async function readImage(file,maxSize){if(!file||!file.type.startsWith('image/')||file.size>25*1024*1024)throw new Error('Choose an image under 25 MB.');const url=URL.createObjectURL(file);try{const img=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=url;});const scale=Math.min(1,maxSize/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));const ctx=c.getContext('2d');ctx.fillStyle='#131a32';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);const data=c.toDataURL('image/jpeg',.8);if(!imageOk(data))throw new Error('Image is too large.');return data;}finally{URL.revokeObjectURL(url);}}
$('avatarInput').onchange=async e=>{try{if(e.target.files[0]){pendingAvatar=await readImage(e.target.files[0],320);safeImage($('dialogAvatar'),pendingAvatar);}}catch(err){notify(err.message||'Could not load image.');}e.target.value='';};
$('removeAvatar').onclick=()=>{pendingAvatar='';safeImage($('dialogAvatar'),'');};
$('profileForm').onsubmit=e=>{e.preventDefault();state.profile={name:$('nameInput').value.trim()||'Stargazer',goal:$('goalInput').value.trim(),avatar:pendingAvatar};if(save())notify('Profile saved on this device.');$('profileDialog').close();renderProfile();};
$('clockUpload').onchange=async e=>{try{if(e.target.files[0]){state.clockImage=await readImage(e.target.files[0],650);state.settings.clock='custom';save();render();notify('Custom clock art saved.');}}catch(err){notify(err.message||'Could not load image.');}e.target.value='';};
$$('[data-clock]').forEach(b=>b.onclick=()=>{state.settings.clock=b.dataset.clock;save();renderSettings();if(state.settings.clock==='custom'&&!state.clockImage)notify('Upload your own artwork below.');});
$$('.palette').forEach(b=>b.onclick=()=>{state.settings.accent=b.dataset.accent;state.settings.background=b.dataset.background;save();renderTheme();});
$('accentPicker').oninput=e=>{state.settings.accent=e.target.value;save();renderTheme();};$('bgPicker').oninput=e=>{state.settings.background=e.target.value;save();renderTheme();};$('themeReset').onclick=()=>{state.settings.accent=E.defaults.accent;state.settings.background=E.defaults.background;save();renderTheme();};
$('durationForm').onsubmit=e=>{e.preventDefault();const wasIdle=!state.timer.end&&state.timer.remaining===state.timer.initial;const next={};for(const [id,k,min,max] of [['sFocus','focus',1,120],['sShort','short',1,60],['sLong','long',1,90],['sCycle','cycle',1,8],['sGoal','goal',1,12]]){const n=Number($(id).value);if(!Number.isInteger(n)||n<min||n>max){notify('Enter valid whole-minute values.');return;}next[k]=n;}Object.assign(state.settings,next);if(wasIdle)E.select(state,state.timer.mode);save();render();notify(wasIdle?'Timer settings saved.':'Saved for your next session.');};
for(const id of ['sFocus','sShort','sLong','sCycle','sGoal'])$(id).addEventListener('change',()=>{if($('durationForm').checkValidity())$('durationForm').requestSubmit();});
for(const [id,k] of [['sAuto','auto'],['sKeep','keepScreen'],['sLandscape','landscape'],['sPauseExternal','pauseExternal'],['sSound','sound'],['sVibration','vibrate']])$(id).onchange=e=>{state.settings[k]=e.target.checked;if(k==='keepScreen')nativeCall('keepScreen',state.settings.keepScreen);if((k==='sound'||k==='vibrate')&&state.timer.end)alarm();save();renderSettings();};
$('notifyBtn').onclick=()=>nativeCall('requestNotifications');$('exactBtn').onclick=()=>nativeCall('requestExactAlarms');
$('alertSetupBtn').onclick=()=>switchPage('settings');
$('testAlertBtn').onclick=()=>{if(!state.settings.sound&&!state.settings.vibrate){notify('Turn on completion sound or vibration first.');return;}nativeCall('testAlert',state.settings.sound,state.settings.vibrate);notify('Test started. Check your device’s Alarm volume and Do Not Disturb settings.');};
$('channelBtn').onclick=()=>nativeCall('openAlertSettings',state.settings.sound,state.settings.vibrate);
function openMusic(url,provider){const safe=E.validLink(url,provider);if(!safe){notify('Use a valid HTTPS share link for this provider.');return;}stopAudio();if(native)nativeCall('openMusic',safe,provider);else window.open(safe,'_blank','noopener,noreferrer');}
$('openSC').onclick=()=>openMusic('https://soundcloud.com/','soundcloud');$('openYT').onclick=()=>openMusic('https://www.youtube.com/','youtube');
$('linkForm').onsubmit=e=>{e.preventDefault();const provider=$('providerSelect').value,url=E.validLink($('linkUrl').value,provider),name=$('linkName').value.trim();if(!url||!name){notify('Use the matching provider and HTTPS share link.');return;}state.tracks.unshift({id:E.uid(),provider,url,name});save();$('linkName').value='';$('linkUrl').value='';renderMusic();notify('Music link saved.');};
function linkAction(el){const t=state.tracks.find(x=>x.id===el.dataset.id);if(!t)return;if(el.dataset.linkAction==='open')openMusic(t.url,t.provider);else if(confirm('Remove this saved music link?')){state.tracks=state.tracks.filter(x=>x.id!==t.id);save();renderMusic();}}
$('links').onclick=e=>{const el=e.target.closest('[data-link-action]');if(el)linkAction(el);};$('links').onkeydown=e=>{if((e.key==='Enter'||e.key===' ')&&e.target.classList.contains('link-name')){e.preventDefault();linkAction(e.target);}};
async function playAudio(track){if(native){nativeCall('setVolume',state.settings.volume/100);nativeCall('playAudio',track);}else{try{const a=$('htmlAudio');a.src=track==='custom'?webCustom:'audio/'+track+'.wav';a.volume=state.settings.volume/100;await a.play();webTrack=track;}catch(e){notify('Audio could not be played.');webTrack='';}renderMusic();}}
function stopAudio(){if(native)nativeCall('stopAudio');else{$('htmlAudio').pause();webTrack='';renderMusic();}}
$$('[data-track]').forEach(b=>b.onclick=()=>playAudio(b.dataset.track));$('audioStop').onclick=stopAudio;
$('volume').oninput=e=>{state.settings.volume=Number(e.target.value);$('volumeValue').textContent=state.settings.volume+'%';$('htmlAudio').volume=state.settings.volume/100;nativeCall('setVolume',state.settings.volume/100);save();};
$('importAudio').onclick=()=>native?nativeCall('chooseAudio'):$('browserAudio').click();$('browserAudio').onchange=e=>{const f=e.target.files[0];if(f){if(webCustom)URL.revokeObjectURL(webCustom);webCustom=URL.createObjectURL(f);webCustomName=f.name;renderMusic();notify('Audio ready for this browser session.');}e.target.value='';};
window.nativeAudioImported=()=>{renderMusic();notify('Local audio imported.');};window.nativeAudioError=()=>{renderMusic();notify('Could not play that audio.');};
function download(name,mime,data){if(native){nativeCall('exportFile',name,mime,data);return;}const url=URL.createObjectURL(new Blob([data],{type:mime}));const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('exportBtn').onclick=()=>{const csv=v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};download('nightorbit-sessions.csv','text/csv',['date,mode,minutes,task',...state.sessions.map(x=>[new Date(x.at).toISOString(),x.mode,x.minutes,x.task].map(csv).join(','))].join('\n'));};
$('backupBtn').onclick=()=>download('nightorbit-backup.json','application/json',JSON.stringify({format:'nightorbit',version:1,state:{...state,timer:{...state.timer,end:0,token:'',remaining:E.remaining(state)}}},null,2));
function validatedBackup(raw){
 if(raw?.format!=='nightorbit'||raw?.version!==1||!raw.state||typeof raw.state!=='object')throw Error('Not a NightOrbit backup.');
 const data=E.load(raw.state),str=(v,n)=>typeof v==='string'?v.slice(0,n):'', num=(v,max)=>Number.isFinite(Number(v))?Math.max(0,Math.min(max,Math.round(Number(v)))):0;
 data.profile={name:str(data.profile.name,35)||'Stargazer',goal:str(data.profile.goal,120),avatar:imageOk(data.profile.avatar)?data.profile.avatar:''};
 data.clockImage=imageOk(data.clockImage)?data.clockImage:'';
 for(const k of ['sound','vibrate','auto','keepScreen','landscape','pauseExternal'])data.settings[k]=!!data.settings[k];
 for(const k of ['accent','background'])if(!validColor(data.settings[k]))data.settings[k]=E.defaults[k];
 if(!['orbit','analog','minimal','custom'].includes(data.settings.clock))data.settings.clock='orbit';
 data.tasks=data.tasks.filter(x=>x&&typeof x.title==='string').slice(0,4000).map(x=>({id:str(x.id,100)||E.uid(),title:str(x.title,80),tag:str(x.tag,35),notes:str(x.notes,400),done:!!x.done,sessions:num(x.sessions,100000)}));
 data.tracks=data.tracks.filter(x=>x&&typeof x.url==='string'&&E.validLink(x.url,x.provider)).slice(0,1000).map(x=>({id:str(x.id,100)||E.uid(),provider:x.provider,url:E.validLink(x.url,x.provider),name:str(x.name,70)||'Saved track'}));
 data.sessions=data.sessions.filter(x=>x&&['focus','short','long'].includes(x.mode)&&Number.isFinite(x.at)&&x.at>0&&x.at<8640000000000000&&Number.isFinite(x.minutes)&&x.minutes>0).slice(-20000).map(x=>({id:str(x.id,100)||E.uid(),at:x.at,day:E.dayKey(x.at),minutes:num(x.minutes,120),mode:x.mode,task:str(x.task,80),taskId:str(x.taskId,100)}));
 data.sessions=[...new Map(data.sessions.map(x=>[x.id,x])).values()];
 data.activeTask=str(data.activeTask,100);if(!data.tasks.some(x=>x.id===data.activeTask&&!x.done))data.activeTask='';
 data.usage=Object.fromEntries(Object.entries(data.usage).filter(([k,v])=>/^\d{4}-\d{2}-\d{2}$/.test(k)&&Number.isFinite(v)&&v>=0).slice(-5000).map(([k,v])=>[k,Math.min(86400000,v)]));data.cycleCount=num(data.cycleCount,data.settings.cycle);E.select(data,data.timer.mode);return data;
}
$('restoreInput').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>8*1024*1024)throw Error('Backup is too large.');const restored=validatedBackup(JSON.parse(await f.text()));if(!confirm('Restore this backup? It replaces your current app data.'))return;const previous=state;state=restored;if(!save()){state=previous;return;}cancelAlarm();stopAudio();nativeCall('keepScreen',state.settings.keepScreen);render();notify('Backup restored.');}catch(err){notify('Invalid backup. '+(err.message||''));}finally{e.target.value='';}};
$('clearBtn').onclick=()=>{if(!confirm('Permanently reset your profile, settings, tasks and session history? Export a backup first if needed.'))return;cancelAlarm();stopAudio();state=E.fresh();nativeCall('clearImportedAudio');if(webCustom)URL.revokeObjectURL(webCustom);webCustom='';webCustomName='';save();nativeCall('keepScreen',false);render();notify('NightOrbit reset.');};
window.nativeRefresh=()=>{if(!native||visible()){updateTimer(false);if(state.timer.end)alarm();}renderSettings();renderMusic();};
window.nativePersist=()=>{usageTick(true);save();};
window.nativeBack=()=>{if(document.body.classList.contains('zen')){$('zenBtn').click();return;}const dialog=document.querySelector('dialog[open]');if(dialog){dialog.close();return;}if(currentPage!=='focus'){switchPage('focus');return;}nativeCall('exit');};
document.addEventListener('visibilitychange',()=>{if(document.hidden)usageTick(true);else {lastUsage=Date.now();window.nativeRefresh();}});window.addEventListener('pagehide',()=>usageTick(true));setInterval(()=>{usageTick();if(currentPage==='insights')renderUsage();},1000);
nativeCall('keepScreen',state.settings.keepScreen);nativeCall('setVolume',state.settings.volume/100);render();save();updateTimer(false);if(state.timer.end)alarm();setInterval(()=>{if(!native||visible())updateTimer();},250);
