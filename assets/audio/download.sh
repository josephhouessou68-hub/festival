#!/bin/bash

# ==============================================================================
# Script : download_afrobeats.sh
# Objectif : Télécharger et convertir vos pistes spécifiques en MP3 via yt-dlp
# ==============================================================================

# 1. Vérification des dépendances obligatoires
check_dependencies() {
    local missing_dep=0
    
    if ! command -v yt-dlp &> /dev/null; then
        echo "Erreur : 'yt-dlp' n'est pas installé ou introuvable dans le PATH." >&2
        missing_dep=1
    fi
    
    if ! command -v ffmpeg &> /dev/null; then
        echo "Erreur : 'ffmpeg' n'est pas installé ou introuvable dans le PATH." >&2
        missing_dep=1
    fi
    
    if [ "$missing_dep" -eq 1 ]; then
        echo "Veuillez installer les outils manquants avant de relancer le script." >&2
        exit 1
    fi
}

# Exécution de la vérification
check_dependencies

# 2. Structure des données (Tableau associatif complet avec vos liens)
declare -A CHANSONS=(
    ["wizkid-essence.mp3"]="https://www.youtube.com/watch?v=jipQpjUA_o8"
    ["rema-charm.mp3"]="ytsearch1:https://www.youtube.com/results?search_query=Rema+Charm+Official+Music+Video"
    ["asake-pbuy.mp3"]="ytsearch1:https://www.youtube.com/results?search_query=Asake+Peace+Be+Unto+You+PBUY+Official+Video"
    ["uncle-waffles-tanzania.mp3"]="ytsearch1:https://www.youtube.com/results?search_query=Uncle+Waffles+Tony+Duardo+Tanzania+Official+Music+Video"
)

echo "================================================================="
echo "   Initialisation du téléchargement de vos morceaux MP3          "
echo "================================================================="

# 3. Boucle de traitement et téléchargement
for fichier in "${!CHANSONS[@]}"; do
    cible="${CHANSONS[$fichier]}"
    
    echo -e "\n[+] Préparation de : $fichier"
    echo "    Lien / Source : $cible"
    echo "-----------------------------------------------------------------"
    
    # Paramètres yt-dlp optimisés :
    # -f bestaudio          : Extrait uniquement le flux audio optimal (pas de vidéo)
    # -x --audio-format mp3 : Extrait et convertit en MP3 via FFmpeg
    # --audio-quality 0     : Force le meilleur débit binaire variable (VBR)
    # -o "$fichier"         : Impose le nom de fichier de sortie exact attendu
    # --no-playlist         : S'assure de ne pas télécharger une playlist entière
    
    yt-dlp -f bestaudio -x --audio-format mp3 --audio-quality 0 --no-playlist -o "$fichier" "$cible"
    
    # Vérification du statut de la commande de téléchargement
    if [ $? -eq 0 ]; then
        echo "Succès : '$fichier' a été généré avec succès !"
    else
        echo "Erreur : Échec du traitement pour '$fichier'." >&2
    fi
done

echo -e "\n================================================================="
echo "                  Processus terminé !                            "
echo "================================================================="

