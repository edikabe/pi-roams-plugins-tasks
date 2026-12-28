# Tasks

[English](README.md) · [Feuille de route](https://github.com/edikabe/pi-roam-tasks/blob/main/ROADMAP.md) · Un tableau Kanban partagé pour Pi Roam. En pleine page ou à côté d’une discussion, les deux vues affichent les mêmes cartes en direct. L’interface suit la langue de Pi, en français et en anglais, même pendant la saisie.

## Utiliser le tableau

- Ouvre **Tasks** dans le sélecteur d’applications (`/?app=edikabe.tasks.app`) ou choisis **+ → Tasks** à côté d’une discussion. Sur un écran étroit, fais défiler les colonnes horizontalement.
- **Nouvelle tâche** permet de choisir un titre, une description, une priorité et une colonne de départ. Clique sur le titre pour modifier la tâche. Enregistre avec Cmd/Ctrl+Entrée. Déplace la carte par glisser-déposer ou avec son sélecteur de colonne.
- Filtre les tâches par titre. Dans **Terminées**, **Nettoyer** demande confirmation avec le nombre de tâches concernées. L’action **supprime définitivement les tâches terminées visibles uniquement**. Le serveur ignore les cartes déjà supprimées ou déplacées entre-temps. Efface le filtre pour inclure toutes les tâches terminées. Supprimer une carte n’arrête et ne supprime jamais sa session.
- **Démarrer une session** crée une discussion dans Global avec ses réglages par défaut, envoie la tâche et son identifiant et déplace la carte dans « En cours ». Clique sur l’état de la session pour l’ouvrir. **Au repos** ne signifie pas que la tâche est terminée. En cas d’échec, **Renvoyer** réessaie de transmettre le même message. Les sessions archivées restent liées ; une session supprimée peut être remplacée.

## Filtrer par discussion

L’application s’ouvre sur **Toutes les tâches**. À côté du chat, **Cette discussion** affiche les tâches créées ici par les agents, les cartes liées manuellement et celle qui a lancé la session. **Sans discussion** retrouve les cartes sans aucun de ces liens. La recherche par titre et **Nettoyer** s’appliquent uniquement aux cartes filtrées.

Dans le panneau, **Lier à cette discussion** est coché par défaut à la création. Pour associer une carte existante, passe sur **Toutes les tâches**, ouvre la carte, coche la case et enregistre. Répète l’opération dans une autre discussion pour garder les deux liens. Clique sur le nom d’une discussion pour l’ouvrir. Dissocier une carte ne supprime aucune discussion et ne défait pas un lancement avec ▶. Les filtres ne changent pas les droits d’accès.

## Migrer depuis `local.tasks` (facultatif)

Les tableaux ont des données et des outils distincts. **Fais l’import avant de créer ta première carte.**

1. Active temporairement les deux plugins sur le même Pi. L’import a été testé avec `local.tasks` 0.4.0. Attends la fin des démarrages de session et suspends les modifications du tableau d’origine.
2. Dans le tableau **vide** de l’application Tasks (`edikabe.tasks`), clique sur **Importer depuis local.tasks** et confirme. La copie inclut toutes les cartes, quel que soit le filtre. Elle conserve les identifiants, titres, descriptions, priorités, colonnes, dates de création, liens vers les sessions et envois en attente. Aucun message n’est envoyé. Le tableau d’origine reste intact. L’import est refusé si le nouveau tableau contient déjà des tâches.
3. Compare les cartes et leurs liens. Vérifie séparément les permissions des outils du nouveau plugin, puis désactive `local.tasks`. Les deux tableaux ne sont pas synchronisés : les changements ne sont pas répercutés dans l’ancien tableau. Le bouton d’import est masqué en l’absence du plugin d’origine.

## Accès et agents

Un tableau par Pi, jusqu’à 500 tâches stockées dans Pi. Seuls les propriétaires de Pi peuvent ouvrir le tableau. Par défaut, **les agents de toutes les sessions peuvent lire et modifier l’ensemble des tâches**, même hors de la session d’origine. Dans **Réglages → Outils des agents → Tasks**, limite par espace les outils `edikabe__tasks__tools__list`, `__add`, `__move`, `__update` et `__remove`. Le démarrage des sessions, l’import et le nettoyage groupé sont réservés aux personnes.

## Installation locale et vérifications

Utilise Pi Roam 1.12 et une version compatible de Node.js (26.15.1 ou ultérieure). Dans les réglages des plugins de Pi, ajoute le chemin absolu de ce dossier. Pour le développement, lance `npm ci --ignore-scripts`, `npm run check`, `npm test` et `npm run test:page` dans ce dossier. Les tests navigateur utilisent Chrome ou Chromium (`CHROMIUM_BIN` si nécessaire). Pour inclure les tests de migration dans les deux suites, indique dans `LEGACY_TASKS` le dossier source d’une copie de confiance de `local.tasks`. Ces tests utilisent des serveurs isolés, des tâches fictives et un modèle simulé. `TASKS_SHOTS` peut désigner un dossier existant où enregistrer des captures.

Adaptation indépendante par Edikabe de [Tasks 0.4.0 d’Oleg Mayhopar](https://github.com/Mayhopar/i-need-to-pi/tree/0796bb3f48fa3e700b0ec544d800ad5156e563fa/tasks). [Licence MIT](LICENSE) · [Mentions tierces](THIRD-PARTY-NOTICES.md).
