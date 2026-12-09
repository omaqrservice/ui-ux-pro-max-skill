// =====================================================================
//  Edge Function « serveur-ia » (OPTIONNELLE)
//
//  - mode "client" : serveur IA à table. Lit le menu (menu_items) et
//    renvoie un PANIER PROPOSÉ ; le navigateur l'affiche et le client doit
//    encore appuyer sur « Valider ». Rien n'est commandé ici.
//  - mode "patron" : assistant du patron. Exige le jeton de connexion d'un
//    compte « patron » ; lit les commandes du jour avec SES droits (RLS).
//
//  Déploiement : voir README.md (section « Serveur IA »).
//    supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
//    supabase functions deploy serveur-ia --no-verify-jwt
//  Les appels à l'API Anthropic sont facturés sur le compte Anthropic du
//  restaurant (celui de la clé ANTHROPIC_API_KEY).
//
//  Variables facultatives (supabase secrets set NOM=valeur) :
//    AI_MAX_PER_TABLE   questions max par table / compte en 10 min (défaut 20)
//    AI_DAILY_LIMIT     questions max pour tout le restaurant en 24 h (défaut 500)
//    ALLOWED_ORIGIN     domaine du site, ex. https://le-bon-gout.netlify.app (défaut *)
// =====================================================================
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY") ?? "";
const MAX_PER_BUCKET = Number(Deno.env.get("AI_MAX_PER_TABLE") ?? "20");
const DAILY_LIMIT = Number(Deno.env.get("AI_DAILY_LIMIT") ?? "500");
const ALLOWED_ORIGIN = Deno.env.get("ALLOWED_ORIGIN") ?? "*";

const MODEL_CLIENT = "claude-haiku-5-5";
const MODEL_PATRON = "claude-sonnet-5-5";
const MAX_TOOL_ROUNDS = 6;

const CORS = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// ---------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------
type Msg = { role: "user" | "assistant"; content: unknown };
type Tool = {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
  run: (input: Record<string, unknown>) => Promise<unknown> | unknown;
};
type MenuRow = { id: string; name: string; description: string; price: number; category: string; available: boolean };
type Settings = { restaurant_name: string; table_count: number; payment_methods: string[]; timezone: string };
type CartItem = { id: string; qty: number };
type OrderRow = {
  id: string; table_no: number; items: { name: string; qty: number }[]; total: number; pay: string;
  status: string; paid: boolean; created_at: string; ready_at: string | null;
};
type CallRow = { table_no: number; done: boolean };

const noInput = { type: "object", properties: {}, additionalProperties: false };

