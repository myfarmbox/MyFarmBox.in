"use strict";
(() => {
  const settings = window.MFB_MEMBER_FIREBASE;
  if (!settings?.projectId || !settings.apiKey || !settings.authDomain || !settings.appId) return;

  const sdk = "https://www.gstatic.com/firebasejs/12.10.0/";
  const emailKey = "mfb-member-email-link:" + settings.projectId;
  const $ = id => document.getElementById(id);
  let initialization, session, captcha;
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

  function rememberedEmail(value) {
    try {
      if (value === null) localStorage.removeItem(emailKey);
      else if (value) localStorage.setItem(emailKey, value);
      return localStorage.getItem(emailKey) || "";
    } catch { return ""; }
  }

  function cleanEmailLink() {
    const url = new URL(location.href);
    for (const key of ["apiKey", "oobCode", "mode", "lang", "continueUrl", "tenantId"]) {
      url.searchParams.delete(key);
    }
    history.replaceState(null, "", url);
  }

  async function finishEmail(email) {
    const { auth, client } = await connect();
    await auth.signInWithEmailLink(client, email, location.href);
    rememberedEmail(null);
    cleanEmailLink();
  }

  function wireAlternatives(auth, client) {
    const panel = $("mobileLogin");
    const form = $("memberEmailLogin");
    const status = $("memberEmailStatus");
    const button = $("memberEmailSubmit");
    const email = $("memberEmail");
    let completing = auth.isSignInWithEmailLink(client, location.href);
    panel.hidden = false;

    async function submit(address) {
      if (button.disabled) return;
      button.disabled = true;
      status.textContent = completing ? "Signing you in…" : "Sending your sign-in link…";
      const finish = MFBPending.start(status);
      try {
        if (completing) {
          await finishEmail(address);
          completing = false;
          button.textContent = "Email me a sign-in link";
          panel.open = false;
          status.textContent = "";
        } else {
          const destination = new URL(location.pathname, location.origin);
          await auth.sendSignInLinkToEmail(client, address, { url: destination.href, handleCodeInApp: true });
          rememberedEmail(address);
          status.textContent = "Check your email for the sign-in link.";
        }
      } catch {
        status.textContent = completing
          ? "This link could not sign you in. Check the email address or reopen My Account to request a new link."
          : "We couldn’t send your sign-in link. Please try again.";
      } finally {
        finish();
        button.disabled = false;
      }
    }

    form.onsubmit = event => {
      event.preventDefault();
      return submit(email.value.trim());
    };
    if (completing) {
      panel.open = true;
      button.textContent = "Finish signing in";
      const saved = rememberedEmail();
      if (saved) {
        email.value = saved;
        submit(saved);
      } else {
        status.textContent = "Enter the email address where you received this link.";
        email.focus();
      }
    }
  }

  window.MFBMemberAuth = {
    googleClientId: window.MFB_MEMBER_GOOGLE_CLIENT_ID || window.MFB_CONFIG.googleClientId,
    async observe(onChange) {
      const { auth, client } = await connect();
      auth.onAuthStateChanged(client, onChange);
      wireAlternatives(auth, client);
    },
    async google(idToken) {
      const { auth, client } = await connect();
      await auth.signInWithCredential(client, auth.GoogleAuthProvider.credential(idToken));
    },
    async phone(number) {
      const { auth, client } = await connect();
      captcha?.clear();
      captcha = new auth.RecaptchaVerifier(client, "phoneCaptcha", { size: "invisible" });
      return auth.signInWithPhoneNumber(client, number, captcha);
    },
    async credential() {
      if (signingOut || !session?.client.currentUser) return "";
      return session.client.currentUser.getIdToken();
    },
    async signOut() {
      if (!session) return;
      signingOut = true;
      try {
        await session.auth.signOut(session.client);
        rememberedEmail(null);
      } finally {
        signingOut = false;
      }
    },
  };
})();
