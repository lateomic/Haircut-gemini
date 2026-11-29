# HAIRCUT PROFESSIONNAL — Gemini

Thème Shopify Online Store 2.0 et aperçu interactif pour **Gemini** et **Gemini One**. L’accueil est un sélecteur arcade synthwave (Player 1 Gemini contre Player 2 Gemini One), puis l’inspection 3D de 121 frames sur le moteur cuivre. Palette : encre `#05050A`, cyan `#00F0FF`, rose `#FF2A85`, cuivre `#C87941`.

## Aperçu local

```bash
npm install
npm start
```

Le serveur écoute sur `0.0.0.0` et le port `PORT` (3000 par défaut). Ouvrir `http://127.0.0.1:3000`.

L’aperçu reprend le même CSS, `arcade-selector.js`, le moteur `scroll-hero-3d.js`, le sélecteur Gemini / Gemini One / Pack Duo et le tiroir panier. Les tarifs ne sont pas inventés : le libellé affiché est « Tarif configuré sur Shopify ». Le dossier `shopify-theme/assets/` reste plat (aucun sous-dossier).

## Importer le thème dans Shopify

1. Générer l’archive :

   ```bash
   npm run build:theme
   ```

   Le fichier est `dist/haircut-gemini-shopify-theme.zip`.

2. Dans l’admin Shopify : **Boutique en ligne → Thèmes → Ajouter un thème → Importer un fichier zip**.
3. Publier le thème, ou le prévisualiser avant publication.

Le zip contient la structure Online Store 2.0 : `layout/`, `templates/`, `sections/`, `snippets/`, `config/`, `locales/`, `assets/` (dont les 121 frames WebP).

## Personnaliser textes, prix et produits

Dans **Boutique en ligne → Thèmes → Personnaliser** :

- **Couleurs, typographie, logo, barre d’annonce** : paramètres du thème.
- **Hero défilant** : surtitre, wordmark, textes des deux temps éditoriaux, libellé du lien, hauteurs de défilement, nombre de frames, préfixe d’URL si les images sont hébergées ailleurs.
- **Sélecteur arcade** : textes des deux joueurs et produits Shopify associés. Le prix du thème est `{{ product.price | money }}`.
- **Duo Gemini** et **Savoir-faire** : textes et photos. Sans photo choisie, le thème utilise les visuels livrés dans `assets/`.
- **Produit** : associer le produit Shopify (variantes Gemini, Gemini One, Pack Duo). Le prix affiché est `{{ product.price | money }}` — celui configuré dans Shopify, pas une valeur en dur. Le bouton ajoute au panier via `/cart/add.js`.
- Sur la fiche produit, la section utilise le produit de la page.

Tant qu’aucun produit n’est associé sur l’accueil, le module boutique reste visible et indique qu’il faut lier un produit. L’achat s’active ensuite avec les vrais variantes et le vrai tarif.

## Déployer l’aperçu

Le `package.json` déclare `"engines": { "node": ">=22.0.0" }`. Sur Render : créer un **Web Service** Node, build `npm install`, start `npm start`. Render fournit `PORT` ; le serveur s’y lie sur `0.0.0.0`.

Pour republier le code source sans `node_modules` ni `.git` :

```bash
git archive --format=tar.gz -o haircut-gemini-preview-source.tar.gz HEAD
```
