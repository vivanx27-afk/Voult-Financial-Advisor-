// Account button: optional cloud sync to the backend
(()=>{if(location.protocol==='file:'||location.hostname.endsWith('github.io'))return;
const KEY=window.VOULT_KEY,set=Storage.prototype.setItem,get=()=>sessionStorage.getItem('vt');let timer;
const call=async(url,method='GET',body)=>{const token=get();const headers={'Content-Type':'application/json'};if(token)headers.Authorization='Bearer '+token;const r=await fetch('/api/'+url,{method,headers,body:body&&JSON.stringify(body)});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'Request failed ('+r.status+').');return d};
Storage.prototype.setItem=function(k,v){set.call(this,k,v);if(this===localStorage&&k===KEY&&get()){clearTimeout(timer);timer=setTimeout(()=>call('state','PUT',{state:v}).catch(()=>{}),800)}};
const st=document.createElement('style');
st.textContent='#voult-acct::backdrop{background:rgba(0,0,0,0.62);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}#voult-acct input[type="checkbox"]{width:18px!important;height:18px!important;min-width:18px!important;max-width:18px!important;margin:0!important;padding:0!important;flex:0 0 18px!important;accent-color:#0a84ff;cursor:pointer}#voult-acct .va-inp{width:100%;box-sizing:border-box;margin:0 0 10px;padding:12px 14px;border-radius:14px;font-size:16px;border:1px solid rgba(255,255,255,0.14);background:#090b10;color:#fff;outline:none}#voult-acct .va-inp:focus{border-color:#0a84ff;box-shadow:0 0 0 3px rgba(10,132,255,0.22)}#voult-acct .va-btn{padding:11px 16px;border-radius:12px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.08);color:#fff;font-size:14px;font-weight:600;cursor:pointer;flex:1;white-space:nowrap}#voult-acct .va-btn-pri{background:#0a84ff;border-color:#0a84ff}#voult-acct .va-btn-dng{color:#ff6961;border-color:rgba(255,105,97,0.35);background:rgba(255,105,97,0.08)}';
document.head.append(st);
const box=document.createElement('dialog');
box.id='voult-acct';
box.style.cssText='border:1px solid rgba(255,255,255,0.16);border-radius:24px;background:#12141c;color:#f5f5f7;padding:24px;width:min(92vw,376px);box-shadow:0 28px 72px rgba(0,0,0,0.72);font-family:inherit';
const btn=document.createElement('button');btn.type='button';btn.className='nav-btn';
const syncLabel=()=>{const signedIn=!!get();btn.innerHTML=(signedIn?'<span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#30d158;margin-right:6px;box-shadow:0 0 8px #30d158"></span>':'')+'Account';btn.style.display='inline-flex';btn.style.alignItems='center';btn.style.whiteSpace='nowrap'};
syncLabel();
btn.onclick=()=>{
 box.innerHTML=get()
 ?`<h3 style="margin:0 0 6px;font-size:18px;font-weight:700;letter-spacing:-0.02em">Cloud Sync Active</h3><p style="margin:0 0 18px;font-size:13.5px;line-height:1.5;color:#a1a1aa">Signed in. Your salary, budget, and wealth plan sync automatically across your phone and laptop.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="va-btn" data-a="out">Log out</button><button type="button" class="va-btn va-btn-dng" data-a="del">Delete</button><button type="button" class="va-btn" data-a="x">Close</button></div>`
 :`<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><h3 style="margin:0;font-size:19px;font-weight:700;letter-spacing:-0.02em">Sync Across Devices</h3><button type="button" data-a="x" aria-label="Close" style="border:0;background:rgba(255,255,255,0.08);color:#d4d4d8;width:30px;height:30px;border-radius:50%;font-size:16px;cursor:pointer;display:grid;place-items:center">×</button></div><p style="margin:0 0 16px;font-size:13px;line-height:1.45;color:#a1a1aa">Optional cloud account to keep your plan synced on phone and laptop. You can use Voult without signing in.</p><input id="ve" class="va-inp" type="email" autocomplete="email" placeholder="Email"><input id="vp" class="va-inp" type="password" autocomplete="current-password" placeholder="Password (8+ characters)"><label style="display:flex;align-items:center;gap:10px;margin:2px 0 4px;font-size:13.5px;color:#d4d4d8;cursor:pointer"><input id="va" type="checkbox"><span>I am 18 or older</span></label><p id="vm" role="alert" style="color:#ff6961;font-size:13px;min-height:18px;margin:6px 0 8px"></p><div style="display:flex;gap:8px"><button type="button" class="va-btn va-btn-pri" data-a="login">Log in</button><button type="button" class="va-btn" data-a="register">Create account</button></div>`;
 box.showModal()};
box.onclick=async e=>{if(e.target===box)return box.close();const a=e.target.dataset.a;if(!a)return;try{
 if(a==='x')return box.close();
 if(a==='out'||(a==='del'&&confirm('Delete your account and saved data?'))){if(a==='del')await call('account','DELETE');sessionStorage.removeItem('vt');localStorage.removeItem(KEY);syncLabel();return location.reload()}
 if(a==='del')return;
 const email=box.querySelector('#ve').value,password=box.querySelector('#vp').value,adult=box.querySelector('#va').checked;
 const {token}=await call(a,'POST',{email,password,adult});sessionStorage.setItem('vt',token);syncLabel();
 const {state}=await call('state');if(state)set.call(localStorage,KEY,state);else if(localStorage.getItem(KEY))await call('state','PUT',{state:localStorage.getItem(KEY)});location.reload()
}catch(err){const m=box.querySelector('#vm');if(m)m.textContent=err.message}};
const navActions=document.querySelector('.nav-actions');
if(navActions){const themeBtn=navActions.querySelector('#theme-toggle');if(themeBtn)navActions.insertBefore(btn,themeBtn);else navActions.append(btn);}
else{btn.style.cssText='position:fixed;right:16px;bottom:16px;z-index:500;border:0;border-radius:99px;padding:10px 18px;background:#0a84ff;color:#fff;font-weight:600;display:inline-flex;align-items:center';document.body.append(btn);}
document.body.append(box)})();
