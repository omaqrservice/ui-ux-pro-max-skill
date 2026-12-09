/* =====================================================================
   Réglages du restaurant : le SEUL fichier à modifier pour un client.

   1. SUPABASE_URL et SUPABASE_ANON_KEY : Supabase > Project Settings > API.
      La clé « anon public » est faite pour être visible dans le navigateur :
      la sécurité vient des règles écrites dans schema.sql.
      Ne mettez JAMAIS ici la clé « service_role » (secrète).
   2. Nom, nombre de tables, devise, fuseau, moyens de paiement : quand le
      patron se connecte, l'application recopie ces valeurs dans la base
      (table settings) si elles ont changé.
   3. MENU : sert seulement à remplir la base la première fois (bouton
      « Importer le menu de config.js » dans l'onglet Patron) et de menu de
      secours si la base est injoignable. Ensuite, le menu se modifie dans
      l'onglet Patron.
   ===================================================================== */
window.APP_CONFIG = {
  SUPABASE_URL: 'https://VOTRE-PROJET.supabase.co',
  SUPABASE_ANON_KEY: 'VOTRE-CLE-ANON-PUBLIQUE',

  RESTAURANT_NAME: 'Le Bon Goût',
  TABLE_COUNT: 20,
  CURRENCY: 'F',                    // affiché après les prix : « 5 000 F »
  TIMEZONE: 'Africa/Abidjan',       // fuseau du restaurant (les commandes sont rangées par jour)
  PAYMENT_METHODS: ['Mobile Money', 'Carte', 'Espèces'],

  // Adresse publique du site, utilisée dans les QR codes.
  // Laisser vide pour utiliser l'adresse de la page ouverte.
  // Exemple : 'https://le-bon-gout.netlify.app/'
  SITE_URL: '',

  // Serveur IA (optionnel) : mettre true seulement après avoir déployé la
  // fonction supabase/functions/serveur-ia (voir README). Coûts facturés
  // sur le compte Anthropic du restaurant.
  AI_ENABLED: false,

  MENU: [
    { id: 'poulet',    name: 'Poulet braisé',    desc: 'Demi-poulet mariné, braisé au feu de bois', price: 5000, cat: 'Plats',           color: '#e8b07a' },
    { id: 'poisson',   name: 'Poisson braisé',   desc: 'Carpe entière, oignons et piment frais',    price: 6000, cat: 'Plats',           color: '#a7bfcf' },
    { id: 'attieke',   name: 'Attiéké poisson',  desc: 'Semoule de manioc, poisson frit, tomate',   price: 4500, cat: 'Plats',           color: '#efe3b8' },
    { id: 'alloco',    name: 'Alloco',           desc: 'Bananes plantain frites',                   price: 1500, cat: 'Accompagnements', color: '#f2c94c' },
    { id: 'frites',    name: 'Frites maison',    desc: 'Pommes de terre fraîches',                  price: 1500, cat: 'Accompagnements', color: '#f5dc8a' },
    { id: 'bissap',    name: 'Jus de bissap',    desc: 'Fleur d’hibiscus, menthe',                  price: 1000, cat: 'Boissons',        color: '#c2406b' },
    { id: 'gingembre', name: 'Jus de gingembre', desc: 'Pressé du jour',                            price: 1000, cat: 'Boissons',        color: '#e3c27a' },
    { id: 'eau',       name: 'Eau minérale',     desc: '50 cl',                                     price: 500,  cat: 'Boissons',        color: '#bcd8e6' }
  ]
};
