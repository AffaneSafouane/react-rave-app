# RAVE — Application Mobile de Transfert de Timbre Audio

## Présentation du Projet

Ce projet est une application mobile React Native permettant d'effectuer
du transfert de timbre audio. Elle exploite le modèle de réseau de neurones
RAVE, développé par Antoine Caillon à l'IRCAM.

Les appareils mobiles ne pouvant pas exécuter ces calculs nativement,
l'application communique avec un serveur Python Flask qui prend en charge
les traitements d'apprentissage automatique et retourne les fichiers audio
transformés.

## Stack Technique

| Domaine | Outil |
|---|---|
| Framework | React Native + Expo |
| Navigation | React Navigation (onglets + swipe) |
| État global | Redux Toolkit + Redux Persist |
| État local | `useState` (hooks React) |
| Audio & Fichiers | `expo-av`, `expo-file-system`, `expo-document-picker` |

## Architecture & Écrans

### 1. Écran Accueil
Permet de connecter l'application au serveur Flask.
- Champ de saisie pour l'adresse IP du serveur
- Champ de saisie pour le port
- Bouton de test de connexion avec retour visuel (notification)

### 2. Écran Enregistrement
Permet d'enregistrer des clips audio via le microphone et de les
stocker localement.
- Contrôles démarrer / arrêter l'enregistrement
- Lecture et pause pour écouter l'enregistrement en cours
- Sauvegarde avec nom personnalisé (copie vers le stockage persistant)
- Liste des enregistrements sauvegardés (lecture, suppression)

### 3. Écran RAVE
Permet de sélectionner un audio, de l'envoyer au serveur et d'écouter
le résultat transformé.
- Sélection de la source audio via sous-onglets :
  - Clip par défaut intégré à l'app
  - Enregistrement depuis l'écran Enregistrement
  - Fichier importé depuis le stockage du téléphone
- Sélection du modèle RAVE disponible sur le serveur
- Envoi au serveur avec indicateur de chargement pendant le traitement
- Téléchargement automatique du résultat une fois le calcul terminé
- Double lecteur audio : original et transformé côte à côte
- Mise en cache local des résultats par paire (source + modèle)

## API Serveur Flask

| Endpoint | Méthode | Description |
|---|---|---|
| `/` | GET | Vérifie la connexion — retourne `"Connexion success !"` |
| `/upload` | POST | Envoie le fichier audio (`.wav` ou `.m4a`) pour traitement |
| `/download` | GET | Télécharge le fichier audio transformé |
| `/getmodels` | GET | Retourne la liste des modèles RAVE disponibles (JSON) |
| `/selectModel/<modelname>` | GET | Sélectionne le modèle RAVE à utiliser |

## Points Techniques Notables

- **Polling asynchrone** : le serveur répond `202 Processing` pendant le
  calcul, l'app interroge périodiquement jusqu'à obtenir un `200 OK`
  avant de lancer le téléchargement.
- **Cache intelligent** : les résultats sont mis en cache localement avec
  une clé `sourceUri_modelName`, évitant des transferts redondants.
- **Gestion mémoire audio** : les instances `Audio.Sound` sont
  systématiquement stoppées et déchargées avant tout rechargement
  (changement de source, modèle ou fin de lecture).

## Lancer le Projet

### Prérequis
- Node.js + Expo CLI (`npm install -g expo-cli`)
- Serveur Flask démarré et accessible sur le réseau local

### Démarrage
\`\`\`bash
yarn install
npx expo start
\`\`\`

Scanner le QR code avec l'app **Expo Go** (iOS / Android).