"""Baut aus index.html (claude.ai-Version) die eigenständige Web-App in web/index.html."""
import re,pathlib
src=pathlib.Path(__file__).with_name("claude-artifact.html").read_text()
s=src
def R(a,b,count=1):
    global s
    assert a in s, a[:60]; s=s.replace(a,b,count)
R('<meta name="viewport" content="width=device-width,initial-scale=1">',
  '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
  '<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="mobile-web-app-capable" content="yes">\n'
  '<meta name="apple-mobile-web-app-title" content="Kochen">\n<meta name="apple-mobile-web-app-status-bar-style" content="default">\n'
  '<meta name="theme-color" content="#faf7f2">\n<link rel="manifest" href="manifest.webmanifest?v=2">\n<link rel="apple-touch-icon" sizes="180x180" href="apple-touch-icon.png?v=2">\n<link rel="apple-touch-icon-precomposed" sizes="180x180" href="apple-touch-icon.png?v=2">\n<link rel="icon" type="image/png" sizes="192x192" href="icon-192.png?v=2">')
s=re.sub(r'<meta name="claude:[^>]*>\n?','',s)
R('<script>\n','<script src="supabase.js"></script>\n<script src="shim.js"></script>\n<script>\n')
R('Die Daten laden gerade nicht. Bist du bei claude.ai angemeldet und wurde dir die Seite freigegeben?','Die Daten laden gerade nicht. Bist du online?')
R('Bitte bei claude.ai anmelden, um eure Rezepte und die Einkaufsliste zu sehen.','Bitte anmelden.')
# claude.ai-Hilfsskript am Ende entfernen
s=re.sub(r'<script type="module">const h=self\.claude\?\.hot.*?</script>\n?','',s,flags=re.S)
pathlib.Path(__file__).with_name("index.html").write_text(s)
print("ok",len(s))
