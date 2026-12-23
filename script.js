/* =========================================================
   CONFIG
   ========================================================= */

const BIRTHDAY_MONTH = 1;   // January
const BIRTHDAY_DAY   = 26;

// Optional: Firebase for shared messages. Leave placeholder for localStorage.
const firebaseConfig = {
  apiKey:            "PASTE_YOUR_API_KEY_HERE",
  authDomain:        "PASTE.firebaseapp.com",
  projectId:         "PASTE_PROJECT_ID",
  storageBucket:     "PASTE.appspot.com",
  messagingSenderId: "PASTE_SENDER_ID",
  appId:             "PASTE_APP_ID"
};

const FIREBASE_ENABLED = !firebaseConfig.apiKey.includes("PASTE");

/* =========================================================
   LANDING → MAIN
   ========================================================= */

const landing  = document.getElementById("landing");
const main     = document.getElementById("main");
const enterBtn = document.getElementById("enterBtn");

enterBtn.addEventListener("click", () => {
  landing.classList.add("hide");
  setTimeout(() => {
    landing.style.display = "none";
    main.hidden = false;
    main.classList.add("show");
    window.scrollTo(0, 0);
  }, 380);
});

/* =========================================================
   COUNTDOWN
   ========================================================= */

function getNextBirthday() {
  const now = new Date();
  const thisYear = now.getFullYear();
  let target = new Date(thisYear, BIRTHDAY_MONTH - 1, BIRTHDAY_DAY, 0, 0, 0);
  const endOfBirthday = new Date(thisYear, BIRTHDAY_MONTH - 1, BIRTHDAY_DAY + 1, 0, 0, 0);
  if (now >= endOfBirthday) {
    target = new Date(thisYear + 1, BIRTHDAY_MONTH - 1, BIRTHDAY_DAY, 0, 0, 0);
  }
  return target;
}

function isBirthdayToday() {
  const now = new Date();
  return now.getMonth() === BIRTHDAY_MONTH - 1 && now.getDate() === BIRTHDAY_DAY;
}

function updateCountdown() {
  const note = document.getElementById("cdNote");

  if (isBirthdayToday()) {
    document.getElementById("cdDays").textContent  = "🎂";
    document.getElementById("cdHours").textContent = "🎉";
    document.getElementById("cdMins").textContent  = "💜";
    document.getElementById("cdSecs").textContent  = "✨";
    note.textContent = "It's today! Happy birthday 💜";
    return;
  }

  const now = new Date();
  const target = getNextBirthday();
  const diff = Math.max(0, target - now);

  const days  = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const mins  = Math.floor((diff / (1000 * 60)) % 60);
  const secs  = Math.floor((diff / 1000) % 60);

  document.getElementById("cdDays").textContent  = days;
  document.getElementById("cdHours").textContent = String(hours).padStart(2, "0");
  document.getElementById("cdMins").textContent  = String(mins).padStart(2, "0");
  document.getElementById("cdSecs").textContent  = String(secs).padStart(2, "0");

  note.textContent = days === 0 ? "Almost time ✨" : "";
}

updateCountdown();
setInterval(updateCountdown, 1000);

/* =========================================================
   STORE
   ========================================================= */

let store = null;

document.addEventListener("DOMContentLoaded", async () => {
  store = await createStore();
  store.subscribe(renderMessages);
  document.getElementById("messageForm")
    .addEventListener("submit", handleSubmit);
});

async function createStore() {
  if (FIREBASE_ENABLED) {
    try {
      return await createFirebaseStore();
    } catch (err) {
      console.error("Firebase failed — using localStorage:", err);
    }
  }
  return createLocalStore();
}

