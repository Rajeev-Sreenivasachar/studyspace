import { createClient } from '@supabase/supabase-js';
const identity = window.StudySpaceIdentity;
const api = window.StudySpaceAuth = { client: null, session: null, profile: null, enabled: false, recovery: false, ready: null };
const redirect = () => new URL('account.html', location.origin === 'https://thestudyspace.app' ? 'https://thestudyspace.app/' : location.origin + '/').href;
export function friendly(error) {
  const code = error?.code || '', message = String(error?.message || '');
  if (/invalid_credentials/.test(code)) return "That email or password didn't work.";
  if (/email_not_confirmed/.test(code)) return 'Check your email before signing in.';
  if (/23505|username/.test(code + message)) return 'That username is unavailable. Try another.';
  if (/rate|429/.test(code + message)) return 'Too many attempts. Please wait a moment and try again.';
  if (/weak_password/.test(code)) return 'Choose a stronger password with at least 10 characters.';
  if (/fetch|network/i.test(message)) return 'Unable to connect. Your saved progress is still on this device.';
  if (/session|jwt|refresh_token/.test(code)) return 'Your session expired. Sign in again.';
  return 'Unable to complete that request. Check your details and try again.';
}
api.friendly = friendly;
const checked = result => { if (result.error) throw new Error(friendly(result.error)); return result.data; };
const client = () => { if (!api.client) throw new Error('Accounts are not configured yet. Continue as guest to study.'); return api.client; };
api.signUp = async (username, email, password) => {
  username = username.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(username)) throw new Error('Use 3–20 letters, numbers, or underscores.');
  if (password.length < 10) throw new Error('Use at least 10 characters for your password.');
  return checked(await client().auth.signUp({email:email.trim(),password,options:{data:{username},emailRedirectTo:redirect()}}));
};
api.signIn = async (email,password) => checked(await client().auth.signInWithPassword({email:email.trim(),password}));
api.forgot = async email => checked(await client().auth.resetPasswordForEmail(email.trim(),{redirectTo:redirect()}));
api.resend = async email => checked(await client().auth.resend({type:'signup',email:email.trim(),options:{emailRedirectTo:redirect()}}));
api.updatePassword = async password => { if (!api.recovery) throw new Error('Open the password-reset link from your email first.'); if(password.length<10) throw new Error('Use at least 10 characters.'); return checked(await client().auth.updateUser({password})); };
api.updateUsername = async username => {
  username=username.trim().toLowerCase();
  if(!/^[a-z0-9_]{3,20}$/.test(username)) throw new Error('Use 3–20 letters, numbers, or underscores.');
  checked(await client().from('profiles').update({username}).eq('id',api.session.user.id));
  api.profile={...api.profile,username}; return api.profile;
};
api.signOut = async () => { checked(await client().auth.signOut({scope:'local'})); identity.switchOwner(''); sessionStorage.removeItem('studyspace-focus-task'); location.assign('account.html'); };
api.enterAccount = () => { if(!api.session) return; identity.switchOwner(api.session.user.id); sessionStorage.removeItem('studyspace-focus-task'); location.assign('index.html'); };
api.ready = (async () => {
  try {
    const response=await fetch('/api/public-config',{cache:'no-store'});
    if(!response.ok) return;
    const config=await response.json();
    if(!config.enabled) return;
    api.client=createClient(config.url,config.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'pkce'}});
    api.enabled=true;
    api.client.auth.onAuthStateChange((event,session)=>{
      api.session=session;
      if(event==='PASSWORD_RECOVERY') {api.recovery=true;window.dispatchEvent(new Event('studyspace:auth'));}
      if(event==='SIGNED_OUT' && identity.owner) {identity.switchOwner('');location.replace('account.html');}
      // Never await another auth call inside this callback (SDK holds its lock).
      window.dispatchEvent(new CustomEvent('studyspace:auth',{detail:{event}}));
    });
    const {data,error}=await api.client.auth.getSession();
    if(error) throw error;
    api.session=data.session;
    if(api.session){
      const profile=await api.client.from('profiles').select('id,username,created_at').eq('id',api.session.user.id).maybeSingle();
      api.profile=profile.data;
    }
    if(identity.owner && api.session && identity.owner!==api.session.user.id) {identity.switchOwner(api.session.user.id);location.replace('account.html');}
    if(identity.owner && !api.session && navigator.onLine) {identity.switchOwner('');location.replace('account.html');}
  } catch(error) {api.error=friendly(error);}
  finally {window.dispatchEvent(new Event('studyspace:auth-ready'));}
})();
