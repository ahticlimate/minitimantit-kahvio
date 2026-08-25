import { getStore } from "@netlify/blobs";

/* Netlify Functions v2: this file serves /api/state directly, no redirect needed. */
export const config = { path: "/api/state" };

const STORE = "kahvio";
const KEY = "state";

/* ------------------------------------------------------------------ *
 * The starting sheet. Only used the very first time the store is read;
 * after that the stored state is the truth and this is never consulted.
 * ------------------------------------------------------------------ */
const SEED = {
  v: 1,
  rev: 1,
  ops: [],
  event: {
    title: "Minitimantit kahvio",
    place: "Kulosaaren kenttä",
    date: "18.9.",
    time: "n. klo 16.15–19.00",
    note: "Kioski on pukukopin luona. Pukukopista löytyy 2 pöytää, muu tarvittava tuotava mukana."
  },
  sections: [
    {
      id: "s-teht",
      kind: "task",
      title: "Tehtävät",
      verb: "Kuka tulee?",
      cta: "Tulen",
      sub: "",
      addLabel: "Lisää tehtävä",
      rows: [
        {
          id: "r-valm", name: "Kioskin valmistelu", when: "klo 16–", target: 3,
          signups: [
            { id: "p1", who: "Minna K/Suvi", qty: "", price: "", diet: [] },
            { id: "p2", who: "Maija/Minttu", qty: "", price: "", diet: [] },
            { id: "p3", who: "Risto/Silja", qty: "", price: "", diet: [] }
          ]
        },
        { id: "r-myynti", name: "Kioskin myyntiaika", when: "klo 16.30–18.30", target: 3, signups: [] },
        { id: "r-siivous", name: "Loppusiivous", when: "klo 18.30–", target: 3, signups: [] }
      ]
    },
    {
      id: "s-tarv",
      kind: "supply",
      title: "Kahvilatarvikkeet",
      verb: "Kuka tuo?",
      cta: "Tuon tämän",
      sub: "",
      addLabel: "Lisää tarvike",
      rows: [
        { id: "r-kartonki", name: "Valkoinen kartonki, sakset ja tussi hintalapuille", target: 1, signups: [] },
        { id: "r-kassa", name: "Vaihtokassa (0,50 €, 1 € ja 2 € kolikoita)", target: 1, signups: [{ id: "p4", who: "Risto", qty: "", price: "", diet: [] }] },
        { id: "r-servetit", name: "Servetit 100–200 kpl", target: 1, signups: [{ id: "p5", who: "Maija", qty: "", price: "", diet: [] }] },
        { id: "r-lautaset", name: "Kertakäyttölautaset", target: 1, signups: [{ id: "p6", who: "Maija", qty: "", price: "", diet: [] }] },
        { id: "r-liina", name: "Pöytäliina", target: 1, signups: [] },
        { id: "r-grilli", name: "Grilli", target: 1, signups: [{ id: "p7", who: "Risto", qty: "", price: "", diet: [] }] },
        { id: "r-kaiutin", name: "Ulkokaiutin musiikille", target: 1, signups: [{ id: "p8", who: "Risto", qty: "", price: "", diet: [] }] }
      ]
    },
    {
      id: "s-tuot",
      kind: "product",
      title: "Myytävät tuotteet",
      verb: "Kuka tuo?",
      cta: "Tuon tämän",
      sub: "Mitä voit tuoda kioskiin myyntiin? Myyntiin tulevat tuotteet tulevat joukkueen vanhemmilta, omakustanteisesti. Poikkeuksena makkarakioski.",
      addLabel: "Lisää tuote",
      rows: [
        { id: "r-mokka", name: "Mokkapalat", target: 1, signups: [{ id: "p9", who: "Minna/Suvi", qty: "Pellillinen", price: "", diet: [] }] },
        { id: "r-kahvi", name: "Kahvi (maito, kauramaito)", target: 1, signups: [{ id: "p10", who: "Minna/Suvi", qty: "2 × termari", price: "", diet: [] }] },
        { id: "r-muffi", name: "Muffinit", target: 1, signups: [{ id: "p11", who: "Risto/Silja", qty: "20", price: "", diet: [] }] },
        { id: "r-hodari", name: "Hodarit", target: 1, signups: [{ id: "p12", who: "Risto/Silja", qty: "30", price: "", diet: [] }] }
      ]
    }
  ],
  notes: [
    "Toimitathan syötävät tuotteet valmiiksi annospaloiksi leikattuna ja tarjoiluastiassa.",
    "Merkitsethän omat tarjoiluastiat ja ottimet omalla nimelläsi.",
    "Laitathan syötävän tuotteen mukaan lapun, jossa on tiedot tuotteen ainesosista.",
    "Laitathan tuotteen mukaan tiedon, onko tuote esim. laktoositon, kasvis, vegaaninen tai gluteeniton."
  ]
};

/* ------------------------------------------------------------------ *
 * Op model — the single place where the sheet is allowed to change.
 * Every op carries a unique id; ids already in state.ops are ignored,
 * so a retried request can never apply twice.
 * ------------------------------------------------------------------ */
const LIMIT = 400;                 // max characters in any free-text field
const MAX_ROWS = 60;               // per section

const clean = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, LIMIT);

