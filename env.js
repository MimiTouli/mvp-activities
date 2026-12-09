'use strict';
// Charge le fichier .env (s'il existe) dans process.env. Les variables déjà définies (par l'hébergeur, par exemple) restent prioritaires.
try { process.loadEnvFile(require('node:path').join(__dirname, '.env')); } catch { /* pas de fichier .env : tout va bien */ }
