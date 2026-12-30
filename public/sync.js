// Account button: saves the app's data to the backend
(()=>{if(location.protocol==='file:'||location.hostname.endsWith('github.io'))return;
const KEY=window.VOULT_KEY,set=Storage.prototype.setItem,get=()=>sessionStorage.getItem('vt');let timer;
const call=async(url,method='GET',body)=>{const token=get();const headers={'Content-Type':'application/json'};if(token)headers.Authorization='Bearer '+token;const r=await fetch('/api/'+url,{method,headers,body:body&&JSON.stringify(body)});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'Request failed ('+r.status+').');return d};
Storage.prototype.setItem=function(k,v){set.call(this,k,v);if(this===localStorage&&k===KEY&&get()){clearTimeout(timer);timer=setTimeout(()=>call('state','PUT',{state:v}).catch(()=>{}),800)}};
const box=document.createElement('dialog');box.style.cssText='border:1px solid rgba(255,255,255,0.18);border-radius:20px;background:#11131a;color:#f5f5f7;padding:22px;width:min(92vw,360px);box-shadow:0 24px 64px rgba(0,0,0,0.65)';
const btn=document.createElement('button');btn.type='button';
btn.className='nav-btn';
const syncLabel=()=>{const signedIn=!!get();btn.innerHTML=(signedIn?'<span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#30d158;margin-right:6px;box-shadow:0 0 8px #30d158"></span>':'')+'Account';btn.style.display='inline-flex';btn.style.alignItems='center';btn.style.whiteSpace='nowrap';};
syncLabel();
btn.onclick=()=>{const field='style="width:100%;margin:6px 0;padding:10px 12px;border-radius:12px;font-size:15px;border:1px solid rgba(255,255,255,0.14);background:#0a0b10;color:#fff"';
 const act='style="padding:9px 14px;border-radius:10px;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.08);color:#fff;font-weight:600;cursor:pointer;margin-right:6px;margin-top:8px"';
 box.innerHTML=get()?'<p style="margin:0 0 12px;line-height:1.45">Signed in. Your data syncs automatically to your account.</p><button data-a="out" '+act+'>Log out</button><button data-a="del" '+act+'>Delete account</button><button data-a="x" '+act+'>Close</button>'
 :`<h3 style="margin:0 0 10px;font-size:17px">Voult Account</h3><input id="ve" type="email" autocomplete="email" placeholder="Email" ${field}><input id="vp" type="password" autocomplete="current-password" placeholder="Password (8+ characters)" ${field}><label style="display:flex;align-items:center;gap:8px;margin-top:6px;font-size:13px;color:#d2d2d7"><input id="va" type="checkbox"> I am 18 or older</label><p id="vm" role="alert" style="color:#ff6961;font-size:13px;min-height:18px;margin:8px 0 0"></p><button data-a="login" style="padding:9px 16px;border-radius:10px;border:0;background:#0a84ff;color:#fff;font-weight:600;cursor:pointer;margin-right:6px;margin-top:6px">Log in</button><button data-a="register" ${act}>Create account</button><button data-a="x" ${act}>Close</button>`;box.showModal()};
box.onclick=async e=>{const a=e.target.dataset.a;if(!a)return;try{
 if(a==='x')return box.close();
 if(a==='out'||(a==='del'&&confirm('Delete your account and saved data?'))){if(a==='del')await call('account','DELETE');sessionStorage.removeItem('vt');localStorage.removeItem(KEY);syncLabel();return location.reload()}
 if(a==='del')return;
 const email=box.querySelector('#ve').value,password=box.querySelector('#vp').value,adult=box.querySelector('#va').checked;
 const {token}=await call(a,'POST',{email,password,adult});sessionStorage.setItem('vt',token);syncLabel();
 const {state}=await call('state');if(state)set.call(localStorage,KEY,state);else if(localStorage.getItem(KEY))await call('state','PUT',{state:localStorage.getItem(KEY)});location.reload()
}catch(err){const m=box.querySelector('#vm');if(m)m.textContent=err.message}};
const navActions=document.querySelector('.nav-actions');
if(navActions){const themeBtn=navActions.querySelector('#theme-toggle');if(themeBtn)navActions.insertBefore(btn,themeBtn);else navActions.append(btn);}
else{btn.style.cssText='position:fixed;right:16px;bottom:16px;z-index:500;border:0;border-radius:99px;padding:10px 18px;background:#0a84ff;color:#fff;font-weight:600;display:inline-flex;align-items:center';}
if(!navActions)document.body.append(btn);
document.body.append(box)})();