/* ---------- Firebase ---------- */
async function createFirebaseStore() {
  const { initializeApp } = await import(
    "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js"
  );
  const f = await import(
    "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js"
  );
  const app = initializeApp(firebaseConfig);
  const db  = f.getFirestore(app);
  const col = f.collection(db, "messages");

  return {
    mode: "firebase",
    subscribe(callback) {
      const q = f.query(col, f.orderBy("createdAt", "desc"));
      return f.onSnapshot(
        q,
        snap => callback(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
        err => console.error("Snapshot error:", err)
      );
    },
    async add(name, nickname, text) {
      await f.addDoc(col, {
        name,
        nickname: nickname || "",
        text,
        createdAt: f.serverTimestamp()
      });
    }
  };
}

/* ---------- LocalStorage ---------- */
function createLocalStore() {
  const KEY = "keziah_messages_v3";
  const listeners = new Set();

  const read = () => {
    try { return JSON.parse(localStorage.getItem(KEY) || "[]"); }
    catch { return []; }
  };
  const sortDesc = (a, b) => (b.createdAt || 0) - (a.createdAt || 0);
  const emit = () => {
    const sorted = read().sort(sortDesc);
    listeners.forEach(fn => fn(sorted));
  };

  window.addEventListener("storage", e => {
    if (e.key === KEY) emit();
  });

  return {
    mode: "local",
    subscribe(callback) {
      listeners.add(callback);
      callback(read().sort(sortDesc));
      return () => listeners.delete(callback);
    },
    async add(name, nickname, text) {
      const arr = read();
      arr.push({
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
        name,
        nickname: nickname || "",
        text,
        createdAt: Date.now()
      });
      localStorage.setItem(KEY, JSON.stringify(arr));
      emit();
    }
  };
}

/* =========================================================
   FORM
   ========================================================= */

async function handleSubmit(e) {
  e.preventDefault();
  const nameInput     = document.getElementById("nameInput");
  const nicknameInput = document.getElementById("nicknameInput");
  const msgInput      = document.getElementById("messageInput");
  const btn           = document.getElementById("submitBtn");
  const status        = document.getElementById("statusMsg");

  const name     = nameInput.value.trim();
  const nickname = nicknameInput.value.trim();
  const text     = msgInput.value.trim();

  if (!name || !text) {
    setStatus("fill in your name and message", "error");
    return;
  }

  btn.disabled = true;
  btn.textContent = "sending...";
  setStatus("", "");

  try {
    await store.add(name, nickname, text);
    msgInput.value = "";
    nicknameInput.value = "";
    setStatus(
      store.mode === "firebase"
        ? "sent 🎉"
        : "saved locally (device-only)",
      "success"
    );
  } catch (err) {
    console.error(err);
    setStatus("something went wrong", "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "send 🎉";
  }
}

function setStatus(text, type) {
  const el = document.getElementById("statusMsg");
  el.textContent = text;
  el.className = "hint" + (type ? " " + type : "");
}

/* =========================================================
   RENDER — notebook letter format
   ========================================================= */

function renderMessages(list) {
  const listEl  = document.getElementById("messagesList");
  const countEl = document.getElementById("messageCount");

  countEl.textContent = list.length;
  listEl.innerHTML = "";

  if (!list.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.innerHTML = `<span>💌</span>no notes yet — be the first`;
    listEl.appendChild(empty);
    return;
  }

  list.forEach(m => {
    const card = document.createElement("article");
    card.className = "message-card";

    // "Dear ___," — optional, sender's chosen nickname
    if (m.nickname && m.nickname.trim()) {
      const dear = document.createElement("p");
      dear.className = "letter-dear";
      dear.textContent = `Dear ${m.nickname.trim()},`;
      card.appendChild(dear);
    }

    // message body
    const body = document.createElement("p");
    body.className = "letter-body";
    body.textContent = m.text || "";
    card.appendChild(body);

    // sign-off: — Sender
    const sign = document.createElement("p");
    sign.className = "letter-sign";
    const span = document.createElement("span");
    span.textContent = `— ${m.name || "anonymous"}`;
    sign.appendChild(span);
    card.appendChild(sign);

    // tiny timestamp
    const time = document.createElement("p");
    time.className = "letter-time";
    time.textContent = formatTime(m.createdAt);
    card.appendChild(time);

    listEl.appendChild(card);
  });
}

/* =========================================================
   HELPERS
   ========================================================= */

function formatTime(t) {
  if (!t) return "just now";
  let date;
  if (typeof t === "number") date = new Date(t);
  else if (t.toDate)         date = t.toDate();
  else if (t.seconds)        date = new Date(t.seconds * 1000);
  else                       date = new Date(t);

  return date.toLocaleString("en-US", {
    month: "short", day: "numeric",
    hour: "2-digit", minute: "2-digit"
  });
}