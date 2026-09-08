(function () {
  'use strict';
  const native = window.localStorage;
  const ownerKey = 'studyspace-owner-v2';
  let owner = '';
  try { owner = native.getItem(ownerKey) || ''; } catch {}
  if (!/^[0-9a-f-]{36}$/i.test(owner)) owner = '';
  const prefix = owner ? `studyspace-account:${owner}:` : '';
  const scoped = key => prefix + String(key);
  const visibleKeys = () => Object.keys(native).filter(key => prefix ? key.startsWith(prefix) : !key.startsWith('studyspace-account:')).map(key => prefix ? key.slice(prefix.length) : key);
  const storage = {
    getItem: key => native.getItem(scoped(key)),
    setItem: (key, value) => native.setItem(scoped(key), String(value)),
    removeItem: key => native.removeItem(scoped(key)),
    key: index => visibleKeys()[index] || null
  };
  window.StudySpaceStorage = new Proxy(storage, {
    ownKeys: () => visibleKeys(),
    getOwnPropertyDescriptor: () => ({ configurable: true, enumerable: true }),
    get: (target, prop) => prop === 'length' ? visibleKeys().length : target[prop]
  });
  window.StudySpaceIdentity = {
    owner,
    enterGuest() { native.setItem('studyspace-mode-v2', 'guest'); native.removeItem(ownerKey); location.assign('index.html'); },
    switchOwner(id) {
      if (id && !/^[0-9a-f-]{36}$/i.test(id)) throw new Error('Invalid account identity.');
      if (id) native.setItem(ownerKey, id); else native.removeItem(ownerKey);
    },
    get mode() {
      if (owner) return 'account';
      let returning = false;
      try { returning = JSON.parse(native.getItem('studyspace-course-setup-v2'))?.onboardingComplete === true || native.getItem('studyspace-my-courses-v1') !== null; } catch {}
      return native.getItem('studyspace-mode-v2') === 'guest' || returning ? 'guest' : 'public';
    },
    readGuest(key) { return native.getItem(key); }
  };
})();