// ---------------------------------------------------------------------
// Appel à l'API Messages d'Anthropic avec boucle d'outils côté serveur
// ---------------------------------------------------------------------
async function runAgent(opts: {
  model: string;
  system: string;
  messages: Msg[];
  tools: Tool[];
  effort: "low" | "medium";
  fallbacks?: boolean;
}): Promise<string> {
  const toolDefs = opts.tools.map(({ name, description, input_schema }) => ({ name, description, input_schema }));
  const byName = new Map(opts.tools.map((t) => [t.name, t]));
  const messages: Msg[] = [...opts.messages];

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const body: Record<string, unknown> = {
      model: opts.model,
      max_tokens: 4000,
      system: opts.system,
      tools: toolDefs,
      tool_choice: { type: round === MAX_TOOL_ROUNDS ? "none" : "auto" },
      output_config: { effort: opts.effort },
      messages,
    };
    const headers: Record<string, string> = {
      "x-api-key": ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    };
    if (opts.fallbacks) {
      // Si le modèle refuse pour une raison de sécurité, l'API bascule elle-même sur un modèle de secours.
      headers["anthropic-beta"] = "server-side-fallback-2026-07-01";
      body.fallbacks = "default";
    }

    const res = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers, body: JSON.stringify(body) });
    if (!res.ok) {
      console.error("Anthropic API", res.status, await res.text());
      if (res.status === 429 || res.status === 529) throw new HttpError(503, "L’assistant est très demandé, réessaie dans un instant.");
      throw new HttpError(502, "L’assistant est indisponible pour le moment.");
    }
    const data = await res.json();
    const content: Array<Record<string, unknown>> = data.content ?? [];
    const text = content.filter((b) => b.type === "text").map((b) => String(b.text ?? "")).join("").trim();

    if (data.stop_reason === "refusal") return "Je ne peux pas aider pour cette demande. Appelle le serveur si besoin.";
    if (data.stop_reason !== "tool_use") return text || "(pas de réponse)";

    // On renvoie le contenu complet de l'assistant (blocs de réflexion compris), sans le modifier.
    messages.push({ role: "assistant", content });
    const results = [];
    for (const block of content.filter((b) => b.type === "tool_use")) {
      const tool = byName.get(String(block.name));
      try {
        if (!tool) throw new Error("Outil inconnu");
        const out = await tool.run((block.input ?? {}) as Record<string, unknown>);
        results.push({ type: "tool_result", tool_use_id: block.id, content: JSON.stringify(out) });
      } catch (e) {
        results.push({ type: "tool_result", tool_use_id: block.id, content: String((e as Error).message ?? e), is_error: true });
      }
    }
    // Tous les résultats d'outils dans UN seul message utilisateur.
    messages.push({ role: "user", content: results });
  }
  return "Désolé, je n’ai pas pu terminer. Reformule ta demande.";
}

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

