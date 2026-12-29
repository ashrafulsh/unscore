import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TEXT = {
    "hi": """Unscore वीडियो चलते समय ही YouTube और दूसरी साइटों से बैकग्राउंड म्यूज़िक हटाता है और बोलने वाले की आवाज़ रखता है।

• YouTube पर अपने आप चालू होता है। प्लेयर में बने इरेज़र बटन से इसे चालू या बंद करें।
• दूसरी साइटों पर एक क्लिक या Alt+Shift+U से चालू करें। चाहें तो किसी साइट पर हमेशा चालू रखें।
• बैकग्राउंड टैब में और एक साथ कई टैब में काम करता है।
• स्लाइडर से चुनें कि कितना संगीत हटाना है।
• अपनी वीडियो या ऑडियो फ़ाइल खोलें, बिना संगीत सुनें और WAV में सेव करें।
• सारा काम आपके डिवाइस पर होता है। न अकाउंट, न सर्वर, न ट्रैकिंग, न विज्ञापन।

ध्यान दें: Unscore बोली हुई आवाज़ बचाता है, गाना नहीं। साज़ों के साथ गाए गए गीत या नशीद में आवाज़ भी कुछ खराब होती है। धुन की शुरुआत में थोड़ी देर संगीत सुनाई दे सकता है।""",
    "ur": """Unscore ویڈیو چلتے وقت ہی یوٹیوب اور دوسری سائٹس سے بیک گراؤنڈ میوزک ہٹاتا ہے اور بولنے والے کی آواز برقرار رکھتا ہے۔

• یوٹیوب پر خود بخود شروع ہوتا ہے۔ پلیئر میں موجود اریزر بٹن سے آن یا آف کریں۔
• دوسری سائٹس پر ایک کلک یا Alt+Shift+U سے چلائیں۔ چاہیں تو کسی سائٹ پر ہمیشہ آن رکھیں۔
• بیک گراؤنڈ ٹیبز میں اور ایک ساتھ کئی ٹیبز میں کام کرتا ہے۔
• سلائیڈر سے طے کریں کہ کتنی موسیقی ہٹانی ہے۔
• اپنی ویڈیو یا آڈیو فائل کھولیں، بغیر موسیقی سنیں اور WAV میں محفوظ کریں۔
• سارا کام آپ کے ڈیوائس پر ہوتا ہے۔ نہ اکاؤنٹ، نہ سرور، نہ ٹریکنگ، نہ اشتہار۔

یاد رکھیں: Unscore گفتگو کو بچاتا ہے، گانے کو نہیں۔ سازوں کے ساتھ گائے گئے کلام یا نشید میں آواز بھی کچھ متاثر ہوتی ہے۔ دھن کے آغاز میں تھوڑی دیر موسیقی سنائی دے سکتی ہے۔""",
    "id": """Unscore menghapus musik latar dari YouTube dan situs lain saat Anda menonton, dan suara pembicara tetap ada.

• Di YouTube langsung aktif sendiri. Tombol penghapus di pemutar menyalakan atau mematikannya.
• Di situs lain cukup satu klik atau tekan Alt+Shift+U. Bisa juga selalu aktif di situs pilihan Anda.
• Tetap bekerja di tab latar belakang, juga di beberapa tab sekaligus.
• Penggeser mengatur seberapa banyak musik yang dihapus.
• Buka file video atau audio Anda, dengarkan tanpa musik, lalu simpan sebagai WAV.
• Semua diproses di perangkat Anda. Tanpa akun, server, pelacakan, atau iklan.

Perlu diketahui: Unscore menjaga ucapan, bukan nyanyian. Lagu atau nasyid dengan alat musik kehilangan sebagian suaranya. Musik bisa terdengar sebentar di awal lagu.""",
    "tr": """Unscore, sen izlerken YouTube'daki ve diğer sitelerdeki arka plan müziğini kaldırır, konuşanın sesini korur.

• YouTube'da kendiliğinden başlar. Oynatıcıdaki silgi düğmesiyle açıp kapatabilirsin.
• Diğer sitelerde tek tıkla veya Alt+Shift+U ile çalışır. İstediğin sitede her zaman açık tutabilirsin.
• Arka plandaki sekmelerde ve aynı anda birkaç sekmede çalışır.
• Ne kadar müzik kaldırılacağını kaydırıcıyla ayarlarsın.
• Kendi video veya ses dosyanı aç, müziksiz dinle ve WAV olarak kaydet.
• Her şey cihazında işlenir. Hesap, sunucu, takip veya reklam yok.

Bilmende fayda var: Unscore konuşmayı korur, şarkıyı değil. Çalgı eşliğinde söylenen şarkı ve ilahilerde ses de biraz bozulur. Ezginin başında kısa süre müzik duyulabilir.""",
    "de": """Unscore entfernt beim Ansehen die Hintergrundmusik auf YouTube und anderen Websites und behält die Stimme.

• Startet auf YouTube von selbst. Der Radiergummi im Player schaltet es ein oder aus.
• Auf anderen Websites genügt ein Klick oder Alt+Shift+U. Auf Wunsch läuft es auf einer Website immer.
• Arbeitet auch in Hintergrund-Tabs weiter, sogar in mehreren gleichzeitig.
• Ein Regler bestimmt, wie viel Musik entfernt wird.
• Eigene Video- oder Audiodatei öffnen, ohne Musik anhören und als WAV speichern.
• Alles läuft auf deinem Gerät. Kein Konto, kein Server, kein Tracking, keine Werbung.

Gut zu wissen: Unscore erhält Sprache, nicht Gesang. Bei Gesang mit Instrumenten geht auch ein Teil der Stimme verloren. Am Anfang eines Stücks kann kurz Musik zu hören sein.""",
    "es": """Unscore quita la música de fondo de YouTube y otros sitios mientras ves el vídeo, y conserva la voz.

• En YouTube empieza solo. La goma de borrar del reproductor lo activa o desactiva.
• En otros sitios basta un clic o Alt+Shift+U. También puede estar siempre activo en el sitio que elijas.
• Sigue funcionando en pestañas en segundo plano, incluso en varias a la vez.
• Un control deslizante ajusta cuánta música se quita.
• Abre tu archivo de vídeo o audio, escúchalo sin música y guárdalo en WAV.
• Todo se procesa en tu dispositivo. Sin cuenta, servidor, rastreo ni anuncios.

Ten en cuenta: Unscore conserva el habla, no el canto. En canciones con instrumentos se pierde parte de la voz. Al empezar una melodía puede oírse música un momento.""",
    "fr": """Unscore supprime la musique de fond sur YouTube et d'autres sites pendant que vous regardez, et garde la voix.

• Sur YouTube, il démarre tout seul. La gomme dans le lecteur l'active ou le désactive.
• Sur les autres sites, un clic ou Alt+Shift+U suffit. Il peut aussi rester toujours actif sur le site de votre choix.
• Il continue dans les onglets en arrière-plan, même dans plusieurs à la fois.
• Un curseur règle la quantité de musique supprimée.
• Ouvrez votre fichier vidéo ou audio, écoutez-le sans musique et enregistrez-le en WAV.
• Tout est traité sur votre appareil. Pas de compte, de serveur, de suivi ni de publicité.

À savoir : Unscore garde la parole, pas le chant. Sur un chant accompagné d'instruments, une partie de la voix est perdue. Un court passage de musique peut s'entendre au début d'un morceau.""",
    "pt_BR": """O Unscore remove a música de fundo do YouTube e de outros sites enquanto você assiste, e mantém a voz.

• No YouTube ele começa sozinho. A borracha no player liga ou desliga.
• Em outros sites basta um clique ou Alt+Shift+U. Também pode ficar sempre ligado no site que você escolher.
• Continua funcionando em abas em segundo plano, até em várias ao mesmo tempo.
• Um controle deslizante define quanta música é removida.
• Abra seu arquivo de vídeo ou áudio, ouça sem a música e salve em WAV.
• Tudo é processado no seu dispositivo. Sem conta, servidor, rastreamento ou anúncios.

Bom saber: o Unscore preserva a fala, não o canto. Em músicas cantadas com instrumentos, parte da voz se perde. No começo de uma melodia, pode-se ouvir música por um instante.""",
    "it": """Unscore rimuove la musica di sottofondo da YouTube e da altri siti mentre guardi, e mantiene la voce.

• Su YouTube parte da solo. La gomma nel player lo attiva o lo disattiva.
• Sugli altri siti basta un clic o Alt+Shift+U. Può anche restare sempre attivo sul sito che scegli.
• Continua a funzionare nelle schede in background, anche in più schede insieme.
• Un cursore regola quanta musica viene rimossa.
• Apri il tuo file video o audio, ascoltalo senza musica e salvalo in WAV.
• Tutto viene elaborato sul tuo dispositivo. Niente account, server, tracciamento o pubblicità.

Da sapere: Unscore conserva il parlato, non il canto. Nel canto con strumenti si perde parte della voce. All'inizio di un brano si può sentire la musica per un momento.""",
    "ru": """Unscore убирает фоновую музыку на YouTube и других сайтах прямо во время просмотра и сохраняет голос.

• На YouTube включается сам. Ластик в плеере включает и выключает его.
• На других сайтах достаточно одного щелчка или Alt+Shift+U. На выбранном сайте он может работать всегда.
• Продолжает работать в фоновых вкладках, даже в нескольких сразу.
• Ползунок задаёт, сколько музыки убирать.
• Откройте своё видео или аудио, слушайте без музыки и сохраните в WAV.
• Всё обрабатывается на вашем устройстве. Без аккаунта, сервера, слежки и рекламы.

Важно: Unscore сохраняет речь, а не пение. В пении под инструменты теряется и часть голоса. В начале мелодии музыка может быть слышна на мгновение.""",
    "ja": """Unscore は、YouTube などのサイトで動画を見ながら BGM を消し、話し声を残します。

• YouTube では自動で始まります。プレーヤーの消しゴムボタンでオンとオフを切り替えます。
• 他のサイトではワンクリックまたは Alt+Shift+U で使えます。選んだサイトで常にオンにもできます。
• バックグラウンドのタブでも、複数のタブでも同時に動きます。
• スライダーで音楽を消す量を調整できます。
• 手元の動画や音声ファイルを開き、音楽なしで聞いて WAV で保存できます。
• 処理はすべて端末内で行います。アカウント、サーバー、トラッキング、広告はありません。

ご注意: Unscore が残すのは話し声で、歌声ではありません。楽器を伴う歌では声の一部も失われます。曲の始まりに音楽が短く聞こえることがあります。""",
    "ko": """Unscore는 YouTube와 다른 사이트에서 동영상을 보는 동안 배경음악을 없애고 말소리는 남깁니다.

• YouTube에서는 자동으로 시작합니다. 플레이어의 지우개 버튼으로 켜고 끕니다.
• 다른 사이트에서는 한 번 클릭하거나 Alt+Shift+U를 누르세요. 원하는 사이트에서 항상 켜 둘 수도 있습니다.
• 백그라운드 탭에서도, 여러 탭에서 동시에도 계속 작동합니다.
• 슬라이더로 음악을 얼마나 제거할지 정합니다.
• 내 동영상이나 오디오 파일을 열어 음악 없이 듣고 WAV로 저장하세요.
• 모든 처리는 기기 안에서 이루어집니다. 계정, 서버, 추적, 광고가 없습니다.

알아두세요: Unscore는 노래가 아니라 말소리를 남깁니다. 악기 반주가 있는 노래에서는 목소리도 일부 손실됩니다. 곡이 시작될 때 음악이 잠깐 들릴 수 있습니다.""",
    "zh_CN": """Unscore 在您观看 YouTube 和其他网站的视频时去除背景音乐，并保留说话声。

• 在 YouTube 上自动启动。用播放器中的橡皮擦按钮开启或关闭。
• 在其他网站上，点击一次或按 Alt+Shift+U 即可。也可以在您选择的网站上始终开启。
• 在后台标签页中继续运行，还可以同时处理多个标签页。
• 用滑块调整去除多少音乐。
• 打开自己的视频或音频文件，收听无音乐的版本，并保存为 WAV。
• 全部在您的设备上处理。无账号、无服务器、无跟踪、无广告。

请注意：Unscore 保留的是说话声，不是歌声。有乐器伴奏的演唱会损失部分人声。乐曲开头可能会短暂听到音乐。""",
    "zh_TW": """Unscore 在你觀看 YouTube 和其他網站的影片時移除背景音樂，並保留說話聲。

• 在 YouTube 上自動啟動。用播放器中的橡皮擦按鈕開啟或關閉。
• 在其他網站上，點一下或按 Alt+Shift+U 即可。也可以在你選擇的網站上一律開啟。
• 在背景分頁中繼續執行，還可以同時處理多個分頁。
• 用滑桿調整移除多少音樂。
• 開啟自己的影片或音訊檔案，聆聽沒有音樂的版本，並儲存為 WAV。
• 全部在你的裝置上處理。沒有帳號、伺服器、追蹤或廣告。

請注意：Unscore 保留的是說話聲，不是歌聲。有樂器伴奏的演唱會損失部分人聲。樂曲開頭可能會短暫聽到音樂。""",
    "he": """Unscore מסיר את מוזיקת הרקע ב-YouTube ובאתרים אחרים בזמן הצפייה, ומשאיר את קול הדובר.

• ב-YouTube הוא מתחיל לבד. כפתור המחק בנגן מפעיל ומכבה אותו.
• באתרים אחרים מספיקה לחיצה אחת או Alt+Shift+U. אפשר גם להשאיר אותו פועל תמיד באתר שתבחרו.
• ממשיך לפעול בכרטיסיות ברקע, גם בכמה כרטיסיות יחד.
• מחוון קובע כמה מוזיקה תוסר.
• פתחו קובץ וידאו או שמע משלכם, האזינו בלי מוזיקה ושמרו כ-WAV.
• הכול מעובד במכשיר שלכם. בלי חשבון, שרת, מעקב או פרסומות.

כדאי לדעת: Unscore שומר על דיבור, לא על שירה. בשירה עם כלי נגינה הולך לאיבוד גם חלק מהקול. בתחילת מנגינה עשויה להישמע מוזיקה לרגע.""",
}

listing = (ROOT / "store/LISTING.md").read_text()
for code, heading in {"en": "English", "bn": "Bengali", "ar": "Arabic"}.items():
    TEXT[code] = re.search(rf"\*\*Description \({heading}\)\*\*\n\n```\n(.*?)\n```", listing, re.S)[1]
shipped = {path.name for path in (ROOT / "extension/_locales").iterdir()}
assert shipped == set(TEXT), shipped ^ set(TEXT)
(ROOT / "store/descriptions.json").write_text(json.dumps(TEXT, ensure_ascii=False, indent=2, sort_keys=True) + "\n")
print(len(TEXT), "descriptions")
