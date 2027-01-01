"use strict";
const config = window.MFB_CONFIG;
window.MFB = (() => {
  let token = "";
  let phoneToken = null;
  const memberAuth = window.MFBMemberAuth;
  const memberPage = ["finance", "dashboard", "delivery", "bill-payments", "notifications", "emailer", "account", "cart", "team", "packing", "members", "phone-orders", "availability", "consolidation", "payments"].includes(document.body?.dataset.page);
  const persistentMemberPage = ['account','cart'].includes(document.body?.dataset.page);
  const persistentKey = 'mfb-member-session:v1:' + config.googleClientId;
  let memberSession='';
  function storedMemberSession(value){try{if(value===null)localStorage.removeItem(persistentKey);else if(value)localStorage.setItem(persistentKey,value);if(value!==undefined&&typeof CustomEvent==='function')window.dispatchEvent?.(new CustomEvent('mfb-member-session-change'));return localStorage.getItem(persistentKey)||'';}catch{return '';}}
  function validMemberSession(value){try{const parts=value.split('.'),p=JSON.parse(atob(parts[1].replace(/-/g,'+').replace(/_/g,'/')));return parts.length===3&&parts[0]==='mfbs1'&&p.aud===config.googleClientId&&Number(p.exp)>Date.now()/1000;}catch{return false;}}
  async function rememberMember(googleToken){
    let finish=()=>{};try{finish=memberProcessStart('signin');}catch{}
    try{return await rememberMemberImpl(googleToken);}finally{try{finish();}catch{}}
  }
  async function rememberMemberImpl(googleToken){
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
    cutoff.setUTCHours(20,30,0,0);
    if (cutoff <= now) cutoff.setUTCDate(cutoff.getUTCDate() + 1);
    while (![1, 4].includes(cutoff.getUTCDay()))
      cutoff.setUTCDate(cutoff.getUTCDate() + 1);
    cutoff.setUTCDate(cutoff.getUTCDate() + (cutoff.getUTCDay() === 1 ? 2 : 3));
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
  const memberLoaderSource = document.currentScript?.src || '';
  function memberProcessStart(action){
    const state=window.MFBMemberProcessState||(window.MFBMemberProcessState={requests:new Map(),render:null});
    if(!window.MFBMemberProcessLoading){
      const script=document.createElement('script');script.src=new URL('../../assets/member-process.js?v=memberloader1',memberLoaderSource).href;script.async=true;script.onerror=()=>{window.MFBMemberProcessLoading=false;};window.MFBMemberProcessLoading=true;document.head.append(script);
    }
    const key=Symbol(action);state.requests.set(key,{action,saving:/^(checkout|register|save|create|notify)|Consent$/.test(action)});try{state.render?.();}catch{}let ended=false;
    return ()=>{if(ended)return;ended=true;state.requests.delete(key);try{state.render?.();}catch{}};
  }
  // Shared Team Desk process indicator. It never changes credentials, requests or retries.
  const teamProcesses = new Map();
  let processHost, processTitle, processDetail, processObserver, processTimer;
  const processLabels = {
    financeOverview:['Preparing finance overview','Checking bills, receipts and outstanding amounts…'],
    teamAccess:['Checking team access','Opening your workspace…'],
    manualCoinsBoot:['Loading member balances','Finding members and payment records…'],
    recordManualCoins:['Adding Coins','Saving the verified payment. Please keep this page open.'],
    finishManualCoins:['Completing payment','Checking the saved receipt and Coins credit…'],
    approveProfileTopup:['Adding Coins','Saving the payment approval. Please keep this page open.'],
    topupApprovals:['Loading payments','Checking Coins load requests…'],
    billPaymentsBoot:['Loading bills','Checking bills and member balances…'],
    recordBillPayment:['Recording payment','Updating the bill and Coins ledger…'],
    statementMatches:['Finding bank receipts','Comparing available receipts with this bill…'],
    importBankStatement:['Importing statement','Checking receipts and duplicate transactions…'],
    captureStatementPayments:['Capturing payment','Linking the bank receipt and updating the balance…'],
    staffMemberSearch:['Finding members','Loading member records…'],
    staffMemberProfile:['Loading member account','Checking orders, payments and balances…'],
    packingOrders:['Loading orders','Preparing the packing and billing list…'],
    packOrder:['Saving packing','Recording the quantities entered…'],
    saveOrderProgress:['Saving progress','Recording the packing changes…'],
    finalizeOrderBill:['Finalising bill','Saving the bill and updating Coins…'],
    correctFinalBill:['Updating bill','Saving the authorised correction…'],
    refundOrderItems:['Recording refund','Updating the bill and member balance…'],
    warehouseConsolidation:['Preparing warehouse list','Combining the selected orders…'],
    farmConsolidation:['Preparing farm list','Combining the selected orders…'],
    teamPhoneSubmit:['Confirming phone order','Checking availability and recording the order…'],
    teamPhoneSave:['Saving phone order','Saving this draft…'],
    teamAvailabilitySubmit:['Updating availability','Applying the reviewed product changes…'],
    teamAvailabilitySave:['Saving changes','Recording the product draft…'],
    staffMemberCreateBoot:['Preparing member form','Checking member creation access…'],
    staffMemberCreate:['Creating member','Opening the member account with 0 MFB Coins…'],
    catalog:['Loading products','Preparing the product list…']
  };
  function processPlace(){
    const parent=document.querySelector('dialog[open]')||document.body;
    if(processHost.parentNode!==parent)parent.append(processHost);
  }
  function processCreate(){
    if(processHost)return;
    const style=document.createElement('style');style.textContent=`
      #mfbTeamProcess{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:20px;background:rgb(20 42 29 / 23%);pointer-events:none;color:#203c2b;font:16px/1.5 system-ui,sans-serif;box-sizing:border-box}
      #mfbTeamProcess[hidden]{display:none!important}
      #mfbTeamProcess .mfb-process-card{box-sizing:border-box;width:min(420px,100%);padding:30px 26px;border-radius:20px;background:#fffef9;box-shadow:0 18px 65px #132e2440;border:1px solid #dce5d8;text-align:center}
      #mfbTeamProcess .mfb-process-spinner{display:block;width:44px;height:44px;margin:0 auto 18px;border:4px solid #e1e9dc;border-top-color:#315c3f;border-radius:50%;animation:mfb-process-spin .9s linear infinite}
      #mfbTeamProcess .mfb-process-title{display:block;font-size:22px;font-weight:700;color:#203c2b;margin:0 0 9px}
      #mfbTeamProcess .mfb-process-detail{display:block;font-size:15px;color:#52654f;margin:0;overflow-wrap:anywhere}
      @keyframes mfb-process-spin{to{transform:rotate(360deg)}}
      @media(prefers-reduced-motion:reduce){#mfbTeamProcess .mfb-process-spinner{animation:none;border-top-color:#315c3f;border-right-color:#315c3f}}`;
    document.head.append(style);
    processHost=el('div');processHost.id='mfbTeamProcess';processHost.hidden=true;
    processHost.setAttribute('role','status');processHost.setAttribute('aria-live','polite');processHost.setAttribute('aria-atomic','true');
    const card=el('div',undefined,'mfb-process-card'),spinner=el('span',undefined,'mfb-process-spinner');spinner.setAttribute('aria-hidden','true');
    processTitle=el('strong',undefined,'mfb-process-title');processDetail=el('p',undefined,'mfb-process-detail');card.append(spinner,processTitle,processDetail);processHost.append(card);processPlace();
  }
  function processRender(){
    const requests=[...teamProcesses.values()];if(!requests.length){processHost.hidden=true;processHost.setAttribute('aria-busy','false');processObserver?.disconnect();return;}
    processPlace();const current=requests.slice().reverse().find(r=>r.saving)||requests[requests.length-1];
    processTitle.textContent=current.label[0];processDetail.textContent=current.label[1];processHost.hidden=false;processHost.setAttribute('aria-busy','true');
  }
  function processStart(action){
    // Customer pages keep their existing loading states.
    if(!document.querySelector?.('.team-header'))return ()=>{};
    processCreate();const key=Symbol(action),saving=/^(record|approve|finish|save|finalize|correct|refund|capture|import|configure|mark|openOrder|packOrder|credit|dispatch|cancel)|Submit$|Save$/.test(action);
    teamProcesses.set(key,{saving,label:processLabels[action]||[saving?'Saving changes':'Loading workspace',saving?'Please wait while your changes are saved.':'Please wait while the records load.']});
    processRender();
    if(!processObserver&&typeof MutationObserver==='function')processObserver=new MutationObserver(()=>{if(teamProcesses.size)processPlace();});
    processObserver?.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
    clearTimeout(processTimer);processTimer=setTimeout(()=>{if(teamProcesses.size)processDetail.textContent='Still working. Please keep this page open.';},15000);
    return ()=>{teamProcesses.delete(key);clearTimeout(processTimer);processRender();};
  }
  async function api(action, data = {}, options = {}) {
    let finish=()=>{},finishProgress=()=>{};try{if(!(options.background===true&&action==='packingOrders'&&document.querySelector?.('.team-header'))){finishProgress=window.MFBLoaders?.start?.(action)||(()=>{});finish=document.querySelector?.('.team-header')?processStart(action):memberProcessStart(action);}}catch{/* A display failure must not prevent the request. */}
    try{return await apiImpl(action,data);}finally{try{finish();}catch{/* Existing page handlers still receive the response/error. */}try{finishProgress();}catch{}}
  }
  async function apiImpl(action, data = {}) {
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
  async function notificationRequest(path, data = {}) {
    if (!/^\/(?:admin\/(?:status|publish|stop|subscribe|setup)|subscribe)$/.test(path)) throw Error('Unknown notification action');
    const firebaseCredential = memberAuth ? await memberAuth.credential() : '';
    const credential = memberSession || firebaseCredential || token;
    if (!credential) throw Error('Sign in to MyFarmBox before enabling notifications.');
    const signInMethod = memberSession ? 'member-session' : firebaseCredential ? 'firebase-member' : '';
    const response = await fetch('https://myfarmbox-notifications.myfarmbox.workers.dev' + path, {
      method: 'POST', headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + credential},
      body: JSON.stringify({...data, signInMethod}), cache: 'no-store',
    });
    const result = await response.json();
    if (!response.ok || result.error) throw Error(result.error || 'Notification service unavailable');
    return result;
  }
  async function deliveryRequest(action, ...args) {
    if (document.body?.dataset.page !== "delivery" || !config.deliveryApiUrl) {
      throw Error("Delivery Console preview is awaiting its backend deployment.");
    }
    if (!validGoogleToken(token)) {
      document.dispatchEvent(new Event("mfb:delivery-access-denied"));
      throw Error("Your Google session expired. Sign in again.");
    }
    const response = await fetch(config.deliveryApiUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      cache: "no-store",
      credentials: "omit",
      body: JSON.stringify({ action, args, credential: token })
    });
    if (!response.ok) throw Error("Could not reach the Delivery Console.");
    const result = await response.json();
    if (result.code === "TEAM_ACCESS_DENIED") {
      document.dispatchEvent(new Event("mfb:delivery-access-denied"));
      throw Error(result.error);
    }
    return result;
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
    deliveryRequest,
    notificationRequest,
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