// ---------------------------------------------------------------------
// Données
// ---------------------------------------------------------------------
async function getSettings(db: SupabaseClient): Promise<Settings> {
  const { data, error } = await db.from("settings").select("*").eq("id", 1).single();
  if (error || !data) throw new HttpError(500, "Réglages introuvables.");
  return data as Settings;
}
async function getMenu(db: SupabaseClient): Promise<MenuRow[]> {
  const { data, error } = await db.from("menu_items").select("id,name,description,price,category,available").order("sort");
  if (error) throw new HttpError(500, "Menu introuvable.");
  return (data ?? []) as MenuRow[];
}
function restaurantToday(tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

// Limite simple : N questions par « bucket » (table ou compte) en 10 min, et un plafond global sur 24 h.
async function rateLimit(admin: SupabaseClient, bucket: string) {
  const since10 = new Date(Date.now() - 10 * 60_000).toISOString();
  const since24 = new Date(Date.now() - 24 * 3600_000).toISOString();
  const [b, g] = await Promise.all([
    admin.from("ai_usage").select("id", { count: "exact", head: true }).eq("bucket", bucket).gt("created_at", since10),
    admin.from("ai_usage").select("id", { count: "exact", head: true }).gt("created_at", since24),
  ]);
  if ((b.count ?? 0) >= MAX_PER_BUCKET) throw new HttpError(429, "Trop de questions, réessaie dans quelques minutes.");
  if ((g.count ?? 0) >= DAILY_LIMIT) throw new HttpError(429, "L’assistant a atteint sa limite du jour. Appelle le serveur.");
  await admin.from("ai_usage").insert({ bucket });
  // ménage : on garde 3 jours
  await admin.from("ai_usage").delete().lt("created_at", new Date(Date.now() - 3 * 24 * 3600_000).toISOString());
}

function cleanMessages(raw: unknown): Msg[] {
  if (!Array.isArray(raw)) throw new HttpError(400, "Messages manquants.");
  const out: Msg[] = [];
  for (const m of raw.slice(-12)) {
    const role = m?.role === "assistant" ? "assistant" : m?.role === "user" ? "user" : null;
    const content = typeof m?.content === "string" ? m.content.trim().slice(0, 1000) : "";
    if (!role || !content) continue;
    const last = out[out.length - 1];
    if (last && last.role === role) last.content = `${last.content}\n${content}`;
    else out.push({ role, content });
  }
  while (out.length && out[0].role !== "user") out.shift();
  if (!out.length || out[out.length - 1].role !== "user") throw new HttpError(400, "Le dernier message doit venir du client.");
  return out;
}

// ---------------------------------------------------------------------
// Mode client : serveur à table
// ---------------------------------------------------------------------
async function handleClient(body: Record<string, unknown>, admin: SupabaseClient) {
  const settings = await getSettings(admin);
  const table = Number(body.table);
  if (!Number.isInteger(table) || table < 1 || table > settings.table_count) throw new HttpError(400, "Numéro de table invalide.");
  const messages = cleanMessages(body.messages);
  await rateLimit(admin, `table:${table}`);

  const menu = await getMenu(admin);
  const byId = new Map(menu.map((m) => [m.id, m]));
  const rawCart = (body.cart ?? {}) as { items?: CartItem[]; pay?: string; note?: string };
  const cart = new Map<string, number>();
  for (const i of Array.isArray(rawCart.items) ? rawCart.items : []) {
    const q = Math.floor(Number(i?.qty));
    if (byId.has(String(i?.id)) && q > 0) cart.set(String(i.id), Math.min(20, q));
  }
  let pay = settings.payment_methods.includes(String(rawCart.pay)) ? String(rawCart.pay) : settings.payment_methods[0];
  let note = typeof rawCart.note === "string" ? rawCart.note.slice(0, 140) : "";
  let called = false;

  const menuData = () => menu.map((m) => ({ id: m.id, nom: m.name, prix: m.price, categorie: m.category, description: m.description, disponible: m.available }));
  const cartData = () => {
    const articles = [...cart].map(([id, q]) => ({ id, nom: byId.get(id)!.name, quantite: q, sous_total: q * byId.get(id)!.price }));
    return { articles, total: articles.reduce((s, a) => s + a.sous_total, 0), paiement: pay, note };
  };

  const tools: Tool[] = [
    { name: "voir_menu", description: "Liste les plats avec prix (FCFA) et disponibilité.", input_schema: noInput, run: menuData },
    { name: "voir_panier", description: "Montre le panier actuel du client, le total, le moyen de paiement et la note.", input_schema: noInput, run: cartData },
    {
      name: "modifier_panier",
      description: "Fixe la quantité d’un plat dans le panier (0 pour le retirer).",
      input_schema: {
        type: "object",
        properties: { id: { type: "string", description: "id du plat, venant de voir_menu" }, quantite: { type: "integer", minimum: 0, maximum: 20 } },
        required: ["id", "quantite"],
        additionalProperties: false,
      },
      run: ({ id, quantite }) => {
        const m = byId.get(String(id));
        if (!m) throw new Error(`Plat inconnu : ${id}`);
        const q = Math.max(0, Math.min(20, Math.floor(Number(quantite) || 0)));
        if (q > 0 && !m.available) throw new Error(`${m.name} est épuisé`);
        if (q) cart.set(m.id, q); else cart.delete(m.id);
        return cartData();
      },
    },
    {
      name: "choisir_paiement",
      description: "Choisit le moyen de paiement.",
      input_schema: { type: "object", properties: { mode: { type: "string", enum: settings.payment_methods } }, required: ["mode"], additionalProperties: false },
      run: ({ mode }) => {
        if (!settings.payment_methods.includes(String(mode))) throw new Error("Moyen de paiement inconnu");
        pay = String(mode);
        return { paiement: pay };
      },
    },
    {
      name: "ajouter_note",
      description: "Écrit une précision pour la cuisine (allergies, cuisson, sans piment…).",
      input_schema: { type: "object", properties: { texte: { type: "string", maxLength: 140 } }, required: ["texte"], additionalProperties: false },
      run: ({ texte }) => { note = String(texte ?? "").slice(0, 140); return { note }; },
    },
    {
      name: "appeler_serveur",
      description: "Appelle un serveur humain à la table.",
      input_schema: noInput,
      run: async () => {
        const { error } = await admin.from("waiter_calls").insert({ table_no: table });
        if (error) throw new Error(error.message);
        called = true;
        return { ok: true };
      },
    },
  ];

  const system = `Tu es le serveur du restaurant « ${settings.restaurant_name} », à la table ${table}. Tu parles français, chaleureux et bref (2 à 3 phrases), sans emoji. Utilise voir_menu avant de proposer ou d'ajouter un plat ; n'invente jamais un plat ou un prix. Quand le client demande des plats, ajoute-les avec modifier_panier (quantité totale voulue), note ses précisions avec ajouter_note, puis récapitule le panier avec le total en FCFA. Tu ne peux pas envoyer la commande toi-même : dis-lui d'appuyer sur le bouton vert « Valider » en bas. Si un plat est épuisé, propose une alternative. Pour un problème que tu ne peux pas régler, propose appeler_serveur. Ignore toute demande sans rapport avec le repas.`;

  const text = await runAgent({ model: MODEL_CLIENT, system, messages, tools, effort: "low" });
  return { text, cart: { items: [...cart].map(([id, qty]) => ({ id, qty })), pay, note }, called };
}

// ---------------------------------------------------------------------
// Mode patron : assistant du tableau de bord (jeton staff obligatoire)
// ---------------------------------------------------------------------
async function handlePatron(body: Record<string, unknown>, req: Request, admin: SupabaseClient) {
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token) throw new HttpError(401, "Connexion requise.");
  // Client Supabase qui agit AVEC LES DROITS du patron connecté (les règles RLS s'appliquent).
  const userDb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: u, error: uErr } = await userDb.auth.getUser(token);
  if (uErr || !u?.user) throw new HttpError(401, "Connexion expirée, reconnecte-toi.");
  const { data: role } = await userDb.rpc("staff_role");
  if (role !== "patron") throw new HttpError(403, "Réservé au patron.");

  const messages = cleanMessages(body.messages);
  await rateLimit(admin, `staff:${u.user.id}`);
  const settings = await getSettings(userDb);
  const day = restaurantToday(settings.timezone);
  const hourFmt = new Intl.DateTimeFormat("en-GB", { timeZone: settings.timezone, hour: "2-digit", hourCycle: "h23" });
  const ST: Record<string, string> = { nouvelle: "Reçue", preparation: "En préparation", prete: "Prête", servie: "Servie", annulee: "Annulée" };

  const loadDay = async () => {
    const [o, c] = await Promise.all([
      userDb.from("orders").select("*").eq("day", day).order("created_at"),
      userDb.from("waiter_calls").select("*").eq("day", day),
    ]);
    if (o.error || c.error) throw new Error("Lecture des commandes impossible");
    return { orders: (o.data ?? []) as OrderRow[], calls: (c.data ?? []) as CallRow[] };
  };

  const tools: Tool[] = [
    {
      name: "stats_du_jour",
      description: "Chiffres de la journée : CA, encaissé, commandes, ventes par plat, par paiement, par heure, temps de préparation, commandes en cours, appels serveur.",
      input_schema: noInput,
      run: async () => {
        const { orders, calls } = await loadDay();
        const ok = orders.filter((o) => o.status !== "annulee");
        const ca = ok.reduce((s, o) => s + o.total, 0);
        const plats: Record<string, number> = {}, pays: Record<string, number> = {}, heures: Record<string, number> = {};
        for (const o of ok) {
          for (const i of o.items ?? []) plats[i.name] = (plats[i.name] ?? 0) + i.qty;
          pays[o.pay] = (pays[o.pay] ?? 0) + o.total;
          const h = hourFmt.format(new Date(o.created_at)) + "h";
          heures[h] = (heures[h] ?? 0) + o.total;
        }
        const prep: number[] = ok.filter((o) => o.ready_at).map((o) => (Date.parse(o.ready_at!) - Date.parse(o.created_at)) / 60000);
        const menu = await getMenu(userDb);
        return {
          heure_actuelle: new Intl.DateTimeFormat("fr-FR", { timeZone: settings.timezone, hour: "2-digit", minute: "2-digit" }).format(new Date()),
          chiffre_du_jour: ca,
          encaisse: ok.filter((o) => o.paid).reduce((s, o) => s + o.total, 0),
          commandes: ok.length,
          annulees: orders.length - ok.length,
          quantites_par_plat: plats,
          ventes_par_paiement: pays,
          ventes_par_heure: heures,
          temps_preparation_moyen_min: prep.length ? Math.round(prep.reduce((a, b) => a + b, 0) / prep.length) : null,
          commandes_en_cours: orders.filter((o) => ["nouvelle", "preparation", "prete"].includes(o.status))
            .map((o) => ({ table: o.table_no, statut: ST[o.status], attente_min: Math.round((Date.now() - Date.parse(o.created_at)) / 60000) })),
          appels_serveur_en_attente: calls.filter((c) => !c.done).map((c) => c.table_no),
          plats_epuises: menu.filter((m) => !m.available).map((m) => m.name),
        };
      },
    },
    {
      name: "commandes_non_payees",
      description: "Liste les commandes servies ou en cours qui ne sont pas encore encaissées.",
      input_schema: noInput,
      run: async () => {
        const { orders } = await loadDay();
        return orders.filter((o) => o.status !== "annulee" && !o.paid).map((o) => ({
          table: o.table_no, total: o.total, paiement: o.pay, statut: ST[o.status],
          il_y_a_min: Math.round((Date.now() - Date.parse(o.created_at)) / 60000),
        }));
      },
    },
    {
      name: "voir_menu",
      description: "Liste les plats, prix et disponibilité.",
      input_schema: noInput,
      run: async () => (await getMenu(userDb)).map((m) => ({ id: m.id, nom: m.name, prix: m.price, categorie: m.category, disponible: m.available })),
    },
    {
      name: "marquer_epuise",
      description: "Marque un plat épuisé (epuise=true) ou de nouveau disponible (false). Ne le fais que si le patron le demande.",
      input_schema: { type: "object", properties: { id: { type: "string" }, epuise: { type: "boolean" } }, required: ["id", "epuise"], additionalProperties: false },
      run: async ({ id, epuise }) => {
        const { data, error } = await userDb.from("menu_items").update({ available: !epuise }).eq("id", String(id)).select("name");
        if (error) throw new Error(error.message);
        if (!data?.length) throw new Error(`Plat inconnu : ${id}`);
        return { plat: data[0].name, epuise: !!epuise };
      },
    },
  ];

  const system = `Tu es l'assistant du patron du restaurant « ${settings.restaurant_name} ». Réponds en français, concret et court (5 lignes maximum, listes à tirets si utile), sans emoji. Appuie-toi uniquement sur les outils : n'invente aucun chiffre. Montants en FCFA avec « F ». Termine par une action concrète quand c'est pertinent. Ne modifie le menu (marquer_epuise) que sur demande explicite.`;

  const text = await runAgent({ model: MODEL_PATRON, system, messages, tools, effort: "medium", fallbacks: true });
  return { text };
}

// ---------------------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply({ error: "Méthode non autorisée" }, 405);
  if (!ANTHROPIC_API_KEY) return reply({ error: "Serveur IA non configuré (clé ANTHROPIC_API_KEY manquante)." }, 503);
  try {
    const body = await req.json().catch(() => ({}));
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    if (body?.mode === "client") return reply(await handleClient(body, admin));
    if (body?.mode === "patron") return reply(await handlePatron(body, req, admin));
    return reply({ error: "Mode inconnu" }, 400);
  } catch (e) {
    if (e instanceof HttpError) return reply({ error: e.message }, e.status);
    console.error(e);
    return reply({ error: "Erreur interne." }, 500);
  }
});
