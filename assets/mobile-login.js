"use strict";
window.enableMemberMobileLogin = (onSignIn) => {
  const memberAuth = window.MFBMemberAuth;
  if (config.mode !== "live" || (!memberAuth && !config.firebasePhone) || !config.apiUrl) return;
  const element = (id) => document.getElementById(id);
  const panel = element("mobileLogin");
  const send = element("sendOtp");
  const verify = element("verifyOtp");
  const status = element("phoneStatus");
  let sdkPromise;
  let challenge;
  let captcha;
  let busy = false;

  async function initialize() {
    const base = "https://www.gstatic.com/firebasejs/13.4.0/";
    const [core, auth] = await Promise.all([
      import(base + "firebase-app.js"), import(base + "firebase-auth.js"),
    ]);
    const app = core.initializeApp(config.firebasePhone, "myfarmbox-mobile");
    const client = auth.initializeAuth(app, { persistence: auth.inMemoryPersistence });
    return { auth, client };
  }

  async function submit(form, operation) {
    if (busy) return;
    busy = true;
    const button = form.querySelector("button");
    button.disabled = true;
    const finish = MFBPending.start(button, status);
    try {
      await operation();
    } finally {
      finish();
      busy = false;
      button.disabled = false;
    }
  }

  send.onsubmit = (event) => {
    event.preventDefault();
    return submit(send, async () => {
      const input = element("mobileNumber").value.replace(/[\s()-]/g, "");
      const mobile = /^[6-9]\d{9}$/.test(input) ? "+91" + input : input;
      if (!/^\+[1-9]\d{9,14}$/.test(mobile)) {
        status.textContent = "Enter a 10-digit Indian mobile number or include your country code.";
        return;
      }
      status.textContent = "Sending verification code…";
      challenge = null;
      verify.hidden = true;
      try {
        if (memberAuth) {
          challenge = await memberAuth.phone(mobile);
        } else {
          sdkPromise ||= initialize().catch((error) => { sdkPromise = null; throw error; });
          const { auth, client } = await sdkPromise;
          captcha?.clear();
          captcha = new auth.RecaptchaVerifier(client, "phoneCaptcha", { size: "invisible" });
          challenge = await auth.signInWithPhoneNumber(client, mobile, captcha);
        }
        send.querySelector("button").textContent = "Send a new code";
        verify.hidden = false;
        element("otpCode").value = "";
        element("otpCode").focus();
        status.textContent = "Enter the verification code sent by SMS.";
      } catch (error) {
        status.textContent = error.code === "auth/too-many-requests"
          ? "Too many attempts. Wait before requesting another code."
          : "The SMS could not be sent. Check the number or try again later.";
      }
    });
  };

  verify.onsubmit = (event) => {
    event.preventDefault();
    return submit(verify, async () => {
      if (!challenge) return;
      status.textContent = "Verifying code…";
      try {
        const credential = await challenge.confirm(element("otpCode").value.trim());
        challenge = null;
        verify.hidden = true;
        element("otpCode").value = "";
        panel.open = false;
        status.textContent = "";
        if (!memberAuth) {
          MFB.usePhoneCredential(() => credential.user.getIdToken());
          await onSignIn();
        }
      } catch (error) {
        status.textContent = error.code === "auth/code-expired"
          ? "That code expired. Request a new code."
          : "Verification failed. Check the code and try again.";
      }
    });
  };

  if (!memberAuth) {
    panel.querySelector("summary").textContent = "Sign in with mobile OTP";
    element("memberEmailLogin").hidden = true;
    panel.hidden = false;
  }
};