function findRow(state, id) {
  for (const sec of state.sections) {
    for (const row of sec.rows) if (row.id === id) return row;
  }
  return null;
}

function sectionOfRow(state, id) {
  for (const sec of state.sections) {
    for (const row of sec.rows) if (row.id === id) return sec;
  }
  return null;
}

function cleanDiet(d) {
  if (!Array.isArray(d)) return [];
  return d.map(clean).filter(Boolean).slice(0, 8);
}

export function applyOp(state, op) {
  if (!Array.isArray(state.ops)) state.ops = [];
  if (state.ops.includes(op.id)) return false;

  const p = op.p || {};
  let row, sec, i;

  switch (op.t) {
    case "join": {
      row = findRow(state, p.row);
      if (!row) return false;
      const who = clean(p.who);
      if (!who) return false;
      row.signups.push({
        id: op.id, who,
        qty: clean(p.qty), price: clean(p.price), diet: cleanDiet(p.diet)
      });
      break;
    }
    case "leave": {
      row = findRow(state, p.row);
      if (!row) return false;
      i = row.signups.findIndex((s) => s.id === p.sid);
      if (i < 0) return false;
      row.signups.splice(i, 1);
      break;
    }
    case "edit": {
      row = findRow(state, p.row);
      if (!row) return false;
      const hit = row.signups.find((s) => s.id === p.sid);
      if (!hit) return false;
      const who = clean(p.who);
      if (who) hit.who = who;
      hit.qty = clean(p.qty);
      hit.price = clean(p.price);
      hit.diet = cleanDiet(p.diet);
      break;
    }
    case "rename": {
      row = findRow(state, p.row);
      if (!row) return false;
      const name = clean(p.name);
      if (!name) return false;
      row.name = name;
      row.when = clean(p.when);
      break;
    }
    case "addrow": {
      sec = state.sections.find((s) => s.id === p.sec);
      if (!sec) return false;
      const name = clean(p.name);
      if (!name) return false;
      if (sec.rows.length >= MAX_ROWS) return false;
      const signups = [];
      const who = clean(p.who);
      if (who) {
        signups.push({
          id: op.id + "s", who,
          qty: clean(p.qty), price: clean(p.price), diet: cleanDiet(p.diet)
        });
      }
      sec.rows.push({ id: op.id, name, when: "", target: 1, custom: true, signups });
      break;
    }
    case "delrow": {
      sec = sectionOfRow(state, p.row);
      if (!sec) return false;
      i = sec.rows.findIndex((r) => r.id === p.row);
      if (i < 0) return false;
      sec.rows.splice(i, 1);
      break;
    }
    case "event": {
      const ev = p.event || {};
      for (const k of ["title", "place", "date", "time", "note"]) {
        if (k in ev) state.event[k] = clean(ev[k]);
      }
      if (!state.event.title) state.event.title = SEED.event.title;
      break;
    }
    /* Start the next match. Clears every sign-up but keeps the rows the
       team has built up, so the list does not have to be rebuilt each time.
       The handler has already checked the reset code before we get here. */
    case "reset": {
      for (const s of state.sections) {
        for (const r of s.rows) r.signups = [];
      }
      if (p.date != null) state.event.date = clean(p.date);
      if (p.time != null) state.event.time = clean(p.time);
      break;
    }
    default:
      return false;
  }

  state.ops.unshift(op.id);
  if (state.ops.length > 200) state.ops.length = 200;
  return true;
}

/* ------------------------------------------------------------------ *
 * HTTP
 * ------------------------------------------------------------------ */
function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
  });
}

/* Optional shared code. Unset KAHVIO_KEY = open sheet. */
function authorised(req) {
  const need = process.env.KAHVIO_KEY;
  if (!need) return true;
  const url = new URL(req.url);
  return url.searchParams.get("k") === need || req.headers.get("x-kahvio-key") === need;
}

export default async (req) => {
  if (!authorised(req)) return json({ error: "unauthorized" }, 401);

  const store = getStore({ name: STORE, consistency: "strong" });

  let state = await store.get(KEY, { type: "json" });
  if (!state) {
    state = JSON.parse(JSON.stringify(SEED));
    await store.setJSON(KEY, state);
  }

  if (req.method === "GET") return json({ state });

  if (req.method === "POST") {
    let op;
    try {
      op = await req.json();
    } catch {
      return json({ error: "bad_json" }, 400);
    }
    if (!op || typeof op.t !== "string" || typeof op.id !== "string" || op.id.length > 40) {
      return json({ error: "bad_op" }, 400);
    }

    /* Clearing the sheet is the one irreversible action, so it needs its own
       code — not the one every parent already has in their link. */
    if (op.t === "reset") {
      const need = process.env.KAHVIO_RESET_KEY;
      if (!need) return json({ error: "reset_disabled" }, 403);
      if (!op.p || op.p.key !== need) return json({ error: "reset_denied" }, 403);
      delete op.p.key;                                  // never store the code
      await store.setJSON("state-backup", state);       // one undo, by hand
    }

    const applied = applyOp(state, op);
    if (applied) {
      state.rev = (state.rev || 0) + 1;
      await store.setJSON(KEY, state);
    }
    return json({ state, applied });
  }

  return json({ error: "method_not_allowed" }, 405);
};
