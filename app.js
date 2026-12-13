/* Team Meeting Manager - shared helpers: auth session, API wrapper, UI utils. */

function $(i){return document.getElementById(i)}

function esc(s){
  return String(s==null?'':s).replace(/[&<>"']/g,function(c){
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
  });
}

/* ---------- auth session ---------- */
var auth=null;
try{auth=JSON.parse(localStorage.getItem(TMM_AUTH_KEY))}catch(e){auth=null}

function saveAuth(a){
  auth=a;
  if(a)localStorage.setItem(TMM_AUTH_KEY,JSON.stringify(a));
  else localStorage.removeItem(TMM_AUTH_KEY);
}
function authFrom(j){
  return {
    access_token:j.access_token,
    refresh_token:j.refresh_token,
    expires_at:Date.now()+((j.expires_in||3600)-60)*1000
  };
}
function login(email,pw){
  return fetch(SUPABASE_URL+'/auth/v1/token?grant_type=password',{
    method:'POST',
    headers:{'Content-Type':'application/json',apikey:SUPABASE_KEY},
    body:JSON.stringify({email:email,password:pw})
  }).then(function(r){return r.json().then(function(j){
    if(!r.ok)throw new Error(j.error_description||j.msg||j.message||'Login failed');
    saveAuth(authFrom(j));
  })});
}
function refresh(){
  if(!auth||!auth.refresh_token)return Promise.reject(new Error('none'));
  return fetch(SUPABASE_URL+'/auth/v1/token?grant_type=refresh_token',{
    method:'POST',
    headers:{'Content-Type':'application/json',apikey:SUPABASE_KEY},
    body:JSON.stringify({refresh_token:auth.refresh_token})
  }).then(function(r){return r.json().then(function(j){
    if(!r.ok){saveAuth(null);throw new Error(j.error_description||'Session expired')}
    saveAuth(authFrom(j));
  })});
}
function logout(){
  saveAuth(null);
  location.href='index.html';
}
/* Redirect to login when there is no usable session; resolves when ready. */
function requireAuth(){
  if(auth&&auth.access_token&&auth.expires_at>Date.now())return Promise.resolve();
  if(auth&&auth.refresh_token){
    return refresh().catch(function(){location.href='index.html';return new Promise(function(){})});
  }
  location.href='index.html';
  return new Promise(function(){});
}

/* ---------- PostgREST API wrapper ---------- */
function api(path,opts){
  opts=opts||{};
  var pre=(auth&&auth.expires_at<Date.now())?refresh():Promise.resolve();
  return pre.then(function(){
    var h=Object.assign({
      apikey:SUPABASE_KEY,
      Authorization:'Bearer '+(auth&&auth.access_token),
      'Accept-Profile':SUPABASE_PROFILE,
      'Content-Profile':SUPABASE_PROFILE
    },opts.headers||{});
    if(opts.body&&!h['Content-Type'])h['Content-Type']='application/json';
    return fetch(SUPABASE_URL+'/rest/v1/'+path,{
      method:opts.method||'GET',
      headers:h,
      body:opts.body?(typeof opts.body==='string'?opts.body:JSON.stringify(opts.body)):undefined
    }).then(function(r){
      if(r.status===401){saveAuth(null);location.href='index.html';throw new Error('Session expired')}
      if(r.status===204)return null;
      return r.text().then(function(t){
        var j=t?JSON.parse(t):null;
        if(!r.ok)throw new Error((j&&(j.message||j.hint||j.error))||('Request failed ('+r.status+')'));
        return j;
      });
    });
  });
}

/* ---------- audit log (best effort; never blocks the UI) ---------- */
function audit(action,details){
  try{
    api('audit_log',{method:'POST',body:{action:action,details:details||{}}}).catch(function(){});
  }catch(e){}
}

/* ---------- formatting ---------- */
var TMM_TZ='America/New_York';
function fmtDate(d){
  if(!d)return '';
  var dt=(d instanceof Date)?d:new Date(String(d).length===10?d+'T12:00:00':d);
  if(isNaN(dt))return String(d);
  return dt.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric',timeZone:TMM_TZ});
}
function fmtTime(t){
  if(!t)return '';
  var m=/^(\d{1,2}):(\d{2})/.exec(String(t));
  if(!m)return String(t);
  var h=+m[1],ap=h>=12?'PM':'AM';h=h%12;if(h===0)h=12;
  return h+':'+m[2]+' '+ap;
}
function fmtDateTime(ts){
  if(!ts)return '';
  var dt=new Date(ts);
  if(isNaN(dt))return String(ts);
  return dt.toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:TMM_TZ})+', '+
         dt.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:TMM_TZ});
}
function phoneDigits(p){
  var d=String(p||'').replace(/\D/g,'');
  if(d.length===11&&d.charAt(0)==='1')d=d.slice(1);
  return d;
}
function fmtPhone(p){
  var d=phoneDigits(p);
  if(d.length===10)return '('+d.slice(0,3)+') '+d.slice(3,6)+'-'+d.slice(6);
  return p||'';
}
function fullName(c){
  var n=((c.first_name||'')+' '+(c.last_name||'')).trim();
  return n||'(no name)';
}
function initials(c){
  var a=(c.first_name||'').charAt(0),b=(c.last_name||'').charAt(0);
  return (a+b).toUpperCase()||'?';
}

/* ---------- toast ---------- */
var toastTimer=null;
function toast(t){
  var o=$('toast');
  if(!o)return;
  o.textContent=t;o.style.display='block';
  clearTimeout(toastTimer);
  toastTimer=setTimeout(function(){o.style.display='none'},2600);
}

/* ---------- top navigation ---------- */
function renderNav(active){
  var n=$('topnav');
  if(!n)return;
  n.innerHTML=
    '<span class="brand">Team Meeting Manager</span>'+
    '<span class="navlinks">'+
      '<a href="dashboard.html"'+(active==='dashboard'?' class="active"':'')+'>Dashboard</a>'+
      '<a href="contacts.html"'+(active==='contacts'?' class="active"':'')+'>Contacts</a>'+
      '<a href="meetings.html"'+(active==='meetings'?' class="active"':'')+'>Meetings</a>'+
    '</span>'+
    '<button class="logout" id="navLogout">Log out</button>';
  $('navLogout').onclick=logout;
}
