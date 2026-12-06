"use strict";
(() => {
  const settings = window.MFB_MEMBER_FIREBASE;
  if (!settings?.projectId || !settings.apiKey || !settings.authDomain || !settings.appId) return;

  const sdk = "https://www.gstatic.com/firebasejs/12.10.0/";
  let initialization, session;
  let signingOut = false;

  function connect() {
    initialization ??= Promise.all([
      import(sdk + "firebase-app.js"),
      import(sdk + "firebase-auth.js"),
    ]).then(async ([core, auth]) => {
      const app = core.initializeApp(settings, "myfarmbox-members");
      const client = auth.initializeAuth(app, { persistence: auth.browserLocalPersistence });
      await client.authStateReady();
      session = { auth, client };
      return session;
    });
    return initialization;
  }

  window.MFBMemberAuth = {
    googleClientId: window.MFB_MEMBER_GOOGLE_CLIENT_ID || window.MFB_CONFIG.googleClientId,
    async observe(onChange) {
      const { auth, client } = await connect();
      auth.onAuthStateChanged(client, async user => {
        if (!user) {
          onChange(null);
          return;
        }
        try {
          const credential = await user.getIdTokenResult();
          if (client.currentUser !== user || signingOut) return;
          if (credential.signInProvider !== "google.com") {
            await auth.signOut(client);
            return;
          }
          onChange(user);
        } catch {
          if (client.currentUser === user) onChange(null);
        }
      });
    },
    async google(idToken) {
      const { auth, client } = await connect();
      await auth.signInWithCredential(client, auth.GoogleAuthProvider.credential(idToken));
    },
    async credential() {
      const user = session?.client.currentUser;
      if (!user || signingOut) return "";
      const credential = await user.getIdTokenResult();
      return !signingOut && user === session.client.currentUser &&
        credential.signInProvider === "google.com" ? credential.token : "";
    },
    async signOut() {
      if (!session) return;
      signingOut = true;
      try {
        await session.auth.signOut(session.client);
      } finally {
        signingOut = false;
      }
    },
  };
})();
