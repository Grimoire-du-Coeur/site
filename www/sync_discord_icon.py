#!/usr/bin/env python3
"""
Script de synchronisation de la photo de profil Discord
Le Grimoire du Cœur (personalegrimoireducoeur.fr)

Télécharge la photo de profil actuelle du serveur Discord (personafr)
et met à jour directement images/discord_icon.webp
"""

import json
import os
import sys
import urllib.request
import shutil

INVITE_CODE = "personafr"
API_URL = f"https://discord.com/api/v10/invites/{INVITE_CODE}?with_counts=true"

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
TARGET_IMAGE = os.path.join(BASE_DIR, "images", "discord_icon.webp")
HASH_FILE = os.path.join(BASE_DIR, "images", ".discord_icon_hash")

def sync():
    print(f"[*] Interrogation de l'API Discord ({API_URL})...")
    req = urllib.request.Request(API_URL, headers={"User-Agent": "Mozilla/5.0"})
    
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except Exception as e:
        print(f"[!] Erreur lors de l'appel à l'API Discord : {e}")
        return False

    guild = data.get("guild", {})
    guild_id = guild.get("id")
    guild_name = guild.get("name", "Inconnu")
    icon_hash = guild.get("icon")
    members = data.get("approximate_member_count", 0)
    presence = data.get("approximate_presence_count", 0)

    print(f"[+] Serveur : {guild_name} (ID: {guild_id})")
    print(f"[+] Membres : {members:,} (En ligne : {presence:,})")
    print(f"[+] Icon Hash : {icon_hash}")

    if not guild_id or not icon_hash:
        print("[!] Erreur : Impossible de trouver l'icône du serveur.")
        return False

    cdn_url = f"https://cdn.discordapp.com/icons/{guild_id}/{icon_hash}.webp?size=128"
    print(f"[*] Téléchargement depuis le CDN : {cdn_url}")

    img_req = urllib.request.Request(cdn_url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(img_req, timeout=10) as resp, open(TARGET_IMAGE, "wb") as out_f:
            shutil.copyfileobj(resp, out_f)
    except Exception as e:
        print(f"[!] Erreur lors de l'écriture de l'image : {e}")
        return False

    # Sauvegarder le hash
    try:
        with open(HASH_FILE, "w", encoding="utf-8") as f:
            f.write(icon_hash)
    except Exception:
        pass

    file_size = os.path.getsize(TARGET_IMAGE)
    print(f"[OK] Succes ! Fichier mis a jour : {TARGET_IMAGE} ({file_size} octets)")
    return True

if __name__ == "__main__":
    success = sync()
    if not success:
        sys.exit(1)
