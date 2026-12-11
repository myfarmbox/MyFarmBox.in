"use strict";
const config = window.MFB_CONFIG;
window.MFB = (() => {
  let token = "";
  let phoneToken = null;
  const memberAuth = window.MFBMemberAuth;
  const memberPage = ["dashboard", "bill-payments", "account", "cart", "team", "packing", "members", "phone-orders", "availability", "consolidation", "payments"].includes(document.body?.dataset.page);
  const persistentMemberPage = ['account','cart'].includes(document.body?.dataset.page);
  const persistentKey = 'mfb-member-session:v1:' + config.googleClientId;
  let memberSession='';
  function storedMemberSession(value){try{if(value===null)localStorage.removeItem(persistentKey);else if(value)localStorage.setItem(persistentKey,value);if(value!==undefined&&typeof CustomEvent==='function')window.dispatchEvent?.(new CustomEvent('mfb-member-session-change'));return localStorage.getItem(persistentKey)||'';}catch{return '';}}
  function validMemberSession(value){try{const parts=value.split('.'),p=JSON.parse(atob(parts[1].replace(/-/g,'+').replace(/_/g,'/')));return parts.length===3&&parts[0]==='mfbs1'&&p.aud===config.googleClientId&&Number(p.exp)>Date.now()/1000;}catch{return false;}}
  async function rememberMember(googleToken){
    const response=await fetch(config.apiUrl,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+googleToken},body:JSON.stringify({action:'memberSession',data:{}})});
    const result=await response.json();if(!result.ok||!validMemberSession(result.result?.token))throw Error('Persistent member sign-in needs the updated Cloudflare Worker.');
    memberSession=result.result.token;storedMemberSession(memberSession);token='';savedGoogleToken(null);
  }
  const sessionKey = "mfb-google-session:" + config.googleClientId;
  function savedGoogleToken(value) {
    if (!memberPage) return "";
    try {
      if (value === null) sessionStorage.removeItem(sessionKey);
      else if (value) sessionStorage.setItem(sessionKey, value);
      return sessionStorage.getItem(sessionKey) || "";
    } catch { return ""; }
  }
  function validGoogleToken(value) {
    try {
      const payload = JSON.parse(atob(value.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      return payload.aud === config.googleClientId && Number(payload.exp) > Date.now() / 1000;
    } catch { return false; }
  }
  const money = (value) =>
    new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(
      value / 100,
    );
  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const demoOverdraftLimit = 1000 * 100;
  const storage = "mfb-shared-staging-demo-v1";
  const initial = () => ({
    coins: 100000,
    farms: [{ id: "demo-farm", name: "Sample Farm" }],
    stock: [],
    orders: [],
    keys: {},
    references: [],
  });
  function demoDeliveryDate() {
    const now = new Date(Date.now() + 330 * 60000);
    const cutoff = new Date(now);
    cutoff.setUTCHours(23, 59, 0, 0);
    if (cutoff <= now) cutoff.setUTCDate(cutoff.getUTCDate() + 1);
    while (![0, 3].includes(cutoff.getUTCDay()))
      cutoff.setUTCDate(cutoff.getUTCDate() + 1);
    cutoff.setUTCDate(cutoff.getUTCDate() + (cutoff.getUTCDay() === 0 ? 3 : 4));
    return cutoff.toISOString().slice(0, 10);
  }
  async function demo(action, data) {
    const catalog = await fetch(config.demoCatalogUrl || "catalog-demo.json").then((response) =>
      response.json(),
    );
    const run = () => {
      const state =
        JSON.parse(localStorage.getItem(storage) || "null") || initial();
      if (data.requestId && state.keys[data.requestId])
        return state.keys[data.requestId];
      let result;
      if (action === "catalog") return catalog;
      if (action === "me")
        return {
          id: "SAMPLE-MEMBER",
          name: "Sample Member",
          address: state.delivery?.address || "",
          coordinates: state.delivery?.coordinates || null,
          coins: state.coins,
          openingReady: true,
          coinsOverdraftLimit: demoOverdraftLimit,
          orders: state.orders,
        };
      if (action === "saveDeliveryAddress") {
        state.delivery = { address: data.address, coordinates: data.coordinates };
        localStorage.setItem(storage, JSON.stringify(state));
        return { saved: true };
      }
      if (action === "warehouse") return { ...state, catalog };
      if (action === "addFarm") {
        const name = data.name.trim();
        const farm = state.farms.find(
          (f) => f.name.toLowerCase() === name.toLowerCase(),
        ) || { id: crypto.randomUUID(), name };
        if (!state.farms.some((f) => f.id === farm.id)) state.farms.push(farm);
        result = { data: farm };
      } else if (action === "receive") {
        let quantity = Number(data.quantity),
          unit = data.unit;
        if (unit === "g") {
          quantity /= 1000;
          unit = "kg";
        }
        if (unit === "mL") {
          quantity /= 1000;
          unit = "L";
        }
        const stock = state.stock.find(
          (s) => s.product === data.product && s.unit === unit,
        );
        if (stock)
          stock.quantity =
            Math.round((stock.quantity + quantity) * 1000) / 1000;
        else state.stock.push({ product: data.product, unit, quantity });
        result = { data };
      } else if (action === "checkout") {
        const lines = data.lines.map((item) => {
          const product = catalog.find((p) =>
            p.variants.some((v) => v.id === item.variant),
          );
          const variant = product.variants.find((v) => v.id === item.variant);
          return {
            product: product.id,
            name: product.name,
            variant: variant.id,
            label: variant.label,
            net: variant.net,
            unit: variant.unit,
            price: variant.price,
            quantity: item.quantity,
          };
        });
        const total = lines.reduce(
          (sum, line) => sum + line.price * line.quantity,
          0,
        );
        if (state.coins < 0)
          throw Error("Your MFB Coins wallet is negative. Please load Coins before placing another order.");
        if (state.coins - total < -demoOverdraftLimit)
          throw Error("This order would exceed the 1,000 MFB Coins overdraft limit. Load Coins or reduce your basket.");
        state.coins -= total;
        const order = {
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          member: "SAMPLE-MEMBER",
          name: "Sample Member",
          address: data.address,
          lines,
          total,
          coinsAfter: state.coins,
          deliveryDate: demoDeliveryDate(),
          state: "confirmed",
        };
        state.orders.push(order);
        result = order;
      } else if (action === "credit") {
        if (data.member !== "SAMPLE-MEMBER")
          throw Error("Use SAMPLE-MEMBER for this demo");
        if (state.references.includes(data.reference))
          throw Error("Payment reference already credited");
        state.references.push(data.reference);
        state.coins += Math.round(Number(data.amount) * 100);
        result = { data };
      } else {
        const order = state.orders.find((o) => o.id === data.order);
        if (!order) throw Error("Order not found");
        if (action === "bill") {
          if (!["pack", "dispatch"].includes(order.state))
            throw Error("Confirm packing before saving the bill");
          order.bill ||= { id: crypto.randomUUID(), at: new Date().toISOString(), weights: data.weights };
        } else if (action === "pack") {
          if (order.state !== "confirmed")
            throw Error("Order is already processed");
          const requested = {};
          for (const line of order.lines) {
            const divisor = ["g", "mL"].includes(line.unit) ? 1000 : 1;
            const unit =
              line.unit === "g" ? "kg" : line.unit === "mL" ? "L" : line.unit;
            const key = line.product + "|" + unit;
            requested[key] = {
              product: line.product,
              unit,
              quantity:
                (requested[key]?.quantity || 0) +
                (line.net * line.quantity) / divisor,
            };
          }
          for (const line of Object.values(requested))
            if (
              (state.stock.find(
                (s) => s.product === line.product && s.unit === line.unit,
              )?.quantity || 0) < line.quantity
            )
              throw Error("Insufficient stock for " + line.product);
          for (const line of Object.values(requested)) {
            const stock = state.stock.find(
              (s) => s.product === line.product && s.unit === line.unit,
            );
            stock.quantity =
              Math.round((stock.quantity - line.quantity) * 1000) / 1000;
          }
          order.state = "pack";
        } else if (action === "dispatch") {
          if (order.state !== "pack") throw Error("Pack the order first");
          order.state = "dispatch";
        } else if (action === "cancel") {
          if (order.state !== "confirmed")
            throw Error("Only unpacked orders can be cancelled");
          order.state = "cancel";
          state.coins += order.total;
        } else throw Error("Unknown operation");
        result = { data };
      }
      if (data.requestId) state.keys[data.requestId] = result;
      localStorage.setItem(storage, JSON.stringify(state));
      return result;
    };
    return navigator.locks ? navigator.locks.request(storage, run) : run();
  }
  async function api(action, data = {}) {
    if (config.mode === "demo") return demo(action, data);
    if (!config.apiUrl || !config.googleClientId)
      throw Error("Live connection is awaiting configuration");
    if(persistentMemberPage&&memberSession&&!validMemberSession(memberSession)){memberSession='';storedMemberSession(null);throw Error('Your member session expired. Sign in again.');}
    if (memberPage && token && !memberSession && !validGoogleToken(token)) {
      token = "";
      savedGoogleToken(null);
      if (action !== "catalog") throw Error("Your Google session expired. Sign in again.");
    }
    const firebaseCredential = action !== "catalog" && memberAuth ? await memberAuth.credential() : "";
    const credential = memberSession || firebaseCredential || (phoneToken ? await phoneToken() : token);
    const signInMethod = memberSession ? 'member-session' : firebaseCredential ? "firebase-member" : phoneToken ? "phone" : "";
    const response = await fetch(config.apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(credential ? { Authorization: "Bearer " + credential } : {}),
      },
      body: JSON.stringify({ action, data, ...(signInMethod ? { signInMethod } : {}) }),
    });
    const result = await response.json();
    if (!result.ok) throw Error(result.error || "Request failed");
    return result.result;
  }
  async function mutate(action, data) {
    const key = "mfb-pending:" + action + ":" + JSON.stringify(data);
    let id = sessionStorage.getItem(key);
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem(key, id);
    }
    const result = await api(action, { ...data, requestId: id });
    sessionStorage.removeItem(key);
    return result;
  }
  function auth(callback, onSignOut) {
    if (config.mode === "demo") return;
    document.getElementById("stage").textContent =
      "STAGING · Connected service";
    document.getElementById("demoLogin").hidden = true;
    const saved = savedGoogleToken();
    if(persistentMemberPage)window.addEventListener('storage',event=>{if(event.key===persistentKey&&event.newValue===null){memberSession='';token='';savedGoogleToken(null);onSignOut?.();}});
    if (memberAuth) {
      let previousUid;
      const status = document.getElementById("memberStatus");
      status.textContent = "Checking your sign-in…";
      const finish = MFBPending.start(status);
      memberAuth.observe(user => {
        finish();
        if (user && user.uid !== previousUid) {
          previousUid = user.uid;
          savedGoogleToken(null);
          callback();
        } else if (!user) {
          if (previousUid) onSignOut?.();
          else status.textContent = "Sign in to see your MFB Coins.";
          previousUid = undefined;
        }
      }).catch(() => {
        finish();
        status.textContent = "Member sign-in could not load. Please refresh and try again.";
      });
    } else if (persistentMemberPage && validMemberSession(storedMemberSession())) {
      memberSession=storedMemberSession();callback();
    } else if (validGoogleToken(saved)) {
      token = saved;
      if(persistentMemberPage)rememberMember(saved).then(callback).catch(()=>{token=saved;callback();});else callback();
    } else if (saved) savedGoogleToken(null);
    const poll = setInterval(() => {
      if (!window.google?.accounts?.id) return;
      clearInterval(poll);
      google.accounts.id.initialize({
        client_id: memberAuth?.googleClientId || config.googleClientId,
        callback: async (response) => {
          if (memberAuth) {
            const status = document.getElementById("memberStatus");
            status.textContent = "Signing in with Google…";
            const finish = MFBPending.start(status);
            try {
              await memberAuth.google(response.credential);
            } catch {
              status.textContent = "Google sign-in could not finish. Please try again.";
            } finally {
              finish();
            }
            return;
          }
          phoneToken = null;
          token = response.credential;
          if(persistentMemberPage){try{await rememberMember(token);}catch(error){document.getElementById('memberStatus').textContent=error.message;return;}}
          else savedGoogleToken(token);
          await callback();
        },
      });
      google.accounts.id.renderButton(document.getElementById("googleLogin"), {
        theme: "outline",
        size: "large",
      });
    }, 150);
    setTimeout(() => clearInterval(poll), 12000);
  }
  return {
    api,
    mutate,
    auth,
    money,
    el,
    usePhoneCredential: (getToken) => { savedGoogleToken(null); token = ""; phoneToken = getToken; },
    signout: () => {
      savedGoogleToken(null);
      storedMemberSession(null);memberSession='';
      phoneToken = null;
      token = "";
      return memberAuth?.signOut();
    },
  };
})();
