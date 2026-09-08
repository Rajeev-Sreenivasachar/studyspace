(async function(){
  if(!location.pathname.endsWith('account.html'))return;
  const root=document.querySelector('main'),auth=StudySpaceAuth,esc=StudySpace.escapeHtml;
  root.innerHTML='<div class="v2-panel v2-auth"><h1>Checking your account…</h1><p>Connecting securely to your StudySpace account.</p><a href="index.html">Back home</a></div>';
  await auth.ready;
  let mode=new URLSearchParams(location.search).get('mode')||'signin';
  if(auth.recovery)mode='reset';
  const message=text=>{const out=root.querySelector('[role=status]');if(out)out.textContent=text;};
  function render(){
    if(auth.session&&!auth.recovery){
      root.innerHTML=`<section class="v2-panel v2-auth" data-private-account><h1>Your account</h1><p>${auth.profile?.username?'@'+esc(auth.profile.username):'Profile setup needs attention. Apply the database migration or contact the site owner.'}</p><dl><dt>Email</dt><dd>${esc(auth.session.user.email||'')}</dd><dt>Joined</dt><dd>${new Date(auth.session.user.created_at).toLocaleDateString()}</dd><dt>Sync</dt><dd data-account-sync>${esc(StudySpaceSync.status)}</dd></dl><form class="v2-form" data-username><label>Username<input name="username" minlength="3" maxlength="20" pattern="[A-Za-z0-9_]{3,20}" required value="${esc(auth.profile?.username||'')}"></label><button class="btn">Save username</button></form><p role="status"></p><div class="actions"><button class="btn primary" data-enter>Open my StudySpace</button><button class="btn" data-export>Export data</button><button class="btn" data-signout>Sign out</button></div>${StudySpaceIdentity.owner===auth.session.user.id?'<aside class="v2-notice"><strong>Have guest progress on this device?</strong><p>You can copy it into this account. Both versions are backed up before combining.</p><button class="btn small" data-import-guest>Save guest progress to this account</button></aside>':'<p>Opening your account switches to its own saved progress. Your guest progress stays on this device and can be imported from this page afterward.</p>'}</section>`;
      root.querySelector('[data-enter]').onclick=auth.enterAccount;
      root.querySelector('[data-export]').onclick=StudySpaceV2.download;
      root.querySelector('[data-signout]').onclick=async()=>{try{await auth.signOut();}catch(e){message(e.message);}};
      root.querySelector('[data-username]').onsubmit=async e=>{e.preventDefault();try{await auth.updateUsername(new FormData(e.target).get('username'));message('Username saved.');}catch(error){message(error.message);}};
      root.querySelector('[data-import-guest]')?.addEventListener('click',async e=>{e.target.disabled=true;try{await StudySpaceSync.importGuest();message(StudySpaceSync.status);}catch(error){message(error.message);}finally{e.target.disabled=false;}});return;
    }
    const signup=mode==='signup',forgot=mode==='forgot',reset=mode==='reset';
    root.innerHTML=`<section class="v2-panel v2-auth"><a class="brand" href="index.html"><span class="logo">S</span>StudySpace</a><h1>${signup?'Create your StudySpace account.':forgot?'Reset your password.':reset?'Choose a new password.':'Welcome back.'}</h1>${!auth.enabled?'<p class="v2-notice">Accounts are not available on this deployment yet. You can continue studying as a guest.</p>':''}<form class="v2-form">${signup?'<label>Username<input name="username" autocomplete="username" pattern="[A-Za-z0-9_]{3,20}" minlength="3" maxlength="20" required><small>3–20 letters, numbers or underscores.</small></label>':''}${!reset?'<label>Email<input name="email" type="email" autocomplete="email" required maxlength="254"></label>':''}${!forgot?`<label>Password<input name="password" type="password" autocomplete="${signup||reset?'new-password':'current-password'}" ${signup||reset?'minlength="10"':''} required></label>`:''}${signup||reset?'<label>Confirm password<input name="confirm" type="password" autocomplete="new-password" required></label>':''}<button class="btn primary" ${!auth.enabled?'disabled':''}>${signup?'Create account':forgot?'Send reset link':reset?'Save new password':'Sign in'}</button><p role="status"></p></form><div class="v2-auth-links"><a href="account.html?mode=${signup?'signin':'signup'}">${signup?'Sign in':'Create account'}</a><a href="account.html?mode=forgot">Forgot password</a></div><button class="btn" data-guest>Continue as guest</button><div data-resend></div></section>`;
    root.querySelector('[data-guest]').onclick=()=>StudySpaceIdentity.enterGuest();
    root.querySelector('form').onsubmit=async e=>{
      e.preventDefault();const form=new FormData(e.target),button=e.target.querySelector('button');button.disabled=true;message('Please wait…');
      try{
        const password=form.get('password');if((signup||reset)&&password!==form.get('confirm'))throw new Error('Passwords do not match.');
        if(signup){const data=await auth.signUp(form.get('username'),form.get('email'),password);if(data.session){auth.session=data.session;auth.enterAccount();}else{message('Check your email to finish creating your account.');root.querySelector('[data-resend]').innerHTML='<button class="btn small" data-resend-button>Resend confirmation</button>';root.querySelector('[data-resend-button]').onclick=async()=>{try{await auth.resend(form.get('email'));message('If confirmation is available for this address, a new email has been sent.');}catch(error){message(error.message);}};}}
        else if(forgot){await auth.forgot(form.get('email'));message('If a reset is available for this address, check your email for the link.');}
        else if(reset){await auth.updatePassword(password);auth.recovery=false;message('Password updated. You can open your account.');setTimeout(render,1000);}
        else {const data=await auth.signIn(form.get('email'),password);auth.session=data.session;auth.enterAccount();}
      }catch(error){message(error.message);}
      finally{button.disabled=false;}
    };
  }
  window.addEventListener('studyspace:auth',()=>{if(auth.recovery){mode='reset';render();}});
  window.addEventListener('studyspace:sync',()=>{const label=root.querySelector('[data-account-sync]');if(label)label.textContent=StudySpaceSync.status;});render();
})();
